import {z} from "zod";
import type {SupabaseClient} from "@supabase/supabase-js";
import {createLocalCampaignAutomation} from "./localCampaignAutomation.js";
import {createLocalResendSender} from "./localResendSender.js";
import {isProductionConfigProfile} from "./appConfigProfile.js";
type Controller=ReturnType<typeof createLocalCampaignAutomation>;
/** Same authenticated management endpoint on local and hosted applications.
 * Hosted registration is deliberately management-only; no timer is started. */
export function registerCampaignManagementRoutes({app,db,authenticate,getProfileForUser,rateLimit,controller}:{app:any;db:SupabaseClient;authenticate:any;getProfileForUser:(id:string)=>Promise<any>;rateLimit:any;controller?:Controller}){
 const manager=controller||createLocalCampaignAutomation(db,createLocalResendSender(db,"https://app.bennietay.com"),{managementOnly:true});
 const owner=async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{const profile=await getProfileForUser(req.user.id);if(profile.role==="super_admin"&&profile.status==="active"&&isProductionConfigProfile())return true;}catch{}
  res.status(403).json({error:"Active production owner required."});return false;
 };
 const endpoint="/api/admin/sales-automation/campaign-management";
 app.get(endpoint,authenticate,rateLimit({windowMs:60000,max:12,keyPrefix:"campaign-management-status"}),async(req:any,res:any)=>{
  if(!await owner(req,res))return;
  try{return res.json(await manager.status());}catch{return res.status(503).json({error:"Campaign status unavailable."});}
 });
 app.post(endpoint,authenticate,rateLimit({windowMs:60000,max:6,keyPrefix:"campaign-management-write"}),async(req:any,res:any)=>{
  if(!await owner(req,res))return;
  const parsed=z.object({action:z.enum(["enable","pause","resume","stop"]),confirm:z.literal("CHANGE LOCAL CAMPAIGN AUTOMATION"),mailbox:z.string().email().optional(),probeId:z.string().uuid().optional(),dailyLimit:z.number().int().min(1).max(20).optional()}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid campaign settings."});
  try{return res.json(await manager.configure(parsed.data,req.user.id));}
  catch(e){return res.status(409).json({error:e instanceof Error&&/^[A-Z0-9_]+$/.test(e.message)?e.message:"CAMPAIGN_CONTROL_UNAVAILABLE"});}
 });
}
