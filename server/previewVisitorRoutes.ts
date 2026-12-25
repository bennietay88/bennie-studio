import type { Express } from "express";
import { canManageSalesOperations } from "./salesOperations.js";
import { handleProfileAccessError } from "./businessAccess.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  rateLimit: (options: any) => any;
  uuidSchema: { safeParse(value: unknown): { success: boolean } };
};

export function registerPreviewVisitorRoutes({app,authenticate,supabaseAdmin,getProfileForUser,rateLimit,uuidSchema}:Dependencies) {
  app.get("/api/admin/prospect-preview-visitors",authenticate,
    rateLimit({windowMs:60000,max:60,keyPrefix:"prospect-preview-visitors"}),
    async(req:any,res:any)=>{
      res.setHeader("Cache-Control","private, no-store");
      try{
        if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
        const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
        const offset=Math.max(0,Math.min(100000,Number(req.query.offset)||0));
        const q=String(req.query.q||"").replace(/[,%()]/g," ").trim().slice(0,100);
        let query=supabaseAdmin.from("studio_prospect_preview_visitors").select("*",{count:"exact"}).order("last_seen_at",{ascending:false}).range(offset,offset+limit-1);
        if(q){const pattern=`%${q}%`;query=query.or([`name.ilike.${pattern}`,`industry.ilike.${pattern}`,`location.ilike.${pattern}`,`contact_email.ilike.${pattern}`].join(","));}
        const {data,error,count}=await query;
        if(error)throw error;
        return res.json({visitors:data||[],total:count||0,limit,offset});
      }catch(error:any){
        const denied=handleProfileAccessError(res,error);if(denied)return denied;
        console.error("[Preview Visitors] List failed:",error?.message||error);
        return res.status(503).json({error:"Preview visitor list unavailable."});
      }
    });
  app.post("/api/admin/prospects/:prospectId/preview-follow-up",authenticate,
    rateLimit({windowMs:60000,max:30,keyPrefix:"preview-visitor-follow-up"}),
    async(req:any,res:any)=>{
      const prospectId=String(req.params.prospectId||"");
      if(!uuidSchema.safeParse(prospectId).success)return res.status(400).json({error:"Invalid prospect ID"});
      try{
        if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
        const {data,error}=await supabaseAdmin.rpc("create_preview_visitor_followup",{p_prospect_id:prospectId});
        if(error)throw error;
        return res.json(data);
      }catch(error:any){
        const denied=handleProfileAccessError(res,error);if(denied)return denied;
        const reason=String(error?.message||"");
        if(reason.includes("PREVIEW_FOLLOWUP_BLOCKED"))return res.status(409).json({error:"This prospect is closed, converted or archived. No follow-up was created."});
        if(reason.includes("PGRST202")||reason.includes("function"))return res.status(503).json({error:"Preview follow-up database migration is not installed."});
        console.error("[Preview Visitors] Follow-up failed:",reason);
        return res.status(503).json({error:"Preview follow-up could not be saved."});
      }
    });
}
