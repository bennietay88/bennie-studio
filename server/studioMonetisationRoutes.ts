import type {Express} from "express";
import {z} from "zod";
import {recoverStudioEnquiries,studioMonetisationSnapshot,studioMonetisationHistory,recordStudioMonetisationDay,studioResearchQueue} from "./studioMonetisation.js";
import {studioArticleInput,createStudioArticleDraft} from "./studioArticleDraft.js";
import {studioDailySalesQueue,dailyOutcomeSchema,recordDailySalesOutcome} from "./studioDailySalesWork.js";
import {searchGooglePlaces} from "./googlePlaces.js";
type Deps={app:Express;authenticate:any;superAdminOnly:any;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string;key?:(req:any)=>string})=>any;supabaseAdmin:any;getClientIp:(req:any)=>string};
const confirmation=z.object({confirm:z.literal(true)}).strict();
const discoveryInput=z.object({query:z.string().trim().min(5).max(160),confirm:z.literal(true)}).strict();
export function registerStudioMonetisationRoutes({app,authenticate,superAdminOnly,rateLimit,supabaseAdmin:db,getClientIp}:Deps){
 const gate=(name:string,max:number,windowMs=60000)=>[authenticate,superAdminOnly,rateLimit({windowMs,max,keyPrefix:"studio-monetisation-"+name,key:req=>req.user?.id||getClientIp(req)})];
 app.get("/api/admin/monetisation/daily-work",...gate("daily-read",30),async(_req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  try{return res.json(await studioDailySalesQueue(db));}catch{return res.status(503).json({error:"Daily sales queue unavailable"});}
 });
 app.post("/api/admin/monetisation/daily-work/outcome",...gate("daily-outcome",30),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  const input=dailyOutcomeSchema.safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"Supply a current work item, outcome and specific note (10–700 characters)."});
  try{return res.status(201).json({log:await recordDailySalesOutcome(db,req.user.id,input.data)});}
  catch(e:any){const reason=String(e?.message||"");return res.status(["DAY_CHANGED","WORK_ITEM_CHANGED","COMPLETE_IN_SOURCE"].includes(reason)?409:503).json({error:reason==="DAY_CHANGED"?"Malaysia date changed. Refresh the queue.":reason==="WORK_ITEM_CHANGED"?"Work item changed. Refresh the queue.":reason==="COMPLETE_IN_SOURCE"?"Complete real CRM work in its source workflow.":"Work log unavailable; no outcome was saved."});}
 });
 app.get("/api/admin/monetisation/workspace",...gate("read",12),async(_req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  try{
   const [snapshot,queue,history]=await Promise.allSettled([studioMonetisationSnapshot(db),studioResearchQueue(db),studioMonetisationHistory(db)]);
   return res.json({snapshot:snapshot.status==="fulfilled"?snapshot.value:null,queue:queue.status==="fulfilled"?queue.value:null,history:history.status==="fulfilled"?history.value:null,discoveryConfigured:Boolean(process.env.GOOGLE_PLACES_API_KEY||process.env.GOOGLE_MAPS_API_KEY)});
  }catch{return res.status(503).json({error:"Commercial workspace unavailable"});}
 });
 app.post("/api/admin/monetisation/run-internal",...gate("internal",3,3600000),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  if(!confirmation.safeParse(req.body).success)return res.status(400).json({error:"Confirm internal enquiry recovery and snapshot recording"});
  try{
   const recovery=await recoverStudioEnquiries(db);
   const snapshot=await studioMonetisationSnapshot(db);
   let history:{status:string};
   try{history=await recordStudioMonetisationDay(db,snapshot);}catch{history={status:"unavailable"};}
   return res.json({recovery,snapshot,history});
  }catch{return res.status(503).json({error:"Internal run incomplete; inspect existing tasks before retrying. No emails were sent."});}
 });
 app.post("/api/admin/monetisation/article-draft",...gate("article",1,3600000),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  const input=studioArticleInput.safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"Supply a title, audience, two to eight HTTPS evidence sources with reviewed facts, and confirmation."});
  try{return res.status(201).json(await createStudioArticleDraft(db,input.data,req.user.id));}
  catch(e:any){return res.status(502).json({error:["ARTICLE_PROVIDER_NOT_CONFIGURED","ARTICLE_LENGTH_OR_STRUCTURE","ARTICLE_DRAFT_SAVE_FAILED","ARTICLE_PROVENANCE_UNAVAILABLE","ARTICLE_LOOKUP_UNAVAILABLE","INVALID_ARTICLE_SLUG"].includes(e?.message)?e.message:"Article generation failed. No article was published."});}
 });
 app.post("/api/admin/monetisation/discover",...gate("discovery",2,3600000),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","no-store");
  const input=discoveryInput.safeParse(req.body);
  if(!input.success)return res.status(400).json({error:"Confirm a specific business search query"});
  try{
   const candidates=await searchGooglePlaces(input.data.query);
   // Transient provider display only. No contact data stored, no import or qualification inferred.
   return res.json({candidates:candidates.map(p=>({placeId:p.placeId,name:p.displayName,location:p.formattedAddress,source:p.googleMapsUri})),provider:"google_places",requiresIndependentReview:true});
  }catch(e:any){return res.status(e?.message==="GOOGLE_PLACES_NOT_CONFIGURED"?503:502).json({error:e?.message==="GOOGLE_PLACES_NOT_CONFIGURED"?"Discovery provider not configured":"Discovery search unavailable"});}
 });
}
