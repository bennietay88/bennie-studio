import type {Rates} from "./serviceRates";
import {parseCsvRecords} from "./prospectImport";
import {quickJobServices,mainProjectServices,recurringServices,formatCustomServicePrice} from "./customServiceCatalogue";

export const stages=["New","Applied","Follow-up","Won","Lost","Archived"];
export const projectCountries=["GB","SG","MY","AU","US","CA"] as const;
export type ProjectCountry=typeof projectCountries[number];
export const keys=["url","source","sourceId","listingStatus","statusOverride","title","buyer","brief","posted","deadline","budget","budgetCurrency","compensation","compensationPeriod","competition","location","country","access","fit","eligibility","stage","follow","draft","received"] as const;
export type Project=Record<typeof keys[number],string>;
export const today=(n=Date.now())=>new Date(n+28800000).toISOString().slice(0,10);
const textOf=(...values:unknown[])=>values.map(v=>String(v??"")).join(" ");
export function detectCountry(value:string):ProjectCountry|"Unknown"{
 const s=value.toLowerCase();
 const matches:[ProjectCountry,RegExp][]=[
  ["GB",/\b(united kingdom|\buk\b|great britain|england|scotland|wales|northern ireland)\b/],
  ["SG",/\b(singapore)\b/],
  ["MY",/\b(malaysia|kuala lumpur|penang|johor|selangor)\b/],
  ["AU",/\b(australia|sydney|melbourne|brisbane|perth|adelaide)\b/],
  ["US",/\b(united states|usa|us|u\.s\.)\b/],
  ["CA",/\b(canada|toronto|vancouver|montreal|calgary|ottawa)\b/]
 ];
 const found=matches.filter(([,pattern])=>pattern.test(s));
 return found.length===1?found[0][0]:"Unknown";
}
export function project(input:Partial<Project>):Project|null{
 try{
  const url=new URL(String(input.url));
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password||url.href.length>1500)return null;
  for(const k of [...url.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/i.test(k))url.searchParams.delete(k);
  url.searchParams.sort();url.hash="";
  const p=Object.fromEntries(keys.map(k=>[k,String(input[k]??"").trim().slice(0,k==="brief"||k==="draft"?2500:180)])) as Project;
  p.url=url.href.replace(/\/$/,"");p.title=p.title||url.hostname;p.source=p.source||url.hostname;
  if(!stages.includes(p.stage))p.stage="New";
  if(!["Free","Paid"].includes(p.access))p.access="Unknown";
  if(!["Confirmed","Mismatch"].includes(p.fit))p.fit="Check";
  if(!["Review","Eligible","Ineligible"].includes(p.eligibility))p.eligibility="Review";
  if(!projectCountries.includes(p.country as ProjectCountry))p.country=detectCountry(textOf(p.location,p.brief,p.title));
  if(!Number.isFinite(Date.parse(p.posted)))p.posted="";
  else if(!/^\d{4}-\d{2}-\d{2}/.test(p.posted))p.posted=new Date(p.posted).toISOString();
  if(/^\d{4}-\d{2}-\d{2}T/i.test(p.deadline)&&Number.isFinite(Date.parse(p.deadline)))p.deadline=new Date(p.deadline).toISOString().slice(0,10);
  else if(!/^\d{4}-\d{2}-\d{2}$/.test(p.deadline))p.deadline="";
  if(!/^\d+$/.test(p.sourceId))p.sourceId="";
  if(!["Active","Closed","Unknown","Unverified"].includes(p.listingStatus))p.listingStatus="Unverified";
  p.statusOverride=p.statusOverride==="true"?"true":"";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.follow))p.follow="";
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(p.received))p.received="";
  p.budgetCurrency=p.budgetCurrency.toUpperCase().slice(0,3);
  return p;
 }catch{return null}
}
export function parseAlertEmail(raw:string):Partial<Project>{
 const value=(label:string)=>new RegExp("^"+label+"\\s*:\\s*(.+)$","im").exec(raw)?.[1]?.trim()||"";
 const urls=[...raw.matchAll(/https?:\/\/[^\s<>"')]+/gi)].map(match=>match[0].replace(/[.,;]+$/,""));
 const candidates=urls.filter(url=>!/(unsubscribe|opt.?out|preferences|tracking|pixel|privacy|terms|manage.?email)/i.test(url));
 const link=candidates.find(url=>/(job|project|listing|tender|opportunit|gig|hire|rfp|work)/i.test(url))||candidates[0]||"";
 const lines=raw.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
 const subject=value("subject");
 const title=subject||lines.find(line=>!/^from:|^to:|^date:|^subject:/i.test(line))||"";
 const budget=value("budget")||(/(?:USD|\$|GBP|£|SGD|MYR|RM|AUD|CAD)\s?[\d,.]+(?:\s?[-–]\s?(?:USD|\$|GBP|£|SGD|MYR|RM|AUD|CAD)?\s?[\d,.]+)?/i.exec(raw)?.[0]||"");
 const location=value("location")||value("country");
 const buyer=value("buyer")||value("company")||value("client");
 const posted=value("posted");
 return {url:link,title:title.slice(0,180),buyer,posted,budget,location,country:detectCountry(location),brief:raw.slice(0,2500),source:link?new URL(link).hostname:"Pasted job alert"};
}
export function selectDiscoveryWindow<T extends {posted?:string}>(items:T[],now=Date.now()){
 const within=(hours:number)=>items.filter(item=>{const time=Date.parse(item.posted||"");return Number.isFinite(time)&&time<=now+3600000&&time>=now-hours*3600000;});
 const latest=within(24);if(latest.length)return {items:latest,window:"24h" as const};
 const fallback=within(168);return {items:fallback,window:fallback.length?"7d" as const:"empty" as const};
}
export function mergeProjects(rows:Project[],incoming:Partial<Project>[]){
 const db=new Map(rows.map(p=>[p.url,p]));
 for(const item of incoming.slice(0,500)){const p=project(item);if(p&&!db.has(p.url)&&db.size<500)db.set(p.url,p);}
 return [...db.values()];
}
export function restoreLegacyScheduleHours(current:unknown,legacy:unknown){
 const allowed=[0,1,3,6,12];
 const saved=Number(current),previous=Number(legacy);
 if(allowed.includes(saved)&&saved!==0)return saved;
 return allowed.includes(previous)?previous:0;
}
const allServices=[...quickJobServices,...mainProjectServices,...recurringServices];
export function rank(p:Project,now=Date.now(),rates?:Rates,targets:readonly string[]=projectCountries){
 const text=textOf(p.title,p.brief,p.location);
 const hours=(now-Date.parse(p.posted))/3600000;
 const closed=p.listingStatus==="Closed"||/\b(closed for (applications|proposals)|position filled|applications closed|no longer accepting|project awarded|tender withdrawn)\b/i.test(text);
 const expired=Boolean(p.deadline&&p.deadline<today(now))||closed;
 const fresh=hours>=-1&&hours<=24,recent=fresh||hours>=0&&hours<=168;
 const capabilityMatch=/wordpress|website|web design|web development|redesign|landing page|cms|crm|dashboard|quotation|quote system|automation|subcontract|woocommerce|elementor|website maintenance|website management/i.test(text);
 const managed=/managed website|monthly support|ongoing (care|maintenance|updates|support)|website maintenance|website management|manage (our|my|existing) (site|website)|monthly retainer/i.test(text);
 const quick=/small (website )?fix|minor (website )?fix|landing page|homepage|contact form|migration|analytics|content updates|mobile (layout )?improvements|fix\b|setup|integration|automation|site redesign|website redesign/i.test(text);
 const id=/small (website )?fix|minor (website )?fix/i.test(text)?"small-fix":
  /landing page/i.test(text)?"landing-page":
  /content updates|copy updates|website content/i.test(text)?"content-updates":
  /homepage/i.test(text)?"homepage-redesign":
  /mobile (layout )?improvements|responsive (layout )?fix/i.test(text)?"mobile-improvements":
  /contact form/i.test(text)?"contact-form-setup":
  /migration/i.test(text)?"wordpress-migration":
  /crm.{0,30}analytics|analytics.{0,30}crm/i.test(text)?"crm-analytics-support":
  /enquiry dashboard|lead dashboard/i.test(text)?"enquiry-dashboard":
  /workflow automation|automation/i.test(text)?"workflow-automation":
  /crm integration|integrate.{0,20}crm/i.test(text)?"crm-integration":
  /website redesign|site redesign|redesign.{0,20}(website|site)/i.test(text)?"site-redesign":
  /wordpress setup|install.{0,20}wordpress/i.test(text)?"wordpress-setup":
  /maintenance/i.test(text)?"website-maintenance":
  /management|manage our site|manage our website/i.test(text)?"website-management":
  /custom (business )?app|business application|web application/i.test(text)?"custom-business-app":
  /woocommerce|online store|e-?commerce/i.test(text)?"online-store":
  /premium wordpress/i.test(text)?"premium-wordpress":
  /crm|dashboard|cms|quotation|quote system/i.test(text)?"cms-crm-website":"business-website";
 const item=allServices.find(s=>s.id===id)||allServices.find(s=>s.id==="business-website")!;
 const priceValue=rates?.[item.id]?.usd??item.prices.INTL.from??0;
 const recurring=recurringServices.some(s=>s.id===item.id);
 const price=formatCustomServicePrice({...item,prices:{...item.prices,INTL:{from:priceValue}}},"INTL")+(recurring?" / month":"")+" USD";
 const intent=/request for (proposal|quotation)|seeking (a |an )?(developer|designer|agency|freelancer|supplier)|looking for (a |an )?(developer|designer|agency|freelancer|wordpress|website|web designer|web developer)|need (a |an )?(website|developer|designer|agency|redesign)|hire|invitation to tender|subcontract(ing)? opportunity/i.test(text)?25:/freelance|contract|project brief|rfp|tender|supplier wanted/i.test(text)?18:10;
 const capability=p.fit==="Mismatch"?0:p.fit==="Confirmed"?20:capabilityMatch?12:0;
 const currency=p.budgetCurrency||(p.budget.match(/GBP|£|SGD|MYR|RM|AUD|CAD|USD|\$/i)?.[0]||"").toUpperCase();
 const currencyAmount=/^(?:USD\s*|\$)\s?([\d,]+(?:\.\d+)?)$/i.exec(p.budget)?.[1];
 const plainUsdAmount=/^\s*([\d,]+(?:\.\d+)?)\s*$/.exec(p.budget)?.[1];
 const rawAmount=currencyAmount||((currency==="USD"||currency==="$")&&!/^annual salary:/i.test(p.budget)?plainUsdAmount:undefined);
 const amount=rawAmount?Number(rawAmount.replaceAll(",","")):NaN;
 const hasProjectBudget=Boolean(p.budget.trim())&&!/^annual salary:/i.test(p.budget);
 const budget=hasProjectBudget?8:0;
 const profitability=hasProjectBudget&&(currency==="USD"||currency==="$")&&Number.isFinite(amount)&&priceValue>0?(amount>=priceValue?7:amount>=priceValue*.7?5:0):0;
 const freshness=fresh?15:recent?7:0;
 const competitionCount=Number(p.competition);
 const competition=p.competition.trim()&&Number.isFinite(competitionCount)&&competitionCount>=0?(competitionCount<=5?10:competitionCount<=15?7:competitionCount<=30?5:0):0;
 const portfolio=/renovation|construction|contractor/.test(text.toLowerCase())?10:0;
 const freeApplication=p.access==="Free"?5:0;
 const points={intent,capability,budget,profitability,freshness,competition,portfolio,freeApplication};
 const fitMismatch=p.fit==="Mismatch",paid=p.access==="Paid",manuallyIneligible=p.eligibility==="Ineligible";
 const outOfTarget=p.country!=="Unknown"&&!targets.includes(p.country);
 const sourceStatusUnknown=p.listingStatus==="Unknown";
 const needsSourceVerification=p.listingStatus==="Unverified";
 const skip=expired||fitMismatch||paid||outOfTarget||manuallyIneligible||sourceStatusUnknown||needsSourceVerification;
 const score=skip?0:Object.values(points).reduce((a,b)=>a+b,0);
 const offer=recurring?"Recurring":quick?"Individual":"Custom";
 const demo=/renovation|construction|contractor/.test(text.toLowerCase())?"Renovation contractor showcase":"";
 const portfolioUrl=demo?"/case-studies/showcase/renovation-contractor":"/portfolio";
 const eligibility=expired?"Ineligible · listing closed or past deadline":sourceStatusUnknown?"Source status unknown · verify original listing":needsSourceVerification?"Waiting for original-listing verification":fitMismatch?"Ineligible · capability mismatch":paid?"Ineligible · application fee":outOfTarget?"Outside selected target countries":p.eligibility==="Eligible"?"Manually confirmed eligible":p.eligibility==="Ineligible"?"Manually marked ineligible":p.fit==="Confirmed"&&p.access==="Free"&&p.country!=="Unknown"?"Potentially eligible · confirm listing rules":"Manual review required";
 const hoursEstimate=id==="small-fix"?"0.5":recurring?"Confirm monthly allowance":id==="site-redesign"?"8–20":id==="workflow-automation"||id==="crm-integration"?"4–12":id==="enquiry-dashboard"?"6–18":quick?"2–8":id==="business-website"?"16–35":id==="premium-wordpress"?"25–45":id==="online-store"?"25–50":id==="custom-business-app"?"50–120+":"35–90+";
 const question=managed?"Which updates take up most of your time each month?":quick?"Can you share the page and the change you want visitors to see?":"What should happen after someone sends an enquiry?";
 const portfolioLine=demo?" I can point you to the related "+demo.toLowerCase()+" as a relevant design reference.":"";
 const draft=(p.buyer?"Hi "+p.buyer+",":"Hello,")+"\n\nI came across your listing for "+p.title+". I can help with "+String(item.scope[0]||item.name).toLowerCase()+"."+portfolioLine+"\n\n"+question+"\n\nBennie Tay · Bennie Studio";
 return {offer,scope:item.name,price,points,score,expired,skip,stale:!expired&&!recent,due:fresh,recent,capabilityMatch,demo,portfolioUrl,eligibility,hours:hoursEstimate,priority:!skip&&recent&&score>=70&&p.fit==="Confirmed"&&p.access==="Free"&&p.country!=="Unknown"&&capabilityMatch,draft};
}
export function exportProjects(rows:Project[]){
 return [keys.join(","),...rows.map(r=>keys.map(k=>'"'+String(r[k]??"").replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(","))].join("\r\n");
}
export function csvProjects(value:string){
 const [headers,...rows]=parseCsvRecords(value.replace(/^\uFEFF/,""));
 const names=headers?.map(k=>k.trim().toLowerCase())||[];
 if(!names.includes("url"))throw Error("Use the exported CSV headers including url.");
 return rows.map(row=>Object.fromEntries(keys.map(k=>[k,row[names.indexOf(k)]||""])));
}
