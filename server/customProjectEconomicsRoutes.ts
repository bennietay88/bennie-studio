import {customProjectAgreementForProposal} from "../src/lib/customProjectAgreement.js";
import {parseProjectCosts,projectCostSummary} from "../src/lib/customProjectEconomics.js";
type Deps={app:any;supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any;uuidSchema:any};
const fields="revision,planned_minutes,actual_minutes,hourly_cost_minor,planned_direct_minor,actual_direct_minor,actual_costs_complete,evidence,recorded_at";
export function registerCustomProjectEconomics(d:Deps){
 const db=d.supabaseAdmin;
 const limit=(keyPrefix:string)=>d.rateLimit({windowMs:60000,max:30,keyPrefix});
 const path="/api/admin/custom-projects/:id/economics";
 const load=async(id:string)=>{
  const {data,error}=await db.from("proposals").select("*").eq("id",id).maybeSingle();
  if(error)throw Error("ECONOMICS_UNAVAILABLE");
  const agreement=data?customProjectAgreementForProposal(data):null;
  if(!agreement)return null;
  const {data:latest,error:readError}=await db.from("custom_project_economics").select(fields).eq("proposal_id",id).order("revision",{ascending:false}).limit(1).maybeSingle();
  if(readError)throw Error("ECONOMICS_UNAVAILABLE");
  if(latest&&!parseProjectCosts(latest))throw Error("ECONOMICS_INVALID");
  return {quoteMinor:agreement.totalPayable,latest:latest||null,summary:projectCostSummary(agreement.totalPayable,latest)};
 };
 d.app.get(path,d.authenticate,d.superAdminOnly,limit("project-economics-read"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!d.uuidSchema.safeParse(req.params.id).success)return res.status(400).json({error:"Invalid proposal"});
  try{const record=await load(req.params.id);return record?res.json(record):res.status(404).json({error:"Custom project unavailable"});}catch{return res.status(503).json({error:"Project cost evidence unavailable"});}
 });
 d.app.post(path,d.authenticate,d.superAdminOnly,limit("project-economics-write"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  const input=parseProjectCosts(req.body?.costs),version=req.body?.expectedRevision;
  if(!d.uuidSchema.safeParse(req.params.id).success||!input||!Number.isInteger(version)||version<0||version>=1000000||req.body?.confirm!==true)return res.status(400).json({error:"Provide valid costs, a revision and evidence confirmation"});
  try{
   const record=await load(req.params.id);
   if(!record)return res.status(404).json({error:"Custom project unavailable"});
   if((record.latest?.revision??0)!==version)return res.status(409).json({error:"Another cost revision was saved. Refresh before saving."});
   const {data,error}=await db.from("custom_project_economics").insert({proposal_id:req.params.id,revision:version+1,...input,recorded_by:req.user.id}).select(fields).single();
   if(error?.code==="23505")return res.status(409).json({error:"Another cost revision was saved. Refresh before saving."});
   if(error||!data)throw Error("ECONOMICS_SAVE_FAILED");
   return res.status(201).json({quoteMinor:record.quoteMinor,latest:data,summary:projectCostSummary(record.quoteMinor,input)});
  }catch{return res.status(503).json({error:"Project cost evidence could not be saved"});}
 });
}
