export const STUDIO_OFFER_LADDER=[
 {name:"Website planning checklist",stage:"Free resource",price:"Free",scope:"Planning resource and voluntary consultation",state:"Resource / consultation"},
 {name:"Website conversion audit",stage:"Entry pilot",price:"Proposed RM99–299",scope:"One website; evidence-led findings and prioritised action plan",state:"Quote only — validate margin"},
 {name:"Website improvement sprint",stage:"Conversion pilot",price:"Proposed RM499–999",scope:"One agreed improvement, bounded scope and QA",state:"Quote only — validate compatibility"},
 {name:"Brand Website",stage:"Core service",price:"From RM3,800",scope:"Agreed website design, implementation and handover",state:"Existing starting price"},
 {name:"Growth Website",stage:"Core service",price:"From RM5,800",scope:"Agreed growth website and enquiry journey",state:"Existing starting price"},
 {name:"Online Store",stage:"Core service",price:"From RM7,800",scope:"Written catalogue, payment, shipping and fulfilment scope",state:"Existing starting price; provider acceptance required"},
 {name:"Website care and growth",stage:"Recurring pilot",price:"Proposed RM299–1,499/month",scope:"Support, maintenance and agreed growth activities",state:"Quote only — SLA, recurring billing and cancellation review"},
 {name:"Custom integration",stage:"Premium pilot",price:"Quote required",scope:"Agreed scope, acceptance criteria, provider and recovery plan",state:"Quote only"},
] as const;
export function studioQuoteEconomics(input:{price:number;directCost:number;hours:number;hourlyCost:number;fees:number;depositPercent:number}){
 for(const [key,val] of Object.entries(input))if(!Number.isFinite(val)||val<0||val>1000000)throw Error("Invalid "+key);
 if(input.price<=0||input.depositPercent>100||input.hours>1000)throw Error("Invalid quote assumptions");
 const price=Math.round(input.price*100),direct=Math.round(input.directCost*100),labour=Math.round(input.hours*input.hourlyCost*100),fees=Math.round(input.fees*100);
 const cost=direct+labour+fees,contribution=price-cost;
 const deposit=Math.round(price*input.depositPercent/100);
 return {cost:cost/100,contribution:contribution/100,marginPct:Math.round(contribution/price*1000)/10,deposit:deposit/100,depositCoverage: (deposit-cost)/100,reviewRequired:contribution<=0||deposit<direct+fees};
}
export function studioPartnerBrief(niche:string){
 const sector=niche.trim().slice(0,100);
 if(!sector)throw Error("Enter partner type");
 return ["# Bennie Studio partner proposal — draft","Partner type: "+sector,"Offer: scope a referral or agency delivery relationship; no commission, white-label terms or payout are promised.","Qualification: confirm fit, consent to contact, ownership, support obligations and approved commercial terms.","Application: https://app.bennietay.com/affiliate/join","Review the applicant in the existing affiliate workspace before approving. Confirm the live programme terms and attribution; pay only after verified eligible sales and approved reconciliation.","No automated invitation or payout is created."].join("\n\n");
}
