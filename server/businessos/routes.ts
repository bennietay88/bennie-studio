import type {Express,Request as ExpressRequest,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {sameOrigin,workerAuthorized} from "./access.js";
import {homeInput,growthInput,operationsInput,dailyInput,executionInput,workerInput,intelligenceInput,messagingInput} from "./schemas.js";\nimport {scanCompetitorWatchlists} from "./competitorMonitor.js";
type VerifiedRequest=ExpressRequest & {user?:{id?:string}};
function requestFrom(req:ExpressRequest){
 const origin=process.env.NODE_ENV==="production"?"https://app.bennietay.com":req.protocol+"://"+req.get("host");
 const headers=new Headers();for(const key of ["authorization","origin","content-type"]){const v=req.get(key);if(v)headers.set(key,v);}
 return new Request(new URL(req.originalUrl,origin),{method:req.method,headers,...(req.method==="POST"?{body:JSON.stringify(req.body??{})}:{})});
}
export function registerBusinessOSRoutes(app:Express,{authenticate,superAdminOnly,supabaseAdmin}:{authenticate:RequestHandler;superAdminOnly:RequestHandler;supabaseAdmin:SupabaseClient}){
 const attach=(route:string,view:string,schema?:typeof homeInput|typeof growthInput|typeof operationsInput|typeof dailyInput|typeof executionInput)=>{
  const handler:RequestHandler=async(req:VerifiedRequest,res)=>{
   res.setHeader("Cache-Control","private, no-store");
   try{
    const owner=req.user?.id;if(!owner)return res.status(403).json({error:"Owner access required."});
    let action=null;
    if(req.method==="POST"){
      if(!schema)return res.status(405).json({error:"Method not supported."});
      if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});
      const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid request."});action=parsed.data;
    }
    const result=view==="home"?await supabaseAdmin.rpc("studio_businessos_home",{p_owner:owner,p_action:action}):req.method==="GET"?await supabaseAdmin.rpc("studio_businessos_read",{p_owner:owner,p_view:view,p_options:{days:typeof req.query.days==="string"?req.query.days:undefined,month:typeof req.query.month==="string"?req.query.month:undefined}}):await supabaseAdmin.rpc("studio_businessos_action",{p_owner:owner,p_view:view,p_action:action});
    if(result.error||!result.data)return res.status(503).json({error:"Business OS unavailable."});return res.status(result.data.status).json(result.data.body);
   }catch{return res.status(503).json({error:"Business OS unavailable."});}
  };
  app.get(route,authenticate,superAdminOnly,handler);
  if(schema)app.post(route,authenticate,superAdminOnly,handler);
 };



 app.get("/api/businessos/inbox",authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{const owner=req.user?.id;if(!owner)return res.status(403).json({error:"Owner access required."});const result=await supabaseAdmin.rpc("studio_businessos_messaging_inbox",{p_owner:owner});if(result.error||!result.data)return res.status(503).json({error:"Messaging inbox unavailable."});if(result.data.error)return res.status(403).json({error:result.data.error});return res.json(result.data);}catch{return res.status(503).json({error:"Messaging inbox unavailable."});}
 });
 app.post("/api/businessos/inbox",authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{const owner=req.user?.id;if(!owner)return res.status(403).json({error:"Owner access required."});if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});const parsed=messagingInput.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid request."});const result=await supabaseAdmin.rpc("studio_businessos_messaging_action",{p_owner:owner,p_action:parsed.data});if(result.error||!result.data)return res.status(503).json({error:"Messaging action unavailable."});return res.status(result.data.status||200).json(result.data.body||{ok:true});}catch{return res.status(503).json({error:"Messaging action unavailable."});}
 });
\n app.post("/api/businessos/intelligence/scan-competitors",authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   if(!req.user?.id)return res.status(403).json({error:"Owner access required."});
   if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});
   const result=await scanCompetitorWatchlists(supabaseAdmin,5);
   return res.json(result);
  }catch{return res.status(503).json({error:"Competitor monitoring unavailable."});}
 });
\n app.get("/api/businessos/intelligence",authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   const owner=req.user?.id;if(!owner)return res.status(403).json({error:"Owner access required."});
   const result=await supabaseAdmin.rpc("studio_businessos_intelligence",{p_owner:owner});
   if(result.error||!result.data)return res.status(503).json({error:"Growth intelligence unavailable."});
   if(result.data.error)return res.status(403).json({error:result.data.error});
   return res.json(result.data);
  }catch{return res.status(503).json({error:"Growth intelligence unavailable."});}
 });
 app.post("/api/businessos/intelligence",authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{
   const owner=req.user?.id;if(!owner)return res.status(403).json({error:"Owner access required."});
   if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});
   const parsed=intelligenceInput.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid request."});
   const result=await supabaseAdmin.rpc("studio_businessos_intelligence_action",{p_owner:owner,p_action:parsed.data});
   if(result.error||!result.data)return res.status(503).json({error:"Growth intelligence action unavailable."});
   return res.status(result.data.status||200).json(result.data.body||{ok:true});
  }catch{return res.status(503).json({error:"Growth intelligence action unavailable."});}
 });
\n attach("/api/businessos","home",homeInput);attach("/api/businessos/analytics","analytics");attach("/api/businessos/growth","growth",growthInput);attach("/api/businessos/operations","operations",operationsInput);attach("/api/businessos/daily","daily",dailyInput);attach("/api/businessos/execution","execution",executionInput);
 app.post("/api/businessos/worker",async(req,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{if(!workerAuthorized(requestFrom(req)))return res.status(401).json({error:"Worker authentication required."});const parsed=workerInput.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid worker request."});const {data,error}=await supabaseAdmin.rpc("studio_businessos_worker",{p_action:parsed.data,p_paused:process.env.BUSINESSOS_WORKER_PAUSED!=="false"});if(error||!data)return res.status(503).json({error:"Worker unavailable."});return res.status(data.status).json(data.body);}catch{return res.status(503).json({error:"Worker unavailable."});}
 });
}
