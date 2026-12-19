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
const paths=new Set(['/api/commercial-growth/revenue-campaigns','/api/commercial-growth/readiness','/api/commercial-growth/revenue-v3','/api/commercial-growth/revenue-campaign-state']);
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
