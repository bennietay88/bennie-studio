import {exactRevenueCount} from "./revenueIntegrity.js";
import {scoreProspect} from "../src/lib/prospectScoring.js";
const DAY=86400000;
const active=(q:any)=>q.is("archived_at",null).is("deleted_at",null);
const count=(db:any,table:string)=>db.from(table).select("id",{count:"exact",head:true});
const platform=(q:any)=>q.is("business_id",null);
/** Platform-only marketing signals; never mix tenant-owned leads into studio audiences. */
export async function studioGrowthSnapshot(db:any,now=new Date()){
 const since=new Date(now.getTime()-30*DAY).toISOString(),at=now.toISOString();
 const queries={
  pageViews:platform(count(db,"page_views")).gte("created_at",since).lte("created_at",at),
  trackingEvents:platform(count(db,"tracking_events")).gte("created_at",since).lte("created_at",at),
  activeProspects:active(count(db,"prospects")),
  qualifiedProspects:active(count(db,"prospects")).in("qualification_category",["tier_a","tier_b"]),
  missingWebsiteEvidence:active(count(db,"prospects")).is("website_verified_at",null),
  missingContactReview:active(count(db,"prospects")).is("contact_eligibility_reviewed_at",null),
  newProspects:active(count(db,"prospects")).gte("created_at",since).lte("created_at",at),
  platformLeads:platform(count(db,"leads")).gte("created_at",since).lte("created_at",at),
  recordedMarketingOptIns:platform(count(db,"leads")).eq("marketing_consent",true).not("consent_timestamp","is",null).not("email","is",null),
  unansweredLeads:platform(count(db,"leads")).eq("status","new").is("first_response_at",null),
  acceptedEmails:count(db,"sales_messages").eq("direction","outbound").eq("channel","email").gte("provider_accepted_at",since).lte("provider_accepted_at",at),
  deliveredEmails:count(db,"sales_messages").eq("direction","outbound").eq("channel","email").gte("delivery_confirmed_at",since).lte("delivery_confirmed_at",at),
  activeEnrollments:count(db,"outreach_enrollments").eq("status","active"),
  dueEnrollments:count(db,"outreach_enrollments").eq("status","active").lte("next_run_at",at),
  proposals:count(db,"proposals"),
  acceptedProposals:count(db,"proposals").eq("status","Accepted"),
  orders:count(db,"orders"),
  postedIncomeRecords:count(db,"finance_transactions").eq("transaction_type","income").eq("status","posted"),
  experimentRecords:count(db,"outreach_experiments"),
 };
 const keys=Object.keys(queries) as (keyof typeof queries)[];
 // Bounded exact head counts; individual unavailability stays null, never zero.
 const values=await Promise.allSettled(keys.map(k=>exactRevenueCount(queries[k])));
 const counts=Object.fromEntries(keys.map((k,i)=>[k,values[i].status==="fulfilled"? (values[i] as PromiseFulfilledResult<number>).value:null])) as Record<keyof typeof queries,number|null>;
 return {generatedAt:at,since,counts,partial:values.some(v=>v.status==="rejected"),notes:["Page views are not unique visitors.","Opt-ins count records, not unique or currently send-eligible recipients; suppression, recipient binding and legal eligibility must be checked by existing send gates.","CRM outreach, proposals and finance counts are operational records, not matched acquisition cohorts or verified revenue."]};
}
const SCORE_COLUMNS="id,updated_at,industry,domain,website_status,contact_email,contact_phone,contact_whatsapp,audit_score,outreach_status,status,next_follow_up_at,last_audit_at,qualification_evidence,website_evidence_source_url,website_verified_at,website_verification_method,website_finding,website_evidence_confidence,website_verified_by,consent_email,qualification_calculated_at";
/** Only rescore evidence-bearing active records. Does not discover people, infer evidence, grant consent, or send. */
export async function refreshStudioProspectScores(db:any,now=new Date()){
 const stale=new Date(now.getTime()-7*DAY).toISOString();
 const r=await active(db.from("prospects").select(SCORE_COLUMNS)).not("website_verified_at","is",null)
  .or("qualification_calculated_at.is.null,qualification_calculated_at.lt."+stale)
  .order("qualification_calculated_at",{ascending:true,nullsFirst:true}).order("id",{ascending:true}).limit(50);
 if(r.error||!Array.isArray(r.data))throw Error("GROWTH_SCORE_QUEUE_UNAVAILABLE");
 let updated=0,skipped=0,failed=0;
 for(const p of r.data){
  if(!p.updated_at){skipped++;continue;}
  const score=scoreProspect(p,now);
  const result=await active(db.from("prospects").update({
    qualification_score:score.score,qualification_category:score.category,score_factors:score.factors,
    qualification_component_scores:score.componentScores,recommended_next_action:score.recommendedNextAction,
    scoring_version:score.version,qualification_score_version:score.version,scored_at:score.calculatedAt,
    qualification_calculated_at:score.calculatedAt,updated_at:now.toISOString()
   }).eq("id",p.id).eq("updated_at",p.updated_at)).select("id").maybeSingle();
  if(result.error)failed++;else if(result.data)updated++;else skipped++;
 }
 return {reviewed:r.data.length,updated,skipped,failed};
}
