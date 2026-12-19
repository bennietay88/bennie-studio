import {SALES_DEAL_LIMIT,SALES_EXPERIMENT_LIMIT} from '../src/lib/localCapacity.mjs';
/** Loopback-only operator-owned store. No hosted database writes, email or payment actions. */
import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {z} from "zod";
import {homedir} from "node:os";
import {join} from "node:path";
import {mkdirSync,readFileSync,writeFileSync,renameSync,copyFileSync,constants} from "node:fs";
import {randomUUID} from "node:crypto";
import {stages,channels,deliveryStages,defaultForecast,type OperatingStore,type Deal} from "../src/lib/localSalesOperating.js";
import {malaysiaDate} from "../src/lib/localSalesSprint.js";
import {loadSprintJournal} from "./localSalesSprint.js";
const day=z.string().refine(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s);
const optDay=z.union([z.literal(""),day]);
const money=z.number().finite().min(0).max(1000000).refine(v=>Math.abs(v*100-Math.round(v*100))<1e-5,"Use two decimal places");
const text=(max:number)=>z.string().trim().max(max);
const uuid=z.string().uuid();
const optionalId=z.union([uuid,z.literal("")]);
const receiptSchema=z.object({id:uuid,day,amount:money.refine(v=>v>0),reference:z.string().trim().min(1).max(200)}).strict();
export const forecastSchema=z.object({goal:money,dealValue:money.refine(v=>v>0),margin:z.number().finite().min(1).max(100),fixed:money,conversion:z.number().finite().min(1).max(100)}).strict();
const dealSchema=z.object({id:uuid,name:z.string().trim().min(1).max(160),service:z.string().trim().min(1).max(160),channel:z.enum(channels),stage:z.enum(stages),source:text(800),leadId:optionalId,prospectId:optionalId,quote:money.nullable(),estimatedCost:money.nullable(),actualCost:money.nullable(),costEvidence:text(400),minutes:z.number().int().min(0).max(1000000),acquisitionCost:money,nextAction:text(400),nextDate:optDay,proposal:text(1000),notes:text(3000),lossReason:text(400),delivery:z.enum(deliveryStages),deliveryDue:optDay,deliveryNotes:text(2000),renewalDate:optDay,receipts:z.array(receiptSchema).max(200),createdAt:z.string().datetime({offset:true}),updatedAt:z.string().datetime({offset:true})}).strict();
const dealInput=dealSchema.omit({id:true,createdAt:true,updatedAt:true,receipts:true}).extend({id:optionalId});
const experimentSchema=z.object({id:uuid,name:z.string().trim().min(1).max(160),hypothesis:text(800),channel:z.enum(channels),start:day,end:day,metric:text(200),result:text(1200),decision:text(400)}).strict().refine(x=>x.start<=x.end,"End date precedes start");
const experimentInput=z.object({id:optionalId,name:z.string().trim().min(1).max(160),hypothesis:text(800),channel:z.enum(channels),start:day,end:day,metric:text(200),result:text(1200),decision:text(400)}).strict();
const storeSchema=z.object({version:z.literal(1),revision:z.number().int().nonnegative(),deals:z.array(dealSchema).max(SALES_DEAL_LIMIT),forecast:forecastSchema,experiments:z.array(experimentSchema).max(SALES_EXPERIMENT_LIMIT)}).strict().superRefine((store,ctx)=>{
 const refs=new Set<string>(),ids=new Set<string>();
 const fail=(message:string)=>ctx.addIssue({code:z.ZodIssueCode.custom,message});
 for(const d of store.deals){
  if(ids.has(d.id))fail("Duplicate opportunity");ids.add(d.id);
  if(d.stage==="won"&&(!d.receipts.length||d.quote===null||d.quote<=0))fail("Won requires an agreed positive quote and a recorded payment");
  if(d.stage==="lost"&&!d.lossReason)fail("Record a loss reason");
  if(d.actualCost!==null&&!d.costEvidence)fail("Record actual cost evidence");
  if(d.delivery!=="not_started"&&d.stage!=="won")fail("Delivery is for won opportunities");
  for(const r of d.receipts){const ref=r.reference.trim().toLowerCase();if(refs.has(ref))fail("Duplicate receipt reference");refs.add(ref);if(r.day>malaysiaDate())fail("Future receipt date");}
 }
 if(new Set(store.experiments.map(e=>e.id)).size!==store.experiments.length)fail("Duplicate experiment");
});
const initial=():OperatingStore=>({version:1,revision:0,deals:[],forecast:{...defaultForecast},experiments:[]});
const filename=(dir:string,owner:string)=>join(dir,"sales-operating-"+uuid.parse(owner)+".json");
export function loadOperating(dir:string,owner:string):OperatingStore{try{return storeSchema.parse(JSON.parse(readFileSync(filename(dir,owner),"utf8"))) as OperatingStore;}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return initial();throw Error("Local sales store unreadable; preserve the file.");}}
export function saveOperating(dir:string,owner:string,store:unknown):OperatingStore{const value=storeSchema.parse(store) as OperatingStore;mkdirSync(dir,{recursive:true,mode:0o700});const file=filename(dir,owner),tmp=file+"."+randomUUID();writeFileSync(tmp,JSON.stringify(value,null,2),{mode:0o600,flag:"wx"});renameSync(tmp,file);return value;}
const actionSchema=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("deal"),revision:z.number().int().nonnegative(),deal:dealInput}).strict(),
 z.object({kind:z.literal("receipt"),revision:z.number().int().nonnegative(),dealId:uuid,day,amount:money.refine(v=>v>0),reference:z.string().trim().min(1).max(200)}).strict(),
 z.object({kind:z.literal("remove_receipt"),revision:z.number().int().nonnegative(),dealId:uuid,receiptId:uuid,reason:z.string().trim().min(1).max(400),confirm:z.literal("CORRECT RECEIPT RECORD")}).strict(),
 z.object({kind:z.literal("forecast"),revision:z.number().int().nonnegative(),forecast:forecastSchema}).strict(),
 z.object({kind:z.literal("experiment"),revision:z.number().int().nonnegative(),experiment:experimentInput}).strict(),
 z.object({kind:z.literal("restore"),revision:z.number().int().nonnegative(),backup:z.object({owner:uuid,store:storeSchema}).strict(),confirm:z.literal("RESTORE LOCAL SALES BACKUP")}).strict()
]);
export function applyOperating(current:OperatingStore,body:unknown,owner:string,now=new Date().toISOString()):OperatingStore{
 const action=actionSchema.parse(body);if(action.revision!==current.revision)throw Error("Records changed; refresh before saving.");
 let next:OperatingStore=structuredClone(current);
 if(action.kind==="restore"){if(action.backup.owner!==owner)throw Error("Backup belongs to another owner.");next=action.backup.store as OperatingStore;}
 else if(action.kind==="deal"){
  const d=action.deal,old=next.deals.find(x=>x.id===d.id);if(d.id&&!old)throw Error("Opportunity not found.");
  const row=dealSchema.parse({...d,id:old?.id||randomUUID(),receipts:old?.receipts||[],createdAt:old?.createdAt||now,updatedAt:now}) as Deal;
  next.deals=next.deals.filter(x=>x.id!==row.id).concat(row);
 }else if(action.kind==="receipt"||action.kind==="remove_receipt"){
  const d=next.deals.find(x=>x.id===action.dealId);if(!d)throw Error("Opportunity not found.");
  if(action.kind==="receipt"){d.receipts.push({id:randomUUID(),day:action.day,amount:action.amount,reference:action.reference});}
  else{if(!d.receipts.some(r=>r.id===action.receiptId))throw Error("Receipt not found.");d.receipts=d.receipts.filter(r=>r.id!==action.receiptId);d.notes=(d.notes+"\nReceipt record corrected: "+action.reason).slice(-3000);if(d.stage==="won"&&!d.receipts.length){d.stage="payment_pending";d.delivery="not_started";}}
  d.updatedAt=now;
 }else if(action.kind==="forecast")next.forecast=action.forecast;
 else if(action.kind==="experiment"){const x=action.experiment;if(x.id&&!next.experiments.some(e=>e.id===x.id))throw Error("Experiment not found.");const row={...x,id:x.id||randomUUID()};next.experiments=next.experiments.filter(e=>e.id!==row.id).concat(row);}
 next.revision=current.revision+1;
 return storeSchema.parse(next) as OperatingStore;
}
export function registerLocalSalesOperating({app,db,authenticate,rateLimit,dir=join(homedir(),".config","bennie-studio")}:{app:Express;db:SupabaseClient;authenticate:RequestHandler;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>RequestHandler;dir?:string}){
 const base="/api/local-workspace/operating";
 app.get(base+"/crm",authenticate,rateLimit({windowMs:60000,max:40,keyPrefix:"local-operating-crm-search"}),async(req:any,res)=>{
  try{
   const kind=String(req.query.kind||""),id=String(req.query.id||""),q=String(req.query.q||"").trim().slice(0,100).replace(/[^\p{L}\p{N}\s@.+-]/gu," ").trim();
   if(!["lead","prospect"].includes(kind)||(id&&!uuid.safeParse(id).success)||(!id&&q.length<2))return res.status(400).json({error:"Choose a record type and enter at least two characters of its name."});
   let query=kind==="lead"?db.from("leads").select("id,name,raw_fields,source_page"):db.from("prospects").select("id,name,industry").is("deleted_at",null).is("archived_at",null);
   if(id)query=query.eq("id",id);else query=query.ilike("name","%"+q+"%");
   const {data,error}=await query.order("name").limit(15);if(error)throw error;
   const records=(data||[]).map((r:any)=>({id:r.id,name:String(r.name||"Unnamed record").slice(0,160),service:kind==="lead"?String(r.raw_fields?.service||r.raw_fields?.selectedProduct||r.raw_fields?.leadType||"Website enquiry").replaceAll("_"," ").slice(0,160):"Website services",source:kind==="lead"?String(r.source_page||"").split("?")[0].slice(0,800):"",kind}));
   return res.json({records});
  }catch{return res.status(503).json({error:"Local CRM search unavailable."});}
 });
 app.get(base,authenticate,(req:any,res)=>{try{return res.json({store:loadOperating(dir,req.user.id),owner:req.user.id});}catch{return res.status(503).json({error:"Local sales records unreadable. Preserve your existing file."});}});
 app.get(base+"/journal",authenticate,(req:any,res)=>{try{return res.json(loadSprintJournal(dir,req.user.id));}catch{return res.status(503).json({error:"Sprint journal unavailable."});}});
 app.post(base,authenticate,(req:any,res)=>{try{
  const current=loadOperating(dir,req.user.id),next=applyOperating(current,req.body,req.user.id);
  // Retain an owner-private pre-restore copy. Never erase the only saved store.
  if(req.body.kind==="restore"){const file=filename(dir,req.user.id);try{copyFileSync(file,file+".before-restore-"+randomUUID(),constants.COPYFILE_EXCL);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
  return res.json({store:saveOperating(dir,req.user.id,next),owner:req.user.id});
 }catch(e){return res.status(409).json({error:e instanceof z.ZodError?e.issues[0]?.message||"Invalid record":e instanceof Error&&["Records changed; refresh before saving.","Backup belongs to another owner.","Opportunity not found.","Receipt not found.","Experiment not found."].includes(e.message)?e.message:"Local update not saved. Check record validation and file access."});}});
}
