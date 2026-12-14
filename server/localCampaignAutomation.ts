import {createHash,randomUUID} from "node:crypto";
import {z} from "zod";
import type {SupabaseClient} from "@supabase/supabase-js";
import {resolveIntegrationSecret} from "./runtimeIntegrationSecrets.js";
import {salesExecutionMode,localQueueSummary} from "./localOutreachQueue.js";
import {isProductionConfigProfile} from "./appConfigProfile.js";
import {runSalesDelivery,normalizeSalesEmail,isSalesSuppressed,exactEmailPattern,recordSalesReply} from "./salesOperations.js";
import {salesEmailPermissionBlockReason} from "../src/lib/salesAutomation.js";
import {EVIDENCE_PACK_VERSION} from "../src/lib/evidenceReplyTemplates.js";
import {PREVIEW_LED_POLICY} from "../src/lib/previewLedOutreach.js";
import {LOCAL_AUTO_VERSION,LOCAL_CAMPAIGN_KEY,localCampaignSchema,readLocalCampaignPolicy,campaignSendingWindow,autoCopyHash,type LocalCampaignPolicy} from "./localCampaignPolicy.js";
import type {createLocalResendSender} from "./localResendSender.js";
type Db=SupabaseClient;
type Sender=ReturnType<typeof createLocalResendSender>;
type Row=Record<string,any>;
const uuid=z.string().uuid();
const addressList=(value:unknown):string[]=>Array.isArray(value)?value.map(normalizeSalesEmail).filter(Boolean):[normalizeSalesEmail(value)].filter(Boolean);
const stop=(reason:string)=>({decision:"cancel" as const,reason});
const defer=(reason:string)=>({decision:"defer" as const,reason});
const checked=<T extends {error:unknown}>(r:T)=>{if(r.error)throw Error("CAMPAIGN_DATABASE_UNAVAILABLE");return r;};
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
// Reads only, never send or change provider settings. Full receiving access is
// needed. An absent/malformed/partial mailbox feed is not a no-reply result.
async function receivingRead(db:Db,path:string):Promise<Row>{
 const key=await resolveIntegrationSecret(db,"RESEND_RECEIVING_API_KEY")||process.env.RESEND_RECEIVING_API_KEY||process.env.RESEND_API_KEY;
 if(!key||!key.startsWith("re_"))throw Error("RECEIVING_KEY_REQUIRED");
 if(!/^\/emails\/receiving(?:\/[a-f0-9-]{36}|\?limit=100(?:&after=[a-f0-9-]{36})?)?$/i.test(path))throw Error("INVALID_RECEIVING_QUERY");
 const response=await fetch("https://api.resend.com"+path,{headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(12000),cache:"no-store"});
 if(!response.ok)throw Error("REPLY_SYNC_UNAVAILABLE");
 const body=await response.json();if(!body||typeof body!=="object"||Array.isArray(body))throw Error("REPLY_SYNC_INVALID");
 return body;
}
export async function verifyReplyMailbox(db:Db,sender:Sender,mailbox:string,probeId:string,now=new Date(),expectedSubject="Bennie Outreach reply sync test"){
 const normalized=normalizeSalesEmail(mailbox);
 if(!normalized||normalized!==await sender.replyMailbox()||!uuid.safeParse(probeId).success)throw Error("REPLY_MAILBOX_MISMATCH");
 const probe=await receivingRead(db,"/emails/receiving/"+probeId);
 const received=Date.parse(probe.created_at);
 if(probe.id!==probeId||!addressList(probe.to).includes(normalized)||!Number.isFinite(received)||received>now.getTime()||now.getTime()-received>86400000||String(probe.subject||"").trim()!==expectedSubject)throw Error("FRESH_MAILBOX_PROBE_REQUIRED");
 return normalized;
}
async function mailboxReply(db:Db,mailbox:string,recipient:string,since:number,threadId:string):Promise<boolean>{
 let after="",last=Infinity;const seen=new Set<string>();
 for(let page=0;page<5;page++){
  const r=await receivingRead(db,"/emails/receiving?limit=100"+(after?"&after="+after:""));
  if(!Array.isArray(r.data)||typeof r.has_more!=="boolean")throw Error("REPLY_SYNC_INVALID");
  let crossed=false;
  for(const entry of r.data){
   const t=Date.parse(entry?.created_at);
   if(!uuid.safeParse(entry?.id).success||seen.has(entry.id)||!Number.isFinite(t)||t>last)throw Error("REPLY_SYNC_INCOMPLETE");
   seen.add(entry.id);last=t;
   if(t<since){crossed=true;continue;}
   if(!Array.isArray(entry.to)||!entry.from)throw Error("REPLY_SYNC_INVALID");
   if(!addressList(entry.to).includes(mailbox))continue;
   // This is a dedicated monitored sales address; inspect thread headers for
   // replies from an alias too. No unrelated content is persisted.
   await sleep(550);
   const msg=await receivingRead(db,"/emails/receiving/"+entry.id);
   const headers:Record<string,string>={};
   for(const [k,v] of Object.entries(msg.headers||{}))if(typeof v==="string")headers[k.toLowerCase()]=v;
   const references=(headers["in-reply-to"]||"")+" "+(headers.references||"");
   if(normalizeSalesEmail(entry.from)===recipient||references.includes(threadId)){
    if(normalizeSalesEmail(entry.from)===recipient){
     await recordSalesReply(db,{provider:"resend",type:"email.received",created_at:entry.created_at,data:{email_id:entry.id,from:entry.from,subject:entry.subject||"Email reply",headers,in_reply_to:headers["in-reply-to"],references:headers.references}},async()=>typeof msg.text==="string"?msg.text:"[Reply body unavailable. Review this message in Resend before responding.]",new Date().toISOString());
    }
    return true;
   }
  }
  if(crossed||!r.has_more)return false;
  if(!r.data.length)throw Error("REPLY_SYNC_INCOMPLETE");
  after=r.data.at(-1).id;await sleep(550);
 }
 throw Error("REPLY_SYNC_INCOMPLETE");
}
async function activeOwner(db:Db,actorId:string){
 const p=checked(await db.from("profiles").select("role,status").eq("id",actorId).maybeSingle()).data;
 return p?.role==="super_admin"&&p.status==="active";
}
async function reserveDailyAttempt(db:Db,limit:number){
 const key="bs:rate:v2:local-auto-followup:"+createHash("sha256").update("studio-local-auto-followup-v1").digest("hex");
 const {data,error}=await db.rpc("bs_consume_abuse_quota",{p_key:key,p_max:limit,p_window_ms:86400000});
 if(error||!Array.isArray(data)||data.length<3)throw Error("AUTO_QUOTA_UNAVAILABLE");
 return data[0]===1;
}
const HEARTBEAT_KEY="studio_local_worker_heartbeat";
const BOOTSTRAP_KEY="studio_local_auto_bootstrap";
const PROBE_KEY="studio_local_auto_bootstrap_probe";
export function createLocalCampaignAutomation(db:Db,sender:Sender,options:{managementOnly?:boolean}={}){
 const managementOnly=options.managementOnly===true;
 let running=false,lastCheck:string|null=null,lastResult="Not started",lastSync:string|null=null;
 let stopped=false,timer:ReturnType<typeof setTimeout>|undefined;
 async function configure(input:{action:"enable"|"pause"|"resume"|"stop";confirm:string;mailbox?:string;probeId?:string;dailyLimit?:number},actorId:string){
  if(!await activeOwner(db,actorId))throw Error("OWNER_ACCESS_REQUIRED");
  if(input.confirm!=="CHANGE LOCAL CAMPAIGN AUTOMATION")throw Error("CONFIRMATION_REQUIRED");
  const {data:existing,error}=await db.from("settings").select("content,updated_at").eq("id",LOCAL_CAMPAIGN_KEY).maybeSingle();
  if(error)throw Error("CAMPAIGN_SETTINGS_UNAVAILABLE");
  const prior=existing?localCampaignSchema.parse(existing.content):null;
  const now=new Date().toISOString();
  let next:LocalCampaignPolicy;
  if(input.action==="enable"||input.action==="resume"){
   if(managementOnly||process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile())throw Error("LOCAL_WORKSPACE_REQUIRED");
   await localQueueSummary(db);
   const sequence=checked(await db.from("outreach_sequences").select("settings").eq("name","Permissioned website review").maybeSingle()).data;
   if(sequence?.settings?.evidencePackVersion!==EVIDENCE_PACK_VERSION||sequence?.settings?.outreachPolicy!==PREVIEW_LED_POLICY)throw Error("APPLY_EVIDENCE_PACK_FIRST");
   if(input.action==="enable"&&prior&&prior.state!=="stopped")throw Error("PAUSE_OR_RESUME_EXISTING_CAMPAIGN");
   if(input.action==="resume"&&prior?.state!=="paused")throw Error("CAMPAIGN_NOT_PAUSED");
   const mailbox=await verifyReplyMailbox(db,sender,input.mailbox||"",input.probeId||"");
   if(input.action==="resume"&&mailbox!==prior?.mailbox)throw Error("REPLY_MAILBOX_CHANGED");
   next=localCampaignSchema.parse({id:input.action==="resume"?prior!.id:randomUUID(),state:"active",actorId,activatedAt:input.action==="resume"?prior!.activatedAt:now,mailbox,probeId:input.probeId,dailyLimit:input.dailyLimit??20});
  }else{
   if(!prior)throw Error("CAMPAIGN_NOT_CONFIGURED");
   next={...prior,state:input.action==="stop"?"stopped":"paused"};
  }
  const row={id:LOCAL_CAMPAIGN_KEY,content:next,updated_at:now};
  const write=existing?await db.from("settings").update(row).eq("id",LOCAL_CAMPAIGN_KEY).eq("updated_at",existing.updated_at).select("id").maybeSingle():await db.from("settings").insert(row).select("id").maybeSingle();
  if(write.error||!write.data)throw Error("CAMPAIGN_CONFIGURATION_CHANGED");
  // A running provider request cannot be recalled. Every not-yet-started
  // automatic message checks current state and matching policy ID again.
  if(input.action==="stop")checked(await db.from("sales_messages").update({status:"cancelled",error:"Local campaign stopped by owner",updated_at:now}).contains("provider_payload",{localAutoFollowUp:true,localAutoPolicyId:next.id}).in("status",["queued","draft","approved"]));
  return {state:next.state,noEmailSentByConfiguration:true};
 }
 async function gate(message:Row,policy:LocalCampaignPolicy){
  const m=message.provider_payload||{},now=new Date();
  if(managementOnly||process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile())return defer("Local execution required");
  const fresh=await readLocalCampaignPolicy(db);
  if(!fresh||fresh.state!=="active"||fresh.id!==policy.id||!await activeOwner(db,fresh.actorId))return defer("Campaign or owner unavailable");
  if(m.localAutoVersion!==LOCAL_AUTO_VERSION||m.localAutoPolicyId!==fresh.id||m.outreachPolicy!==PREVIEW_LED_POLICY||![1,2].includes(m.directStage)||m.approvedCopyHash!==autoCopyHash(message.subject,message.body_text))return stop("Automatic approval or pinned copy invalid");
  const root=checked(await db.from("sales_messages").select("*").eq("id",m.followUpForMessageId).maybeSingle()).data;
  const contact=checked(await db.from("prospects").select("*").eq("id",message.prospect_id).maybeSingle()).data;
  const recipient=normalizeSalesEmail(message.recipient);
  if(!root||!contact||!recipient||root.prospect_id!==message.prospect_id||normalizeSalesEmail(root.recipient)!==recipient||normalizeSalesEmail(contact.contact_email)!==recipient||root.provider_name!=="resend"||!root.provider_message_id||!root.provider_accepted_at||root.provider_payload?.evidencePackVersion!==EVIDENCE_PACK_VERSION||!Number.isFinite(Date.parse(root.sent_at))||Date.parse(root.sent_at)<Date.parse(fresh.activatedAt)||contact.deleted_at||contact.archived_at||contact.outreach_exhausted_at||["won","lost","closed","converted","paid","replied","unsubscribed","call_booked","meeting","appointment_booked"].some(v=>[contact.status,contact.outreach_status].includes(v))||salesEmailPermissionBlockReason(contact,now)||await isSalesSuppressed(db,recipient))return stop("Contact or first-message approval no longer eligible");
  if(!campaignSendingWindow(contact.contact_jurisdiction,now))return {decision:"defer" as const,reason:"Outside supported recipient-local business hours"};
  const inbound=checked(await db.from("sales_messages").select("id").eq("direction","inbound").ilike("recipient",exactEmailPattern(recipient)).limit(1));
  if(inbound.data?.length)return stop("Inbound email received");
  if(await sender.replyMailbox()!==fresh.mailbox||normalizeSalesEmail(root.reply_to_address)!==fresh.mailbox)return defer("Reply mailbox mismatch");
  const receipt=await sender.readReceipt(root.provider_message_id);
  const thread=String(receipt.message_id||"");
  if(!/^<[^<>\s]+@[^<>\s]+>$/.test(thread)||!addressList(receipt.to).includes(recipient)||!addressList(receipt.reply_to).includes(fresh.mailbox))return defer("Original email thread unavailable");
  if(!["delivered","opened","clicked"].includes(String(receipt.last_event)))return stop("First email not confirmed delivered or no longer eligible");
  if(m.directStage===2){
   const previous=checked(await db.from("sales_messages").select("provider_message_id,status,provider_payload").contains("provider_payload",{localAutoFollowUp:true,localAutoPolicyId:fresh.id,directCampaignId:m.directCampaignId,directStage:1}).eq("prospect_id",message.prospect_id).limit(2)).data;
   if(previous?.length!==1||!previous[0].provider_message_id||!["sent","delivered","opened","clicked"].includes(previous[0].status))return stop("First follow-up not confirmed");
   const previousReceipt=await sender.readReceipt(previous[0].provider_message_id);
   if(!["delivered","opened","clicked"].includes(String(previousReceipt.last_event)))return stop("First follow-up delivery not confirmed");
  }
  // Persist the actual provider RFC identifier for the existing inbound correlator.
  if(root.provider_payload?.rfcMessageId!==thread.slice(1,-1)){
   const saved=checked(await db.from("sales_messages").update({provider_payload:{...root.provider_payload,rfcMessageId:thread.slice(1,-1)}}).eq("id",root.id).eq("provider_message_id",root.provider_message_id).eq("updated_at",root.updated_at).select("id").maybeSingle());
   if(!saved.data)return defer("Original receipt changed during verification");
  }
  if(await mailboxReply(db,fresh.mailbox,recipient,Date.parse(root.sent_at),thread))return stop("Reply found in monitored mailbox");
  lastSync=new Date().toISOString();
  // Recheck after polling; no stale cached permission, suppression or pause state.
  const current=await readLocalCampaignPolicy(db);
  if(current?.state!=="active"||current.id!==fresh.id)return defer("Campaign paused");
  const latest=checked(await db.from("prospects").select("*").eq("id",message.prospect_id).maybeSingle()).data;
  const anyReply=checked(await db.from("sales_messages").select("id").eq("direction","inbound").ilike("recipient",exactEmailPattern(recipient)).limit(1));
  if(!latest||latest.deleted_at||latest.archived_at||latest.outreach_exhausted_at||normalizeSalesEmail(latest.contact_email)!==recipient||salesEmailPermissionBlockReason(latest,new Date())||await isSalesSuppressed(db,recipient)||anyReply.data?.length||["replied","won","lost","closed","converted","paid","unsubscribed","call_booked"].some(v=>[latest.status,latest.outreach_status].includes(v)))return stop("Recipient changed during reply verification");
  if(!await reserveDailyAttempt(db,current.dailyLimit))return defer("Automatic follow-up daily ceiling reached");
  return {decision:"send" as const,reason:"Verified permission, delivery and current reply feed",threadId:thread};
 }
 // Owner-authorized bootstrap runs only on the local worker. An existing
 // paused/stopped policy is never re-enabled by startup.
 async function bootstrap(){
  const intent=checked(await db.from("settings").select("content").eq("id",BOOTSTRAP_KEY).maybeSingle()).data;
  if(intent?.content?.enabled!==true){lastResult="Automatic setup not requested";return null;}
  const owners=checked(await db.from("profiles").select("id").eq("role","super_admin").eq("status","active").limit(2)).data||[];
  if(owners.length!==1){lastResult="Automatic setup requires one active owner";return null;}
  const actorId=String(owners[0].id);
  const sequence=checked(await db.from("outreach_sequences").select("settings").eq("name","Permissioned website review").maybeSingle()).data;
  if(sequence?.settings?.evidencePackVersion!==EVIDENCE_PACK_VERSION||sequence?.settings?.outreachPolicy!==PREVIEW_LED_POLICY){lastResult="Evidence pack not ready";return null;}
  await sender.check();
  const mailbox=await sender.replyMailbox();
  if(!mailbox){lastResult="Sales reply mailbox is not configured";return null;}
  const inbox=await receivingRead(db,"/emails/receiving?limit=100");
  if(!Array.isArray(inbox.data)||typeof inbox.has_more!=="boolean")throw Error("REPLY_SYNC_INVALID");
  const attempted=checked(await db.from("settings").select("content").eq("id",PROBE_KEY).maybeSingle()).data;
  const subject=attempted?.content?.subject||"Bennie Outreach reply sync test";
  if(attempted&&attempted.content?.mailbox!==mailbox){lastResult="Reply mailbox changed — verify routing before enabling";return null;}
  const now=new Date();
  const probe=inbox.data.find((entry:any)=>uuid.safeParse(entry?.id).success&&entry.subject===subject&&addressList(entry.to).includes(mailbox)&&Date.parse(entry.created_at)<=now.getTime()&&now.getTime()-Date.parse(entry.created_at)<=86400000);
  if(probe){
   await verifyReplyMailbox(db,sender,mailbox,probe.id,now,subject);
   const next=localCampaignSchema.parse({id:randomUUID(),state:"active",actorId,activatedAt:now.toISOString(),mailbox,probeId:probe.id,dailyLimit:20});
   const saved=await db.from("settings").insert({id:LOCAL_CAMPAIGN_KEY,content:next,updated_at:now.toISOString()});
   if(saved.error){if(saved.error.code==="23505")return await readLocalCampaignPolicy(db);throw Error("CAMPAIGN_CONFIGURATION_CHANGED");}
   lastResult="Local automatic follow-ups ready";return next;
  }
  if(attempted){lastResult="Awaiting internal reply-routing verification; no prospect follow-ups sent";return null;}
  const nonce=randomUUID(),probeSubject="Bennie Outreach reply sync test "+nonce;
  // Claim once across computers before requesting a provider send. Never retry
  // an ambiguous probe; it is sent only to the configured internal Reply-To.
  const claim=await db.from("settings").insert({id:PROBE_KEY,content:{subject:probeSubject,mailbox,attemptedAt:now.toISOString()},updated_at:now.toISOString()});
  if(claim.error){if(claim.error.code==="23505")return null;throw Error("CAMPAIGN_CONFIGURATION_CHANGED");}
  await sender.sendMailboxProbe(probeSubject,"bennie-local-reply-probe:"+nonce);
  lastResult="Internal mailbox probe submitted; awaiting receipt";return null;
 }
 async function tick(){
  if(managementOnly||process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile()||running||stopped)return;
  running=true;lastCheck=new Date().toISOString();
  try{
   const existing=await readLocalCampaignPolicy(db);
   const policy=existing||await bootstrap();
   if(!policy)return;
   if(policy.state!=="active"){lastResult="Paused";return;}
   if(!await activeOwner(db,policy.actorId)){lastResult="Owner unavailable";return;}
   const {data,error}=await db.from("sales_messages").select("id,prospect_id,scheduled_at").contains("provider_payload",{localAutoFollowUp:true,localAutoPolicyId:policy.id}).eq("direction","outbound").eq("status","queued").lte("scheduled_at",new Date().toISOString()).order("scheduled_at").limit(25);
   if(error)throw Error("AUTO_QUEUE_UNAVAILABLE");
   const ids=(data||[]).map(x=>x.id);
   if(!ids.length){lastResult="No due automatic follow-ups";return;}
   // Avoid an out-of-hours prospect blocking other due prospects.
   const countries=checked(await db.from("prospects").select("id,contact_jurisdiction").in("id",[...new Set((data||[]).map(x=>x.prospect_id))])).data||[];
   const eligibleIds=(data||[]).filter(x=>campaignSendingWindow(countries.find(p=>p.id===x.prospect_id)?.contact_jurisdiction,new Date())).slice(0,3).map(x=>x.id);
   if(!eligibleIds.length){lastResult="Waiting for supported recipient-local sending windows";return;}
   const result=await runSalesDelivery({db,scope:"prospects",messageIds:eligibleIds,limit:3,stopOnSharedProviderFailure:true,automaticFollowUpGuard:message=>gate(message,policy),send:sender.send});
   lastResult=JSON.stringify(result);
   if(result.failed||result.deliveryBlocked){
    const current=checked(await db.from("settings").select("content,updated_at").eq("id",LOCAL_CAMPAIGN_KEY).maybeSingle()).data;
    if(current?.content?.id===policy.id&&current.content.state==="active"){
     checked(await db.from("settings").update({content:{...current.content,state:"paused"},updated_at:new Date().toISOString()}).eq("id",LOCAL_CAMPAIGN_KEY).eq("updated_at",current.updated_at));
     lastResult="Paused after provider or safety failure; reconcile before resuming.";
    }
   }
  }catch(error){const code=error instanceof Error&&/^[A-Z0-9_]{1,100}$/.test(error.message)?error.message:"LOCAL_AUTOMATION_REVIEW_REQUIRED";lastResult="Local automation blocked: "+code+" — no unverified follow-up sent";}
  finally{running=false;try{await db.from("settings").upsert({id:HEARTBEAT_KEY,content:{lastCheck,lastSync,lastResult:String(lastResult).slice(0,500)},updated_at:new Date().toISOString()},{onConflict:"id"});}catch{/* A missing heartbeat is reported as unavailable, never proof of connection. */}}
 }
 function start(){if(managementOnly||process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI||!isProductionConfigProfile()||timer||stopped)return;const loop=async()=>{await tick();if(!stopped)timer=setTimeout(loop,60000);};timer=setTimeout(loop,15000);}
 function close(){stopped=true;if(timer)clearTimeout(timer);}
 async function status(){
  const policy=await readLocalCampaignPolicy(db);
  const executionMode=await salesExecutionMode(db);
  let queueReady=false;try{await localQueueSummary(db);queueReady=true;}catch{/* Rollout or database access not ready. */}
  const heartbeat=checked(await db.from("settings").select("content,updated_at").eq("id",HEARTBEAT_KEY).maybeSingle()).data;
  const stamp=Date.parse(heartbeat?.updated_at||"");
  const workerSeenRecently=Number.isFinite(stamp)&&Date.now()-stamp>=0&&Date.now()-stamp<180000;
  const {data,error}=await db.from("sales_messages").select("id,prospect_id,subject,status,scheduled_at,error").contains("provider_payload",{localAutoFollowUp:true}).in("status",["queued","draft","sending","failed"]).order("scheduled_at").limit(50);
  if(error)throw Error("AUTO_QUEUE_UNAVAILABLE");
  return {executionMode,queueReady,workerSeenRecently,workerLastSeen:heartbeat?.updated_at||null,managementOnly,policy:policy?{id:policy.id,state:policy.state,mailbox:policy.mailbox,dailyLimit:policy.dailyLimit,activatedAt:policy.activatedAt}:null,running:managementOnly?false:running,lastCheck:managementOnly?heartbeat?.content?.lastCheck||null:lastCheck,lastSync:managementOnly?heartbeat?.content?.lastSync||null:lastSync,lastResult:managementOnly?heartbeat?.content?.lastResult||"No local heartbeat recorded":lastResult,upcoming:data||[]};
 }
 return {configure,start,close,status};
}
