import {z} from "zod";
import {DAILY_ROUTINES,rankSalesWork,type SalesWorkItem,type SalesWorkLog} from "../src/lib/dailySalesWork.js";
import {studioDay} from "./studioMonetisation.js";
import {proposalIsPaid} from "../src/lib/commercialExecution.js";
const pageSize=12;
const rowKey=(prefix:string,id:string)=>prefix+":"+id;
const focus=(route:string,key:string,id:string)=>route+"?"+key+"="+encodeURIComponent(id);
const resultRows=async(q:any)=>{const r=await q;if(r.error||!Array.isArray(r.data))throw Error("QUEUE_SOURCE_UNAVAILABLE");return {rows:r.data,total:typeof r.count==="number"?r.count:null};};
export async function studioDailySalesQueue(db:any,now=new Date()){
 const day=studioDay(now),at=now.toISOString(),end=new Date(Date.parse(day+"T00:00:00+08:00")+86400000).toISOString();
 const queries={
  enquiries:resultRows(db.from("leads").select("id,name,created_at",{count:"exact"}).is("business_id",null).eq("status","new").is("first_response_at",null).order("created_at").order("id").limit(pageSize)),
  bookings:resultRows(db.from("sales_call_bookings").select("id,business_name,start_at",{count:"exact"}).eq("status","booked").lt("start_at",end).order("start_at").order("id").limit(pageSize)),
  proposals:resultRows(db.from("proposals").select("id,title,status,config,last_viewed_at,created_at",{count:"exact"}).in("status",["Draft","Sent","Accepted"]).order("created_at",{ascending:false}).order("id").limit(50)),
  tasks:resultRows(db.from("sales_tasks").select("id,title,lead_id,prospect_id,proposal_id,task_type,due_at,priority",{count:"exact"}).eq("status","open").eq("priority","high").lte("due_at",at).order("due_at").order("id").limit(30)),
  replies:resultRows(db.from("sales_messages").select("id",{count:"exact"}).eq("direction","inbound").eq("channel","email").is("reply_to_message_id",null).order("created_at",{ascending:false}).limit(1)),
  history:resultRows(db.from("studio_daily_work_log").select("action_key,outcome,note,recorded_at").eq("day",day).order("recorded_at",{ascending:false}).order("id",{ascending:false}).limit(200)),
 };
 const keys=Object.keys(queries) as (keyof typeof queries)[];
 const settled=await Promise.allSettled(keys.map(k=>queries[k]));
 const unavailable=keys.filter((_,i)=>settled[i].status==="rejected");
 const get=(k:keyof typeof queries)=>{const x=settled[keys.indexOf(k)];return x.status==="fulfilled"?x.value:{rows:[],total:null};};
 const items:SalesWorkItem[]=[...DAILY_ROUTINES];
 const enquiries=get("enquiries"),bookings=get("bookings"),proposals=get("proposals"),tasks=get("tasks"),replies=get("replies");
 const leadIds=new Set(enquiries.rows.map((r:any)=>r.id)),proposalIds=new Set<string>();
 for(const r of enquiries.rows)items.push({key:rowKey("lead",r.id),priority:0,title:"Respond to "+(r.name||"saved website enquiry"),reason:"Unanswered inbound interest is the strongest available buying signal.",instructions:"Read the original enquiry. Respond personally via the existing CRM and record first response, next action and follow-up date. Qualify scope and budget before quoting.",doneWhen:"First response is recorded, or the lead is correctly closed after review.",href:focus("/admin/inbound_leads","lead",r.id),minutes:8,kind:"crm",dueAt:r.created_at});
 for(const r of bookings.rows)items.push({key:rowKey("call",r.id),priority:0,title:"Handle consultation — "+(r.business_name||"booked call"),reason:"Booked consultation needs preparation or an overdue outcome.",instructions:"Confirm scope and decision-maker, conduct or reconcile the call, then save the real outcome and next action in Sales Automation.",doneWhen:"Booking outcome is saved in the source record.",href:"/admin/sales_automation",minutes:20,kind:"crm",dueAt:r.start_at});
 for(const r of proposals.rows){
  if(proposalIsPaid(r.config))continue;
  proposalIds.add(r.id);
  const accepted=r.status==="Accepted",sent=r.status==="Sent";
  items.push({key:rowKey("proposal",r.id),priority:accepted?0:1,title:(accepted?"Verify payment readiness: ":sent?"Follow up: ":"Review quote: ")+(r.title||"proposal"),reason:accepted?"Accepted proposal needs payment and fulfilment reconciliation.":sent?"Existing proposal is closer to revenue than new prospecting.":"Review a real draft before sharing.",instructions:accepted?"Review the signed terms, existing payment evidence and required checkout/fulfilment steps. Never assume an accepted proposal is paid.":sent?"Review the proposal and any genuine reply or view; follow up through the existing approved channel if appropriate. Record the next step.":"Check scope, margin, recipient and terms; use the existing proposal approval workflow.",doneWhen:"Record the actual review outcome and update the source proposal or next action. Payment requires provider evidence.",href:focus("/admin/proposals_deals","proposal",r.id),minutes:10,kind:"crm",dueAt:r.last_viewed_at||r.created_at});
 }
 if(replies.total!==null&&replies.total>0)items.push({key:"reply-review",priority:1,title:"Reconcile unmatched inbound emails",reason:replies.total+" unmatched inbound email records; these are not necessarily genuine sales replies.",instructions:"Review message context in Sales Automation. Reconcile genuine replies, separate automated notifications, and use an appropriate personal follow-up. Do not send to suppressed contacts.",doneWhen:"Record actual reviewed messages and remaining blockers.",href:"/admin/sales_automation",minutes:10,kind:"crm"});
 for(const r of tasks.rows){
  if((r.lead_id&&leadIds.has(r.lead_id))||(r.proposal_id&&proposalIds.has(r.proposal_id)))continue;
  const href=r.lead_id?focus("/admin/inbound_leads","lead",r.lead_id):r.prospect_id?focus("/admin/prospect_explorer","prospect",r.prospect_id):r.proposal_id?focus("/admin/proposals_deals","proposal",r.proposal_id):"/admin/overdue_followups?priority=high";
  items.push({key:rowKey("task",r.id),priority:1,title:r.title||"Review overdue sales task",reason:"High-priority overdue CRM task; review eligibility and relevance before contact.",instructions:"Open the linked CRM record. Check for replies, closure or suppression. Complete or dismiss the actual task only after reviewing it; record next action if relevant.",doneWhen:"The existing task is completed or dismissed with the correct source workflow.",href,minutes:5,kind:"crm",dueAt:r.due_at});
 }
 const logs=get("history").rows as SalesWorkLog[];
 return {day,generatedAt:at,items:rankSalesWork(items,logs),unavailable,totals:{enquiries:enquiries.total,bookings:bookings.total,proposals:proposals.total,highPriorityTasks:tasks.total,unmatchedInbound:replies.total},limits:{enquiries:pageSize,bookings:pageSize,proposals:50,tasks:30},historyAvailable:!unavailable.includes("history")};
}
export const dailyOutcomeSchema=z.object({day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),key:z.string().min(1).max(100),outcome:z.enum(["completed","blocked","reviewed"]),note:z.string().trim().min(10).max(700)}).strict();
export async function recordDailySalesOutcome(db:any,actor:string,input:z.infer<typeof dailyOutcomeSchema>,now=new Date()){
 if(input.day!==studioDay(now))throw Error("DAY_CHANGED");
 const queue=await studioDailySalesQueue(db,now);
 if(!queue.historyAvailable)throw Error("HISTORY_UNAVAILABLE");
 const item=queue.items.find(x=>x.key===input.key);
 if(!item)throw Error("WORK_ITEM_CHANGED");
 if(item.kind==="crm"&&input.outcome==="completed")throw Error("COMPLETE_IN_SOURCE");
 const r=await db.from("studio_daily_work_log").insert({day:input.day,action_key:item.key,outcome:input.outcome,note:input.note,actor_id:actor,recorded_at:now.toISOString()}).select("action_key,outcome,note,recorded_at").single();
 if(r.error||!r.data)throw Error("WORK_LOG_SAVE_FAILED");
 return r.data;
}
