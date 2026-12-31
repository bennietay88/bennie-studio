/** Fixed-origin hybrid coordination. No credential persistence, billing or publication. */
import {resourcesOrigin,resourcesCampaigns,publicationUrl,validPeriod} from '../src/lib/localResourcesV7.mjs';
export const SYNC_INTERVAL_MS=45*60*1000;
export const tokenValid=token=>typeof token==='string'&&token.length>=30&&token.length<=8192&&/^[A-Za-z0-9._~-]+$/.test(token);
export function sessionDeadline(token,now=Date.now()){
 if(!tokenValid(token))throw Error('Enter a short-lived Resources admin access token.');
 // Unverified claims only bound local lifetime; hosted authentication decides access.
 let exp;try{const parts=token.split('.');if(parts.length!==3)throw Error();exp=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).exp*1000;}catch{throw Error('Background sync requires a short-lived JWT access token.');}
 if(!Number.isSafeInteger(exp)||exp<=now+30000)throw Error('Resources token is expired or expires too soon.');
 return Math.min(exp-15000,now+8*3600000);
}
const paths=new Set([
 '/api/commercial-growth/revenue-campaigns','/api/commercial-growth/readiness','/api/commercial-growth/revenue-v3','/api/commercial-growth/revenue-campaign-state',
 '/api/revenue-engine/attribution','/api/commercial-growth/affiliate-portfolio','/api/organic-overview','/api/organic-seo-workbench',
 '/api/lead-delivery/status','/api/commercial-growth/sales-lifecycle','/api/admin/product-imports/namednest'
]);
export async function resourcesJson(token,path,fetcher=fetch,body){
 if(!tokenValid(token))throw Error('Enter a valid short-lived Resources admin bearer token and month.');
 const url=new URL(path,resourcesOrigin);if(url.origin!==resourcesOrigin||!paths.has(url.pathname)||url.hash||url.username||url.password)throw Error('Invalid Resources endpoint.');
 if(body!==undefined&&url.pathname!=='/api/commercial-growth/revenue-campaign-state')throw Error('Resources write not allowed.');
 const res=await fetcher(url.href,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error('Resources read failed (HTTP '+res.status+'). Check admin access.');
 if(!res.body||!String(res.headers.get('content-type')).includes('application/json'))throw Error('Resources returned a non-JSON response.');
 const reader=res.body.getReader();let size=0,chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024)throw Error('Resources response exceeds bounded sync limit.');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('Invalid Resources JSON.');}
}

const cleanText=(value,max=240)=>typeof value==='string'?[...value].filter(ch=>{const n=ch.charCodeAt(0);return n>=32&&n!==127;}).join('').trim().slice(0,max):'';
const cleanNumber=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
const cleanDate=value=>typeof value==='string'&&value.length<=48&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
const cleanPath=value=>{if(typeof value!=='string'||!value||value.length>800)return '';try{const u=new URL(value,'https://resources.bennietay.com');if(u.origin!=='https://resources.bennietay.com'||u.username||u.password||u.pathname.startsWith('/api/')||u.pathname.startsWith('/admin/'))return '';if(u.pathname.split('/').some(part=>part==='.'||part==='..'))return '';return u.pathname+u.search;}catch{return '';}};
const availability=(value)=>value&&typeof value==='object'?{available:true}:{available:false};

export function normalizeResourcesOperations(raw={},now=new Date()){
 const attribution=raw.attribution&&typeof raw.attribution==='object'?raw.attribution:null;
 const portfolio=raw.affiliatePortfolio&&typeof raw.affiliatePortfolio==='object'?raw.affiliatePortfolio:null;
 const editorial=raw.editorial&&typeof raw.editorial==='object'?raw.editorial:null;
 const seo=raw.seo&&typeof raw.seo==='object'?raw.seo:null;
 const delivery=raw.delivery&&typeof raw.delivery==='object'?raw.delivery:null;
 const lifecycle=raw.lifecycle&&typeof raw.lifecycle==='object'?raw.lifecycle:null;
 const products=raw.products&&typeof raw.products==='object'?raw.products:null;
 const attrRecords=Array.isArray(attribution?.records)?attribution.records.slice(0,100).map(row=>({
  clickId:cleanText(row?.clickId,120),status:['matched','unmatched','unattributed'].includes(row?.status)?row.status:'unattributed',
  program:cleanText(row?.program,100),page:cleanPath(row?.page),clickedAt:cleanDate(row?.clickedAt),
  source:cleanText(row?.source,120),utmSource:cleanText(row?.utmSource,120),utmMedium:cleanText(row?.utmMedium,120),
  campaign:cleanText(row?.campaign,160),utmContent:cleanText(row?.utmContent,160),utmTerm:cleanText(row?.utmTerm,160),
  referrerHost:cleanText(row?.referrerHost,180),ctaPosition:cleanText(row?.ctaPosition,120)
 })): [];
 const partnerRows=Array.isArray(portfolio?.rows)?portfolio.rows.slice(0,80).map(row=>({
  slug:cleanText(row?.slug,80),name:cleanText(row?.name,120),model:['subscription_recurring','usage_recurring','one_time','unknown'].includes(row?.model)?row.model:'unknown',
  path:cleanPath(row?.path),publicTerms:cleanText(row?.publicTerms,420),source:(()=>{try{const u=new URL(row?.source);return u.protocol==='https:'&&!u.username&&!u.password?u.href.slice(0,500):'';}catch{return '';}})(),
  linked:row?.linked===true,approvalEvidenced:row?.approvalEvidenced===true,recurringVerifiedTerms:row?.recurringVerifiedTerms===true,
  contract:row?.contract?{confirmed:row.contract.confirmed===true,accountAccepted:row.contract.accountAccepted===true,model:cleanText(row.contract.model,40),durationMonths:Number.isInteger(row.contract.durationMonths)?row.contract.durationMonths:null,lifetime:row.contract.lifetime===true}:null,
  metrics:row?.metrics?{approvedUsd:cleanNumber(row.metrics.approvedUsd),paidUsd:cleanNumber(row.metrics.paidUsd),transactions:cleanNumber(row.metrics.transactions)}:null,
  nextAction:cleanText(row?.nextAction,300)
 })).filter(row=>row.slug&&row.name):[];
 const articles=Array.isArray(editorial?.articles)?editorial.articles.slice(0,200).map(row=>({
  slug:cleanText(row?.slug,100),title:cleanText(row?.title,180),keyword:cleanText(row?.keyword,160),program:cleanText(row?.program,80),
  status:['draft','approved','published'].includes(row?.status)?row.status:'unknown',
  publishAt:cleanDate(row?.publishAt),publishedAt:cleanDate(row?.publishedAt),updatedAt:cleanDate(row?.updatedAt),revision:Number.isInteger(row?.revision)?row.revision:null,
  longFormRequired:row?.longFormRequired===true
 })).filter(row=>row.slug&&row.title):[];
 const issues=Array.isArray(seo?.issues)?seo.issues.slice(0,80).map(row=>({
  priority:['P0','P1','P2','P3','P4','P5','P7','P9'].includes(row?.priority)?row.priority:'P3',
  path:cleanPath(row?.path),code:cleanText(row?.code,80),detail:cleanText(row?.detail,360)
 })): [];
 const measuredPages=Array.isArray(seo?.performance?.pages)?seo.performance.pages.slice(0,40).map(row=>({
  page:cleanPath(row?.page),pageviews:cleanNumber(row?.pageviews),affiliateClicks:cleanNumber(row?.affiliateClicks),verifiedCommissionUsd:cleanNumber(row?.verifiedCommissionUsd),conversions:cleanNumber(row?.conversions),action:cleanText(row?.action,180)
 })).filter(row=>row.page):[];
 const opportunities=Array.isArray(seo?.search?.opportunities)?seo.search.opportunities.slice(0,30).map(row=>({
  query:cleanText(row?.query,180),page:cleanPath(row?.page),impressions:cleanNumber(row?.impressions),clicks:cleanNumber(row?.clicks),position:cleanNumber(row?.position),ctr:cleanNumber(row?.ctr),action:cleanText(row?.action,180)
 })).filter(row=>row.query):[];
 const deliveryCounts=delivery?.counts&&typeof delivery.counts==='object'?{pending:cleanNumber(delivery.counts.pending),sent:cleanNumber(delivery.counts.sent),failed:cleanNumber(delivery.counts.failed),suppressed:cleanNumber(delivery.counts.suppressed)}:{pending:null,sent:null,failed:null,suppressed:null};
 return {
  checkedAt:now.toISOString(),
  attribution:attribution?{available:true,checkedAt:cleanDate(attribution.checkedAt),total:cleanNumber(attribution.total),matched:cleanNumber(attribution.matched),unmatched:cleanNumber(attribution.unmatched),unattributed:cleanNumber(attribution.unattributed),coverage:cleanNumber(attribution.coverage),commissionInventoryCapped:attribution.commissionInventoryCapped===true,clickInventoryCapped:attribution.clickInventoryCapped===true,records:attrRecords}: {available:false,records:[]},
  affiliatePortfolio:portfolio?{available:true,ledgerCapped:portfolio.ledgerCapped===true,rows:partnerRows}:{available:false,ledgerCapped:false,rows:[]},
  seo:seo?{available:true,generatedAt:cleanDate(seo.generatedAt),inventory:seo.inventory?{published:cleanNumber(seo.inventory.published),valid:cleanNumber(seo.inventory.valid),drafts:cleanNumber(seo.inventory.drafts),approved:cleanNumber(seo.inventory.approved)}:null,geo:seo.geo?{directAnswerReady:cleanNumber(seo.geo.directAnswerReady),sourceSupported:cleanNumber(seo.geo.sourceSupported),note:cleanText(seo.geo.note,260)}:null,search:seo.search?{fresh:seo.search.fresh===true,checkedAt:cleanDate(seo.search.checkedAt),period:cleanText(seo.search.period,7),opportunities}:null,performance:seo.performance?{fresh:seo.performance.fresh===true,generatedAt:cleanDate(seo.performance.generatedAt),capped:seo.performance.capped===true}:null,issues,measuredPages,opportunities}: {available:false,issues:[],measuredPages:[],opportunities:[]},
  editorial:editorial?{available:true,enabled:editorial.config?.enabled===true,search:editorial.search?{source:cleanText(editorial.search.source,60),isLiveGsc:editorial.search.isLiveGsc===true,checkedAt:cleanDate(editorial.search.checkedAt),lastUpdated:cleanDate(editorial.search.lastUpdated),rows:cleanNumber(editorial.search.rows),clicks:cleanNumber(editorial.search.clicks),impressions:cleanNumber(editorial.search.impressions)}:null,articles,articleCounts:{draft:articles.filter(a=>a.status==='draft').length,approved:articles.filter(a=>a.status==='approved').length,published:articles.filter(a=>a.status==='published').length,scheduled:articles.filter(a=>a.status==='approved'&&a.publishAt&&Date.parse(a.publishAt)>now.getTime()).length,overdue:articles.filter(a=>a.status!=='published'&&a.publishAt&&Date.parse(a.publishAt)<now.getTime()).length},runs:Array.isArray(editorial.runs)?editorial.runs.slice(0,15).map(row=>({at:cleanDate(row?.at),state:cleanText(row?.state,50),published:Array.isArray(row?.published)?row.published.length:null})):[]}: {available:false,articles:[],articleCounts:{draft:0,approved:0,published:0,scheduled:0,overdue:0}},
  delivery:delivery?{available:true,smtpConfigured:delivery.smtpConfigured===true,counts:deliveryCounts,note:cleanText(delivery.note,260)}:{available:false,counts:deliveryCounts},
  lifecycle:lifecycle?{available:true,delivery:lifecycle.delivery||null,recovery:lifecycle.recovery||null,needsReview:cleanNumber(lifecycle.needsReview),capped:lifecycle.capped===true}:{available:false},
  products:products?{available:true,writeEnabled:products.writeEnabled===true,state:cleanText(products.state||products.status,60),updatedAt:cleanDate(products.updatedAt),count:cleanNumber(products.count)}:{available:false}
 };
}

export async function readResourcesOperations(token,fetcher=fetch){
 const requests=[
  ['attribution','/api/revenue-engine/attribution'],
  ['affiliatePortfolio','/api/commercial-growth/affiliate-portfolio'],
  ['editorial','/api/organic-overview'],
  ['seo','/api/organic-seo-workbench'],
  ['delivery','/api/lead-delivery/status'],
  ['lifecycle','/api/commercial-growth/sales-lifecycle'],
  ['products','/api/admin/product-imports/namednest']
 ];
 const settled=await Promise.all(requests.map(async([key,path])=>{try{return [key,await resourcesJson(token,path,fetcher)];}catch{return [key,null];}}));
 return normalizeResourcesOperations(Object.fromEntries(settled),new Date());
}

const canonicalUrl=v=>{const u=new URL(v);u.searchParams.sort();return u.href;};
export function validateHandoff(local,remote,confirmed){
 if(!local?.handoffEligible||confirmed!==true)throw Error('Review and approve the unchanged catalogue copy locally first.');
 if(!remote||remote.id!==local.id||remote.copy!==local.copy||canonicalUrl(remote.url)!==canonicalUrl(local.url))throw Error('Hosted copy or destination differs. Review in hosted admin; no approval sent.');
 if(!['draft','approved','published_recorded'].includes(remote.status))throw Error('Unknown hosted campaign status.');
 return remote.status;
}
export function hostedRegister(raw,now=new Date()){
 if(!Array.isArray(raw?.campaigns))throw Error('Invalid hosted campaign register.');
 const known=new Map(resourcesCampaigns.map(c=>[c.id,c])),seen=new Set(),states=[];
 for(const row of raw.campaigns.slice(0,100)){
  if(!known.has(row?.id))continue;
  if(seen.has(row.id)||!['draft','approved','published_recorded'].includes(row.status))throw Error('Invalid hosted campaign record.');seen.add(row.id);
  states.push({id:row.id,status:row.status,evidenceSource:'authenticated_get',evidence:row.status==='published_recorded'?publicationUrl(known.get(row.id).channel,row.evidence):'',updatedAt:typeof row.updatedAt==='string'&&Number.isFinite(Date.parse(row.updatedAt))?new Date(row.updatedAt).toISOString():null});
 }
 return {at:now.toISOString(),states};
}
export function mergeHostedRegister(state,register){
 const locks=new Map((state.hostedPublications||[]).map(c=>[c.id,c]));for(const c of register.states)if(c.status==='published_recorded'&&(!locks.has(c.id)||locks.get(c.id).evidence===c.evidence))locks.set(c.id,{...c,evidenceSource:'authenticated_get'});
 return {...state,hostedRegister:register,hostedPublications:[...locks.values()]};
}
export function appendHybridJournal(state,entry,now=new Date()){
 return {...state,hybridJournal:[{at:now.toISOString(),kind:entry.kind,status:entry.status,...(entry.id?{id:entry.id}:{}),...(entry.period?{period:entry.period}:{})},...(state.hybridJournal||[])].slice(0,100)};
}
