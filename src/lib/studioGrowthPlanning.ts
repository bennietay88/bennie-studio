/** Editorial planning only: no invented demand, rankings or publication. */
const topics=[
 {topic:"Website redesign checklist for service businesses",audience:"Established service business owners",intent:"Compare options before commissioning a redesign",offer:"Growth Website",cta:"Request a website review"},
 {topic:"What a professional website quote should include",audience:"Owners comparing website suppliers",intent:"Understand scope, costs and handover",offer:"Brand Website",cta:"Request a scoped quotation"},
 {topic:"How a clinic website can support enquiries",audience:"Clinic owners",intent:"Improve clarity and enquiry journeys",offer:"Growth Website",cta:"Discuss your clinic website"},
 {topic:"Planning a renovation contractor portfolio website",audience:"Renovation contractors",intent:"Show projects and capture relevant enquiries",offer:"Brand Website",cta:"Discuss your project portfolio"},
 {topic:"Online store launch checklist for small businesses",audience:"Retail business owners",intent:"Plan catalogue, payments and delivery",offer:"Online Store",cta:"Request a commerce scope review"},
 {topic:"How to prepare website content and brand assets",audience:"Businesses starting a website project",intent:"Prepare a useful brief before design",offer:"Brand Website",cta:"Request a website consultation"},
 {topic:"Website analytics questions to ask before a redesign",audience:"Businesses with an existing website",intent:"Identify measured problems, not assumed traffic",offer:"Growth Website",cta:"Request an evidence-based review"}
];
export function studioEditorialPlan(now=new Date()){
 const date=new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
 const day=new Date(date+"T00:00:00Z").getUTCDay();
 return Array.from({length:7},(_,i)=>{
  const t=topics[(day+i)%topics.length];
  const due=new Date(Date.parse(date+"T00:00:00Z")+i*86400000).toISOString().slice(0,10);
  return {...t,date:due,outline:["Explain the actual business problem and who the guide serves","Give a practical, evidence-backed checklist","Explain limitations, scope and trade-offs","Answer buyer questions and link to the relevant service","Include one clear call to action"],checks:["Verify search intent and demand with a research source; no search volume is assumed","Verify factual claims and image rights","Check internal links, accessible headings and mobile rendering","Prepare a concise excerpt and three distinct social drafts; approve before distribution"]};
 });
}
export function studioDiscoveryBrief(niche:string,market:string){
 const n=niche.trim().slice(0,80),m=market.trim().slice(0,80);
 if(!n||!m)throw Error("Select a niche and market");
 return ["# Prospect research brief", "Niche: "+n,"Market: "+m,"Target: 50 candidate businesses for review; not a verified result.","Find businesses from authorised public or licensed sources. Record source URL, date, business identity, domain and observable website need. Deduplicate against existing and suppressed records. Do not infer purchase intent, personal email or permission. Import only reviewed rows via the existing prospect importer; review recipient-specific legal eligibility before any outreach.","Use the existing evidence-based score and audit queue. Stop on uncertainty or suppression."].join("\n\n");
}
export function studioAudienceDraft(offer:string){
 return ["# Permission-based audience nurture — draft","Offer: "+offer.slice(0,100),"Entry: recorded permission for this sender and purpose, with valid recipient binding and current suppression/eligibility checks.","Day 0: deliver the resource the subscriber requested.","Day 3: practical checklist and relevant examples; no invented customer proof.","Day 7: explain scope and invite a voluntary consultation.","Exit immediately on unsubscribe, reply requiring human review, bounce, complaint or converted lead.","Review sender identity, unsubscribe mechanism, consent, template claims and local rules before activation. This document is not an active workflow."].join("\n\n");
}
