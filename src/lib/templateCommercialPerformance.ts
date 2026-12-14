import type {OutreachDataset,OutreachFilters,OutreachRow} from "./outreachCompletion.js";
const str=(v:unknown)=>String(v??"").trim();
function key(m:OutreachRow){
 const p=m.provider_payload||{},family=str(p.templateFamily),rev=str(p.templateRevision);
 return family&&/^[a-f0-9]{16,64}$/.test(rev)?family+" / "+rev:"";
}
function isIntro(m:OutreachRow){
 return m.direction==="outbound"&&m.channel==="email"&&m.prospect_id&&m.sent_at&&m.provider_accepted_at&&!m.reply_to_message_id&&!m.provider_payload?.directStage&&!m.provider_payload?.followUpStage&&m.provider_payload?.directSend===true;
}
function validTime(v:unknown){return Number.isFinite(Date.parse(str(v)));}
const currency=(v:unknown)=>/^[A-Z]{3}$/.test(str(v).toUpperCase())?str(v).toUpperCase():"";
type Group={key:string;contacted:Set<string>;paid:Set<string>;revenue:Map<string,number>;campaigns:Set<string>;recordedSpend:Map<string,number>;costEntries:number;ambiguousCost:boolean};
/** Conservative version cohorts. One verified payment belongs to at most one
 * unambiguous initial template revision. Never infer a sale from a reply.
 * Cost ledger completeness is not asserted; recorded CAC is partial evidence. */
export function buildTemplateCommercialPerformance(data:OutreachDataset,outbound:OutreachRow[],filters:OutreachFilters={}){
 const groups=new Map<string,Group>();
 const allIntros=data.messages.filter(isIntro);
 const scoped=outbound.filter(isIntro);
 const scopedIds=new Set(scoped.map(m=>str(m.id)));
 const byProspect=new Map<string,OutreachRow[]>();
 const businessProspects=new Map<string,Set<string>>();
 for(const p of data.prospects){const b=str(p.converted_business_id);if(!b)continue;const set=businessProspects.get(b)||new Set<string>();set.add(str(p.id));businessProspects.set(b,set);}
 for(const m of allIntros){const id=str(m.prospect_id);const rows=byProspect.get(id)||[];rows.push(m);byProspect.set(id,rows);}
 const campaignVersions=new Map<string,Set<string>>();
 for(const m of allIntros){const c=str(m.campaign_id);if(!c)continue;const set=campaignVersions.get(c)||new Set<string>();set.add(key(m)||"unattributed");campaignVersions.set(c,set);}
 for(const m of scoped){
  const k=key(m);if(!k)continue;
  const group=groups.get(k)||{key:k,contacted:new Set<string>(),paid:new Set<string>(),revenue:new Map<string,number>(),campaigns:new Set<string>(),recordedSpend:new Map<string,number>(),costEntries:0,ambiguousCost:false};
  group.contacted.add(str(m.prospect_id));if(m.campaign_id)group.campaigns.add(str(m.campaign_id));else group.ambiguousCost=true;
  groups.set(k,group);
 }
 let unattributedPayments=0,duplicateEvents=0;
 const eventsSeen=new Set<string>();
 for(const event of data.attribution){
  if(event.event_type!=="payment_verified"||event.provider_verified!==true||event.verification_source!=="stripe"||!validTime(event.occurred_at)||!currency(event.currency)||!(Number(event.amount)>0))continue;
  if(filters.to&&Date.parse(event.occurred_at)>Date.parse(filters.to))continue;
  const source=str(event.source_event_key),business=str(event.business_id),prospect=str(event.prospect_id);
  if(!source||!business||!prospect){unattributedPayments++;continue;}
  if(eventsSeen.has(source)){duplicateEvents++;continue;}eventsSeen.add(source);
  const related=businessProspects.get(business);
  if(!related||related.size!==1||!related.has(prospect)){unattributedPayments++;continue;}
  const before=(byProspect.get(prospect)||[]).filter(m=>validTime(m.sent_at)&&Date.parse(m.sent_at)<=Date.parse(event.occurred_at));
  const versions=new Set(before.map(m=>key(m)||"unattributed"));
  // Explicit message link takes priority only when it is a valid initial
  // outbound record of this same prospect, before the paid event.
  const linked=event.message_id?before.find(m=>str(m.id)===str(event.message_id)):undefined;
  const first=linked||(!event.message_id&&versions.size===1&&before.length?before.slice().sort((a,b)=>Date.parse(a.sent_at)-Date.parse(b.sent_at))[0]:undefined);
  if(!first||!scopedIds.has(str(first.id))||!groups.has(key(first))){unattributedPayments++;continue;}
  const group=groups.get(key(first))!;
  // A business with multiple explicitly linked revisions is ambiguous for
  // paid-customer rankings; do not double-count it across cohorts.
  const existing=[...groups.values()].find(x=>x.paid.has(business)&&x.key!==group.key);
  if(existing){unattributedPayments++;continue;}
  group.paid.add(business);
  const cur=currency(event.currency);group.revenue.set(cur,(group.revenue.get(cur)||0)+Number(event.amount));
 }
 const narrowed=Boolean(filters.from||filters.to||filters.country||filters.industry||filters.tier||filters.websiteStatus||filters.provider||filters.template||filters.campaign||filters.segment);
 for(const group of groups.values()){
  if(narrowed)group.ambiguousCost=true;
  for(const campaign of group.campaigns){
   const versions=campaignVersions.get(campaign);
   if(!versions||versions.size!==1||!versions.has(group.key)){group.ambiguousCost=true;continue;}
   const costs=(data.costs||[]).filter(c=>str(c.campaign_id)===campaign&&currency(c.currency)&&Number(c.amount)>=0&&str(c.evidence_url).startsWith("https://"));
   if(!costs.length){group.ambiguousCost=true;continue;}
   for(const c of costs){const cur=currency(c.currency);group.recordedSpend.set(cur,(group.recordedSpend.get(cur)||0)+Number(c.amount));group.costEntries++;}
  }
 }
 const rows=[...groups.values()].map(g=>({key:g.key,uniqueContacted:g.contacted.size,paidCustomers:g.paid.size,verifiedRevenueByCurrency:Object.fromEntries(g.revenue),recordedSpendByCurrency:g.ambiguousCost?{}:Object.fromEntries(g.recordedSpend),recordedCacByCurrency:g.ambiguousCost||!g.paid.size?{}:Object.fromEntries([...g.recordedSpend].map(([c,v])=>[c,Math.round(v/g.paid.size*100)/100])),costEntries:g.costEntries,costComparable:!g.ambiguousCost&&g.costEntries>0&&g.recordedSpend.size===1&&g.paid.size>0,conversionRate:g.contacted.size?Math.round(g.paid.size/g.contacted.size*10000)/100:null}));
 rows.sort((a,b)=>{const paid=b.paidCustomers-a.paidCustomers;if(paid)return paid;const ac=Object.keys(a.recordedCacByCurrency),bc=Object.keys(b.recordedCacByCurrency);if(a.costComparable&&b.costComparable&&ac[0]===bc[0])return a.recordedCacByCurrency[ac[0]]-b.recordedCacByCurrency[bc[0]];return a.key.localeCompare(b.key);});
 return {rows,unattributedPayments,duplicateEvents,unversionedIntroductions:scoped.filter(m=>!key(m)).length,note:"Descriptive initial-template cohorts only. Verified Stripe payments require one matching converted business and unambiguous version or explicit message link. Recorded CAC is not full CAC; missing, shared, filtered, or mixed-currency costs are not compared. No causal winner or significance claim."};
}
