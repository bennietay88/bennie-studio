import type { Express,Response } from "express";
import { z } from "zod";
import { readSiteEnvelope,siteSchema } from "../../src/lib/portfolioSite.js";
import { validateRecord,kindSchema } from "./contract.js";
const TABLE="portfolio_cms_records",REVISIONS="portfolio_cms_revisions",ID="site-layout",BUCKET="portfolio-showcase-media";
type Dependencies={supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any};
const fail=(res:Response,code:number,error:string)=>res.status(code).json({error});
const noStore=(res:Response)=>res.setHeader("Cache-Control","no-store");
export function readRecordEnvelope(raw:Record<string,unknown>){return raw.editorVersion===1?{draft:raw.draft as Record<string,unknown>||{},published:raw.published as Record<string,unknown>|null||null}:{draft:raw,published:raw.published===true&&raw.approvedForPublication===true?raw:null};}
export function registerPortfolioSiteRoutes(app:Express,{supabaseAdmin:db,authenticate,superAdminOnly,rateLimit}:Dependencies){
 const admin=[authenticate,superAdminOnly];
 const read=()=>db.from(TABLE).select("*").eq("kind","settings").eq("record_id",ID).maybeSingle();
 app.get("/api/public/portfolio-cms/site",rateLimit({windowMs:60000,max:240,keyPrefix:"portfolio-public-site"}),async(_req,res)=>{
  const {data,error}=await read();if(error){noStore(res);return fail(res,503,"Site content unavailable");}
  const envelope=readSiteEnvelope(data?.data);res.setHeader("Cache-Control","public, max-age=15, stale-while-revalidate=30");
  return res.json({site:envelope.published,publishedAt:envelope.publishedAt,revision:data?.revision||0});
 });
 app.get("/api/admin/portfolio-cms/site",...admin,async(_req,res)=>{
  noStore(res);const {data,error}=await read();if(error)return fail(res,503,"Site editor unavailable");
  return res.json({...readSiteEnvelope(data?.data),revision:data?.revision||0,updatedAt:data?.updated_at||null});
 });
 app.put("/api/admin/portfolio-cms/site",...admin,async(req:any,res:Response)=>{
  noStore(res);const parsed=z.object({revision:z.number().int().nonnegative(),action:z.enum(["save","publish"]),site:siteSchema}).strict().safeParse(req.body);
  if(!parsed.success)return fail(res,400,parsed.error.issues.map(i=>i.path.join(".")+": "+i.message).slice(0,5).join("; "));
  const {revision,action,site}=parsed.data;if(Buffer.byteLength(JSON.stringify(site))>44000)return fail(res,413,"Site document exceeds 44 KB; shorten content or split large articles.");
  const {data:current,error}=await read();if(error)return fail(res,503,"Could not read current site");
  if((current?.revision||0)!==revision)return fail(res,409,"Content changed in another session. Reload before saving.");
  const envelope=readSiteEnvelope(current?.data);const next={draft:site,published:action==="publish"?site:envelope.published,publishedAt:action==="publish"?new Date().toISOString():envelope.publishedAt};
  const row={kind:"settings",record_id:ID,data:next,updated_by:req.user.id};
  const query=revision===0?db.from(TABLE).insert(row):db.from(TABLE).update({data:next,updated_by:req.user.id}).eq("kind","settings").eq("record_id",ID).eq("revision",revision);
  const result=await query.select("revision,updated_at").maybeSingle();
  if(result.error?.code==="23505"||(!result.error&&!result.data))return fail(res,409,"Content changed. Reload before saving.");
  if(result.error)return fail(res,503,"Site changes could not be saved");
  return res.json({...next,revision:result.data.revision,updatedAt:result.data.updated_at});
 });
 app.get("/api/admin/portfolio-cms/site/revisions",...admin,async(_req,res)=>{
  noStore(res);const {data,error}=await db.from(REVISIONS).select("revision,data,updated_at").eq("kind","settings").eq("record_id",ID).order("revision",{ascending:false}).limit(20);
  return error?fail(res,503,"History unavailable"):res.json({revisions:(data||[]).map((r:any)=>({revision:r.revision,updatedAt:r.updated_at,...readSiteEnvelope(r.data)}))});
 });
 app.put("/api/admin/portfolio-cms/editor-record/:kind/:id",...admin,async(req:any,res:Response)=>{
  noStore(res);const kind=kindSchema.safeParse(req.params.kind),id=String(req.params.id||"");
  const parsed=z.object({revision:z.number().int().nonnegative(),action:z.enum(["save","publish","unpublish"]),data:z.record(z.string(),z.unknown())}).strict().safeParse(req.body);
  if(!kind.success||!["portfolio","testimonials"].includes(kind.data)||!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(id)||!parsed.success)return fail(res,400,"Invalid content record");
  const {revision,action,data:input}=parsed.data;
  const {data:current,error}=await db.from(TABLE).select("*").eq("kind",kind.data).eq("record_id",id).maybeSingle();
  if(error)return fail(res,503,"Current content unavailable");if((current?.revision||0)!==revision)return fail(res,409,"Record changed. Reload.");
  const previous=readRecordEnvelope(current?.data||{});let draft:Record<string,unknown>={...input,id,published:false,approvedForPublication:false};let published=previous.published;
  if(action==="publish"){try{published=validateRecord(kind.data,id,{...input,id,published:true,approvedForPublication:input.approvedForPublication===true});draft={...published};}catch(e){return fail(res,400,e instanceof Error?e.message.slice(0,500):"Invalid approved content");}}
  if(action==="unpublish")published=null;
  const next={editorVersion:1,draft,published};if(Buffer.byteLength(JSON.stringify(next))>95000)return fail(res,413,"Record too large");
  const row={kind:kind.data,record_id:id,data:next,updated_by:req.user.id};const q=revision===0?db.from(TABLE).insert(row):db.from(TABLE).update({data:next,updated_by:req.user.id}).eq("kind",kind.data).eq("record_id",id).eq("revision",revision);
  const result=await q.select("*").maybeSingle();if(result.error?.code==="23505"||(!result.error&&!result.data))return fail(res,409,"Record changed. Reload.");if(result.error)return fail(res,503,"Save failed");
  return res.json({record:result.data});
 });
 app.get("/api/admin/portfolio-cms/media",...admin,async(_req,res)=>{
  noStore(res);const bucket=await db.storage.getBucket(BUCKET);if(bucket.error){if(bucket.error.statusCode==="404"||/not found/i.test(bucket.error.message||""))return res.json({assets:[]});return fail(res,503,"Media library unavailable");}
  const {data,error}=await db.storage.from(BUCKET).list("",{limit:500,sortBy:{column:"created_at",order:"desc"}});
  if(error)return fail(res,503,"Media library unavailable");return res.json({assets:(data||[]).filter((x:any)=>x.id).map((x:any)=>({name:x.name,url:db.storage.from(BUCKET).getPublicUrl(x.name).data.publicUrl,createdAt:x.created_at,size:x.metadata?.size||0}))});
 });
}
