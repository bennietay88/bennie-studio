import {createHash} from "node:crypto";
import {completeRevenueRows,exactRevenueCount} from "./revenueIntegrity.js";
import {studioGrowthSnapshot} from "./studioGrowth.js";
const count=(db:any,table:string)=>db.from(table).select("id",{head:true,count:"exact"});
const platform=(q:any)=>q.is("business_id",null);
const active=(q:any)=>q.is("deleted_at",null).is("archived_at",null);
export const studioDay=(now:Date)=>new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
export function responseTaskId(leadId:string){
 const h=createHash("md5").update("native-crm-response:"+leadId).digest("hex");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
/** M0: internal recovery only. Preserve manually dismissed/completed tasks, never recreate event-only leads. */
export async function recoverStudioEnquiries(db:any,now=new Date()){
 const leads=await completeRevenueRows<any>(exact=>platform(db.from("leads").select("id,next_follow_up_at",exact?{count:"exact"}:undefined)).eq("status","new").is("first_response_at",null),5000);
 const covered=new Set<string>();
 for(let i=0;i<leads.data.length;i+=50){
  const ids=leads.data.slice(i,i+50).map(x=>x.id);
  const tasks=await completeRevenueRows<any>(exact=>db.from("sales_tasks").select("id,lead_id",exact?{count:"exact"}:undefined).in("lead_id",ids).eq("task_type","new_lead_response"),5000);
  for(const t of tasks.data)covered.add(t.lead_id);
 }
 const missing=leads.data.filter(l=>!covered.has(l.id));
 let created=0,skipped=0,failed=0;
 for(const l of missing.slice(0,50)){
  // Recheck the saved lead and task before idempotent creation. Existing task IDs
  // shared with manual recovery, never change a lead's status or send a message.
  const check=await platform(db.from("leads").select("id").eq("id",l.id)).eq("status","new").is("first_response_at",null).maybeSingle();
  if(check.error){failed++;continue;}if(!check.data){skipped++;continue;}
  const task=await db.from("sales_tasks").select("id").eq("lead_id",l.id).eq("task_type","new_lead_response").limit(1);
  if(task.error){failed++;continue;}if(task.data?.length){skipped++;continue;}
  const inserted=await db.from("sales_tasks").upsert({id:responseTaskId(l.id),lead_id:l.id,title:"Respond to saved website enquiry",task_type:"new_lead_response",status:"open",priority:"high",due_at:l.next_follow_up_at||now.toISOString(),notes:"Review saved enquiry and respond personally. Automated internal task recovery."},{onConflict:"id",ignoreDuplicates:true}).select("id").maybeSingle();
  if(inserted.error)failed++;else if(inserted.data)created++;else skipped++;
 }
 return {unanswered:leads.data.length,missing:missing.length,created,skipped,failed,remaining:Math.max(0,missing.length-created-skipped)};
}
/** Separate account-scoped traffic/audience/partners from global studio sales ledger. */
export async function studioMonetisationSnapshot(db:any,now=new Date(),growth?:Awaited<ReturnType<typeof studioGrowthSnapshot>>){
 const since=new Date(now.getTime()-30*86400000).toISOString(),at=now.toISOString();
 const queries={
  platformPublishedArticles:platform(count(db,"posts")).eq("is_platform_post",true).eq("status","published"),
  platformDraftArticles:platform(count(db,"posts")).eq("is_platform_post",true).eq("status","draft"),
  platformAffiliatePrograms:count(db,"affiliate_programs").eq("is_platform_program",true).eq("is_enabled",true),
  platformApprovedAffiliates:platform(count(db,"affiliates")).in("status",["active","approved"]),
  platformPartnerApplicants:platform(count(db,"affiliates")).eq("status","pending"),
  unansweredReplyReviews:count(db,"sales_messages").eq("direction","inbound").eq("channel","email").is("reply_to_message_id",null).gte("created_at",since).lte("created_at",at),
  bookings30d:count(db,"sales_call_bookings").gte("created_at",since).lte("created_at",at),
  verifiedPaymentEvents30d:count(db,"outreach_attribution_events").eq("event_type","payment_verified").eq("provider_verified",true).eq("verification_source","stripe").gte("occurred_at",since).lte("occurred_at",at),
  reconciledIncomeRecords30d:count(db,"finance_transactions").eq("transaction_type","income").eq("status","posted").eq("reconciliation_status","RECONCILED").gte("transaction_date",since.slice(0,10)).lte("transaction_date",at.slice(0,10)),
  costRecords30d:count(db,"outreach_acquisition_costs").gte("period_end",since.slice(0,10)).lte("period_end",at.slice(0,10)),
  stripeLinkedActiveServices:count(db,"customer_services").eq("status","active").not("stripe_subscription_id","is",null),
  failedWebhooks:count(db,"stripe_webhook_events").eq("status","failed"),
 };
 const keys=Object.keys(queries) as (keyof typeof queries)[];
 const [base,results]=await Promise.all([growth?Promise.resolve(growth):studioGrowthSnapshot(db,now),Promise.allSettled(keys.map(k=>exactRevenueCount(queries[k])))]);
 const extraCounts=Object.fromEntries(keys.map((k,i)=>[k,results[i].status==="fulfilled"?(results[i] as PromiseFulfilledResult<number>).value:null])) as Record<keyof typeof queries,number|null>;
 const counts={...base.counts,...extraCounts};
 return {day:studioDay(now),generatedAt:at,since,counts,partial:base.partial||results.some(x=>x.status==="rejected")};
}
/** Review queue only, not new verified evidence or consent. */
export async function studioResearchQueue(db:any){
 const r=await active(db.from("prospects").select("id,name,domain,industry,location,qualification_category,website_verified_at,contact_eligibility_reviewed_at")).or("website_verified_at.is.null,contact_eligibility_reviewed_at.is.null").order("created_at",{ascending:false}).order("id",{ascending:true}).limit(25);
 if(r.error||!Array.isArray(r.data))throw Error("RESEARCH_QUEUE_UNAVAILABLE");
 return r.data;
}
export async function recordStudioMonetisationDay(db:any,snapshot:Awaited<ReturnType<typeof studioMonetisationSnapshot>>){
 // Preserve the first complete snapshot per Malaysia day; partial data never overwrites it.
 if(snapshot.partial)return {status:"partial_not_saved"};
 const r=await db.from("studio_monetisation_daily").upsert({day:snapshot.day,generated_at:snapshot.generatedAt,counts:snapshot.counts},{onConflict:"day",ignoreDuplicates:true}).select("day").maybeSingle();
 if(r.error)throw Error("MONETISATION_HISTORY_UNAVAILABLE");
 return {status:r.data?"recorded":"already_recorded"};
}
export async function studioMonetisationHistory(db:any){
 const r=await db.from("studio_monetisation_daily").select("day,generated_at,counts").order("day",{ascending:false}).limit(30);
 if(r.error||!Array.isArray(r.data))throw Error("MONETISATION_HISTORY_UNAVAILABLE");
 return r.data;
}
