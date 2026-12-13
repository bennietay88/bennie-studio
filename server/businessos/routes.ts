import type {Express,Request as ExpressRequest,Response as ExpressResponse,RequestHandler} from "express";
import {getDb} from "./db";
import type {Owner} from "./access";
import {z} from "zod";
import {sameOrigin} from "./access";
import type {SupabaseClient} from "@supabase/supabase-js";
const homeInput=z.discriminatedUnion("action",[z.object({action:z.literal("queue"),businessId:z.string().uuid().nullable(),instruction:z.string().trim().min(1).max(8000)}),z.object({action:z.literal("cancel"),id:z.string().uuid()}),z.object({action:z.literal("retry"),id:z.string().uuid()}),z.object({action:z.literal("updateBusiness"),id:z.string().uuid(),objective:z.string().trim().min(1).max(500),monthlyTarget:z.number().nonnegative().max(100000000).nullable()})]);
import * as analytics from "./analytics";
import * as growth from "./growth";
import * as operations from "./operations";
import * as daily from "./daily";
import * as execution from "./execution";
import * as worker from "./worker";
type VerifiedRequest=ExpressRequest & {user?:{email?:string;id?:string}};
type Handler=(request:Request,owner:Owner)=>Promise<Response>;
function requestFrom(req:ExpressRequest){
 const origin=process.env.NODE_ENV==="production"?"https://app.bennietay.com":req.protocol+"://"+req.get("host");
 const headers=new Headers();for(const key of ["authorization","origin","content-type"]){const v=req.get(key);if(v)headers.set(key,v);}
 return new Request(new URL(req.originalUrl,origin),{method:req.method,headers,...(req.method==="POST"?{body:JSON.stringify(req.body??{})}:{})});
}
async function respond(res:ExpressResponse,response:Response){res.setHeader("Cache-Control","private, no-store");res.status(response.status).json(await response.json());}
export function registerBusinessOSRoutes(app:Express,{authenticate,superAdminOnly,supabaseAdmin}:{authenticate:RequestHandler;superAdminOnly:RequestHandler;supabaseAdmin:SupabaseClient}){
 const attach=(route:string,module:{GET:Handler;POST?:Handler})=>{
  const handler=(method:"GET"|"POST"):RequestHandler=>async(req:VerifiedRequest,res)=>{
   try{
    const db=getDb();if(!db)return res.status(503).json({error:"Business OS database not configured."});
    const email=req.user?.email?.trim().toLowerCase();if(!email)return res.status(403).json({error:"Owner access required."});
    const rows=await db`select id from public.user_accounts where lower(email)=${email} and role='admin' and active limit 2`;
    if(rows.length!==1)return res.status(403).json({error:"Owner access required."});
    const action=module[method];if(!action)return res.status(405).json({error:"Method not supported."});
    await respond(res,await action(requestFrom(req),{userId:String(rows[0].id)}));
   }catch{return res.status(503).json({error:"Business OS unavailable. Check the private data connection."});}
  };
  app.get(route,authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{res.setHeader("Cache-Control","private, no-store");try{if(!req.user?.id)return res.status(403).json({error:"Owner access required."});const {data,error}=await supabaseAdmin.rpc("studio_businessos_read",{p_owner:req.user.id,p_view:route.split("/").pop(),p_options:{days:typeof req.query.days==="string"?req.query.days:undefined,month:typeof req.query.month==="string"?req.query.month:undefined}});if(error||!data)return res.status(503).json({error:"Business OS data unavailable."});return res.status(data.status).json(data.body);}catch{return res.status(503).json({error:"Business OS data unavailable."});}});
  if(module.POST)app.post(route,authenticate,superAdminOnly,async(req:VerifiedRequest,res)=>{res.setHeader("Cache-Control","private, no-store");try{if(!req.user?.id)return res.status(403).json({error:"Owner access required."});if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});const view=route.split("/").pop();const schema=view==="growth"?growth.input:view==="operations"?operations.input:view==="daily"?daily.input:view==="execution"?execution.input:null;if(!schema)return res.status(405).json({error:"Method not supported."});const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid request."});const {data,error}=await supabaseAdmin.rpc("studio_businessos_action",{p_owner:req.user.id,p_view:view,p_action:parsed.data});if(error||!data)return res.status(503).json({error:"Business OS action unavailable."});return res.status(data.status).json(data.body);}catch{return res.status(503).json({error:"Business OS action unavailable."});}});
 };
 const nativeHome:RequestHandler=async(req:VerifiedRequest,res)=>{res.setHeader("Cache-Control","private, no-store");try{if(!req.user?.id)return res.status(403).json({error:"Owner access required."});let action=null;if(req.method==="POST"){if(!sameOrigin(requestFrom(req)))return res.status(403).json({error:"Invalid origin."});const parsed=homeInput.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid request."});action=parsed.data;}const {data,error}=await supabaseAdmin.rpc("studio_businessos_home",{p_owner:req.user.id,p_action:action});if(error||!data)return res.status(503).json({error:"Business OS unavailable."});return res.status(data.status).json(data.body);}catch{return res.status(503).json({error:"Business OS unavailable."});}};
 app.get("/api/businessos",authenticate,superAdminOnly,nativeHome);app.post("/api/businessos",authenticate,superAdminOnly,nativeHome);
attach("/api/businessos/analytics",analytics);attach("/api/businessos/growth",growth);attach("/api/businessos/operations",operations);attach("/api/businessos/daily",daily);attach("/api/businessos/execution",execution);
 app.post("/api/businessos/worker",async(req,res)=>{try{await respond(res,await worker.POST(requestFrom(req)));}catch{res.status(503).json({error:"Worker unavailable."});}});
}
