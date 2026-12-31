import type {Express,RequestHandler} from "express";
import type {SupabaseClient} from "@supabase/supabase-js";
import {z} from "zod";
import {CRM_PACKAGES,CRM_SERVICES,CRM_SOURCES,CRM_STAGES} from "../src/lib/crmLabels.js";
const allowed=(keys:readonly string[])=>z.string().refine(s=>keys.includes(s));
const filters=z.object({search:z.string().trim().max(200).optional(),kind:allowed(["all","lead","prospect"]).optional(),service:allowed(["all",...CRM_SERVICES.map(x=>x[0])]).optional(),package:allowed(["all",...CRM_PACKAGES.map(x=>x[0])]).optional(),source:allowed(["all",...CRM_SOURCES.map(x=>x[0])]).optional(),stage:allowed(["all",...CRM_STAGES]).optional(),due:z.enum(["true","false"]).optional(),offset:z.coerce.number().int().min(0).max(100000).default(0),limit:z.coerce.number().int().min(1).max(100).default(50)}).strict();
const labelInput=z.object({kind:z.enum(["lead","prospect"]),id:z.string().uuid(),package:allowed(CRM_PACKAGES.map(x=>x[0])),tags:z.array(z.string().trim().min(1).max(50)).max(12)}).strict();
export function registerUnifiedCrmRoutes(app:Express,{authenticate,superAdminOnly,supabaseAdmin}:{authenticate:RequestHandler;superAdminOnly:RequestHandler;supabaseAdmin:SupabaseClient}){
 app.get("/api/admin/crm",authenticate,superAdminOnly,async(req:any,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  const parsed=filters.safeParse(req.query);if(!parsed.success)return res.status(400).json({error:"Invalid CRM filters."});
  try{const {data,error}=await supabaseAdmin.rpc("studio_crm_list",{p_owner:req.user.id,p_filters:parsed.data});if(error||!data)return res.status(503).json({error:"CRM data unavailable."});return res.status(data.status).json(data.body);}catch{return res.status(503).json({error:"CRM data unavailable."});}
 });
 app.patch("/api/admin/crm/labels",authenticate,superAdminOnly,async(req:any,res)=>{
  res.setHeader("Cache-Control","private, no-store");
  const origin=req.get("origin");
  const localAddress=["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress||"");
  const localHost=["127.0.0.1","localhost","[::1]"].includes(req.hostname);
  // Accept the exact origin serving this request. Production may be reached
  // through the canonical domain or another verified Vercel project alias; a
  // hard-coded host check incorrectly rejects legitimate same-origin PATCHes.
  const sameRequestOrigin=(()=>{
    if(!origin)return false;
    try{
      const protocol=process.env.NODE_ENV==="production"?"https:":req.protocol+":";
      const requestHost=String(req.get("host")||"").toLowerCase();
      return new URL(origin).origin===protocol+"//"+requestHost;
    }catch{return false;}
  })();
  const allowedLocalOrigin=localAddress&&localHost&&sameRequestOrigin;
  const allowedDevelopmentOrigin=process.env.NODE_ENV!=="production"&&sameRequestOrigin;
  const allowedCanonicalOrigin=origin==="https://app.bennietay.com";
  if(origin&&!allowedCanonicalOrigin&&!sameRequestOrigin&&!allowedDevelopmentOrigin&&!allowedLocalOrigin)return res.status(403).json({error:"Invalid origin."});
  const parsed=labelInput.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Invalid package or labels."});
  try{
   const {data,error}=await supabaseAdmin.rpc("studio_crm_label",{p_owner:req.user.id,p_kind:parsed.data.kind,p_id:parsed.data.id,p_package:parsed.data.package,p_tags:parsed.data.tags});
   if(error||!data){console.error("[Unified CRM] Label RPC failed:",String(error?.code||error?.name||"database_error"));return res.status(503).json({error:"Could not save labels. Refresh the CRM and try again."});}
   return res.status(data.status).json(data.body);
  }catch(error:any){
   console.error("[Unified CRM] Label write failed:",String(error?.code||error?.name||"unexpected_error"));
   return res.status(503).json({error:"Could not save labels. Refresh the CRM and try again."});
  }
 });
}
