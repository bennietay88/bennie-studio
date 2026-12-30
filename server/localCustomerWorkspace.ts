import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {z} from "zod";
import {auditReportPath,isAuditShareCode} from "./auditShareLinks.js";

const pageSize=25;
const reviewFilter="raw_fields->>leadType.eq.website_audit,source_page.ilike.%website-audit%";
const openStatuses="(won,lost,closed)";
const activeLeadFilter=(query:any)=>query.is("raw_fields->adminArchive->>archivedAt",null).is("raw_fields->adminDelete->>deletedAt",null);
const leadFields="id,business_id,name,email,phone,message,status,created_at,source_platform,source_page,form_name,raw_fields,first_response_at,response_channel,last_follow_up_at,next_follow_up_at,automation_next_action";
const taskFields="id,lead_id,status,due_at,notes,metadata,updated_at";
const fields=["businessName","companyName","websiteUrl","industry","country","service","websiteGoal","intent","preferredContactMethod","recommendedPackage","selectedProduct","pageTitle","sourceBrand","campaign"] as const;
const value=(v:unknown,max=500)=>typeof v==="string"?v.slice(0,max):typeof v==="number"||typeof v==="boolean"?String(v):"";
export function isReviewLead(row:any){return row.raw_fields?.leadType==="website_audit"||String(row.source_page||"").toLowerCase().includes("website-audit");}
export function projectCustomerLead(row:any,task?:any,job?:any){
 const raw=row.raw_fields||{},review=isReviewLead(row);
 const matched=job&&job.job_type==="website_audit"&&job.payload?.leadId===row.id&&job.business_id===row.business_id&&typeof row.email==="string"&&row.email.trim()&&String(job.payload?.leadEmail||"").trim().toLowerCase()===row.email.trim().toLowerCase();
 const completed=matched&&job.status==="completed";
 const reportUrl=completed&&(isAuditShareCode(job.payload?.shareCode)||/^[a-f0-9]{64}$/i.test(String(job.payload?.reportAccessKey||"")))? "https://app.bennietay.com"+auditReportPath(job):null;
 const delivery=review?value(matched?job.result?.deliveryStatus||task?.metadata?.deliveryStatus:task?.metadata?.deliveryStatus||raw.auditDeliveryStatus,80)||"unknown":null;
 return {id:row.id,name:value(row.name)||"Unnamed enquiry",email:value(row.email,254),phone:value(row.phone,80),message:value(row.message,10000),status:value(row.status,40),createdAt:row.created_at,source:value(row.source_page,1000),sourcePlatform:value(row.source_platform,120),formName:value(row.form_name,160)||value(raw.leadType,80)||"Website form",kind:review?"review":raw.leadType==="free_website_preview"?"preview":"form",fields:Object.fromEntries(fields.map(k=>[k,value(raw[k],1000)]).filter(([,v])=>v)),firstResponseAt:row.first_response_at,responseChannel:row.response_channel,lastResponseAt:row.last_follow_up_at,nextFollowUpAt:row.next_follow_up_at,nextAction:value(row.automation_next_action),review:review?{delivery,jobStatus:value(matched?job.status:task?.metadata?.jobStatus,80)||"unknown",taskStatus:task?.status||null,dueAt:task?.due_at||null,notes:value(task?.notes,2000),providerIdRecorded:Boolean(matched?job.result?.deliveryProviderId:task?.metadata?.providerIdRecorded),reportUrl}:null};
}
async function count(q:any){const r=await q;return r.error?null:r.count??0;}
function selectCount(db:SupabaseClient,table:string){return db.from(table).select("id",{head:true,count:"exact"});}
export async function customerWorkspaceSummary(db:SupabaseClient){
 const [all,awaiting,reviews,pending,followups,replies,reconciliation,unlinked,prospectFollowups,localQueued,localFailed]=await Promise.all([
 count(activeLeadFilter(selectCount(db,"leads"))),
 count(activeLeadFilter(selectCount(db,"leads")).is("first_response_at",null).not("status","in",openStatuses)),
 count(activeLeadFilter(selectCount(db,"leads")).or(reviewFilter)),
 count(selectCount(db,"sales_tasks").eq("task_type","review_request_delivery").eq("status","open")),
 count(activeLeadFilter(selectCount(db,"leads")).not("status","in",openStatuses).lte("next_follow_up_at",new Date().toISOString())),
 count(selectCount(db,"sales_tasks").eq("task_type","reply").eq("status","open")),
 count(selectCount(db,"sales_tasks").eq("task_type","reply_reconciliation").eq("status","open")),
 count(selectCount(db,"funnel_submissions").is("lead_id",null)),
 count(selectCount(db,"sales_tasks").not("prospect_id","is",null).eq("status","open").lte("due_at",new Date().toISOString())),
 count(selectCount(db,"async_jobs").eq("execution_policy","local_only").eq("status","queued")),
 count(selectCount(db,"async_jobs").eq("execution_policy","local_only").eq("status","failed"))
 ]);
 return {all,awaiting,reviews,pending,followups,replies,reconciliation,unlinked,prospectFollowups,localQueued,localFailed,checkedAt:new Date().toISOString()};
}
const listSchema=z.object({view:z.enum(["all","reviews","awaiting","delivery","followups","unlinked"]).default("all"),page:z.coerce.number().int().min(1).max(10000).default(1),q:z.string().trim().max(100).default(""),lead:z.string().uuid().optional()});
function searchPattern(q:string){return q.replace(/[^\p{L}\p{N}\s@._+\-]/gu,"").trim().replace(/[%_]/g,"");}
export async function listCustomerWorkspace(db:SupabaseClient,input:z.infer<typeof listSchema>){
 const start=(input.page-1)*pageSize,end=start+pageSize-1;
 if(input.view==="unlinked"&&!input.lead){
  const {data,error,count}=await db.from("funnel_submissions").select("id,business_id,funnel_id,submission_type,created_at,data",{count:"exact"}).is("lead_id",null).order("created_at",{ascending:false}).order("id").range(start,end);
  if(error)throw error;
  return {rows:[],unlinked:(data||[]).map(r=>({id:r.id,createdAt:r.created_at,kind:value(r.submission_type,80),fields:Object.fromEntries(["name","email","phone","message","businessName","companyName","websiteUrl","service"].map(k=>[k,value(r.data?.[k],1000)]).filter(([,v])=>v)),funnelId:r.funnel_id})),total:count??0,pageSize};
 }
 let leads:any[]=[],total=0,deliveryTasks:any[]=[];
 if(input.view==="delivery"&&!input.lead){
  const r=await db.from("sales_tasks").select(taskFields,{count:"exact"}).eq("task_type","review_request_delivery").eq("status","open").order("due_at",{ascending:true,nullsFirst:true}).order("id").range(start,end);
  if(r.error)throw r.error;deliveryTasks=r.data||[];total=r.count??0;
  const ids=deliveryTasks.map(t=>t.lead_id).filter(Boolean);
  if(ids.length){const l=await db.from("leads").select(leadFields).in("id",ids).is("raw_fields->adminArchive->>archivedAt",null).is("raw_fields->adminDelete->>deletedAt",null);if(l.error)throw l.error;leads=ids.map(id=>(l.data||[]).find(row=>row.id===id)).filter(Boolean);}
 }else{
  let q=db.from("leads").select(leadFields,{count:"exact"}).is("raw_fields->adminArchive->>archivedAt",null).is("raw_fields->adminDelete->>deletedAt",null);
  if(input.lead)q=q.eq("id",input.lead);
  else{
   if(input.view==="reviews")q=q.or(reviewFilter);
   if(input.view==="awaiting")q=q.is("first_response_at",null).not("status","in",openStatuses);
   if(input.view==="followups")q=q.not("status","in",openStatuses).lte("next_follow_up_at",new Date().toISOString());
   const needle=searchPattern(input.q);
   if(needle)q=q.or(["name","email","form_name","source_page"].map(k=>k+".ilike.%"+needle+"%").join(","));
  }
  const r=await q.order(input.view==="followups"?"next_follow_up_at":"created_at",{ascending:["awaiting","followups"].includes(input.view)}).order("id").range(input.lead?0:start,input.lead?0:end);
  if(r.error)throw r.error;leads=r.data||[];total=r.count??0;
  if(leads.length){const t=await db.from("sales_tasks").select(taskFields).eq("task_type","review_request_delivery").in("lead_id",leads.map(x=>x.id)).order("updated_at",{ascending:false});if(t.error)throw t.error;deliveryTasks=t.data||[];}
 }
 const uuid=z.string().uuid();
 const jobIds=[...new Set(leads.map(l=>deliveryTasks.find(t=>t.lead_id===l.id)?.metadata?.jobId||l.raw_fields?.auditJobId).filter(x=>uuid.safeParse(x).success))];
 let jobs:any[]=[];
 if(jobIds.length){const j=await db.from("async_jobs").select("id,business_id,job_type,status,payload,result").in("id",jobIds);if(j.error)throw j.error;jobs=j.data||[];}
 return {rows:leads.map(l=>{const t=deliveryTasks.find(t=>t.lead_id===l.id);return projectCustomerLead(l,t,jobs.find(j=>j.id===(t?.metadata?.jobId||l.raw_fields?.auditJobId)));}),unlinked:[],total,pageSize};
}
export function registerLocalCustomerWorkspace({app,db,authenticate,rateLimit}:{app:Express;db:SupabaseClient;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler}){
 app.get("/api/local-workspace/summary",authenticate,rateLimit({windowMs:60000,max:30,keyPrefix:"local-workspace-summary"}),async(_req,res)=>{try{return res.json(await customerWorkspaceSummary(db));}catch{return res.status(503).json({error:"Shared workspace summary unavailable."});}});
 app.get("/api/local-workspace/customers",authenticate,rateLimit({windowMs:60000,max:60,keyPrefix:"local-workspace-customers"}),async(req,res)=>{
  const input=listSchema.safeParse(req.query);if(!input.success)return res.status(400).json({error:"Invalid customer inbox filter."});
  try{return res.json(await listCustomerWorkspace(db,input.data));}catch{return res.status(503).json({error:"Customer submissions could not be loaded. Refresh or check the hosted inbox."});}
 });
 app.patch("/api/local-workspace/customers/:leadId/archive",authenticate,rateLimit({windowMs:60000,max:30,keyPrefix:"local-customer-archive"}),async(req,res)=>{
  if(!z.string().uuid().safeParse(req.params.leadId).success)return res.status(400).json({error:"Invalid enquiry ID."});
  try{
   const {data:lead,error}=await db.from("leads").select("id,business_id,status,raw_fields").eq("id",req.params.leadId).is("business_id",null).maybeSingle();
   if(error)throw error;if(!lead)return res.status(404).json({error:"Platform enquiry not found."});
   if(lead.raw_fields?.adminDelete?.deletedAt)return res.status(409).json({error:"This enquiry has already been deleted."});
   if(lead.raw_fields?.adminArchive?.archivedAt)return res.json({success:true,archived:true,alreadyArchived:true});
   const now=new Date().toISOString();
   const {data:updated,error:updateError}=await db.from("leads").update({status:"closed",next_follow_up_at:null,automation_next_action:null,updated_at:now,raw_fields:{...(lead.raw_fields||{}),adminArchive:{archivedAt:now,archivedBy:"local-admin",previousStatus:lead.status||"new",reason:"Archived from local customer workspace."}}}).eq("id",lead.id).is("business_id",null).select("id").maybeSingle();
   if(updateError)throw updateError;if(!updated)return res.status(404).json({error:"Enquiry not found."});
   const cleanup=await Promise.allSettled([
    db.from("outreach_enrollments").update({status:"stopped",stop_reason:"Platform enquiry archived",next_run_at:null,updated_at:now}).eq("lead_id",lead.id).in("status",["pending","active","paused"]),
    db.from("sales_messages").update({status:"cancelled",error:"Platform enquiry archived; no further outreach will be sent.",updated_at:now}).eq("lead_id",lead.id).eq("direction","outbound").in("status",["draft","approved","queued"]),
    db.from("sales_tasks").update({status:"dismissed",updated_at:now}).eq("lead_id",lead.id).eq("status","open")
   ]);
   const cleanupPending=cleanup.some(x=>x.status==="rejected"||Boolean(x.value?.error));
   return res.status(cleanupPending?202:200).json({success:true,archived:true,cleanupPending});
  }catch{return res.status(503).json({error:"Enquiry could not be archived. Refresh and retry."});}
 });
 app.delete("/api/local-workspace/customers/:leadId",authenticate,rateLimit({windowMs:60000,max:10,keyPrefix:"local-customer-delete"}),async(req,res)=>{
  if(!z.string().uuid().safeParse(req.params.leadId).success)return res.status(400).json({error:"Invalid enquiry ID."});
  try{
   const {data:lead,error}=await db.from("leads").select("id,business_id,raw_fields").eq("id",req.params.leadId).is("business_id",null).maybeSingle();
   if(error)throw error;if(!lead)return res.status(404).json({error:"Platform enquiry not found."});
   if(lead.raw_fields?.adminDelete?.deletedAt)return res.json({success:true,deleted:true,alreadyDeleted:true});
   const now=new Date().toISOString();
   const {data:updated,error:updateError}=await db.from("leads").update({status:"closed",next_follow_up_at:null,automation_next_action:null,updated_at:now,raw_fields:{...(lead.raw_fields||{}),adminDelete:{deletedAt:now,deletedBy:"local-admin",reason:"Deleted from local customer workspace; retained as restricted audit record."}}}).eq("id",lead.id).is("business_id",null).select("id").maybeSingle();
   if(updateError)throw updateError;if(!updated)return res.status(404).json({error:"Enquiry not found."});
   const cleanup=await Promise.allSettled([
    db.from("outreach_enrollments").update({status:"stopped",stop_reason:"Platform enquiry deleted",next_run_at:null,updated_at:now}).eq("lead_id",lead.id).in("status",["pending","active","paused"]),
    db.from("sales_messages").update({status:"cancelled",error:"Platform enquiry deleted; no further outreach will be sent.",updated_at:now}).eq("lead_id",lead.id).eq("direction","outbound").in("status",["draft","approved","queued"]),
    db.from("sales_tasks").update({status:"dismissed",updated_at:now}).eq("lead_id",lead.id).eq("status","open")
   ]);
   const cleanupPending=cleanup.some(x=>x.status==="rejected"||Boolean(x.value?.error));
   return res.status(cleanupPending?202:200).json({success:true,deleted:true,softDeleted:true,cleanupPending});
  }catch{return res.status(503).json({error:"Enquiry could not be deleted. Refresh and retry."});}
 });
}
