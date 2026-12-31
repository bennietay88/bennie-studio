/** Authenticated loopback only. Cloud owns external execution; local owns preparation. */
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {activeLease,leaseFile,ownerId,privateRead,privateWrite} from './localRevenueConnectors.mjs';
import {validPeriod,localDay,normalizeResourcesSnapshot,initialResourcesState,mergeResourcesSnapshot,effectiveCampaigns,changeCampaign,changeResourcesTask,buildResourcesPlan,importSearchEvidence,searchOpportunities} from '../src/lib/localResourcesV7.mjs';
import {resourcesJson,readResourcesOperations,tokenValid,sessionDeadline,SYNC_INTERVAL_MS,validateHandoff,hostedRegister,mergeHostedRegister,appendHybridJournal} from './localResourcesHybrid.mjs';
const file=owner=>'resources-management-'+ownerId(owner)+'.json';
export function loadResources(dir,owner){const s=privateRead(dir,file(owner),initialResourcesState());if(s.version!==1||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.snapshots)||!Array.isArray(s.campaignEdits)||!Array.isArray(s.tasks)||!Array.isArray(s.runs)||typeof s.enabled!=='boolean')throw Error('Resources state unreadable; preserve the private file.');return s;}
function save(dir,owner,state){return privateWrite(dir,file(owner),{...state,revision:state.revision+1});}
export async function readResourcesReport(token,period,fetcher=fetch){
 if(!tokenValid(token)||!validPeriod(period))throw Error('Enter a valid short-lived Resources admin bearer token and month.');
 const [revenue,campaigns,readiness,operations]=await Promise.all([resourcesJson(token,'/api/commercial-growth/revenue-v3?period='+encodeURIComponent(period),fetcher),resourcesJson(token,'/api/commercial-growth/revenue-campaigns',fetcher),resourcesJson(token,'/api/commercial-growth/readiness',fetcher),readResourcesOperations(token,fetcher)]);return {revenue,campaigns,readiness,operations};
}
function withPlan(s,now,target){const plan=buildResourcesPlan(s,now,target);return {...s,runs:[plan,...s.runs.filter(r=>r.day!==plan.day)].slice(0,90)};}
export function runResourcesDay(dir,owner,now=new Date(),target=null,force=false){const s=loadResources(dir,owner);if(!force&&s.runs.some(r=>r.day===localDay(now)))return s;return save(dir,owner,withPlan(s,now,target));}
export function registerLocalResources({app,authenticate,rateLimit,dir=join(homedir(),'.config','bennie-studio'),targetFor=(owner)=>null,fetcher=fetch,clock=()=>new Date()}){
 const base='/api/local-workspace/resources-management',active=new Set(),sessions=new Map();const limit=keyPrefix=>rateLimit({windowMs:60000,max:12,keyPrefix});
 const leaseOwner=()=>activeLease(privateRead(dir,leaseFile),clock().getTime());
 function session(owner){const x=sessions.get(owner);if(x&&(x.expires<=clock().getTime()||leaseOwner()!==owner)){sessions.delete(owner);return null;}return x||null;}
 const view=(s,owner)=>{const x=session(owner);return {store:s,campaigns:effectiveCampaigns(s),plan:buildResourcesPlan(s,clock(),targetFor(owner)),search:searchOpportunities(s.searchEvidence,clock()),operations:s.operationsSnapshot||null,operationsSync:s.operationsSync||null,monitorActive:leaseOwner()===owner,hybrid:{connected:!!x,expiresAt:x?new Date(x.expires).toISOString():null,nextSyncAt:x?new Date(x.nextAt).toISOString():null,intervalMinutes:SYNC_INTERVAL_MS/60000,working:active.has(owner),authority:'hosted_execution'}};};
 const failure=(res,e)=>res.status(400).json({error:e instanceof Error?e.message.slice(0,400):'Local Resources operation failed.'});
 async function sync(owner,s,token,period,kind='sync'){
  let raw;try{raw=await readResourcesReport(token,period,fetcher);}catch(e){if(e instanceof Error&&/^Resources read failed \(HTTP \d+\)|^Resources returned|^Resources response|^Invalid Resources JSON|^Enter a valid/.test(e.message))throw e;throw Error('Resources connection unavailable. No snapshot changed; retry explicitly.');}
  const now=clock(),normalized=normalizeResourcesSnapshot(raw,period,now),current=loadResources(dir,owner);if(current.revision!==s.revision)throw Error('Local records changed during sync. Refresh before retrying.');let next=mergeResourcesSnapshot(current,normalized,'authenticated_get');if(normalized.operations)next={...next,operationsSnapshot:normalized.operations,operationsSync:{at:now.toISOString(),period,source:'authenticated_get'}};next=appendHybridJournal(next,{kind,status:'completed',period},now);if(next.enabled)next=withPlan(next,now,targetFor(owner));return save(dir,owner,next);
 }
 function recordFailure(owner,kind,period){try{save(dir,owner,appendHybridJournal(loadResources(dir,owner),{kind,status:'failed',period},clock()));}catch{/* preserve file; never retry remote call */}}
 async function background(owner,x){if(active.has(owner))return;active.add(owner);try{await sync(owner,loadResources(dir,owner),x.token,localDay(clock()).slice(0,7),'scheduled_sync');if(sessions.get(owner)===x)x.nextAt=clock().getTime()+SYNC_INTERVAL_MS;}catch{if(sessions.get(owner)===x)sessions.delete(owner);recordFailure(owner,'scheduled_sync',localDay(clock()).slice(0,7));}finally{active.delete(owner);}}
 app.get(base,authenticate,limit('resources-management-read'),(req,res)=>{try{return res.json(view(loadResources(dir,req.user.id),req.user.id));}catch(e){return failure(res,e);}});
 app.post(base,authenticate,limit('resources-management-write'),async(req,res)=>{const owner=req.user.id;try{const a=req.body||{};if(a.action==='hybrid-stop'){if(active.has(owner))return res.status(409).json({error:'A synchronization or handoff is in progress; refresh before stopping.'});sessions.delete(owner);return res.json(view(loadResources(dir,owner),owner));}if(active.has(owner))return res.status(409).json({error:'Resources synchronization already running.'});const s=loadResources(dir,owner);if(!Number.isSafeInteger(a.revision)||a.revision!==s.revision)return res.status(409).json({error:'Local records changed; refresh first.'});let next;
  if(a.action==='hybrid-start'){
   if(leaseOwner()!==owner)throw Error('Enable the existing Revenue OS server monitoring lease first.');const expires=sessionDeadline(a.token,clock().getTime()),period=localDay(clock()).slice(0,7);sessions.delete(owner);active.add(owner);
   try{next=await sync(owner,s,a.token,period,'session_start');if(leaseOwner()===owner&&expires>clock().getTime())sessions.set(owner,{token:a.token,expires,nextAt:clock().getTime()+SYNC_INTERVAL_MS});}finally{active.delete(owner);}return res.json(view(next,owner));
  }
  if(a.action==='sync'||a.action==='import'){if(!validPeriod(a.period))throw Error('Select a reporting month.');active.add(owner);try{if(a.action==='sync'){next=await sync(owner,s,a.token,a.period);return res.json(view(next,owner));}const normalized=normalizeResourcesSnapshot(a.snapshot,a.period,clock());next=mergeResourcesSnapshot(s,normalized,'owner_import');}finally{active.delete(owner);}}
  else if(a.action==='handoff'){
   const local=effectiveCampaigns(s).find(c=>c.id===a.id),x=session(owner);if(!x)throw Error('Start an authenticated hybrid sync session first.');if(!local?.handoffEligible||a.confirmed!==true||a.copy!==local.copy)throw Error('Confirm the exact approved catalogue copy before handoff.');active.add(owner);
   try{
    const path='/api/commercial-growth/revenue-campaigns',before=await resourcesJson(x.token,path,fetcher),register=hostedRegister(before,clock()),remote=before.campaigns.find(c=>c.id===local.id),status=validateHandoff(local,remote,true);
    // A previous publication or approval is authoritative. Never downgrade or publish from here.
    if(status!=='draft'){next=appendHybridJournal(mergeHostedRegister(s,register),{kind:'campaign_handoff',status:'already_'+status,id:local.id},clock());return res.json(view(save(dir,owner,next),owner));}
    if(session(owner)!==x)throw Error('Session expired or stopped before approval.');
    // Persist an attempt before any write. No automatic retry after an uncertain response.
    const pending=save(dir,owner,appendHybridJournal(mergeHostedRegister(s,register),{kind:'campaign_handoff',status:'attempted',id:local.id},clock()));
    try{await resourcesJson(x.token,'/api/commercial-growth/revenue-campaign-state',fetcher,{id:local.id,status:'approved',confirmed:true});const after=await resourcesJson(x.token,path,fetcher),verified=hostedRegister(after,clock());const row=verified.states.find(c=>c.id===local.id);if(!row||!['approved','published_recorded'].includes(row.status))throw Error('Approval not confirmed');next=appendHybridJournal(mergeHostedRegister(pending,verified),{kind:'campaign_handoff',status:'confirmed_'+row.status,id:local.id},clock());return res.json(view(save(dir,owner,next),owner));}
    catch{save(dir,owner,appendHybridJournal(pending,{kind:'campaign_handoff',status:'unconfirmed',id:local.id},clock()));throw Error('Hosted approval outcome unconfirmed. Refresh hosted evidence before any new attempt; no automatic retry.');}
   }finally{active.delete(owner);}
  }
  else if(a.action==='campaign'){
   const c=effectiveCampaigns(s).find(c=>c.id===a.id);if(c?.remoteStatus==='approved')throw Error('A hosted approval already exists. Synchronize the current register before changing or recording this campaign.');
   next=changeCampaign(s,{...a,action:a.operation},clock());
  }
  else if(a.action==='task')next=changeResourcesTask(s,a,clock(),randomUUID);
  else if(a.action==='search-import')next={...s,searchEvidence:importSearchEvidence(a.csv,a.start,a.end,clock())};
  else if(a.action==='automation'){if(typeof a.enabled!=='boolean')throw Error('Specify local automation status.');if(a.enabled&&leaseOwner()!==owner)throw Error('Enable the existing Revenue OS server monitoring lease first.');next={...s,enabled:a.enabled};}
  else if(a.action==='run'){return res.json(view(runResourcesDay(dir,owner,clock(),targetFor(owner),true),owner));}
  else throw Error('Unknown Resources action.');return res.json(view(save(dir,owner,next),owner));
 }catch(e){return failure(res,e);}});
 // Local preparation remains independent of network. Background sync runs only under explicit short-lived authorization.
 const tick=async()=>{try{const owner=leaseOwner();for(const id of sessions.keys())session(id);if(!owner||active.has(owner))return;const x=session(owner);if(x&&x.nextAt<=clock().getTime())await background(owner,x);if(!active.has(owner)&&loadResources(dir,owner).enabled)runResourcesDay(dir,owner,clock(),targetFor(owner));}catch{console.warn('Resources hybrid preparation unavailable; preserve private state.');}};
 const timer=setInterval(()=>void tick(),60000);timer.unref();return {stop:()=>{clearInterval(timer);sessions.clear();},tick};
}
