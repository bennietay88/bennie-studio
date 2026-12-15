import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {createHash} from "node:crypto";
import {z} from "zod";
import {isSalesSuppressed,normalizeSalesEmail,salesRecordId} from "./salesOperations.js";
import {auditReportPath} from "./auditShareLinks.js";
import {loadTransactionalTemplate} from "./transactionalEmailTemplates.js";
import {renderTransactionalTemplate} from "../src/lib/transactionalEmailTemplates.js";

type Provider={sendCustomerRequest:(input:{id:string;recipient:string;subject:string;text:string;key:string})=>Promise<{id:string;fromAddress:string;replyToAddress?:string}>;check:()=>Promise<unknown>;readReceipt:(id:string)=>Promise<Record<string,any>>};
const uuid=z.string().uuid();
const replyInput=z.object({kind:z.literal("reply"),requestId:uuid,subject:z.string().trim().min(1).max(160).refine(v=>!/[\r\n\x00-\x1f\x7f]/.test(v)),text:z.string().trim().min(1).max(12000),confirm:z.literal("SEND CUSTOMER RESPONSE")}).strict();
const reviewInput=z.object({kind:z.literal("review"),requestId:uuid,previewHash:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal("CHECKED PROVIDER HISTORY; SEND REQUESTED REVIEW")}).strict();
const inputSchema=z.discriminatedUnion("kind",[replyInput,reviewInput]);
const hash=(subject:string,text:string)=>createHash("sha256").update(subject+"\n"+text).digest("hex");
const cleanText=(v:unknown)=>String(v??"").replace(/\r\n/g,"\n").trim();
const publicError=(e:unknown)=>e instanceof Error&&/^[A-Z_]{3,80}$/.test(e.message)?e.message:"CUSTOMER_MAIL_UNAVAILABLE";
export function verifyCustomerReceipt(receipt:Record<string,any>,row:Record<string,any>,providerId:string){
 const recipients=Array.isArray(receipt.to)?receipt.to:[receipt.to];
 const created=Date.parse(String(receipt.created_at||""));
 return receipt.id===providerId&&recipients.length===1&&normalizeSalesEmail(recipients[0])===normalizeSalesEmail(row.recipient)&&receipt.subject===row.subject&&typeof receipt.text==="string"&&cleanText(receipt.text)===cleanText(row.body_text)&&Number.isFinite(created)&&created>=Date.parse(row.attempted_at)-120000&&created<=Date.now()+120000&&["sent","delivered","opened","clicked"].includes(String(receipt.last_event||""));
}
// Admin replies are limited to known studio intake forms, never tenant contact lists,
 // imported leads or outbound sales previews. Missing evidence fails closed.
export function isStudioInboundReplyEligible(lead:Record<string,any>){
 const [page,query=""]=String(lead.source_page||"").split("?");
 if(new URLSearchParams(query).get("sales")==="1"||lead.source==="sales_preview")return false;
 const kind=lead.raw_fields?.leadType;
 return lead.source_platform==="bennie_studio"&&
  ((kind==="website_audit"&&page==="/website-audit")||
   (kind==="free_website_preview"&&page==="/generate-preview"));
}
export function registerLocalCustomerMail({app,db,authenticate,rateLimit,provider,adminReplyOnly}:{app:Express;db:SupabaseClient;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler;provider:Provider;adminReplyOnly?:{authorize:RequestHandler}}){
 const base=adminReplyOnly?"/api/admin/leads/:leadId":"/api/local-workspace/customers/:leadId";
 const access=adminReplyOnly?[authenticate,adminReplyOnly.authorize]:[authenticate];
 const ownedLead=async(id:string)=>{
  const {data,error}=await db.from("leads").select("id,name,email,status,business_id,raw_fields,source,source_platform,source_page,created_at").eq("id",id).maybeSingle();
  if(error||!data)throw Error("CUSTOMER_NOT_FOUND");
  if(adminReplyOnly&&!isStudioInboundReplyEligible(data))throw Error("INBOUND_REQUEST_NOT_VERIFIED");
  const recipient=normalizeSalesEmail(data.email);
  if(!recipient||!z.string().email().max(254).safeParse(recipient).success)throw Error("INVALID_CUSTOMER_EMAIL");
  return {...data,recipient};
 };
 const reviewPreview=async(lead:Awaited<ReturnType<typeof ownedLead>>)=>{
  const {data:task,error}=await db.from("sales_tasks").select("metadata,status").eq("lead_id",lead.id).eq("task_type","review_request_delivery").eq("status","open").maybeSingle();
  if(error||!task||!uuid.safeParse(task.metadata?.jobId).success)throw Error("NO_OPEN_COMPLETED_REVIEW");
  const {data:job,error:jobError}=await db.from("async_jobs").select("id,business_id,job_type,status,payload,result,created_at").eq("id",task.metadata.jobId).maybeSingle();
  if(jobError||!job||job.status!=="completed"||job.job_type!=="website_audit"||job.business_id!==lead.business_id||job.payload?.leadId!==lead.id||normalizeSalesEmail(job.payload?.leadEmail)!==lead.recipient||job.result?.deliveryStatus==="sent"||job.result?.deliveryProviderId)throw Error("REVIEW_NOT_SAFE_TO_REPAIR");
  if(lead.raw_fields?.auditJobId===job.id&&(lead.raw_fields?.auditDeliveryStatus==="sent"||lead.raw_fields?.auditDeliveryProviderId))throw Error("PRIOR_REVIEW_SUBMISSION_RECORDED");
  const {data:prepared,error:prepareError}=await db.rpc("prepare_requested_review_link",{p_lead:lead.id,p_job:job.id});
  if(prepareError||!prepared?.id)throw Error("SECURE_REVIEW_LINK_UNAVAILABLE");
  const url="https://app.bennietay.com"+auditReportPath(prepared);
  const rendered=renderTransactionalTemplate("website_review",await loadTransactionalTemplate(db,"website_review"),{website:String(job.payload?.businessName||job.result?.report?.analyzedUrl||"your website").slice(0,160)},url);
  return {jobId:job.id,recipient:lead.recipient,subject:rendered.subject,text:rendered.text,reportUrl:url,previewHash:hash(rendered.subject,rendered.text)};
 };
 app.get(base+"/mail",...access,rateLimit({windowMs:60000,max:30,keyPrefix:"local-customer-mail-history"}),async(req,res)=>{
  if(!uuid.safeParse(req.params.leadId).success)return res.status(400).json({error:"Invalid customer ID."});
  try{
   const lead=await ownedLead(req.params.leadId);
   const {data,error}=await db.from("sales_messages").select("id,direction,subject,body_text,status,delivery_state,provider_message_id,provider_accepted_at,created_at,attempted_at,error,provider_payload").eq("lead_id",lead.id).eq("channel","email").order("created_at",{ascending:false}).limit(50);
   if(error)throw error;
   return res.json({messages:(data||[]).map(m=>({id:m.id,direction:m.direction,subject:m.subject,text:String(m.body_text||"").slice(0,12000),status:m.status,delivery:m.delivery_state,providerId:m.provider_message_id,acceptedAt:m.provider_accepted_at,createdAt:m.created_at,attemptedAt:m.attempted_at,customerRequestMail:m.provider_payload?.customerRequestMail===true,kind:m.provider_payload?.customerRequestKind||null}))});
  }catch{return res.status(503).json({error:"Customer email history unavailable."});}
 });
 if(!adminReplyOnly) app.post(base+"/prepare-review",...access,rateLimit({windowMs:60000,max:5,keyPrefix:"local-prepare-customer-review"}),async(req,res)=>{
  if(!uuid.safeParse(req.params.leadId).success||req.body?.confirm!=="PREPARE PRIVATE LINK")return res.status(400).json({error:"Explicit link preparation required."});
  try{return res.json(await reviewPreview(await ownedLead(req.params.leadId)));}catch(e){return res.status(409).json({error:publicError(e)});}
 });
 app.post(base+"/send",...access,rateLimit({windowMs:60000,max:3,keyPrefix:"local-customer-mail-send"}),async(req:any,res)=>{
  const parsed=inputSchema.safeParse(req.body);if(!parsed.success||!uuid.safeParse(req.params.leadId).success)return res.status(400).json({error:"Invalid or unconfirmed customer message."});
  const input=parsed.data;
  if(adminReplyOnly&&input.kind!=="reply")return res.status(403).json({error:"Only personal replies to verified inbound requests are permitted."});
  let reservedId:string|null=null,attempted=false,receiptId:string|null=null;
  try{
   const lead=await ownedLead(req.params.leadId);
   if(["lost","closed"].includes(String(lead.status)))throw Error("CUSTOMER_CLOSED");
   if(await isSalesSuppressed(db,lead.recipient))throw Error("CONTACT_SUPPRESSED");
   const review=input.kind==="review"?await reviewPreview(lead):null;
   if(input.kind==="review"&&(!review||review.previewHash!==input.previewHash))throw Error("REVIEW_PREVIEW_CHANGED");
   const subject=input.kind==="reply"?input.subject:review!.subject,text=input.kind==="reply"?input.text:review!.text;
   const key=review?"customer-request-review:"+review.jobId+":"+input.requestId:"customer-request-reply:"+lead.id+":"+input.requestId;
   const id=salesRecordId(key);
   // Both retries of an identical request and simultaneous repair attempts
   // encounter the same durable row. No automatic retries of uncertain outcomes.
   await provider.check();
   const now=new Date().toISOString();
   const {data:claimed,error:claimError}=await db.from("sales_messages").insert({id,lead_id:lead.id,direction:"outbound",channel:"email",recipient:lead.recipient,subject,body_text:text,status:"sending",attempted_at:now,idempotency_key:key,provider_name:"resend",provider_payload:{customerRequestMail:true,customerRequestKind:input.kind,actorId:req.user.id,...(review?{reviewJobId:review.jobId}:{}),approvedCopyHash:hash(subject,text)}}).select("id").maybeSingle();
   if(claimError||!claimed){
    const {data:prior}=await db.from("sales_messages").select("id,status,subject,body_text,recipient,provider_message_id,provider_accepted_at").eq("id",id).maybeSingle();
    if(prior?.provider_message_id&&prior.provider_accepted_at&&prior.subject===subject&&prior.body_text===text&&normalizeSalesEmail(prior.recipient)===lead.recipient)return res.json({status:"accepted",id:prior.id,providerId:prior.provider_message_id,alreadyRecorded:true});
    return res.status(409).json({error:"A previous or unresolved customer email attempt exists. Check email history; do not send again."});
   }
   reservedId=id;
   const current=await ownedLead(lead.id);
   if(current.recipient!==lead.recipient||await isSalesSuppressed(db,lead.recipient)||["lost","closed"].includes(String(current.status)))throw Error("CUSTOMER_CHANGED_OR_SUPPRESSED");
   attempted=true;
   const receipt=await provider.sendCustomerRequest({id,recipient:lead.recipient,subject,text,key});
   receiptId=receipt.id;
   const {data:finished,error:finishError}=await db.rpc("finish_customer_request_mail",{p_message:id,p_provider:receipt.id,p_from:receipt.fromAddress,p_reply_to:receipt.replyToAddress||null,p_accepted_at:new Date().toISOString()});
   if(finishError||finished!==true)throw Error("CUSTOMER_MAIL_RECONCILIATION_REQUIRED");
   return res.json({status:"accepted",id,providerId:receipt.id});
  }catch(e){
   const rejected=publicError(e)==="CUSTOMER_MAIL_PROVIDER_REJECTED"&&!receiptId;
   const uncertain=attempted&&!rejected;
   if(reservedId){
    // After provider invocation, even an error could mean a message was accepted.
    // Leave a durable sending lock; never retry automatically.
    const {data:existing}=await db.from("sales_messages").select("delivery_state,provider_message_id").eq("id",reservedId).maybeSingle();
    const state=existing?.delivery_state;
    await db.from("sales_messages").update({status:uncertain?"sending":"failed",delivery_state:["delivery_confirmed","bounced","complained","rejected","failed"].includes(state)?state:uncertain?"uncertain":"failed",error:publicError(e),...(receiptId?{provider_message_id:receiptId}:{}),updated_at:new Date().toISOString()}).eq("id",reservedId).eq("status","sending");
   }
   return res.status(409).json({error:uncertain?"Email outcome needs verification. Check history and reconcile the provider receipt before any new send.":rejected?"CUSTOMER_MAIL_PROVIDER_REJECTED":publicError(e),...(receiptId?{providerId:receiptId}:{})});
  }
 });
 app.post(base+"/reconcile",...access,rateLimit({windowMs:60000,max:5,keyPrefix:"local-customer-mail-reconcile"}),async(req,res)=>{
  const input=z.object({messageId:uuid,providerId:uuid}).strict().safeParse(req.body);
  if(!input.success||!uuid.safeParse(req.params.leadId).success)return res.status(400).json({error:"Valid message and provider receipt IDs required."});
  try{
   const lead=await ownedLead(req.params.leadId);
   const {data:row,error}=await db.from("sales_messages").select("*").eq("id",input.data.messageId).eq("lead_id",lead.id).eq("status","sending").maybeSingle();
   if(error||!row||row.provider_payload?.customerRequestMail!==true||normalizeSalesEmail(row.recipient)!==lead.recipient)throw Error("NO_UNCONFIRMED_CUSTOMER_MESSAGE");
   const receipt=await provider.readReceipt(input.data.providerId);
   if(!verifyCustomerReceipt(receipt,row,input.data.providerId))throw Error("PROVIDER_RECEIPT_DOES_NOT_MATCH");
   const replyTo=Array.isArray(receipt.reply_to)?receipt.reply_to[0]:receipt.reply_to;
   const {data:finished,error:finishError}=await db.rpc("finish_customer_request_mail",{p_message:row.id,p_provider:receipt.id,p_from:String(receipt.from||""),p_reply_to:typeof replyTo==="string"?replyTo:null,p_accepted_at:receipt.created_at});
   if(finishError||finished!==true)throw Error("CUSTOMER_MAIL_RECONCILIATION_REQUIRED");
   return res.json({status:"accepted",id:row.id,providerId:receipt.id});
  }catch(e){return res.status(409).json({error:publicError(e)});}
 });
}
