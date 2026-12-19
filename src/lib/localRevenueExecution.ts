import {addDay,monthGoal,journalMonthDates,verifiedNet,type SprintEntry} from './localSalesSprint.js';
import {balance,openDeal,forecastPlan,type Deal,type Forecast} from './localSalesOperating.js';
export type JournalEvidence={entries:SprintEntry[];decOpeningNet:number|null;openingEvidence:string};
export type AcquisitionSignals={urgent:number|null;leads:number|null;replies:number|null;interested7d?:number|null;questions7d?:number|null;accepted7d?:number|null;delivered7d?:number|null;awaiting?:number|null;replyTasks?:number|null};
export type RevenueAction={key:string;title:string;why:string;minutes:number;to:string;dealId?:string};
export function revenueGap(journal:JournalEvidence|null,today:string,forecast:Forecast|null,goalOverride?:number){
 const month=today.slice(0,7),goal=goalOverride??monthGoal(month)?.goal??null;
 const monthDates=journalMonthDates(month),dates=monthDates.filter(d=>d<=today),remaining=monthDates.filter(d=>d>=today).length;
 const verified=new Map((journal?.entries??[]).filter(e=>dates.includes(e.day)).map(e=>[e.day,verifiedNet(e)]));
 const values=[...verified.values()].filter((n):n is number=>n!==null);
 const opening=month==='2026-12'&&journal?.openingEvidence.trim()?journal.decOpeningNet:null;
 const known=values.length>0||opening!==null?Math.round((values.reduce((a,b)=>a+b,0)+(opening??0))*100)/100:null;
 const complete=!!journal&&dates.length>0&&values.length===dates.length&&(month!=='2026-12'||opening!==null);
 const gap=goal!==null&&known!==null?Math.max(0,Math.round((goal-known)*100)/100):null;
 let scenario:ReturnType<typeof forecastPlan>|null=null;
 // Fixed overhead is an explicit remaining-cost assumption, not a second ledger entry.
 if(forecast&&goal!==null){try{scenario=forecastPlan({...forecast,goal:gap??goal});}catch{}}
 return {goal,known,complete,gap,remaining,reconciled:values.length,expected:dates.length,openingMissing:month==='2026-12'&&opening===null,scenario,perDay:gap!==null&&remaining>0?Math.round(gap/remaining*100)/100:null};
}
export function revenueActions(deals:Deal[]|null,signals:AcquisitionSignals|null,today:string,availableMinutes:number){
 const actions:RevenueAction[]=[];const push=(a:RevenueAction)=>actions.push(a);
 if(signals===null||signals.urgent===null||signals.leads===null||signals.replies===null||signals.awaiting===null||signals.replyTasks===null)push({key:'verify',title:'Verify CRM and inbox availability',why:'Unavailable data is not zero. Inspect actual messages and enquiries.',minutes:10,to:'/admin/local_customers?view=awaiting'});
 if(signals?.urgent||signals?.leads||signals?.replies||signals?.awaiting||signals?.replyTasks)push({key:'warm',title:'Resolve genuine enquiries and replies',why:`Unanswered enquiries: ${signals?.awaiting??'unknown'}; open reply tasks: ${signals?.replyTasks??'unknown'}. Verify human intent and permitted response before new outreach.`,minutes:20,to:'/admin/local_customers?view=awaiting'});
 if(signals?.urgent)push({key:'urgent',title:'Review urgent CRM tasks',why:`${signals.urgent} high-priority overdue tasks; verify the underlying customer issue.`,minutes:15,to:'/admin/overdue_followups?priority=high&due=overdue'});
 const due=(d:Deal)=>!d.nextDate||d.nextDate<=today;
 const sorted=(deals??[]).filter(d=>d.stage!=='lost').sort((a,b)=>(a.nextDate||'').localeCompare(b.nextDate||'')||a.id.localeCompare(b.id));
 for(const d of sorted.filter(d=>d.stage==='won'&&d.deliveryDue&&d.deliveryDue<=today&&!['delivered','support'].includes(d.delivery)).slice(0,2))push({key:'delivery:'+d.id,title:'Resolve delivery: '+d.name,why:'Protect customer commitments and retention.',minutes:20,to:'/admin/local_sales_operating?deal='+encodeURIComponent(d.id)});
 for(const d of sorted.filter(d=>due(d)&&(d.stage==='payment_pending'||d.stage==='won'&&(balance(d)??0)>0)).slice(0,3))push({key:'payment:'+d.id,title:'Verify payment: '+d.name,why:'Confirm agreed balance and payment evidence; never count an unpaid quote as income.',minutes:15,to:'/admin/local_sales_operating?deal='+encodeURIComponent(d.id)});
 for(const d of sorted.filter(d=>due(d)&&openDeal(d)&&d.stage!=='payment_pending'&&['discovery','proposal','negotiation'].includes(d.stage)).slice(0,4))push({key:'close:'+d.id,title:'Advance '+d.name,why:d.nextAction||'Confirm buyer need, scope, budget and decision date.',minutes:20,to:'/admin/local_sales_operating?deal='+encodeURIComponent(d.id)});
 // A recorded interested classification is a review signal, not a qualified lead or cohort conversion rate.
 if(signals?.interested7d===0&&(signals.accepted7d??0)>=100)push({key:'diagnose',title:'Stop increasing outreach volume; diagnose the offer',why:'At least 100 accepted messages and no interested-classified inbound events in the last 7 days. These are event counts, not a matched cohort. Review delivery, replies, targeting and the offer.',minutes:25,to:'/admin/local_inbox'});
 if(signals?.interested7d||signals?.questions7d)push({key:'replies',title:'Review interested replies and questions',why:'Read actual messages; distinguish a buying request from an objection, automatic reply or general question.',minutes:20,to:'/admin/local_inbox'});
 for(const d of sorted.filter(d=>due(d)&&['qualified','contacted'].includes(d.stage)).slice(0,3))push({key:'qualify:'+d.id,title:'Qualify '+d.name,why:'Confirm source evidence, service fit and an agreed next step; do not treat a cold prospect as a buyer.',minutes:15,to:'/admin/local_sales_operating?deal='+encodeURIComponent(d.id)});
 push({key:'demand',title:'Find active buying requests',why:'Prefer posted project requests, referrals and agency subcontracting over generic prospect lists.',minutes:30,to:'/admin/local_demand'});
 push({key:'review',title:'Record actual outcomes and reconcile cash',why:'Update deal stages and evidence, log receipts and expenses once in the local journal.',minutes:10,to:'#daily-journal'});
 const budget=Math.max(15,Math.min(480,Math.floor(availableMinutes)||90));
 let used=0;const todayActions:RevenueAction[]=[];const deferred:RevenueAction[]=[];
 // Do not skip a higher priority action simply to fit a lower priority one.
 for(const a of actions){if(used+a.minutes<=budget&&deferred.length===0){todayActions.push(a);used+=a.minutes;}else deferred.push(a);}
 return {todayActions,deferred,used,budget};
}
export const demandSearches=[
 {title:'Website projects requested by buyers',query:'("looking for a web designer" OR "need a website developer" OR "website redesign needed") (Malaysia OR Singapore OR UK)',offer:'Offer a scoped website build or redesign after confirming their requirements.'},
 {title:'Agency overflow and subcontracting',query:'("looking for freelance web developer" OR "web design subcontractor" OR "white label web design partner")',offer:'Offer a clearly bounded delivery assignment with a confirmed deadline.'},
 {title:'Local SME requests',query:'("looking for someone to build a website" OR "recommend website designer") Malaysia',offer:'Offer an enquiry-focused site, only where a request or permission exists.'},
 {title:'Workflow automation requests',query:'("need help automating" OR "looking for automation specialist") (small business OR agency)',offer:'Scope a specific workflow and verify feasibility before pricing.'}
];
export function channelDecision(entries:SprintEntry[],today:string){
 const start=addDay(today,-6),rows=entries.filter(e=>e.day>=start&&e.day<=today);
 const total=(k:'qualified'|'personalContacts'|'followups'|'proposals')=>rows.reduce((s,e)=>s+e[k],0);
 return {days:rows.length,qualified:total('qualified'),contacts:total('personalContacts'),followups:total('followups'),proposals:total('proposals'),start,end:today};
}
