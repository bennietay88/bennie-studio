import {createHash} from "node:crypto";
import {Resend} from "resend";
import type {SupabaseClient} from "@supabase/supabase-js";
import {managedEmailConfig} from "./environmentManager.js";
import {classifyResendSendError} from "./emailProviders.js";
import {isSalesSuppressed,normalizeSalesEmail} from "./salesOperations.js";
import {salesExecutionMode} from "./localOutreachQueue.js";
import {isProductionConfigProfile} from "./appConfigProfile.js";
const escapeHtml=(value:unknown)=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
export function createLocalResendSender(db:SupabaseClient,appUrl:string,env:NodeJS.ProcessEnv=process.env){
 let cache:{client:Resend;from:string;replyTo:string|undefined;expires:number}|undefined;
 async function configuration(){
  if(cache&&cache.expires>Date.now())return cache;
  const [{data,error},{data:settings,error:settingsError}]=await Promise.all([
   db.rpc("get_resend_provider_credentials_for_purpose",{p_purpose:"sales"}),
   db.from("settings").select("content").eq("id","platform").maybeSingle()
  ]);
  if(error||settingsError)throw Error("RESEND_CONFIG_ERROR");
  const portal=Array.isArray(data)?data[0]:null;
  const key=String(portal?.api_key||env.RESEND_API_KEY||"").trim();
  const from=String(portal?.from_address||await managedEmailConfig(db,"RESEND_FROM_EMAIL")||env.RESEND_FROM_EMAIL||settings?.content?.emailFrom||"").trim();
  const replyTo=(await managedEmailConfig(db,"SALES_REPLY_TO"))||env.SALES_REPLY_TO||settings?.content?.supportEmail||undefined;
  if(!key.startsWith("re_")||key.includes("TODO")||!from)throw Error("RESEND_CONFIG_ERROR");
  cache={client:new Resend(key),from,replyTo,expires:Date.now()+15000};
  return cache;
 }
 async function deliver(message:Record<string,any>,explicitDirect=false){
  const mode=await salesExecutionMode(db,env);
  // Only the loopback server invokes this capability for an authenticated, explicit direct action.
  const permittedDirect=explicitDirect&&isProductionConfigProfile(env)&&!env.VERCEL&&!env.VERCEL_ENV&&!env.CI&&message.provider_payload?.directSend===true&&message.provider_payload?.localAutoFollowUp!==true;
  const localRuntime=isProductionConfigProfile(env)&&!env.VERCEL&&!env.VERCEL_ENV&&!env.CI;
  const permittedAutomatic=localRuntime&&!explicitDirect&&message.provider_payload?.localAutoFollowUp===true;
  if(!localRuntime)throw Error("LOCAL_PRODUCTION_PROFILE_REQUIRED");
  if(mode!=="local"&&!permittedDirect&&!permittedAutomatic)throw Error("LOCAL_EXECUTION_NOT_ENABLED");
  if(explicitDirect&&!permittedDirect)throw Error("LOCAL_DIRECT_ACTION_REQUIRED");
  const target=normalizeSalesEmail(message.recipient);
  if(!target||await isSalesSuppressed(db,target))throw Error("CONTACT_SUPPRESSED");
  if(!message.id||!message.unsubscribe_token||!message.idempotency_key)throw Error("LOCAL_MESSAGE_INCOMPLETE");
  if(message.provider_payload?.directSend&&!message.reply_to_message_id&&message.provider_payload?.manualProspectEmail!==true&&message.provider_payload?.recipientPermissionVerified!==true)throw Error("CONTACT_PERMISSION_NOT_VERIFIED");
  const provider=await configuration();
  const threadId=message.provider_payload?.localThreadId;
  if(message.provider_payload?.localAutoFollowUp===true && (typeof threadId!=="string"||!/^<[^<>\s]+@[^<>\s]+>$/.test(threadId)))throw Error("LOCAL_THREAD_REQUIRED");
  const unsubscribeUrl=appUrl+"/api/public/unsubscribe/"+encodeURIComponent(message.unsubscribe_token);
  const html='<div style="font-family:Arial,sans-serif;line-height:1.65;color:#172033">'+escapeHtml(message.body_text).replace(/\n/g,"<br>")+'<p style="margin-top:24px;font-size:12px;color:#64748b"><a href="'+unsubscribeUrl+'">Stop receiving these emails</a></p></div>';
  const {data,error}=await provider.client.emails.send({from:provider.from,to:target,subject:message.subject||"A note from Bennie Studio",html,text:message.body_text+"\n\nStop receiving these emails: "+unsubscribeUrl,replyTo:provider.replyTo,headers:{"List-Unsubscribe":"<"+unsubscribeUrl+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click",...(threadId?{"In-Reply-To":threadId,"References":threadId}:{})},tags:[{name:"sales_message_id",value:message.id}]},{idempotencyKey:message.idempotency_key});
  if(error){
   const kind=classifyResendSendError(error);
   throw Error(kind.category==="quota"||kind.category==="throttled"?"EMAIL_RATE_LIMITED":kind.category==="authentication"?"RESEND_AUTH_REJECTED":kind.category==="sender"?"RESEND_SENDER_REJECTED":kind.category==="recipient"?"EMAIL_RECIPIENT_REJECTED":"EMAIL_DELIVERY_FAILED");
  }
  if(!data?.id)throw Error("EMAIL_DELIVERY_FAILED");
  return {id:data.id,provider:"resend",mailbox:provider.from,fromAddress:provider.from,replyToAddress:provider.replyTo,templateVersion:createHash("sha256").update((message.subject||"")+"\n"+(message.body_text||"")).digest("hex"),campaignId:message.campaign_id||message.provider_payload?.campaignId||undefined};
 }
 async function sendMailboxProbe(subject:string,idempotencyKey:string){
  if(!isProductionConfigProfile(env)||env.VERCEL||env.VERCEL_ENV||env.CI||!/^Bennie Outreach reply sync test [a-f0-9-]{36}$/.test(subject))throw Error("LOCAL_PROBE_NOT_ALLOWED");
  const provider=await configuration();
  const mailbox=normalizeSalesEmail(provider.replyTo);
  if(!mailbox)throw Error("REPLY_MAILBOX_MISMATCH");
  const {data,error}=await provider.client.emails.send({from:provider.from,to:mailbox,subject,text:"Bennie Studio internal reply routing verification. No action required."},{idempotencyKey});
  if(error||!data?.id)throw Error("REPLY_PROBE_OUTCOME_UNVERIFIED");
  return data.id;
 }
 async function sendCustomerRequest(input:{id:string;recipient:string;subject:string;text:string;key:string}){
  if(!isProductionConfigProfile(env)||env.VERCEL||env.VERCEL_ENV||env.CI)throw Error("LOCAL_PRODUCTION_PROFILE_REQUIRED");
  const {data:message,error:lookupError}=await db.from("sales_messages").select("id,lead_id,recipient,subject,body_text,status,idempotency_key,provider_payload").eq("id",input.id).maybeSingle();
  if(lookupError||!message||message.status!=="sending"||!message.lead_id||message.provider_payload?.customerRequestMail!==true||message.idempotency_key!==input.key||message.subject!==input.subject||message.body_text!==input.text||normalizeSalesEmail(message.recipient)!==input.recipient)throw Error("CUSTOMER_MESSAGE_NOT_RESERVED");
  const {data:lead,error:leadError}=await db.from("leads").select("email,status").eq("id",message.lead_id).maybeSingle();
  if(leadError||!lead||normalizeSalesEmail(lead.email)!==input.recipient||["lost","closed"].includes(lead.status)||await isSalesSuppressed(db,input.recipient))throw Error("CONTACT_SUPPRESSED_OR_CHANGED");
  const provider=await configuration();
  // A one-to-one response to an actual inbound request, not a campaign or opt-in.
  const {data,error}=await provider.client.emails.send({from:provider.from,to:input.recipient,subject:input.subject,text:input.text,replyTo:provider.replyTo,tags:[{name:"sales_message_id",value:input.id}]},{idempotencyKey:input.key});
  if(error){
   const category=classifyResendSendError(error);
   if([400,401,403,422,429].includes(category.status)||["validation_error","invalid_api_key","missing_api_key","restricted_api_key","rate_limit_exceeded"].includes(category.code))throw Error("CUSTOMER_MAIL_PROVIDER_REJECTED");
   throw Error("CUSTOMER_MAIL_OUTCOME_UNVERIFIED");
  }
  if(!data?.id)throw Error("CUSTOMER_MAIL_OUTCOME_UNVERIFIED");
  return {id:data.id,fromAddress:provider.from,replyToAddress:provider.replyTo};
 }
 return {sendCustomerRequest,sendMailboxProbe,send:(message:Record<string,any>)=>deliver(message),sendExplicitDirect:(message:Record<string,any>)=>deliver(message,true),check:async()=>{await configuration();return {configured:true};},replyMailbox:async()=>normalizeSalesEmail((await configuration()).replyTo),readReceipt:async(id:string)=>{const {data,error}=await (await configuration()).client.emails.get(id);if(error||!data)throw Error("LOCAL_PROVIDER_RECEIPT_UNAVAILABLE");return data as unknown as Record<string,any>;}};
}
