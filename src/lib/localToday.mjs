import {businessFor,businessStore,focusedJournal} from './localBusinessWorkspace.mjs';
import {toolHref} from './localNavigation.mjs';
import {activeGoal} from './localGrowth.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const money=v=>Math.round(v*100)/100;
const age=(value,now)=>{const n=Date.parse(value||'');return Number.isFinite(n)&&n<=now.getTime()?now.getTime()-n:Infinity;};
/** Compact, private read-only projection. Never publishes, contacts, spends, or starts workers. */
export function todaySummary({store,journal,business,today,monitorActive,review,resources,dealActions=[],backup=null,now=new Date()}){
 const shared=business==='all',rows=businessStore(store,business).rows,month=today.slice(0,7),b=businessFor(business),actions=[];
 const push=(title,why,done,href)=>actions.push({title,why,done,href});
 const entries=shared?focusedJournal(store.rows,journal).entries.filter(e=>e.day?.startsWith(month)&&e.day<=today&&finite(e.grossUsd)&&finite(e.costUsd)&&e.evidence?.trim()):[];
 const opening=null;
 const allocations=shared?[]:rows.filter(r=>r.kind==='allocation'&&r.day?.startsWith(month)&&r.day<=today);
 const gross=shared?null:allocations.length?money(allocations.reduce((s,r)=>s+r.gross,0)):null;
 const cost=shared?null:allocations.length?money(allocations.reduce((s,r)=>s+r.cost,0)):null;
 const net=shared?entries.length||opening!==null?money(entries.reduce((s,e)=>s+money(e.grossUsd-e.costUsd),opening??0)):null:gross!==null&&cost!==null?money(gross-cost):null;
 const due=rows.filter(r=>r.nextDate&&r.nextDate<=today&&((r.kind==='workspaceTask'&&['planned','in progress'].includes(r.status))||(r.kind==='workspaceContact'&&r.status!=='closed'&&r.nextAction?.trim()))).sort((a,b)=>a.nextDate.localeCompare(b.nextDate)||a.id.localeCompare(b.id));
 const packets=rows.filter(r=>r.kind==='executionPacket'&&['prepared','reviewed'].includes(r.status));
 // Shared CRM is never fetched or attributed to a specific business implicitly.
 if(shared||business==='studio'){push('Review customer enquiries and replies','Current shared inbox evidence must be checked before sending new outreach.','Review genuine messages and record the next step.','/admin/local_customers?view=awaiting');for(const a of dealActions.filter(a=>a.rank<=4).slice(0,2))push(a.action+': '+a.title,'Existing Studio deal or customer commitment.','Update the deal with the agreed next action and evidence.','/admin/local_sales_operating?deal='+encodeURIComponent(a.id));}
 for(const r of due.slice(0,3))push(r.title,r.nextAction||'This task or contact review is due.','Record the outcome or set a realistic next review date.',toolHref(business,r.kind,null,r.id));
 const snap=(shared||business==='resources')?resources?.snapshots?.find(s=>s.period===month):null;
 const syncFresh=!!snap&&age(snap.generatedAt,now)<=36*3600000&&snap.source==='authenticated_get';
 // Legacy snapshots record authentication provenance separately in the store; do not infer live status from import.
 const source=snap?.source||snap?.provenance||null;
 const authenticated=source==='authenticated_get';
 const resourcesVisible=shared||business==='resources';
 if(resourcesVisible&&(!syncFresh||!authenticated))push('Refresh Resources evidence','The current-month authenticated snapshot is missing or stale.','Complete an authorized read-only sync; check its timestamp.',toolHref(business,'resources','sync'));
 if(resourcesVisible&&syncFresh&&authenticated&&snap?.service?.overdue>0)push('Review Resources service enquiries','Hosted evidence reports overdue service enquiries.','Review the actual hosted enquiry before replying.',toolHref(business,'resources','overview'));
 if(!shared&&due.length===0)push('Choose one revenue action','There are no due local task records in this workspace. That does not establish that no customers need attention.','Create a specific task with a deadline and next action.',toolHref(business,'workspaceTask'));
 if(shared&&packets.length)push('Review prepared work','Internal work packets are awaiting review.','Review the underlying evidence and approve or dismiss the packet.',toolHref(business,'execution'));
 if(shared&&!dealActions.some(a=>a.rank<=4)&&!due.length)push('Find an active buying request','No due Studio deal or local contact/task has been recorded in this summary. Prioritize real buying intent rather than generating another draft.','Verify the original request, scope and a permitted response route.','/admin/local_demand');
 if(business==='resources')push('Review a tracked direct offer','Prepare a qualified commercial campaign without assuming a successful payment or publication.','Review the offer, verify checkout readiness, and follow the hosted approval register.',toolHref(business,'resources','campaigns'));
 if(shared)push('Reconcile receipts and costs','Allocate the actual journal receipts and costs to Studio and Resources; other streams and unallocated balances are excluded.','Record receipts once in the journal, then reconcile the two business allocations.',toolHref(business,'allocation'));
 else push('Review business income & costs','Business allocations break down the shared journal; they are not extra cash.','Check this month’s allocations against the journal.',toolHref(business,'allocation'));
 const localState=monitorActive?'Lease active':'Monitoring off';
 const status=[{title:'Local planning',state:localState,detail:monitorActive?'Authorization is active; this does not prove the latest job completed.':'Enable monitoring if you want local scheduled planning.',href:toolHref(business,shared?'automation':'businessOps')}];
 if(shared)status.push({title:'Daily review',state:review?.day===today?String(review.status||'Recorded'):'No receipt today',detail:review?.day===today?'Recorded local review status; inspect the work before acting.':'No current-day review receipt in the local store.',href:toolHref(business,'automation')});
 if(resourcesVisible){status.push({title:'Resources evidence',state:syncFresh&&authenticated?'Recent authenticated snapshot':'Sync required',detail:snap?.generatedAt?'Report generated '+snap.generatedAt+'; imported evidence is not a live connection.':'No current-month report.',href:toolHref(business,'resources','sync')});const heartbeat=snap?.readiness?.organicCompletedAt;status.push({title:'Hosted organic worker',state:syncFresh&&authenticated&&age(heartbeat,now)<=36*3600000?String(snap.readiness.organicState||'Receipt recorded'):'Unverified',detail:heartbeat?'Cached completion: '+heartbeat:'No hosted completion evidence in cache.',href:toolHref(business,'resources','automation')});}
 if(shared)status.push({title:'Local backups',state:backup?'Snapshot present':'Check backup',detail:backup?'Latest daily snapshot folder: '+backup+'; run Maintenance to verify checksums.':'No daily snapshot folder found. Use the maintenance launcher.',href:toolHref(business,'setup')});
 if(shared){const resourceIndex=actions.findIndex(a=>a.href.includes('tool=resources'));if(resourceIndex>=3){const [resourceAction]=actions.splice(resourceIndex,1);actions.splice(2,0,resourceAction);}}
 return {business:b.id,label:b.label,today,revision:store.revision,finance:{basis:shared?'Reconciled Studio + Resources net':'Allocated net',net,gross,cost,days:shared?entries.length:allocations.length,target:shared?activeGoal(rows,month):null,provisional:true},dueCount:due.length,preparedCount:packets.length,actions:actions.slice(0,3),moreActions:Math.max(0,actions.length-3),status};
}
