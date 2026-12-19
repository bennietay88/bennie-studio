/** Local-only sales sprint routes. Never registered in the hosted API. */
import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {z} from "zod";
import {homedir} from "node:os";
import {join} from "node:path";
import {mkdirSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {dayWindow,addDay,isJournalDate,checklist,malaysiaDate,SPRINT_START,SPRINT_END} from "../src/lib/localSalesSprint.js";
const amount=z.number().finite().min(0).max(1000000).nullable();
const activity=z.number().int().min(0).max(10000);
export const sprintEntrySchema=z.object({day:z.string().refine(isJournalDate),qualified:activity,personalContacts:activity,followups:activity,proposals:activity,grossUsd:amount,costUsd:amount,evidence:z.string().trim().max(400),notes:z.string().trim().max(2000),done:z.array(z.enum(["respond","review","followups","offers","close","reconcile"])).max(checklist.length)}).strict().refine(e=>e.grossUsd===null&&e.costUsd===null||e.grossUsd!==null&&e.costUsd!==null&&Boolean(e.evidence),"Record both amounts and evidence, or leave both blank.");
const journalSchema=z.object({entries:z.array(sprintEntrySchema).max(27000),decOpeningNet:z.number().finite().min(-1000000).max(1000000).nullable(),openingEvidence:z.string().max(400)}).strict().refine(j=>j.decOpeningNet===null||Boolean(j.openingEvidence.trim()));
const initial=()=>({entries:[],decOpeningNet:null,openingEvidence:""});
export function loadSprintJournal(dir:string,owner:string):z.infer<typeof journalSchema>{
 const id=z.string().uuid().parse(owner);
 const file=join(dir,"sales-sprint-"+id+".json");
 try{return journalSchema.parse(JSON.parse(readFileSync(file,"utf8")));}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return initial();throw Error("LOCAL_SPRINT_JOURNAL_UNREADABLE");}
}
export function saveSprintJournal(dir:string,owner:string,body:unknown){
 const id=z.string().uuid().parse(owner),value=journalSchema.parse(body);
 if(new Set(value.entries.map(e=>e.day)).size!==value.entries.length)throw Error("DUPLICATE_SPRINT_DAYS");
 mkdirSync(dir,{recursive:true,mode:0o700});
 const file=join(dir,"sales-sprint-"+id+".json"),temp=file+"."+randomUUID();
 writeFileSync(temp,JSON.stringify(value,null,2),{mode:0o600,flag:"wx"});renameSync(temp,file);return value;
}
export function registerLocalSalesSprint({app,db,authenticate,rateLimit,dir=join(homedir(),".config","bennie-studio")}:{app:Express;db:SupabaseClient;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler;dir?:string}){
 const base="/api/local-workspace/sprint";
 app.get(base+"/journal",authenticate,async(req:any,res)=>{try{return res.json(loadSprintJournal(dir,req.user.id));}catch{return res.status(503).json({error:"Local sprint journal could not be read. Preserve the existing file."});}});
 app.post(base+"/journal",authenticate,async(req:any,res)=>{
  try{
   const body=z.discriminatedUnion("kind",[z.object({kind:z.literal("day"),entry:sprintEntrySchema}).strict(),z.object({kind:z.literal("opening"),net:z.number().finite().min(-1000000).max(1000000).nullable(),evidence:z.string().trim().max(400)}).strict()]).safeParse(req.body);
   if(!body.success)return res.status(400).json({error:"Invalid sprint entry; both monetary amounts and evidence are required."});
   const current=loadSprintJournal(dir,req.user.id),input=body.data;
   if(input.kind==="day"){if(input.entry.day>malaysiaDate())return res.status(400).json({error:"Future activity cannot be recorded."});current.entries=current.entries.filter(e=>e.day!==input.entry.day).concat(input.entry);}
   else{if(input.net!==null&&!input.evidence)return res.status(400).json({error:"Opening balance evidence required."});current.decOpeningNet=input.net;current.openingEvidence=input.evidence;}
   return res.json(saveSprintJournal(dir,req.user.id,current));
  }catch{return res.status(503).json({error:"Sprint entry was not saved. Check local journal access."});}
 });
 app.get(base+"/metrics",authenticate,rateLimit({windowMs:60000,max:12,keyPrefix:"local-sprint-metrics"}),async(req:any,res)=>{
  const day=String(req.query.day||malaysiaDate());if(!isJournalDate(day)||day>malaysiaDate())return res.status(400).json({error:"Invalid or future journal date"});
  const {from,to}=dayWindow(day),now=new Date().toISOString();
  const exact=(table:string)=>db.from(table).select("id",{head:true,count:"exact"});
  const window=(query:any,column:string)=>query.gte(column,from).lt(column,to);
  const count=async(query:any)=>{try{const r=await query;return r.error?null:r.count??null;}catch{return null;}};
  const sevenFrom=new Date(addDay(day,-6)+"T00:00:00+08:00").toISOString();
  const seven=(q:any,column:string)=>q.gte(column,sevenFrom).lt(column,to);
  const [accepted,delivered,replies,leads,open,urgent,overdue,review,accepted7d,delivered7d,interested7d,questions7d,awaiting,replyTasks]=await Promise.all([
   count(window(exact("sales_messages").eq("direction","outbound").eq("channel","email"),"provider_accepted_at")),
   count(window(exact("sales_messages").eq("direction","outbound").eq("channel","email"),"delivery_confirmed_at")),
   count(window(exact("sales_messages").eq("direction","inbound").eq("channel","email").in("classification",["interested","question","objection","not_now","not_interested","unsubscribe"]),"created_at")),
   count(window(exact("leads"),"created_at")),
   count(exact("sales_tasks").eq("status","open")),
   count(exact("sales_tasks").eq("status","open").eq("priority","high").lte("due_at",now)),
   count(exact("sales_tasks").eq("status","open").lte("due_at",now)),
   count(exact("sales_tasks").eq("status","open").eq("task_type","review_request_delivery")),
   count(seven(exact("sales_messages").eq("direction","outbound").eq("channel","email"),"provider_accepted_at")),
   count(seven(exact("sales_messages").eq("direction","outbound").eq("channel","email"),"delivery_confirmed_at")),
   count(seven(exact("sales_messages").eq("direction","inbound").eq("channel","email").eq("classification","interested"),"created_at")),
   count(seven(exact("sales_messages").eq("direction","inbound").eq("channel","email").eq("classification","question"),"created_at")),
   count(exact("leads").is("first_response_at",null).not("status","in","(won,lost,closed)")),
   count(exact("sales_tasks").eq("status","open").in("task_type",["reply","reply_review","reply_reconciliation"]))
  ]);
  return res.json({day,accepted,delivered,replies,leads,open,urgent,overdue,review,accepted7d,delivered7d,interested7d,questions7d,awaiting,replyTasks,checkedAt:now});
 });
}

export function registerLocalSprintTasks({app,db,authenticate,rateLimit}:{app:Express;db:SupabaseClient;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler}){
  app.get("/api/local-workspace/tasks", authenticate,
    rateLimit({windowMs:60000,max:60,keyPrefix:"local-sales-task-manager"}),
    async(req:any,res:any)=>{
      try{
        const page=Number(req.query.page??1),status=String(req.query.status||"open"),priority=String(req.query.priority||"all"),type=String(req.query.type||"all"),due=String(req.query.due||"all"),taskId=String(req.query.task||"");
        const search=String(req.query.q||"").trim().slice(0,100);
        if(!Number.isInteger(page)||page<1||page>10000||!["all","open","completed","dismissed"].includes(status)||!["all","high","medium","low"].includes(priority)||!/^[a-z_]{1,60}$/.test(type)||!["all","overdue","upcoming","unscheduled"].includes(due)||(taskId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)))return res.status(400).json({error:"Invalid task filters"});
        const needle=search.replace(/[^\p{L}\p{N}\s@.+-]/gu," ").trim().replace(/\s+/g," ");
        if(search&&!needle)return res.status(400).json({error:"Enter a searchable task title or note."});
        const pageSize=25,offset=(page-1)*pageSize,now=new Date().toISOString();
        let query=db.from("sales_tasks").select("id,lead_id,prospect_id,title,task_type,priority,notes,status,due_at,updated_at",{count:"exact"});
        if(taskId)query=query.eq("id",taskId);
        else{
          if(status!=="all")query=query.eq("status",status);
          if(priority!=="all")query=query.eq("priority",priority);
          if(type!=="all")query=query.eq("task_type",type);
          if(due==="overdue")query=query.eq("status","open").lte("due_at",now);
          if(due==="upcoming")query=query.eq("status","open").gt("due_at",now);
          if(due==="unscheduled")query=query.is("due_at",null);
          if(needle)query=query.or("title.ilike.%"+needle+"%,notes.ilike.%"+needle+"%");
        }
        const closed=status==="completed"||status==="dismissed";
        const {data,count,error}=await query.order(closed?"updated_at":"due_at",{ascending:!closed,nullsFirst:false}).order("id",{ascending:true}).range(offset,offset+pageSize-1);
        if(error)throw error;
        const rows=data||[];
        const leadIds=[...new Set(rows.map((t:any)=>t.lead_id).filter(Boolean))],prospectIds=[...new Set(rows.map((t:any)=>t.prospect_id).filter(Boolean))];
        const [leads,prospects]=await Promise.all([
          leadIds.length?db.from("leads").select("id,name,email,status").in("id",leadIds):Promise.resolve({data:[],error:null}),
          prospectIds.length?db.from("prospects").select("id,name,contact_email,outreach_status").in("id",prospectIds):Promise.resolve({data:[],error:null}),
        ]);
        if(leads.error||prospects.error)throw leads.error||prospects.error;
        const lm=new Map((leads.data||[]).map((r:any)=>[r.id,r])),pm=new Map((prospects.data||[]).map((r:any)=>[r.id,r]));
        res.setHeader("Cache-Control","no-store");
        return res.json({page,pageSize,total:count??0,tasks:rows.map((t:any)=>({...t,lead:lm.get(t.lead_id)||null,prospect:pm.get(t.prospect_id)||null}))});
      }catch{return res.status(503).json({error:"Task manager could not load records."});}
    });

}
