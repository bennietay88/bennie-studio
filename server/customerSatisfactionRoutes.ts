import {nativeProjectState} from "./nativeCustomProjectRoutes.js";
const normalizeEmail=(value:unknown)=>String(value||"").trim().toLowerCase();
export function parseSatisfaction(input:any){
 if(!Number.isInteger(input?.rating)||input.rating<1||input.rating>5||typeof(input.feedback??"")!=="string"||(input.feedback??"").length>1000)return null;
 return {rating:input.rating,feedback:(input.feedback??"").trim()};
}
export function canRateTicket(ticket:any,userId:string){
 return Boolean(ticket&&ticket.user_id===userId&&["resolved","closed"].includes(ticket.status));
}
export function canRateNativeProject(row:any,secret:string,recipient:unknown){
 if(!row)return false;
 const state=nativeProjectState(row,secret);
 return Boolean(state&&state.mode==="live"&&!state.hold&&["handed_over","closed"].includes(state.stage)&&state.recipient===normalizeEmail(recipient));
}
type Deps={app:any;supabaseAdmin:any;authenticate:any;superAdminOnly:any;rateLimit:any;previewClaimSecret:()=>string;uuidSchema:any;emailSchema:any};
export function registerCustomerSatisfactionRoutes(d:Deps){
 const db=d.supabaseAdmin;
 const limit=(keyPrefix:string)=>d.rateLimit({windowMs:60000,max:12,keyPrefix});
 const unavailable=(res:any)=>res.status(503).json({error:"Feedback service temporarily unavailable."});
 const valid=(id:unknown)=>d.uuidSchema.safeParse(id).success;
 const existing=async(kind:string,id:string)=>{
  const {data,error}=await db.from("customer_satisfaction_responses").select("rating,submitted_at").eq("source_kind",kind).eq("source_id",id).maybeSingle();
  if(error)throw error;return data;
 };
 const ticket=async(id:string)=>{const {data,error}=await db.from("support_tickets").select("id,user_id,status").eq("id",id).maybeSingle();if(error)throw error;return data;};
 d.app.get("/api/customer/support/:id/satisfaction",d.authenticate,limit("support-csat-read"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  if(!valid(req.params.id))return res.status(400).json({error:"Invalid ticket."});
  try{const t=await ticket(req.params.id);if(!t||t.user_id!==req.user.id)return res.status(404).json({error:"Ticket unavailable."});
   return res.json({eligible:canRateTicket(t,req.user.id),response:await existing("support_ticket",t.id)});
  }catch{return unavailable(res);}
 });
 d.app.post("/api/customer/support/:id/satisfaction",d.authenticate,limit("support-csat-write"),async(req:any,res:any)=>{
  const input=parseSatisfaction(req.body);
  if(!valid(req.params.id)||!input)return res.status(400).json({error:"Choose a rating from 1 to 5. Feedback is optional (1,000 characters maximum)."});
  try{const t=await ticket(req.params.id);if(!canRateTicket(t,req.user.id))return res.status(409).json({error:"Only the ticket owner can rate resolved or closed support."});
   const {data,error}=await db.rpc("record_support_satisfaction",{p_ticket:t.id,p_user:req.user.id,p_rating:input.rating,p_feedback:input.feedback});
   if(error)throw error;if(data!==true)return res.status(409).json({error:"Ticket status changed or feedback already recorded."});
   return res.status(201).json({success:true});
  }catch{return unavailable(res);}
 });
 d.app.post("/api/public/custom-projects/:token/satisfaction",limit("project-csat"),async(req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");const input=parseSatisfaction(req.body);
  if(!valid(req.params.token)||!d.emailSchema.safeParse(req.body?.email).success||!input)return res.status(400).json({error:"Confirm your email and choose a rating from 1 to 5."});
  try{const {data:row,error}=await db.from("proposals").select("*").eq("proposal_token",req.params.token).maybeSingle();
   if(error)throw error;if(!canRateNativeProject(row,d.previewClaimSecret(),req.body.email))return res.status(409).json({error:"Feedback is available after verified live project handover."});
   const {error:insertError}=await db.from("customer_satisfaction_responses").insert({source_kind:"custom_project",source_id:row.id,...input});
   if(insertError?.code==="23505")return res.status(409).json({error:"Feedback already recorded. Thank you."});
   if(insertError)throw insertError;
   return res.status(201).json({success:true});
  }catch{return unavailable(res);}
 });
 d.app.get("/api/admin/customer-satisfaction",d.authenticate,d.superAdminOnly,limit("admin-csat"),async(_req:any,res:any)=>{
  res.setHeader("Cache-Control","private, no-store");
  try{const [summary,queue]=await Promise.all([db.rpc("customer_satisfaction_summary"),db.from("customer_satisfaction_responses").select("id,source_kind,source_id,rating,feedback,submitted_at").lte("rating",3).is("reviewed_at",null).order("submitted_at",{ascending:true}).limit(50)]);
   if(summary.error||queue.error)throw Error("CSAT_UNAVAILABLE");return res.json({summary:summary.data,needsReview:queue.data||[],queueLimit:50});
  }catch{return unavailable(res);}
 });
 d.app.post("/api/admin/customer-satisfaction/:id/review",d.authenticate,d.superAdminOnly,limit("admin-csat-review"),async(req:any,res:any)=>{
  if(!valid(req.params.id)||req.body?.confirm!==true)return res.status(400).json({error:"Confirm that feedback was reviewed."});
  try{const {data,error}=await db.from("customer_satisfaction_responses").update({reviewed_at:new Date().toISOString(),reviewed_by:req.user.id}).eq("id",req.params.id).is("reviewed_at",null).select("id").maybeSingle();
   if(error)throw error;if(!data)return res.status(409).json({error:"Feedback already reviewed or unavailable."});return res.json({success:true});
  }catch{return unavailable(res);}
 });
}
