import {randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,renameSync} from "node:fs";
import {join} from "node:path";
import {homedir} from "node:os";
import {cpus,freemem,totalmem} from "node:os";
import type {SupabaseClient} from "@supabase/supabase-js";
import {claimAsyncJob,completeAsyncJob,failAsyncJob,type AsyncJobRecord} from "./jobQueue.js";
import {createWebsiteAuditService} from "./websiteAuditService.js";
import {generateProspectDesign} from "./prospectAssetJobs.js";
import {classifyLocalAuditFailure} from "./localAuditFailure.mjs";
import {getWorkerMemoryAdmission} from "./localWorkerMemory.mjs";

export function isInternalLocalJob(job:Pick<AsyncJobRecord,"job_type"|"payload"|"business_id"|"execution_policy">){
 return job.execution_policy==="local_only"&&job.job_type==="website_audit"&&!job.business_id&&
 job.payload?.outreachAssetKind==="design"&&job.payload?.explicitPreviewInstruction===true&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(job.payload?.prospectId||""))&&
 !job.payload?.leadId&&!job.payload?.leadEmail;
}
export function createLocalOperationsWorker(db:SupabaseClient,appUrl:string){
 if(process.env.VERCEL||process.env.VERCEL_ENV||process.env.CI)throw Error("LOCAL_OPERATIONS_TRUSTED_RUNTIME_REQUIRED");
 const audit=createWebsiteAuditService(db);
 const owner="local-ops-v2-"+randomUUID();
 let enabled=false,active=0,completed=0,failed=0,retried=0,localCpuMs=0,lastError="",lastRun:string|null=null,concurrency=1,pollSeconds=30,closed=false;
 const configDir=join(homedir(),".config","bennie-studio");
 const configPath=join(configDir,"operations.json");
 function loadPreference(){try{const p=JSON.parse(readFileSync(configPath,"utf8"));enabled=p.enabled===true;concurrency=p.concurrency===1?1:2;pollSeconds=Math.max(30,Math.min(300,Number(p.pollSeconds)||60));}catch{/* Default paused. */}}
 function persistPreference(){mkdirSync(configDir,{recursive:true,mode:0o700});const temp=configPath+"."+randomUUID();writeFileSync(temp,JSON.stringify({enabled,concurrency,pollSeconds}),{mode:0o600});renameSync(temp,configPath);}
 let latestIssue:{jobId:string;code:string;stage:string;attempt:number;maxAttempts:number;disposition:"queued"|"failed"|"lease_changed"|"unconfirmed";at:string;retryAt?:string}|null=null;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let lastPollAt:string|null=null,workerState="Waiting for first poll",preparationError="";
 const sleep=(delay=pollSeconds*1000)=>{if(timer)clearTimeout(timer);if(!closed)timer=setTimeout(()=>{timer=undefined;void cycle();},delay);};
 async function configureRouting(p_enabled:boolean){
  const ready=await db.rpc("local_preview_routing_ready");
  if(ready.error||ready.data!==true)throw Error("LOCAL_PREVIEW_ROUTING_MIGRATION_REQUIRED");
  const configured=await db.rpc("configure_local_internal_jobs",{p_enabled});
  if(configured.error)throw Error("LOCAL_ROUTING_MIGRATION_REQUIRED");
 }
 async function processOne(){
  const job=await claimAsyncJob(db,undefined,owner+"-"+randomUUID(),"local_only",{outreachAssetKind:"design",explicitPreviewInstruction:true});
  if(!job)return false;
  active++;

  const heartbeat=setInterval(()=>{void db.from("async_jobs").update({locked_at:new Date().toISOString()}).eq("id",job.id).eq("status","processing").eq("locked_by",job.locked_by!).then(()=>{});},30000);
  let stage="scope";
  try{
   if(!isInternalLocalJob(job))throw Error("LOCAL_JOB_SCOPE_INVALID");
   const p=job.payload;
   stage="prospect_lookup";
   const {data:prospect,error}=await db.from("prospects").select("id,domain,website_status,deleted_at,archived_at,converted_business_id").eq("id",p.prospectId).maybeSingle();
   if(error)throw error;
   if(!prospect||prospect.deleted_at||prospect.archived_at||prospect.converted_business_id)throw Error("PROSPECT_NOT_ACTIVE");
   const generic=!p.url||String(prospect.website_status||p.websiteStatus||"").toLowerCase()==="no_website";
   let target:URL|null=null;
   if(!generic){
    stage="validate_url";
    target=new URL(String(p.url));
    const current=new URL(/^https?:\/\//i.test(String(prospect.domain))?String(prospect.domain):"https://"+String(prospect.domain));
    if(target.hostname.toLowerCase().replace(/^www\./,"")!==current.hostname.toLowerCase().replace(/^www\./,""))throw Error("PROSPECT_WEBSITE_CHANGED");
    await audit.assertPublicAuditUrl(target.href);
   }
   let result:Record<string,any>;
   if(p.outreachAssetKind==="design"){
    stage="design";
    result=await generateProspectDesign(db,job,appUrl,audit.buildPreviewProfileFromWebsite);
   }
   stage="publish";
   await completeAsyncJob(db,job.id,result,job.locked_by);completed++;
  }catch(e){
   const {code,statusCode}=classifyLocalAuditFailure(e,stage);
   const issue={jobId:job.id,code,stage,attempt:job.attempts,maxAttempts:job.max_attempts,at:new Date().toISOString()};
   try{
    // Preserve the existing fenced transition and actual retry policy.
    const transition=await failAsyncJob(db,job,code,statusCode);
    if(transition?.status==="queued")retried++;
    else if(transition?.status==="failed")failed++;
    latestIssue={...issue,disposition:transition?.status??"lease_changed",...(transition?.status==="queued"?{retryAt:transition.run_after}:{})};
   }catch(error){
    latestIssue={...issue,disposition:"unconfirmed"};
    throw error;
   }
  }finally{clearInterval(heartbeat);active--;lastRun=new Date().toISOString();}
  return true;
 }
 let cycling=false;
 async function cycle(){
  if(cycling||closed)return;
  cycling=true;
  const cycleCpu=process.cpuUsage();
  try{
   try{await configureRouting(enabled);}catch(error){lastError=error instanceof Error?error.message:"LOCAL_ROUTING_UNAVAILABLE";workerState=lastError==="LOCAL_PREVIEW_ROUTING_MIGRATION_REQUIRED"?"Preview-only routing update is required":"Local routing unavailable";return;}
   lastPollAt=new Date().toISOString();
   if(!enabled){workerState="Paused by owner";return;}
   workerState="Checking local preview queue";
   preparationError="";
   if(closed||!enabled){workerState="Paused by owner";return;}
   const currentMemory=getWorkerMemoryAdmission(concurrency);
   const slots=Math.max(0,currentMemory.slots-active);
   if(slots===0){workerState="Waiting for active work to finish";return;}
   workerState=`Claiming and processing local jobs (up to ${slots} concurrently)`;
   const outcomes=await Promise.allSettled(Array.from({length:slots},()=>processOne()));
   if(outcomes.some(r=>r.status==="rejected")){lastError="LOCAL_JOB_STATE_UNAVAILABLE";workerState="Queue claim or job state error; retrying automatically";}
   else{lastError="";workerState=outcomes.some(r=>r.status==="fulfilled"&&r.value)?"Preview work finished; next poll scheduled":"No claimable local job at last poll";}
  }catch(error){lastError=error instanceof Error&&error.message==="LOCAL_ROUTING_UNAVAILABLE"?"LOCAL_ROUTING_UNAVAILABLE":"LOCAL_QUEUE_UNAVAILABLE";workerState="Queue unavailable; retrying automatically";}finally{const cpu=process.cpuUsage(cycleCpu);localCpuMs+=Math.round((cpu.user+cpu.system)/1000);cycling=false;sleep();}
 }
 return {
  start(){closed=false;loadPreference();void (async()=>{try{await configureRouting(enabled);sleep(0);}catch(error){lastError=error instanceof Error?error.message:"LOCAL_ROUTING_UNAVAILABLE";workerState=lastError==="LOCAL_PREVIEW_ROUTING_MIGRATION_REQUIRED"?"Preview-only routing update is required":"Local routing unavailable";enabled=false;persistPreference();sleep();}})();},close(){closed=true;if(timer)clearTimeout(timer);},
  async configure(input:{action:"enable"|"pause"|"resume"|"return_online";concurrency?:number;pollSeconds?:number}){
   if(input.concurrency!==undefined)concurrency=Math.max(1,Math.min(2,input.concurrency));
   if(input.pollSeconds!==undefined)pollSeconds=Math.max(30,Math.min(300,input.pollSeconds));
   if(input.action==="return_online"&&(cycling||active))throw Error("WAIT_FOR_ACTIVE_JOBS");
   enabled=input.action==="enable"||input.action==="resume";
   await configureRouting(enabled);
   persistPreference();
   if(!cycling)sleep(enabled?0:pollSeconds*1000);
   return this.status();
  },
  async status(){
   const counts:Record<string,number|null>={};
   await Promise.all(["queued","processing","completed","failed"].map(async status=>{
    const {count,error}=await db.from("async_jobs").select("id",{count:"exact",head:true}).eq("execution_policy","local_only").eq("status",status).contains("payload",{outreachAssetKind:"design",explicitPreviewInstruction:true});
    counts[status]=error?null:count??0;
   }));
   const {data,error}=await db.from("async_jobs").select("id,status,attempts,max_attempts,created_at,locked_at,last_error,payload->prospectId,payload->outreachAssetKind").eq("execution_policy","local_only").contains("payload",{outreachAssetKind:"design",explicitPreviewInstruction:true}).in("status",["queued","processing","failed"]).order("created_at",{ascending:false}).limit(50);
   return {enabled,active,completed,failed,retried,localCpuMs,lastError,latestIssue,lastRun,lastPollAt,workerState,preparationError,memoryAdmission:getWorkerMemoryAdmission(concurrency),concurrency,pollSeconds,cores:cpus().length,freeMemoryPercent:Math.round(freemem()/totalmem()*100),counts,recent:error?[]:data||[],queueAvailable:!error};
  }
 };
}
