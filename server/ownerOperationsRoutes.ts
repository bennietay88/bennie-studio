import {nextRateState, rateKey} from "../src/lib/serviceRates.js";
import { randomUUID } from "node:crypto";
import type { Express, Response } from "express";
import { z } from "zod";
import { validatePlatformSiteCms } from "./platformSiteCms.js";

type Deps={app:Express;supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any;validateBody:(schema:any,req:any,res:any)=>any;getStripe?:()=>Promise<any>;onLocalAgentHeartbeat?:(owner:string)=>void};
const spaces=["studio","resources"] as const;
const recordTypes=["cms_document","catalogue_item","price_draft","affiliate_partner","campaign","editorial","operation_note"] as const;
const recurringTypes=["workspace_snapshot","catalogue_integrity_check","content_integrity_check"] as const;
const allJobTypes=[...recurringTypes,"publish_studio_platform_cms","apply_studio_price"] as const;
const err=(res:Response,status:number,message:string)=>res.status(status).json({error:message});
const bytes=(v:unknown,max:number)=>Buffer.byteLength(JSON.stringify(v??{}),"utf8")<=max;

export async function executeOwnerOperationsJob(db:any,job:any,getStripe?:()=>Promise<any>){
  if(job.job_type==="workspace_snapshot"){
    const [records,schedules,jobs]=await Promise.all([
      db.from("owner_workspace_records").select("record_type,status").eq("workspace",job.workspace).limit(2000),
      db.from("owner_workspace_schedules").select("id,enabled,next_run_at,last_status").eq("workspace",job.workspace).limit(500),
      db.from("owner_workspace_jobs").select("id,status,job_type,created_at").eq("workspace",job.workspace).order("created_at",{ascending:false}).limit(30)
    ]);
    if(records.error||schedules.error||jobs.error)throw new Error("WORKSPACE_SNAPSHOT_FAILED");
    const byType:Record<string,number>={};for(const r of records.data||[])byType[r.record_type]=(byType[r.record_type]||0)+1;
    return {workspace:job.workspace,capturedAt:new Date().toISOString(),records:(records.data||[]).length,byType,schedules:(schedules.data||[]).length,enabledSchedules:(schedules.data||[]).filter((x:any)=>x.enabled).length,recentJobs:jobs.data||[]};
  }
  if(job.job_type==="catalogue_integrity_check"||job.job_type==="content_integrity_check"){
    const type=job.job_type==="catalogue_integrity_check"?"catalogue_item":"cms_document";
    const {data,error}=await db.from("owner_workspace_records").select("id,record_key,title,data").eq("workspace",job.workspace).eq("record_type",type).neq("status","archived").limit(2000);
    if(error)throw new Error("OWNER_RECORD_CHECK_FAILED");
    const issues=(data||[]).flatMap((r:any)=>{const a:string[]=[];if(!r.record_key?.trim())a.push("missing_key");if(!r.title?.trim())a.push("missing_title");if(!r.data||typeof r.data!=="object"||Array.isArray(r.data))a.push("invalid_data");if(job.workspace==="resources"&&type==="catalogue_item"&&r.data?.price!=null&&(!Number.isFinite(Number(r.data.price))||Number(r.data.price)<0))a.push("invalid_price");return a.length?[{id:r.id,key:r.record_key,issues:a}]:[];});
    return {workspace:job.workspace,checkedAt:new Date().toISOString(),checked:(data||[]).length,issueCount:issues.length,issues:issues.slice(0,100)};
  }
  if(job.job_type==="publish_studio_platform_cms"){
    const id=String(job.payload?.recordId||"");
    const {data:record,error:recordError}=await db.from("owner_workspace_records").select("*").eq("id",id).eq("workspace","studio").eq("record_type","cms_document").maybeSingle();
    if(recordError||!record||record.status!=="approved"||record.record_key!=="platform_site_cms")throw new Error("CMS_RECORD_NOT_APPROVED");
    const content=record.data?.content;const invalid=validatePlatformSiteCms(content);
    if(invalid)throw new Error("CMS_VALIDATION_FAILED:"+invalid.slice(0,160));
    const {data:current,error:readError}=await db.from("settings").select("content").eq("id","platform_site_cms").maybeSingle();
    if(readError)throw new Error("CMS_CURRENT_VERSION_READ_FAILED");
    const old=current?.content||{};const now=new Date().toISOString();const revisions=Array.isArray(old.revisions)?old.revisions:[];
    const next={...old,draft:content,published:content,publishedAt:now,revisions:old.published?[{publishedAt:old.publishedAt||now,content:old.published},...revisions].slice(0,10):revisions};
    const {error:writeError}=await db.from("settings").upsert({id:"platform_site_cms",content:next,updated_at:now},{onConflict:"id"});
    if(writeError)throw new Error("CMS_PUBLISH_WRITE_FAILED");
    const {data:finalized,error:finalError}=await db.from("owner_workspace_records").update({status:"published",revision:record.revision+1,updated_at:now}).eq("id",record.id).eq("revision",record.revision).select("id").maybeSingle();
    if(finalError||!finalized)throw new Error("CMS_RELEASE_FINALIZE_FAILED");
    return {workspace:"studio",target:"platform_site_cms",recordId:record.id,publishedAt:now};
  }
  if(job.job_type==="apply_studio_price"){
    if(!getStripe)throw new Error("HOSTED_STRIPE_ADAPTER_REQUIRED");
    const draftId=String(job.payload?.priceDraftRecordId||"");
    const {data:draft,error:draftError}=await db.from("owner_workspace_records").select("*").eq("id",draftId).eq("workspace","studio").eq("record_type","price_draft").maybeSingle();
    if(draftError||!draft||draft.status!=="approved")throw new Error("PRICE_DRAFT_NOT_APPROVED");
    if(job.payload?.priceRevision!==undefined && job.payload.priceRevision!==draft.revision)throw new Error("PRICE_DRAFT_SUPERSEDED");
    const changes=draft.data?.changes;const priceId=String(draft.data?.marketPriceId||"");
    const allowed=["monthlyPrice","setupFee","annualPrice","stripeMonthlyPriceId","stripeAnnualPriceId","stripeSetupPriceId","recurringMonthlyPrice","recurringSetupFee","recurringAnnualPrice","minimumTermMonths","recurringStripeMonthlyPriceId","recurringStripeAnnualPriceId","recurringStripeSetupPriceId","recurringConfigStatus","active"];
    if(draft.record_key!==priceId)throw new Error("PRICE_DRAFT_KEY_MISMATCH");
    if(!/^[0-9a-f-]{36}$/i.test(priceId)||!changes||typeof changes!=="object"||Array.isArray(changes)||!Object.keys(changes).length||Object.keys(changes).some((k)=>!allowed.includes(k)))throw new Error("PRICE_CHANGE_INVALID");
    const {data:current,error:currentError}=await db.from("commercial_market_prices").select("*").eq("id",priceId).maybeSingle();
    if(currentError||!current)throw new Error("PRICE_RECORD_NOT_FOUND");
    if(draft.data?.baseUpdatedAt && current.updated_at!==draft.data.baseUpdatedAt)throw new Error("PRICE_CHANGED_REFRESH_REQUIRED");
    const stripe=await getStripe();const currency=String(current.currency||"usd").toLowerCase();
    const checks:[string,string,string,string,string|null][]=[
      ["monthlyPrice","stripeMonthlyPriceId","monthly_price","stripe_monthly_price_id","month"],
      ["annualPrice","stripeAnnualPriceId","annual_price","stripe_annual_price_id","year"],
      ["recurringMonthlyPrice","recurringStripeMonthlyPriceId","recurring_monthly_price","recurring_stripe_monthly_price_id","month"],
      ["recurringAnnualPrice","recurringStripeAnnualPriceId","recurring_annual_price","recurring_stripe_annual_price_id","year"],
      ["setupFee","stripeSetupPriceId","setup_fee","stripe_setup_price_id",null],
      ["recurringSetupFee","recurringStripeSetupPriceId","recurring_setup_fee","recurring_stripe_setup_price_id",null]
    ];
    const fieldMap:Record<string,string>={monthlyPrice:"monthly_price",setupFee:"setup_fee",annualPrice:"annual_price",stripeMonthlyPriceId:"stripe_monthly_price_id",stripeAnnualPriceId:"stripe_annual_price_id",stripeSetupPriceId:"stripe_setup_price_id",recurringMonthlyPrice:"recurring_monthly_price",recurringSetupFee:"recurring_setup_fee",recurringAnnualPrice:"recurring_annual_price",minimumTermMonths:"minimum_term_months",recurringStripeMonthlyPriceId:"recurring_stripe_monthly_price_id",recurringStripeAnnualPriceId:"recurring_stripe_annual_price_id",recurringStripeSetupPriceId:"recurring_stripe_setup_price_id",recurringConfigStatus:"recurring_config_status",active:"active"};
    for(const [amountKey,idKey,oldAmount,oldId,interval] of checks){
      const amountTouched=Object.hasOwn(changes,amountKey),idTouched=Object.hasOwn(changes,idKey);if(!amountTouched&&!idTouched)continue;
      const amount=amountTouched?changes[amountKey]:current[oldAmount];const stripeId=idTouched?changes[idKey]:current[oldId];
      if(amount==null&&stripeId==null)continue;
      if(typeof amount!=="number"||!Number.isFinite(amount)||amount<0||typeof stripeId!=="string"||!/^price_[A-Za-z0-9_]+$/.test(stripeId))throw new Error("MATCHING_STRIPE_PRICE_REQUIRED:"+amountKey);
      const obj=await stripe.prices.retrieve(stripeId);const cents=Math.round(amount*100);
      if(Math.abs(amount*100-cents)>0.000001||!obj.active||obj.unit_amount!==cents||obj.currency!==currency||(interval?obj.recurring?.interval!==interval||(obj.recurring.interval_count??1)!==1||obj.recurring.usage_type==="metered":Boolean(obj.recurring)))throw new Error("STRIPE_PRICE_DOES_NOT_MATCH:"+amountKey);
    }
    if(changes.minimumTermMonths!==undefined&&(!Number.isInteger(changes.minimumTermMonths)||changes.minimumTermMonths<0||changes.minimumTermMonths>120))throw new Error("MINIMUM_TERM_INVALID");
    if(changes.recurringConfigStatus!==undefined&&!["draft","preview","live","disabled"].includes(changes.recurringConfigStatus))throw new Error("RECURRING_STATUS_INVALID");
    if(changes.active!==undefined&&typeof changes.active!=="boolean")throw new Error("PRICE_ACTIVE_FLAG_INVALID");
    const patch:Record<string,unknown>={updated_at:new Date().toISOString()};for(const [k,v] of Object.entries(changes))patch[fieldMap[k]]=v;
    const {data:updated,error:writeError}=await db.from("commercial_market_prices").update(patch).eq("id",priceId).eq("updated_at",current.updated_at).select("id,market,currency,recurring_monthly_price,recurring_setup_fee,updated_at").single();
    if(writeError||!updated)throw new Error("PRICE_CHANGE_WRITE_FAILED");
    const {error:auditError}=await db.from("admin_action_audit_logs").insert({actor_user_id:job.created_by||null,action_type:"commercial_market_price.approved_change",target_type:"commercial_market_price",target_id:priceId,target_label:updated.market+" "+updated.currency,metadata:{priceDraftRecordId:draft.id,changedFields:Object.keys(changes).sort()}});
    if(auditError)throw new Error("PRICE_CHANGE_AUDIT_WRITE_FAILED");
    const {data:finished,error:finishError}=await db.from("owner_workspace_records").update({status:"published",revision:draft.revision+1,updated_at:new Date().toISOString()}).eq("id",draft.id).eq("revision",draft.revision).select("id").maybeSingle();
    if(finishError||!finished)throw new Error("PRICE_DRAFT_FINALIZE_FAILED");
    return {workspace:"studio",target:"commercial_market_prices",price:updated,draftId:draft.id};
  }
  throw new Error("OWNER_JOB_HANDLER_NOT_REGISTERED");
}

export function registerOwnerOperationsRoutes({app,supabaseAdmin:db,authenticate,superAdminOnly,rateLimit,validateBody,getStripe,onLocalAgentHeartbeat}:Deps){
  const admin=[authenticate,superAdminOnly];
  const limit=(key:string,max=60)=>rateLimit({windowMs:60_000,max,keyPrefix:key});
  app.get("/api/owner-operations/records",...admin,limit("owner-records-read"),async(req,res)=>{
    const workspace=String(req.query.workspace||"");if(!spaces.includes(workspace as any))return err(res,400,"Workspace must be studio or resources.");
    let q=db.from("owner_workspace_records").select("*").eq("workspace",workspace).order("updated_at",{ascending:false}).limit(1000);
    if(typeof req.query.recordKey==="string")q=q.eq("record_key",req.query.recordKey.slice(0,160));
    if(req.query.recordType&&recordTypes.includes(String(req.query.recordType) as any))q=q.eq("record_type",String(req.query.recordType));
    if(req.query.includeArchived!=="true")q=q.neq("status","archived");
    const {data,error}=await q;if(error)return err(res,503,"Shared owner records are unavailable. Apply the workspace migration first.");
    res.setHeader("Cache-Control","private,no-store");return res.json({records:data||[]});
  });
  app.post("/api/owner-operations/records",...admin,limit("owner-records-write",30),async(req:any,res)=>{
    const b=validateBody(z.object({workspace:z.enum(spaces),recordType:z.enum(recordTypes),recordKey:z.string().trim().min(1).max(160).regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/),title:z.string().trim().min(1).max(240),status:z.enum(["draft","review","approved","published","active","paused","archived"]).default("draft"),data:z.record(z.string(),z.unknown()),expectedRevision:z.number().int().min(0)}).strict(),req,res);if(!b)return;
    if(!bytes(b.data,350_000))return err(res,413,"Record exceeds 350 KB.");
    const lookup=await db.from("owner_workspace_records").select("id,revision,data").eq("workspace",b.workspace).eq("record_type",b.recordType).eq("record_key",b.recordKey).maybeSingle();
    if(lookup.error)return err(res,503,"Shared owner records are unavailable.");
    if(!lookup.data&&b.expectedRevision!==0||lookup.data&&lookup.data.revision!==b.expectedRevision)return err(res,409,"Record changed in another session. Refresh before saving.");
    if(b.workspace==="studio" && b.recordType==="catalogue_item" && b.recordKey===rateKey){
      try {
        // Publishing always uses the saved draft under the revision checked below.
        b.data=nextRateState(lookup.data?.data,b.status,b.data.draft);
      } catch {return err(res,400,"Save a complete, valid rate draft before publishing.");}
    }
    const row={workspace:b.workspace,record_type:b.recordType,record_key:b.recordKey,title:b.title,status:b.status,data:b.data,revision:b.expectedRevision+1,updated_by:req.user.id,updated_at:new Date().toISOString()};
    const q=lookup.data?db.from("owner_workspace_records").update(row).eq("id",lookup.data.id).eq("revision",b.expectedRevision):db.from("owner_workspace_records").insert(row);
    const {data,error}=await q.select("*").maybeSingle();if(error||!data)return err(res,409,"Record could not be saved. Refresh and retry.");
    return res.json({record:data});
  });
  app.post("/api/owner-operations/records/:id/archive",...admin,limit("owner-records-archive",20),async(req:any,res)=>{
    const b=validateBody(z.object({expectedRevision:z.number().int().min(1)}).strict(),req,res);if(!b)return;
    const {data,error}=await db.from("owner_workspace_records").update({status:"archived",revision:b.expectedRevision+1,updated_by:req.user.id,updated_at:new Date().toISOString()}).eq("id",req.params.id).neq("record_key",rateKey).eq("revision",b.expectedRevision).select("*").maybeSingle();
    if(error||!data)return err(res,409,"Record changed before archive.");
    return res.json({record:data});
  });
  app.get("/api/owner-operations/schedules",...admin,limit("owner-schedules-read"),async(req,res)=>{
    const workspace=String(req.query.workspace||"");if(!spaces.includes(workspace as any))return err(res,400,"Workspace must be studio or resources.");
    const {data,error}=await db.from("owner_workspace_schedules").select("*").eq("workspace",workspace).order("next_run_at").limit(500);
    if(error)return err(res,503,"Shared schedules are unavailable.");return res.json({schedules:data||[]});
  });
  app.post("/api/owner-operations/schedules",...admin,limit("owner-schedules-write",20),async(req:any,res)=>{
    const b=validateBody(z.object({workspace:z.enum(spaces),name:z.string().trim().min(2).max(160),taskType:z.enum(recurringTypes),payload:z.record(z.string(),z.unknown()).default({}),intervalMinutes:z.number().int().min(15).max(43200),timezone:z.string().trim().min(1).max(80).default("Asia/Kuala_Lumpur"),executionMode:z.enum(["local_preferred","cloud_only"]).default("local_preferred")}).strict(),req,res);if(!b)return;
    if(!bytes(b.payload,50000))return err(res,413,"Schedule payload exceeds 50 KB.");
    const {data,error}=await db.from("owner_workspace_schedules").insert({workspace:b.workspace,name:b.name,task_type:b.taskType,payload:b.payload,interval_minutes:b.intervalMinutes,timezone:b.timezone,execution_mode:b.executionMode,created_by:req.user.id,next_run_at:new Date(Date.now()+b.intervalMinutes*60_000).toISOString()}).select("*").single();
    if(error||!data)return err(res,503,"Schedule could not be saved.");return res.status(201).json({schedule:data});
  });
  app.patch("/api/owner-operations/schedules/:id",...admin,limit("owner-schedules-update",20),async(req:any,res)=>{
    const b=validateBody(z.object({enabled:z.boolean().optional(),name:z.string().trim().min(2).max(160).optional(),intervalMinutes:z.number().int().min(15).max(43200).optional(),executionMode:z.enum(["local_preferred","cloud_only"]).optional()}).strict().refine(v=>Object.keys(v).length>0),req,res);if(!b)return;
    const patch:Record<string,unknown>={updated_at:new Date().toISOString()};if(b.enabled!==undefined)patch.enabled=b.enabled;if(b.name!==undefined)patch.name=b.name;if(b.intervalMinutes!==undefined)patch.interval_minutes=b.intervalMinutes;if(b.executionMode!==undefined)patch.execution_mode=b.executionMode;
    const {data,error}=await db.from("owner_workspace_schedules").update(patch).eq("id",req.params.id).select("*").maybeSingle();if(error||!data)return err(res,404,"Schedule not found.");return res.json({schedule:data});
  });
  app.post("/api/owner-operations/schedules/:id/run",...admin,limit("owner-schedules-run",10),async(req:any,res)=>{
    const {data:s,error}=await db.from("owner_workspace_schedules").select("*").eq("id",req.params.id).maybeSingle();if(error||!s)return err(res,404,"Schedule not found.");
    const {data:job,error:jError}=await db.from("owner_workspace_jobs").insert({workspace:s.workspace,schedule_id:s.id,job_type:s.task_type,payload:s.payload,status:"queued",execution_mode:s.execution_mode,run_after:new Date().toISOString(),idempotency_key:"manual:"+s.id+":"+randomUUID(),created_by:req.user.id}).select("*").single();
    if(jError||!job)return err(res,503,"Job could not be queued.");return res.status(202).json({job});
  });
  app.post("/api/owner-operations/jobs",...admin,limit("owner-jobs-create",15),async(req:any,res)=>{
    const b=validateBody(z.object({workspace:z.enum(spaces),jobType:z.enum(allJobTypes),payload:z.record(z.string(),z.unknown()).default({}),runAt:z.string().datetime().optional()}).strict(),req,res);if(!b)return;
    if(!bytes(b.payload,50000))return err(res,413,"Job payload exceeds 50 KB.");
    if(b.jobType==="apply_studio_price"||b.jobType==="publish_studio_platform_cms"){
      if(b.workspace!=="studio")return err(res,400,"Studio-only job cannot run in Resources.");
      if(b.jobType==="apply_studio_price"){
        const id=String(b.payload.priceDraftRecordId||"");const {data:d,error}=await db.from("owner_workspace_records").select("id,status,record_key,data,revision").eq("id",id).eq("workspace","studio").eq("record_type","price_draft").maybeSingle();
        if(error||!d||d.status!=="approved"||d.record_key!==d.data?.marketPriceId)return err(res,409,"Approve a valid price draft before queueing.");
        if(b.payload.priceRevision!==undefined && b.payload.priceRevision!==d.revision)return err(res,409,"Price draft changed. Refresh before queueing.");
        b.payload.priceRevision=d.revision;
      }else{
        const id=String(b.payload.recordId||"");const {data:d,error}=await db.from("owner_workspace_records").select("id,status,record_key").eq("id",id).eq("workspace","studio").eq("record_type","cms_document").maybeSingle();
        if(error||!d||d.status!=="approved"||d.record_key!=="platform_site_cms")return err(res,409,"Approve the Studio CMS record before queueing.");
      }
    }
    const runAfter=b.runAt?new Date(b.runAt):new Date();if(!Number.isFinite(runAfter.getTime())||runAfter.getTime()<Date.now()-60_000)return err(res,400,"Run time must be now or in the future.");
    const {data,error}=await db.from("owner_workspace_jobs").insert({workspace:b.workspace,job_type:b.jobType,payload:b.payload,status:"queued",execution_mode:b.jobType==="apply_studio_price"||b.jobType==="publish_studio_platform_cms"?"cloud_only":"local_preferred",run_after:runAfter.toISOString(),idempotency_key:"manual:"+randomUUID(),created_by:req.user.id}).select("*").single();
    if(error||!data)return err(res,503,"Job could not be queued.");return res.status(202).json({job:data});
  });
  app.get("/api/owner-operations/agents",...admin,limit("owner-agents-read"),async(req:any,res)=>{
    const {data,error}=await db.from("owner_workspace_agents").select("agent_id,host_label,capabilities,last_seen_at").eq("owner_user_id",req.user.id).order("last_seen_at",{ascending:false}).limit(20);
    if(error)return err(res,503,"Local agent status is unavailable.");
    return res.json({agents:(data||[]).map((agent:any)=>({...agent,online:Date.now()-new Date(agent.last_seen_at).getTime()<180_000}))});
  });
  app.get("/api/owner-operations/jobs",...admin,limit("owner-jobs-read"),async(req,res)=>{
    const workspace=String(req.query.workspace||"");if(!spaces.includes(workspace as any))return err(res,400,"Workspace must be studio or resources.");
    const {data,error}=await db.from("owner_workspace_jobs").select("*").eq("workspace",workspace).order("created_at",{ascending:false}).limit(100);
    if(error)return err(res,503,"Job history is unavailable.");return res.json({jobs:data||[]});
  });
  app.post("/api/owner-operations/agent/heartbeat",...admin,limit("owner-agent-heartbeat",6),async(req:any,res)=>{
    const b=validateBody(z.object({agentId:z.string().min(8).max(160),hostLabel:z.string().trim().max(120).default("Owner Mac"),capabilities:z.array(z.string().max(80)).max(50).default([])}).strict(),req,res);if(!b)return;
    const {data:old,error:oldError}=await db.from("owner_workspace_agents").select("owner_user_id").eq("agent_id",b.agentId).maybeSingle();if(oldError)return err(res,503,"Agent ownership check failed.");
    if(old&&old.owner_user_id!==req.user.id)return err(res,409,"Agent is already registered to another owner.");
    const {data,error}=await db.from("owner_workspace_agents").upsert({agent_id:b.agentId,owner_user_id:req.user.id,host_label:b.hostLabel,capabilities:b.capabilities,last_seen_at:new Date().toISOString()},{onConflict:"agent_id"}).select("*").single();
    if(error||!data)return err(res,503,"Agent heartbeat failed.");
    try{onLocalAgentHeartbeat?.(req.user.id);}catch{return err(res,409,"Restart the local worker to change owner account.");}
    return res.json({agent:data});
  });
  app.post("/api/owner-operations/agent/claim",...admin,limit("owner-agent-claim",20),async(req:any,res)=>{
    const b=validateBody(z.object({workerId:z.string().min(8).max(160),leaseSeconds:z.number().int().min(30).max(900).default(180)}).strict(),req,res);if(!b)return;
    const {data,error}=await db.rpc("claim_owner_workspace_job",{p_plane:"local",p_worker_id:b.workerId,p_now:new Date().toISOString(),p_lease_seconds:b.leaseSeconds,p_owner_user_id:req.user.id});
    if(error)return err(res,503,"Queue is unavailable.");return res.json({job:Array.isArray(data)?data[0]||null:data||null});
  });
  app.post("/api/owner-operations/jobs/:id/complete",...admin,limit("owner-agent-complete",20),async(req:any,res)=>{
    const b=validateBody(z.object({workerId:z.string().min(8).max(160),result:z.record(z.string(),z.unknown()).default({})}).strict(),req,res);if(!b)return;
    if(!bytes(b.result,200000))return err(res,413,"Job result too large.");
    const {data,error}=await db.from("owner_workspace_jobs").update({status:"completed",result:b.result,completed_at:new Date().toISOString(),updated_at:new Date().toISOString(),locked_at:null,locked_by:null,lease_until:null}).eq("id",req.params.id).eq("status","processing").eq("locked_by",b.workerId).select("id,status").maybeSingle();
    if(error||!data)return err(res,409,"Worker lease changed.");return res.json({job:data});
  });
  app.post("/api/owner-operations/jobs/:id/fail",...admin,limit("owner-agent-fail",20),async(req:any,res)=>{
    const b=validateBody(z.object({workerId:z.string().min(8).max(160),error:z.string().trim().min(1).max(500)}).strict(),req,res);if(!b)return;
    const {data:j,error:readError}=await db.from("owner_workspace_jobs").select("attempts,max_attempts").eq("id",req.params.id).eq("status","processing").eq("locked_by",b.workerId).maybeSingle();
    if(readError||!j)return err(res,409,"Worker lease changed.");const retry=j.attempts<j.max_attempts;
    const {data,error}=await db.from("owner_workspace_jobs").update({status:retry?"queued":"failed",run_after:retry?new Date(Date.now()+Math.min(900,30*j.attempts)*1000).toISOString():new Date().toISOString(),last_error:b.error,updated_at:new Date().toISOString(),locked_at:null,locked_by:null,lease_until:null}).eq("id",req.params.id).eq("locked_by",b.workerId).select("id,status").maybeSingle();
    if(error||!data)return err(res,409,"Job failure state could not be saved.");return res.json({job:data});
  });
  app.post("/api/owner-operations/cron",async(req,res)=>{
    const secret=String(process.env.CRON_SECRET||"");const supplied=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
    if(!secret||supplied!==secret)return err(res,401,"Unauthorized.");
    const {data:enqueued,error:enqueueError}=await db.rpc("enqueue_due_owner_workspace_schedules",{p_now:new Date().toISOString(),p_limit:50});
    if(enqueueError)return err(res,503,"Schedule dispatch failed.");
    const outcomes:Array<{id:string;status:string;error?:string}>=[];
    const deadline=Date.now()+170_000;
    for(let i=0;i<10&&outcomes.length<10&&Date.now()<deadline;i++){
      const workerId="cloud-owner-ops-"+randomUUID();
      const {data:claimed,error:claimError}=await db.rpc("claim_owner_workspace_job",{p_plane:"cloud",p_worker_id:workerId,p_now:new Date().toISOString(),p_lease_seconds:240});
      if(claimError)return err(res,503,"Queue claim failed.");const job=Array.isArray(claimed)?claimed[0]:claimed;if(!job)break;
      try{
        const result=await executeOwnerOperationsJob(db,job,getStripe);
        const {data:done,error:doneError}=await db.from("owner_workspace_jobs").update({status:"completed",result,completed_at:new Date().toISOString(),updated_at:new Date().toISOString(),locked_at:null,locked_by:null,lease_until:null}).eq("id",job.id).eq("status","processing").eq("locked_by",workerId).select("id").maybeSingle();
        if(doneError||!done)throw new Error("JOB_LEASE_LOST");
        if(job.schedule_id)await db.from("owner_workspace_schedules").update({last_status:"completed",last_error:null,updated_at:new Date().toISOString()}).eq("id",job.schedule_id);
        outcomes.push({id:job.id,status:"completed"});
      }catch(e){
        const message=e instanceof Error?e.message.slice(0,500):"OWNER_JOB_FAILED";const retry=Number(job.attempts||0)<Number(job.max_attempts||3);
        await db.from("owner_workspace_jobs").update({status:retry?"queued":"failed",run_after:retry?new Date(Date.now()+Math.min(900,30*Number(job.attempts||1))*1000).toISOString():new Date().toISOString(),last_error:message,updated_at:new Date().toISOString(),locked_at:null,locked_by:null,lease_until:null}).eq("id",job.id).eq("locked_by",workerId);
        if(job.schedule_id)await db.from("owner_workspace_schedules").update({last_status:retry?"retrying":"failed",last_error:message,updated_at:new Date().toISOString()}).eq("id",job.schedule_id);
        outcomes.push({id:job.id,status:retry?"queued":"failed",error:message});
      }
    }
    return res.json({enqueued:enqueued||0,processed:outcomes});
  });
}
