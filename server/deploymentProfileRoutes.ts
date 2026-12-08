import type { Application } from "express";
import { z } from "zod";
type Store={from:(table:string)=>any};
const applications=["bennie-studio","portfolio","resources","sitefoundry","book-funnels","other"] as const;
const schema=z.object({label:z.string().trim().min(1).max(100),application:z.enum(applications),projectId:z.string().regex(/^prj_[A-Za-z0-9_-]{1,120}$/),teamId:z.string().regex(/^(?:team_[A-Za-z0-9_-]{1,120})?$/)}).strict();
export function registerDeploymentProfileRoutes(app:Application,{authenticate,superAdminOnly,supabaseAdmin,rateLimit}:{authenticate:any;superAdminOnly:any;supabaseAdmin:Store;rateLimit:(o:{windowMs:number;max:number;keyPrefix:string})=>any}){
  const prefix="/api/admin/environment-manager/projects";
  const limit=rateLimit({windowMs:60000,max:20,keyPrefix:"config-project-profiles"});
  app.get(prefix,authenticate,superAdminOnly,async(_req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(process.env.VERCEL_ENV!=="production")return res.json({production:false,profiles:[]});
    try{
      const {data,error}=await supabaseAdmin.from("app_deployment_profiles").select("id,label,application,project_id,team_id,updated_at").order("label").limit(100);
      if(error)throw Error("Unavailable");
      return res.json({production:true,profiles:(data??[]).map((r:any)=>({id:r.id,label:r.label,application:r.application,projectId:r.project_id,teamId:r.team_id,updatedAt:r.updated_at}))});
    }catch{return res.status(503).json({error:"Deployment profiles unavailable."});}
  });
  app.post(prefix,authenticate,superAdminOnly,limit,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(process.env.VERCEL_ENV!=="production")return res.status(403).json({error:"Production dashboard required."});
    const body=schema.safeParse(req.body);
    if(!body.success)return res.status(400).json({error:"Enter a valid application, label and project/team IDs."});
    try{
      const {label,application,projectId,teamId}=body.data;
      const {error}=await supabaseAdmin.from("app_deployment_profiles").upsert({label,application,project_id:projectId,team_id:teamId,updated_at:new Date().toISOString()},{onConflict:"project_id,team_id"});
      if(error)throw Error("Save failed");
      await supabaseAdmin.from("app_config_transfer_audit").insert({actor:req.user.id,action:"profile_save",entry_count:1});
      return res.json({ok:true});
    }catch{return res.status(503).json({error:"Could not save deployment profile."});}
  });
  app.delete(prefix+"/:id",authenticate,superAdminOnly,limit,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    if(process.env.VERCEL_ENV!=="production")return res.status(403).json({error:"Production dashboard required."});
    const id=z.string().uuid().safeParse(req.params.id);
    if(!id.success||req.body?.confirm!=="REMOVE PROFILE")return res.status(400).json({error:"Confirm profile removal."});
    try{
      const {error}=await supabaseAdmin.from("app_deployment_profiles").delete().eq("id",id.data);
      if(error)throw Error("Delete failed");
      await supabaseAdmin.from("app_config_transfer_audit").insert({actor:req.user.id,action:"profile_remove",entry_count:1});
      return res.json({ok:true});
    }catch{return res.status(503).json({error:"Could not remove deployment profile."});}
  });
}
