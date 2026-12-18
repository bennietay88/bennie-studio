import {randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,renameSync} from "node:fs";
import {join} from "node:path";
import {homedir} from "node:os";
import {cpus,freemem,totalmem} from "node:os";
import type {SupabaseClient} from "@supabase/supabase-js";
import {claimAsyncJob,completeAsyncJob,failAsyncJob,type AsyncJobRecord} from "./jobQueue.js";
import {createWebsiteAuditService} from "./websiteAuditService.js";
import {generateProspectDesign} from "./prospectAssetJobs.js";
import {queueProspectAssets} from "./prospectAssetJobs.js";
import {auditReportPath} from "./auditShareLinks.js";

export function isInternalLocalJob(job:Pick<AsyncJobRecord,"job_type"|"payload"|"business_id"|"execution_policy">){
 return job.execution_policy==="local_only"&&job.job_type==="website_audit"&&!job.business_id&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(job.payload?.prospectId||""))&&
 !job.payload?.leadId&&!job.payload?.leadEmail;
}
export function createLocalOperationsWorker(db:SupabaseClient,appUrl:string){
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("LOCAL_OPERATIONS_TRUSTED_RUNTIME_REQUIRED");
 const audit=createWebsiteAuditService(db);
 const owner="local-ops-v2-"+randomUUID();
 let enabled=false,active=0,completed=0,failed=0,localCpuMs=0,lastError="",lastRun:string|null=null,concurrency=2,pollSeconds=60,closed=false;
 const configDir=join(homedir(),".config","bennie-studio");
 const configPath=join(configDir,"operations.json");
 function loadPreference(){try{const p=JSON.parse(readFileSync(configPath,"utf8"));enabled=p.enabled===true;concurrency=p.concurrency===1?1:2;pollSeconds=Math.max(30,Math.min(300,Number(p.pollSeconds)||60));}catch{/* Default paused. */}}
 function persistPreference(){mkdirSync(configDir,{recursive:true,mode:0o700});const temp=configPath+"."+randomUUID();writeFileSync(temp,JSON.stringify({enabled,concurrency,pollSeconds}),{mode:0o600});renameSync(temp,configPath);}
 let timer:ReturnType<typeof setTimeout>|undefined;
 let urgentTimer:ReturnType<typeof setTimeout>|undefined,urgentRunning=false;
 const sleep=()=>{if(!closed)timer=setTimeout(()=>void cycle(),pollSeconds*1000);};
 async function processOne(){
  const job=await claimAsyncJob(db,undefined,owner+"-"+randomUUID(),"local_only");
  if(!job)return false;
  active++;

  const heartbeat=setInterval(()=>{void db.from("async_jobs").update({locked_at:new Date().toISOString()}).eq("id",job.id).eq("status","processing").eq("locked_by",job.locked_by!).then(()=>{});},30000);
  try{
   if(!isInternalLocalJob(job))throw Error("LOCAL_JOB_SCOPE_INVALID");
   const p=job.payload;
   const {data:prospect,error}=await db.from("prospects").select("id,domain,deleted_at,archived_at,converted_business_id").eq("id",p.prospectId).maybeSingle();
   if(error)throw error;
   if(!prospect||prospect.deleted_at||prospect.archived_at||prospect.converted_business_id)throw Error("PROSPECT_NOT_ACTIVE");
   const target=new URL(String(p.url));
   const current=new URL(/^https?:\/\//i.test(String(prospect.domain))?String(prospect.domain):"https://"+String(prospect.domain));
   if(target.hostname.toLowerCase().replace(/^www\./,"")!==current.hostname.toLowerCase().replace(/^www\./,""))throw Error("PROSPECT_WEBSITE_CHANGED");
   await audit.assertPublicAuditUrl(target.href);
   let result:Record<string,any>;
   if(p.outreachAssetKind==="design"){
    result=await generateProspectDesign(db,job,appUrl,audit.buildPreviewProfileFromWebsite);
   }else{
    if(!p.reportAccessKey&&!p.shareCode)throw Error("SECURE_REPORT_LINK_MISSING");
    const report=await audit.runWebsiteAudit({url:target.href,businessName:p.businessName||null,industry:p.industry||null,leadId:null,leadEmail:null,requestId:job.id});
    const completedAt=new Date().toISOString(),reportUrl=appUrl+auditReportPath(job);
    
    let sourceProfile;try{sourceProfile=await audit.captureProspectProfile({websiteUrl:target.href,businessName:p.businessName});}catch{/* Optional source cache. */}
    result={success:true,report,deliveryStatus:"skipped",completedAt,sourceProfile,aiCreditsUsed:0};
    const {data:published,error:publishError}=await db.rpc("complete_local_prospect_audit",{p_job_id:job.id,p_worker:job.locked_by,p_attempt:job.attempts,p_domain:prospect.domain,p_result:result,p_report_url:reportUrl});
    if(publishError||published!==true)throw Error("LOCAL_AUDIT_COMMIT_UNCONFIRMED");
    completed++;return true;
   }
   await completeAsyncJob(db,job.id,result,job.locked_by);completed++;
  }catch(e){
   failed++;lastError=e instanceof Error&&/^[A-Z0-9_]+$/.test(e.message)?e.message:"LOCAL_JOB_FAILED";
   await failAsyncJob(db,job,lastError,["LOCAL_JOB_SCOPE_INVALID","PROSPECT_NOT_ACTIVE","PROSPECT_WEBSITE_CHANGED","SECURE_REPORT_LINK_MISSING"].includes(lastError)?422:undefined);
  }finally{clearInterval(heartbeat);active--;lastRun=new Date().toISOString();}
  return true;
 }
 async function customerPrecompute(){
  if(closed||urgentRunning)return;
  urgentRunning=true;
  try{
   if(!enabled||active>=concurrency||freemem()/totalmem()<0.18)return;
   const {error:heartbeatError}=await db.rpc("local_customer_precompute_heartbeat",{p_worker:owner});
   if(heartbeatError)return;
   const {data,error}=await db.rpc("reserve_local_customer_precompute",{p_worker:owner});
   if(error||!Array.isArray(data)||!data.length)return;
   const candidate=data[0];
   active++;
   const started=Date.now();
   try{
    const report=await audit.runWebsiteAudit({url:candidate.website_url,businessName:candidate.business_name,industry:candidate.industry,leadId:null,leadEmail:null,requestId:candidate.job_id});
    if(Date.now()-started<30000)await db.rpc("store_local_customer_precompute",{p_job_id:candidate.job_id,p_worker:owner,p_report:report});
   }finally{active--;}
  }catch{/* Hosted job always remains queued and available. */}
  finally{urgentRunning=false;if(!closed)urgentTimer=setTimeout(()=>void customerPrecompute(),5000);}
 }
 let cycling=false,lastPreparation=0;
 async function cycle(){
  if(cycling||closed)return;
  cycling=true;
  const cycleCpu=process.cpuUsage();
  try{
   if(!enabled||freemem()/totalmem()<0.12)return;
   if(Date.now()-lastPreparation>300000){const {error}=await db.rpc("recover_expired_local_audits");if(error)throw Error("LOCAL_RECOVERY_MIGRATION_REQUIRED");await queueProspectAssets(db,appUrl,new Date(),10);lastPreparation=Date.now();}
   // Only v2 fenced audit attempts are eligible for automatic lease recovery. Design and old attempts require review.
   const outcomes=await Promise.allSettled(Array.from({length:Math.max(0,concurrency-active-(urgentRunning?1:0))},()=>processOne()));
   if(outcomes.some(r=>r.status==="rejected"))lastError="LOCAL_JOB_STATE_UNAVAILABLE";
  }catch{lastError="LOCAL_QUEUE_UNAVAILABLE";}finally{const cpu=process.cpuUsage(cycleCpu);localCpuMs+=Math.round((cpu.user+cpu.system)/1000);cycling=false;sleep();}
 }
 return {
  start(){closed=false;loadPreference();void (async()=>{try{const {error}=await db.rpc("configure_local_internal_jobs",{p_enabled:enabled});if(error)throw Error("LOCAL_ROUTING_MIGRATION_REQUIRED");}catch(error){lastError=error instanceof Error&&error.message==="LOCAL_ROUTING_MIGRATION_REQUIRED"?"LOCAL_ROUTING_MIGRATION_REQUIRED":"LOCAL_ROUTING_UNAVAILABLE";enabled=false;persistPreference();}sleep();})();urgentTimer=setTimeout(()=>void customerPrecompute(),1000);},close(){closed=true;enabled=false;if(timer)clearTimeout(timer);if(urgentTimer)clearTimeout(urgentTimer);},
  async configure(input:{action:"enable"|"pause"|"resume"|"return_online";concurrency?:number;pollSeconds?:number}){
   if(input.concurrency!==undefined)concurrency=Math.max(1,Math.min(2,input.concurrency));
   if(input.pollSeconds!==undefined)pollSeconds=Math.max(30,Math.min(300,input.pollSeconds));
   if(input.action==="return_online"&&(cycling||active))throw Error("WAIT_FOR_ACTIVE_JOBS");
   const nextEnabled=input.action==="enable"||input.action==="resume";
   const {error}=await db.rpc("configure_local_internal_jobs",{p_enabled:nextEnabled});if(error)throw Error("LOCAL_ROUTING_MIGRATION_REQUIRED");
   enabled=nextEnabled;
   persistPreference();
   return this.status();
  },
  async status(){
   const counts:Record<string,number|null>={};
   await Promise.all(["queued","processing","completed","failed"].map(async status=>{
    const {count,error}=await db.from("async_jobs").select("id",{count:"exact",head:true}).eq("execution_policy","local_only").eq("status",status);
    counts[status]=error?null:count??0;
   }));
   const {data,error}=await db.from("async_jobs").select("id,status,attempts,max_attempts,created_at,locked_at,last_error,payload->prospectId,payload->outreachAssetKind").eq("execution_policy","local_only").in("status",["queued","processing","failed"]).order("created_at",{ascending:false}).limit(50);
   return {enabled,active,completed,failed,localCpuMs,lastError,lastRun,concurrency,pollSeconds,cores:cpus().length,freeMemoryPercent:Math.round(freemem()/totalmem()*100),counts,recent:error?[]:data||[],queueAvailable:!error};
  }
 };
}
