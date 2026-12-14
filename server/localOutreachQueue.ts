import {readLocalCampaignPolicy} from "./localCampaignPolicy.js";
import {createHash} from "node:crypto";
import {z} from "zod";
import type {SupabaseClient} from "@supabase/supabase-js";
import {canManageSalesOperations,normalizeSalesEmail,isSalesSuppressed,sendDirectProspectOutreach} from "./salesOperations.js";
import {manualRecipientEvidenceSchema} from "../src/lib/manualRecipientEvidence.js";
import {isProductionConfigProfile} from "./appConfigProfile.js";
type Db=SupabaseClient;
export const LOCAL_OUTREACH_TABLE="studio_local_outreach";
export const MODE_KEY="studio_sales_execution";
export const localOutreachInput=z.object({
 channel:z.literal("email"),subject:z.string().trim().max(160).optional(),bodyText:z.string().trim().min(1).max(10000),
 observation:z.string().trim().max(1000).optional(),templateId:z.string().trim().max(80).regex(/^[a-z][a-z0-9_-]*$/i).optional(),
 experimentId:z.string().uuid().nullable().optional(),reviewUrl:z.string().url().max(2000).nullable().optional(),
 replyToMessageId:z.string().uuid().nullable().optional(),recipientPermissionConfirmed:z.boolean().optional(),recipientEvidence:manualRecipientEvidenceSchema.optional(),
 requestId:z.string().uuid(),prospectId:z.string().uuid(),actorId:z.string().uuid()
});
export type LocalOutreachInput=z.infer<typeof localOutreachInput>;
export async function salesExecutionMode(db:Db,env:NodeJS.ProcessEnv=process.env):Promise<"cloud"|"local">{
 if(!isProductionConfigProfile(env))return "cloud";
 const {data,error}=await db.from("settings").select("content").eq("id",MODE_KEY).maybeSingle();
 if(error)throw Error("SALES_EXECUTION_MODE_UNAVAILABLE");
 if(!data)return "cloud";
 if(data.content?.mode!=="cloud"&&data.content?.mode!=="local")throw Error("SALES_EXECUTION_MODE_UNAVAILABLE");
 return data.content.mode;
}
export async function enqueueLocalOutreach(db:Db,raw:unknown){
 const input=localOutreachInput.parse(raw);
 const {data:profile,error:profileError}=await db.from("profiles").select("role,status,staff_permissions").eq("id",input.actorId).maybeSingle();
 if(profileError||!canManageSalesOperations(profile))throw Error("SALES_ACCESS_REQUIRED");
 if(input.recipientEvidence&&profile?.role!=="super_admin")throw Error("OUTREACH_EXTERNAL_EVIDENCE_FORBIDDEN");
 const {data:p,error:prospectError}=await db.from("prospects").select("id,contact_email,deleted_at,archived_at,marketing_consent,consent_timestamp").eq("id",input.prospectId).maybeSingle();
 if(prospectError||!p||p.deleted_at||p.archived_at)throw Error("CONTACT_CLOSED");
 const email=normalizeSalesEmail(p.contact_email);
 if(!email)throw Error("CONTACT_CHANNEL_MISSING");
 if((p.marketing_consent===false&&p.consent_timestamp)||await isSalesSuppressed(db,email))throw Error("CONTACT_SUPPRESSED");
 const hash=createHash("sha256").update(JSON.stringify(input)).digest("hex");
 const {data:existing,error:readError}=await db.from(LOCAL_OUTREACH_TABLE).select("request_id,request_hash,status").eq("request_id",input.requestId).maybeSingle();
 if(readError)throw Error("LOCAL_QUEUE_UNAVAILABLE");
 if(existing){
  if(existing.request_hash!==hash)throw Error("OUTREACH_REQUEST_CONFLICT");
  if(["queued","processing"].includes(existing.status))return {queuedLocal:true,requestId:input.requestId};
  throw Error("LOCAL_OUTREACH_ALREADY_FINISHED");
 }
 const {error}=await db.from(LOCAL_OUTREACH_TABLE).insert({request_id:input.requestId,prospect_id:input.prospectId,actor_id:input.actorId,recipient:email,request_hash:hash,payload:input});
 if(error)throw Error(error.code==="23505"?"LOCAL_OUTREACH_ALREADY_PENDING":"LOCAL_QUEUE_UNAVAILABLE");
 return {queuedLocal:true,requestId:input.requestId};
}
export async function localQueueSummary(db:Db){
 const counts=await Promise.all(["queued","processing","submitted","failed","cancelled"].map(async status=>{
  const r=await db.from(LOCAL_OUTREACH_TABLE).select("request_id",{head:true,count:"exact"}).eq("status",status);
  if(r.error)throw Error("LOCAL_QUEUE_UNAVAILABLE");
  return [status,r.count??0] as const;
 }));
 const {data,error}=await db.from(LOCAL_OUTREACH_TABLE).select("request_id,prospect_id,status,created_at,started_at,finished_at,message_id,error_code").order("created_at",{ascending:false}).limit(20);
 if(error)throw Error("LOCAL_QUEUE_UNAVAILABLE");
 return {counts:Object.fromEntries(counts),recent:data??[]};
}
type Deliver=Parameters<typeof sendDirectProspectOutreach>[1]["deliver"];
export async function processLocalOutreach(db:Db,deliver:Deliver,limit=5,env:NodeJS.ProcessEnv=process.env){
 if(!isProductionConfigProfile(env)||await salesExecutionMode(db,env)!=="local")throw Error("LOCAL_EXECUTION_NOT_ENABLED");
 const {data:jobs,error}=await db.from(LOCAL_OUTREACH_TABLE).select("request_id").eq("status","queued").order("created_at").limit(Math.min(10,Math.max(1,limit)));
 if(error)throw Error("LOCAL_QUEUE_UNAVAILABLE");
 const result={submitted:0,failed:0,skipped:0,stopped:false};
 for(const candidate of jobs??[]){
  if(await salesExecutionMode(db,env)!=="local"){result.stopped=true;break;}
  const now=new Date().toISOString();
  const {data:job,error:claimError}=await db.from(LOCAL_OUTREACH_TABLE).update({status:"processing",started_at:now}).eq("request_id",candidate.request_id).eq("status","queued").select("*").maybeSingle();
  if(claimError)throw Error("LOCAL_QUEUE_UNAVAILABLE");
  if(!job){result.skipped++;continue;}
  // A claimed job is never automatically retried, even if the worker crashes.
  // Keep any processing record for explicit receipt reconciliation.
  let final:Record<string,unknown>;
  try{
   const input=localOutreachInput.parse(job.payload);
   if(input.actorId!==job.actor_id||input.prospectId!==job.prospect_id||input.requestId!==job.request_id||createHash("sha256").update(JSON.stringify(input)).digest("hex")!==job.request_hash)throw Error("OUTREACH_REQUEST_CONFLICT");
   if(Date.now()-Date.parse(job.created_at)>24*3600000)throw Error("LOCAL_OUTREACH_EXPIRED");
   const {data:profile,error:profileError}=await db.from("profiles").select("role,status,staff_permissions").eq("id",job.actor_id).maybeSingle();
   if(profileError||!canManageSalesOperations(profile))throw Error("SALES_ACCESS_REQUIRED");
   if(input.recipientEvidence&&profile?.role!=="super_admin")throw Error("OUTREACH_EXTERNAL_EVIDENCE_FORBIDDEN");
   const policy=await readLocalCampaignPolicy(db);
   const localAutoPolicyId=policy?.state==="active"&&Date.parse(job.created_at)>=Date.parse(policy.activatedAt)?policy.id:undefined;
   const outcome=await sendDirectProspectOutreach(db,{...input,localAutoPolicyId,expectedRecipient:job.recipient,deliver:async message=>{
    if(await salesExecutionMode(db,env)!=="local")throw Error("LOCAL_EXECUTION_NOT_ENABLED");
    const {data:current,error:contactError}=await db.from("prospects").select("contact_email,deleted_at,archived_at,marketing_consent,consent_timestamp,outreach_status,status").eq("id",job.prospect_id).maybeSingle();
    if(contactError||!current||current.deleted_at||current.archived_at||normalizeSalesEmail(current.contact_email)!==job.recipient||normalizeSalesEmail(message.recipient)!==job.recipient)throw Error("LOCAL_RECIPIENT_CHANGED");
    if((current.marketing_consent===false&&current.consent_timestamp)||[current.status,current.outreach_status].some(x=>["won","lost","closed","converted","paid","unsubscribed"].includes(String(x||"").toLowerCase()))||await isSalesSuppressed(db,job.recipient))throw Error("CONTACT_SUPPRESSED");
    return deliver(message);
   }},now);
   final={status:"submitted",message_id:outcome.message.id,error_code:null};result.submitted++;
  }catch(e){
   const code=e instanceof Error&&/^[A-Z0-9_]{1,100}$/.test(e.message)?e.message:"LOCAL_OUTREACH_REVIEW_REQUIRED";
   final={status:"failed",error_code:code};result.failed++;
   if(["EMAIL_RATE_LIMITED","EMAIL_QUOTA_TRACKER_UNAVAILABLE","RESEND_CONFIG_ERROR","RESEND_AUTH_REJECTED","RESEND_SENDER_REJECTED","SALES_ACCESS_REQUIRED","LOCAL_EXECUTION_NOT_ENABLED","SALES_EXECUTION_MODE_UNAVAILABLE","LOCAL_OUTREACH_REVIEW_REQUIRED","EMAIL_DELIVERY_FAILED","OUTREACH_SEND_UNCERTAIN","OUTREACH_SEND_IN_PROGRESS","MISSING_DELIVERY_RECEIPT"].includes(code))result.stopped=true;
  }
  const {error:finishError}=await db.from(LOCAL_OUTREACH_TABLE).update({...final,payload:{},finished_at:new Date().toISOString()}).eq("request_id",job.request_id).eq("status","processing");
  if(finishError)throw Error("LOCAL_RECEIPT_RECONCILIATION_REQUIRED");
  if(result.stopped)break;
 }
 return result;
}
