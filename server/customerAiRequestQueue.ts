import type { Express } from "express";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getJobWorkerSecret, getWorkerBaseUrl } from "./jobQueue.js";
import { structuredLog } from "./observability.js";

type Db = any;
type Generate = (req:any,res:any)=>Promise<any>;
const enabled = () => process.env.CUSTOMER_AI_ASYNC_ENABLED === "true";
const schema = z.object({
 project_id:z.string().uuid().nullable().optional(),
 website_id:z.string().uuid().nullable().optional(),
 request_id:z.string().uuid(),feature_key:z.string().trim().min(1).max(80),input:z.any(),
});
const UUID=z.string().uuid();
export function aiRequestFingerprint(input:unknown):string {
 // Deterministic JSON canonicalization; object key ordering must not affect identity.
 const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==="object"
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 return createHash("sha256").update(JSON.stringify(canonical(input))).digest("hex");
}
export function captureAiResponse() {
 const state:{status:number;body:any}={status:200,body:null};
 const res={status(n:number){state.status=n;return this;},json(body:any){state.body=body;return this;},setHeader(){return this;}};
 return {state,res};
}
const columns="id,user_id,request_id,project_id,feature_key,payload_hash,status,result,last_error,created_at,completed_at";
export function publicStatus(row:any) {
 if(row.status==="completed"&&row.completed_at&&Date.parse(row.completed_at)<=Date.now()-86_400_000) return {id:row.id,requestId:row.request_id,status:"expired",result:null,error:"AI_RESULT_EXPIRED",createdAt:row.created_at,completedAt:row.completed_at};
 return {id:row.id,requestId:row.request_id,status:row.status,result:row.status==="completed"?row.result:null,error:["failed","expired","refund_pending"].includes(row.status)?row.last_error:null,createdAt:row.created_at,completedAt:row.completed_at};
}
function dispatchConfigured(){return Boolean(process.env.QSTASH_TOKEN&&getJobWorkerSecret()&&getWorkerBaseUrl());}
export async function dispatchCustomerAiRequest(db:Db,id:string) {
 if(!enabled()||!dispatchConfigured())return false;
 const now=new Date().toISOString();
 // A poll or cron can rescue a lost dispatch without flooding QStash.
 const {data,error}=await db.from("customer_ai_requests").update({dispatch_after:new Date(Date.now()+30_000).toISOString()})
  .eq("id",id).eq("status","queued").lte("dispatch_after",now).gt("expires_at",now).select("id").maybeSingle();
 if(error)throw error;if(!data)return false;
 try{
  const callback=getWorkerBaseUrl()+"/api/ai/requests/process";
  const response=await fetch("https://qstash.upstash.io/v2/publish/"+callback,{
   method:"POST",headers:{authorization:"Bearer "+process.env.QSTASH_TOKEN,"content-type":"application/json","Upstash-Forward-Authorization":"Bearer "+getJobWorkerSecret()},
   body:JSON.stringify({id}),signal:AbortSignal.timeout(8000),
  });
  if(!response.ok)throw new Error("QSTASH_AI_DISPATCH_FAILED");
  return true;
 }catch{structuredLog("warn","customer_ai_dispatch_deferred");return false;}
}
export async function processCustomerAiRequest(db:Db,id:string,guard:any,generate:Generate) {
 if(!enabled())return {processed:false,status:"disabled"};
 const lease=randomUUID();
 const {data:job,error}=await db.rpc("claim_customer_ai_request",{p_id:id,p_lease:lease});
 if(error)throw error;if(!job)return {processed:false,status:"not_claimed"};
 const capture=captureAiResponse();
 try{
  const req={user:{id:job.user_id},requestId:job.request_id,body:job.payload,aiJobLease:{id:job.id,token:lease},aiInternal:false};
  let allowed=false;
  // Resolve current profile, feature flag and subscription again at execution.
  await guard(req,capture.res,()=>{allowed=true;});
  if(allowed&&!req.aiInternal)await generate(req,capture.res);
  const success=allowed&&!req.aiInternal&&capture.state.status<300&&capture.state.body?.success===true&&typeof capture.state.body?.output==="string"&&capture.state.body.output.trim().length>0;
  const {data,error}=await db.rpc("settle_customer_ai_request",{p_id:id,p_lease:lease,p_success:success,p_result:success?capture.state.body:null,p_error:allowed?"AI_GENERATION_FAILED":"AI_ACCESS_REVOKED"});
  if(error)throw error;
  return {processed:true,status:data?.status||"unknown"};
 }catch{
  // A crashed invocation will be recovered by the lease/refund sweep.
  // Do not re-run the provider or disclose its exception/prompt.
  const {data,error}=await db.rpc("settle_customer_ai_request",{p_id:id,p_lease:lease,p_success:false,p_result:null,p_error:"AI_WORKER_INTERRUPTED"});
  if(error)throw error;
  return {processed:true,status:data?.status||"unknown"};
 }
}
export async function recoverCustomerAiQueue(db:Db) {
 const {data,error}=await db.rpc("recover_customer_ai_requests",{p_limit:8});
 if(error){if(["PGRST202","42883"].includes(String(error.code)))return {available:false};throw error;}
 if(!enabled())return {available:true,...data,dispatched:0};
 const now=new Date().toISOString();
 const {data:queued,error:queueError}=await db.from("customer_ai_requests").select("id").eq("status","queued").lte("dispatch_after",now).gt("expires_at",now).order("created_at",{ascending:true}).limit(4);
 if(queueError)throw queueError;
 const sent=await Promise.allSettled((queued||[]).map((j:any)=>dispatchCustomerAiRequest(db,j.id)));
 return {available:true,...data,dispatched:sent.filter(s=>s.status==="fulfilled"&&s.value).length};
}
type Deps={app:Express;supabaseAdmin:Db;authenticate:any;aiAccessGuard:any;generate:Generate;rateLimit:any;getProfileForUser:(id:string)=>Promise<any>;assertBusinessAccess:(id:string,business:string)=>Promise<any>;handleAccessError:(res:any,error:unknown)=>any;};
export function registerCustomerAiQueueRoutes({app,supabaseAdmin:db,authenticate,aiAccessGuard,generate,rateLimit,getProfileForUser,assertBusinessAccess,handleAccessError}:Deps) {
 const limit=rateLimit({windowMs:60_000,max:30,keyPrefix:"customer-ai-queue",key:(req:any)=>req.user?.id||"anonymous"});
 const owned=async(req:any,res:any)=>{
  const profile=await getProfileForUser(req.user.id);
  if(profile?.status!=="active"){res.status(403).json({error:"ACCOUNT_DISABLED"});return null;}
  if(!UUID.safeParse(req.params.id).success){res.status(400).json({error:"Invalid request ID"});return null;}
  const {data,error}=await db.from("customer_ai_requests").select(columns).eq("id",req.params.id).eq("user_id",req.user.id).maybeSingle();
  if(error)throw error;if(!data){res.status(404).json({error:"AI request not found"});return null;}
  if(data.project_id){try{await assertBusinessAccess(req.user.id,data.project_id);}catch(e){handleAccessError(res,e);return null;}}
  return data;
 };
 app.get("/api/ai/queue-capability",authenticate,aiAccessGuard,limit,(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  return res.json({enabled:enabled()&&dispatchConfigured()&&!req.aiInternal});
 });
 app.post("/api/ai/generate-async",authenticate,aiAccessGuard,limit,async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!enabled()||!dispatchConfigured())return res.status(503).json({error:"AI_ASYNC_UNAVAILABLE"});
  if(req.aiInternal)return res.status(403).json({error:"Paid customer requests only"});
  const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid generation request"});
  const body=parsed.data;if(body.input===undefined||Buffer.byteLength(JSON.stringify(body),"utf8")>128_000)return res.status(400).json({error:"Invalid generation payload size"});
  try{
   if(body.project_id){try{await assertBusinessAccess(req.user.id,body.project_id);}catch(e){return handleAccessError(res,e);}}
   const hash=aiRequestFingerprint(body);
   const {data:admission,error}=await db.rpc("enqueue_customer_ai_request",{
    p_user_id:req.user.id,p_request_id:body.request_id,p_project_id:body.project_id||null,
    p_feature_key:body.feature_key,p_payload:body,p_payload_hash:hash,
   });
   if(error)throw error;
   if(admission?.error==="AI_ACCOUNT_CLOSING")return res.status(409).json({error:admission.error});
   if(admission?.error==="AI_QUEUE_CAPACITY")return res.status(429).json({error:"AI queue capacity reached. Finish existing requests before starting another."});
   if(admission?.error==="AI_REQUEST_IDENTITY_MISMATCH")return res.status(409).json({error:admission.error});
   if(admission?.success!==true)throw Error("AI_QUEUE_ADMISSION_FAILED");
   const {data:row,error:readError}=await db.from("customer_ai_requests").select(columns).eq("user_id",req.user.id).eq("request_id",body.request_id).single();
   if(readError)throw readError;
   if(row.payload_hash!==hash)return res.status(409).json({error:"AI_REQUEST_IDENTITY_MISMATCH"});
   if(row.status==="queued")await dispatchCustomerAiRequest(db,row.id);
   return res.status(202).json(publicStatus(row));
  }catch{ return res.status(503).json({error:"AI_QUEUE_UNAVAILABLE"}); }
 });
 app.get("/api/ai/requests",authenticate,limit,async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   const profile=await getProfileForUser(req.user.id);
   if(profile?.status!=="active")return res.status(403).json({error:"ACCOUNT_DISABLED"});
   // Do not retrieve prompt, result, debit or lease data for the history list.
   const {data,error}=await db.from("customer_ai_requests")
    .select("id,user_id,request_id,project_id,feature_key,status,last_error,created_at,completed_at")
    .eq("user_id",req.user.id).order("created_at",{ascending:false}).limit(12);
   if(error)throw error;
   const rows=[];
   for(const row of data||[]){
    if(row.project_id){try{await assertBusinessAccess(req.user.id,row.project_id);}catch{continue;}}
    rows.push({...publicStatus(row),result:null,featureKey:row.feature_key});
   }
   return res.json({requests:rows});
  }catch{return res.status(503).json({error:"AI_QUEUE_UNAVAILABLE"});}
 });
 app.get("/api/ai/requests/:id",authenticate,limit,async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   const row=await owned(req,res);if(!row)return;
   if(row.status==="queued")await dispatchCustomerAiRequest(db,row.id);
   return res.json(publicStatus(row));
  }catch{return res.status(503).json({error:"AI_QUEUE_UNAVAILABLE"});}
 });
 app.post("/api/ai/requests/:id/cancel",authenticate,limit,async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   const row=await owned(req,res);if(!row)return;
   const {data,error}=await db.from("customer_ai_requests").update({status:"cancelled",payload:null,completed_at:new Date().toISOString()})
    .eq("id",row.id).eq("user_id",req.user.id).eq("status","queued").select(columns).maybeSingle();
   if(error)throw error;if(!data)return res.status(409).json({error:"Only queued requests can be cancelled"});
   return res.json(publicStatus(data));
  }catch{return res.status(503).json({error:"AI_QUEUE_UNAVAILABLE"});}
 });
 app.post("/api/ai/requests/process",rateLimit({windowMs:60_000,max:60,keyPrefix:"ai-queue-worker"}),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  const expected=Buffer.from(getJobWorkerSecret());const provided=Buffer.from(String(req.headers.authorization||"").replace(/^Bearer\s+/i,""));
  if(!expected.length||provided.length!==expected.length||!timingSafeEqual(provided,expected))return res.status(401).json({error:"Unauthorized"});
  if(!UUID.safeParse(req.body?.id).success)return res.status(400).json({error:"Invalid request ID"});
  try{return res.json(await processCustomerAiRequest(db,req.body.id,aiAccessGuard,generate));}
  catch{return res.status(503).json({error:"AI_WORKER_UNAVAILABLE"});}
 });
}
