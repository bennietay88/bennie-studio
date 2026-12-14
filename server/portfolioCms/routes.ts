import type { Express,Request,Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { registerPortfolioSiteRoutes } from "./siteRoutes.js";
import { kindSchema,recordId,validateRecord,publicContent,eventContract,type CmsRow,type Kind } from "./contract.js";
type Dependencies={supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any};
const TABLE="portfolio_cms_records",REVISIONS="portfolio_cms_revisions",ORIGIN="https://portfolio.bennietay.com",BUCKET="portfolio-showcase-media";
const status=(res:Response,code:number,error:string)=>res.status(code).json({error});
const cache=(res:Response)=>{res.setHeader("Cache-Control","public, max-age=30, stale-while-revalidate=60");res.setHeader("Vercel-CDN-Cache-Control","public, s-maxage=30, stale-while-revalidate=60");};
const noStore=(res:Response)=>res.setHeader("Cache-Control","no-store");
function cors(req:Request,res:Response,next:()=>void){
 res.setHeader("Vary","Origin");
 if(req.headers.origin!==ORIGIN){status(res,403,"Origin not allowed");return;}
 res.setHeader("Access-Control-Allow-Origin",ORIGIN);
 res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
 res.setHeader("Access-Control-Allow-Headers","Content-Type");
 next();
}
function imageType(buffer:Buffer){
 if(buffer.length>=8&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {mime:"image/png",ext:"png"};
 if(buffer.length>=3&&buffer[0]===255&&buffer[1]===216&&buffer[2]===255)return {mime:"image/jpeg",ext:"jpg"};
 if(buffer.length>=12&&buffer.toString("ascii",0,4)==="RIFF"&&buffer.toString("ascii",8,12)==="WEBP")return {mime:"image/webp",ext:"webp"};
 return null;
}
export function registerPortfolioCmsRoutes(app:Express,{supabaseAdmin:db,authenticate,superAdminOnly,rateLimit}:Dependencies){
 registerPortfolioSiteRoutes(app,{supabaseAdmin:db,authenticate,superAdminOnly,rateLimit});
 const admin=[authenticate,superAdminOnly];
 const publicLimiter=rateLimit({windowMs:60000,max:120,keyPrefix:"portfolio-public-cms"});
 app.get("/api/public/portfolio-cms/health",publicLimiter,async(_req,res)=>{
  noStore(res);
  const {data,error}=await db.from(TABLE).select("record_id").eq("kind","settings").eq("record_id","global").maybeSingle();
  if(error||!data)return res.status(503).json({status:"error",database:{type:"supabase",healthy:false}});
  return res.json({status:"ok",database:{type:"supabase",healthy:true}});
 });
 app.get("/api/public/portfolio-cms/:kind",publicLimiter,async(req,res)=>{
  const kind=kindSchema.safeParse(req.params.kind);
  if(!kind.success||kind.data==="demo")return status(res,404,"Unknown public content collection");
  try{
   let query=db.from(TABLE).select("kind,record_id,data,revision,updated_at").order("record_id").limit(1000);
   query=kind.data==="settings"?query.in("kind",["settings","demo"]):query.eq("kind",kind.data);
   const {data,error}=await query;
   if(error)throw error;
   const output=publicContent(kind.data,data||[]);
   cache(res);return res.json(output);
  }catch{noStore(res);return status(res,503,"Portfolio content is temporarily unavailable");}
 });
 app.get("/api/admin/portfolio-cms",...admin,async(_req,res)=>{
  noStore(res);const {data,error}=await db.from(TABLE).select("*").neq("record_id","site-layout").order("kind").order("record_id").limit(1000);
  return error?status(res,503,"Portfolio CMS unavailable"):res.json({records:data||[]});
 });
 app.get("/api/admin/portfolio-cms/revisions/:kind/:id",...admin,async(req,res)=>{
  noStore(res);const kind=kindSchema.safeParse(req.params.kind),id=recordId.safeParse(req.params.id);
  if(!kind.success||!id.success)return status(res,400,"Invalid record");
  const {data,error}=await db.from(REVISIONS).select("revision,data,updated_at").eq("kind",kind.data).eq("record_id",id.data).order("revision",{ascending:false}).limit(20);
  return error?status(res,503,"Revision history unavailable"):res.json({revisions:data||[]});
 });
 app.put("/api/admin/portfolio-cms/:kind/:id",...admin,async(req:any,res:Response)=>{
  noStore(res);const kind=kindSchema.safeParse(req.params.kind),id=recordId.safeParse(req.params.id);
  const body=z.object({revision:z.number().int().nonnegative(),data:z.unknown()}).strict().safeParse(req.body);
  if(!kind.success||!id.success||!body.success)return status(res,400,"Invalid CMS record");
  let data:Record<string,unknown>;try{data=validateRecord(kind.data,id.data,body.data.data);}catch(e){return status(res,400,e instanceof Error?e.message.slice(0,500):"Invalid content");}
  const row={kind:kind.data,record_id:id.data,data,updated_by:req.user.id};
  const query=body.data.revision===0?db.from(TABLE).insert(row):db.from(TABLE).update({data,updated_by:req.user.id}).eq("kind",kind.data).eq("record_id",id.data).eq("revision",body.data.revision);
  const result=await query.select("*").maybeSingle();
  if(result.error?.code==="23505"||(!result.error&&!result.data))return status(res,409,"Record changed. Reload before saving.");
  if(result.error)return status(res,503,"Content could not be saved");
  return res.json({record:result.data});
 });
 app.post("/api/admin/portfolio-cms/import",...admin,async(req:any,res:Response)=>{
  noStore(res);const body=z.object({records:z.array(z.object({kind:kindSchema,id:recordId,data:z.unknown()})).max(100),dryRun:z.boolean()}).strict().safeParse(req.body);
  if(!body.success)return status(res,400,"Invalid backup import");
  const records=[];const seen=new Set<string>();
  try{for(const r of body.data.records){const key=r.kind+":"+r.id;if(seen.has(key))throw new Error("Duplicate backup record: "+key);seen.add(key);records.push({kind:r.kind,record_id:r.id,data:validateRecord(r.kind,r.id,r.data),updated_by:req.user.id});}}catch(e){return status(res,400,e instanceof Error?e.message.slice(0,500):"Invalid backup");}
  const {data:existing,error}=await db.from(TABLE).select("kind,record_id").limit(1000);
  if(error)return status(res,503,"Could not check existing content");
  const existingKeys=new Set((existing||[]).map((r:CmsRow)=>r.kind+":"+r.record_id));const fresh=records.filter(r=>!existingKeys.has(r.kind+":"+r.record_id));
  if(body.data.dryRun)return res.json({validated:records.length,importable:fresh.length,skipped:records.length-fresh.length});
  if(!fresh.length)return res.json({imported:0,skipped:records.length});
  const result=await db.from(TABLE).insert(fresh).select("record_id");
  if(result.error)return status(res,result.error.code==="23505"?409:503,"Import not saved; existing records preserved");
  return res.json({imported:result.data?.length||0,skipped:records.length-fresh.length});
 });
 app.post("/api/admin/portfolio-cms/media",...admin,rateLimit({windowMs:60000,max:10,keyPrefix:"portfolio-media-upload"}),async(req,res)=>{
  noStore(res);const body=z.object({base64:z.string().min(1).max(820000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().safeParse(req.body);
  if(!body.success)return status(res,400,"Invalid image");
  const bytes=Buffer.from(body.data.base64,"base64"),type=imageType(bytes);
  if(!type||bytes.length>600000)return status(res,400,"Use a PNG, JPEG or WebP under 600 KB");
  let bucket=await db.storage.getBucket(BUCKET);
  if(bucket.error){const created=await db.storage.createBucket(BUCKET,{public:true,fileSizeLimit:600000,allowedMimeTypes:["image/png","image/jpeg","image/webp"]});if(created.error)return status(res,503,"Could not initialize portfolio media");bucket=await db.storage.getBucket(BUCKET);}
  if(bucket.error||bucket.data?.public!==true)return status(res,503,"Public portfolio asset bucket is not available");
  const file=randomUUID()+"."+type.ext;
  const uploaded=await db.storage.from(BUCKET).upload(file,bytes,{contentType:type.mime,upsert:false,cacheControl:"31536000"});
  if(uploaded.error)return status(res,503,"Media upload failed");
  return res.json({url:db.storage.from(BUCKET).getPublicUrl(file).data.publicUrl});
 });
 app.options("/api/public/portfolio-events",cors,(_req,res)=>res.status(204).end());
 app.post("/api/public/portfolio-events",cors,rateLimit({windowMs:60000,max:90,keyPrefix:"portfolio-events"}),async(req,res)=>{
  noStore(res);const event=eventContract.safeParse(req.body);if(!event.success)return status(res,400,"Invalid analytics event");
  const {error}=await db.from("tracking_events").insert({event_type:event.data.event,source_platform:"portfolio",source_page:event.data.path,metadata:event.data.metadata});
  return error?status(res,503,"Tracking unavailable"):res.status(202).json({success:true});
 });
 app.get("/api/admin/portfolio-cms/metrics",...admin,async(_req,res)=>{
  noStore(res);const since=new Date(Date.now()-30*86400000).toISOString();
  const events=["portfolio_view","project_view","template_viewed","portfolio_cta_click","portfolio_lead_submit","portfolio_lead_success","portfolio_lead_error"];
  const results=await Promise.all(events.map(event=>db.from("tracking_events").select("id",{count:"exact",head:true}).eq("source_platform","portfolio").eq("event_type",event).gte("created_at",since)));
  const leads=await db.from("leads").select("id",{count:"exact",head:true}).eq("source","portfolio").gte("created_at",since);
  const recent=await db.from("tracking_events").select("event_type,metadata").eq("source_platform","portfolio").in("event_type",["project_view","template_viewed","template_card_clicked","demo_engagement"]).gte("created_at",since).order("created_at",{ascending:false}).limit(1000);
  if(leads.error||recent.error||results.some(r=>r.error))return status(res,503,"Portfolio reporting unavailable");
  const projects:Record<string,number>={};for(const r of recent.data||[]){const id=r.metadata?.project||r.metadata?.template;if(typeof id==="string"&&/^[a-z0-9_-]{1,120}$/.test(id))projects[id]=(projects[id]||0)+1;}
  return res.json({since,leads:leads.count||0,events:Object.fromEntries(events.map((event,i)=>[event,results[i].count||0])),projectInteractions:projects,sampleSize:recent.data?.length||0});
 });
}
