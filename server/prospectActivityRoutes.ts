import type { Express } from "express";
import { z } from "zod";
import { canManageSalesOperations } from "./salesOperations.js";
import { handleProfileAccessError } from "./businessAccess.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
};

export function registerProspectActivityRoutes({app,authenticate,supabaseAdmin,getProfileForUser,validateBody,uuidSchema}:Dependencies) {
  app.patch("/api/admin/prospects/:prospectId",authenticate,async(req:any,res:any)=>{
    const prospectId=String(req.params.prospectId||"");
    if(!uuidSchema.safeParse(prospectId).success)return res.status(400).json({error:"Invalid prospect ID"});
    const body=validateBody(z.object({
      outreach_status:z.enum(["not_started","queued","contacted","replied","call_booked","won","lost"]).optional(),
      opportunity_level:z.enum(["low","medium","high"]).optional(),
      expectedUpdatedAt:z.string().datetime({offset:true}).optional(),
    }).strict().refine((value)=>Boolean(value.outreach_status||value.opportunity_level),{message:"No supported prospect changes supplied"}),req,res);
    if(!body)return;
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const {data,error}=await supabaseAdmin.rpc("update_prospect_crm_fields",{
        p_prospect_id:prospectId,p_actor_id:req.user.id,
        p_expected_updated_at:body.expectedUpdatedAt||null,
        p_patch:Object.fromEntries(Object.entries(body).filter(([key])=>key!=="expectedUpdatedAt")),
      });
      if(error)throw error;
      return res.json(data);
    }catch(error:any){
      const denied=handleProfileAccessError(res,error);if(denied)return denied;
      const message=String(error?.message||"");
      if(/PROSPECT_CHANGED_REFRESH/.test(message))return res.status(409).json({error:"Prospect changed. Refresh before editing."});
      if(/PROSPECT_ALREADY_CONVERTED/.test(message))return res.status(409).json({error:"This prospect has already been converted. Its won status is locked."});
      if(/INVALID_PROSPECT_PATCH|INVALID_OUTREACH_STATUS|INVALID_OPPORTUNITY_LEVEL/.test(message))return res.status(400).json({error:"Invalid prospect update."});
      console.error("[Prospect Activity] Prospect update failed:",message);
      return res.status(503).json({error:"Prospect could not be updated. No changes were confirmed."});
    }
  });
}
