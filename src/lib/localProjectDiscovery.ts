import type {Rates} from "./serviceRates";
import {parseCsvRecords} from "./prospectImport";
import {quickJobServices,mainProjectServices,formatCustomServicePrice} from "./customServiceCatalogue";

export const stages=["New","Applied","Follow-up","Won","Lost","Archived"];
export const keys=["url","title","buyer","brief","posted","deadline","budget","competition","access","fit","stage","follow","draft","received"] as const;
export type Project=Record<typeof keys[number],string>;
export const today=(n=Date.now())=>new Date(n+28800000).toISOString().slice(0,10);
export function project(input:Partial<Project>):Project|null{
 try{
  const url=new URL(String(input.url));
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.href.length>1500)return null;
  for(const k of [...url.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(k))url.searchParams.delete(k);
  url.searchParams.sort();url.hash="";
  const p=Object.fromEntries(keys.map(k=>[k,String(input[k]??"").trim().slice(0,k==="brief"||k==="draft"?2500:180)])) as Project;
  p.url=url.href.replace(/\/$/,"");p.title=p.title||url.hostname;
  if(!stages.includes(p.stage))p.stage="New";
  if(!["Free","Paid"].includes(p.access))p.access="Unknown";
  if(!["Confirmed","Mismatch"].includes(p.fit))p.fit="Check";
  if(!Number.isFinite(Date.parse(p.posted)))p.posted="";
  else if(!/^\d{4}-\d{2}-\d{2}/.test(p.posted))p.posted=new Date(p.posted).toISOString();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.deadline))p.deadline="";
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(p.received))p.received="";
  return p;
 }catch{return null}
}
export function selectDiscoveryWindow<T extends {posted?:string}>(items:T[],now=Date.now()){
 const within=(hours:number)=>items.filter(item=>{const time=Date.parse(item.posted||"");return Number.isFinite(time)&&time<=now+3600000&&time>=now-hours*3600000;});
 const latest=within(24);if(latest.length)return {items:latest,window:"24h" as const};
 const fallback=within(168);return {items:fallback,window:fallback.length?"7d" as const:"empty" as const};
}
export function mergeProjects(rows:Project[],incoming:Partial<Project>[]){
 const db=new Map(rows.map(p=>[p.url,p]));
 for(const item of incoming.slice(0,500)){
  const p=project(item);
  if(p&&!db.has(p.url)&&db.size<500)db.set(p.url,p);
 }
 return [...db.values()];
}
export function rank(p:Project,now=Date.now(),rates?:Rates){
 const text=p.title+" "+p.brief;
 const hours=(now-Date.parse(p.posted))/3600000;
 const expired=!!p.deadline&&p.deadline<today(now)||/\b(closed for (applications|proposals)|position filled|applications closed|no longer accepting)\b/i.test(text);
 const fresh=hours>=-1&&hours<=24, recent=fresh||hours>=0&&hours<=168;
 const match=/website|wordpress|landing page|web design|crm|wooCommerce|elementor|web developer/i.test(text);
 const managed=/managed website|monthly support|ongoing (care|maintenance|updates|support)|manage (our|my) site/i.test(text);
 const quick=/landing page|homepage|contact form|migration|analytics|content updates|fix\b|setup|integration|automation/i.test(text);
 const offer=managed?"Managed":quick?"Individual":"Custom";
 const task=/\b(?:minor|small|quick) (?:website )?fix\b/i.test(text)?"small-fix":/landing page/i.test(text)?"landing-page":/homepage/i.test(text)?"homepage-redesign":/contact form/i.test(text)?"contact-form-setup":/migration/i.test(text)?"wordpress-migration":/analytics/i.test(text)?"analytics-setup":/automation/i.test(text)?"workflow-automation":/integration/i.test(text)?"crm-integration":/setup/i.test(text)?"wordpress-setup":"content-updates";
 const id=quick?task:/crm|dashboard/i.test(text)?"cms-crm-website":/store|commerce/i.test(text)?"online-store":/premium/i.test(text)?"premium-wordpress":"business-website";
 const item=[...quickJobServices,...mainProjectServices].find(s=>s.id===id)!;
 const demo=/print|packaging/i.test(text)?"Packaging":/renovation|construction|contractor/i.test(text)?"Renovation":/account|advisory|consult/i.test(text)?"Professional services":"";
 const threshold=managed?158:(rates?.[item.id].usd??item.prices.INTL.from);
 const price=managed?"Check live USD plans":formatCustomServicePrice({...item,prices:{...item.prices,INTL:{from:threshold}}},"INTL")+" USD";
 // Conservative screening estimate only. Avoid treating a foreign budget as USD.
 const amount=/^(?:USD\s*|\$)\s*([\d,]+(?:\.\d+)?)$/i.exec(p.budget);

 const profitability=amount&&threshold&&Number(amount[1].replaceAll(",",""))>=threshold?7:0;
 const points={intent:/hiring|looking for|need(ed)?\b|request for proposals|freelance|contract/i.test(text)?25:10,fit:p.fit==="Confirmed"?20:match?8:0,budget:p.budget?8:0,profitability,freshness:fresh?15:recent?7:0,competition:/^\d+$/.test(p.competition)?(+p.competition<10?10:+p.competition<30?5:0):0,portfolio:demo?10:0,free:p.access==="Free"?5:0};
 const skip=expired||p.fit==="Mismatch"||p.access==="Paid";
 const score=skip?0:Object.values(points).reduce((a,b)=>a+b,0);
 const scope=managed?"managed design, hosting and ongoing edits":item.name;
 const question=managed?"Which updates take up most of your time each month?":quick?"Can you share the page and the change you want visitors to see?":"What should happen after someone sends an enquiry?";
 const sample=demo?" I can walk you through the "+demo.toLowerCase()+" sample at https://app.bennietay.com/portfolio.":"";
 const eligibility=p.fit==="Mismatch"?"Not eligible · capability mismatch":p.access==="Paid"?"Not eligible · paid application":p.fit==="Confirmed"&&p.access==="Free"?"Eligible · verify listing requirements":"Needs manual eligibility review";
 return {offer,scope,price,points,score,expired,skip,fresh,recent,demo,eligibility,hours:managed?"Confirm plan":id==="small-fix"?"0.5":quick?"2–8":id==="business-website"?"16–35":"35–90+",priority:!skip&&recent&&score>=70&&p.fit==="Confirmed"&&p.access==="Free"&&match,
 draft:"Hi"+(p.buyer?" "+p.buyer:"")+",\n\nI saw your request for "+p.title+". I’d start with "+(managed?"a review of your current site and a monthly update plan":item.scope[0].toLowerCase())+"."+sample+"\n\n"+question+"\n\nBennie Tay · Bennie Studio"};
}
export function exportProjects(rows:Project[]){
 return [keys.join(","),...rows.map(r=>keys.map(k=>'"'+r[k].replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(","))].join("\r\n");
}
export function csvProjects(value:string){
 const [headers,...rows]=parseCsvRecords(value.replace(/^\uFEFF/,""));
 const names=headers?.map(k=>k.trim().toLowerCase())||[];
 if(!names.includes("url"))throw Error("Use the exported CSV headers including url.");
 return rows.map(row=>Object.fromEntries(keys.map(k=>[k,row[names.indexOf(k)]||""])));
}
