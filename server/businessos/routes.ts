import type {Express,Request as ExpressRequest,Response as ExpressResponse,RequestHandler} from "express";
import {getDb} from "./db";
import type {Owner} from "./access";
import * as home from "./home";
import * as analytics from "./analytics";
import * as growth from "./growth";
import * as operations from "./operations";
import * as daily from "./daily";
import * as execution from "./execution";
import * as worker from "./worker";
type VerifiedRequest=ExpressRequest & {user?:{email?:string}};
type Handler=(request:Request,owner:Owner)=>Promise<Response>;
function requestFrom(req:ExpressRequest){
 const origin=process.env.NODE_ENV==="production"?"https://app.bennietay.com":req.protocol+"://"+req.get("host");
 const headers=new Headers();for(const key of ["authorization","origin","content-type"]){const v=req.get(key);if(v)headers.set(key,v);}
 return new Request(new URL(req.originalUrl,origin),{method:req.method,headers,...(req.method==="POST"?{body:JSON.stringify(req.body??{})}:{})});
}
async function respond(res:ExpressResponse,response:Response){res.setHeader("Cache-Control","private, no-store");res.status(response.status).json(await response.json());}
export function registerBusinessOSRoutes(app:Express,{authenticate,superAdminOnly}:{authenticate:RequestHandler;superAdminOnly:RequestHandler}){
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
  app.get(route,authenticate,superAdminOnly,handler("GET"));
  if(module.POST)app.post(route,authenticate,superAdminOnly,handler("POST"));
 };
 attach("/api/businessos",home);attach("/api/businessos/analytics",analytics);attach("/api/businessos/growth",growth);attach("/api/businessos/operations",operations);attach("/api/businessos/daily",daily);attach("/api/businessos/execution",execution);
 app.post("/api/businessos/worker",async(req,res)=>{try{await respond(res,await worker.POST(requestFrom(req)));}catch{res.status(503).json({error:"Worker unavailable."});}});
}
