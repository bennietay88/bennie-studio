import React from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { toLocalFollowUpInput } from "../../lib/salesAutomation";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../ui/dialog";
type Task={id:string;title:string;status:string;priority:string;task_type:string;notes:string|null;due_at:string|null;updated_at:string|null;lead_id:string|null;prospect_id:string|null;lead?:{name:string;email:string}|null;prospect?:{name:string;contact_email:string}|null};
type Page={tasks:Task[];total:number;pageSize:number};
const format=(s:string)=>s.replaceAll("_"," ");
const suggested=(t:Task)=>t.task_type==="reply_reconciliation"?"Open Hostinger Mail Inbox, locate the unmatched inbound email, identify the sender and subject, then link it to the correct lead/prospect or record why it cannot be matched.":t.task_type==="reply"||t.task_type==="reply_review"?"Open the prospect conversation, read the actual reply, respond personally and record the agreed next step. Do not send another introduction.":t.task_type==="new_lead_response"?"Open the lead enquiry, review the original request and respond on the requested channel. Record the outcome and schedule the next step.":t.task_type==="review_request_delivery"?"Open the linked website review request and verify delivery evidence. This task can only be resolved by the delivery workflow.":"Review the latest CRM activity and delivery status, confirm contact eligibility, then record the action taken and set a realistic next follow-up date.";
const types=["follow_up","new_lead_response","reply","reply_reconciliation","reply_review","review_request_delivery"];
async function call(path:string,body?:Record<string,unknown>){
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again to manage tasks.");
 const res=await fetch(path,{method:body?"PATCH":"GET",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const result=await res.json().catch(()=>({}));if(!res.ok)throw Error(result.error||"Task operation failed.");return result;
}
export function SalesTaskManager({focusedId,onUpdated}:{focusedId:string;onUpdated:()=>void}){
 const [status,setStatus]=React.useState("open"),[priority,setPriority]=React.useState("all"),[type,setType]=React.useState("all"),[due,setDue]=React.useState("all"),[search,setSearch]=React.useState(""),[query,setQuery]=React.useState(""),[page,setPage]=React.useState(1),[refresh,setRefresh]=React.useState(0);
 const [result,setResult]=React.useState<Page|null>(null),[loading,setLoading]=React.useState(true),[error,setError]=React.useState(""),[selected,setSelected]=React.useState<Task|null>(null);
 const [notes,setNotes]=React.useState(""),[taskPriority,setTaskPriority]=React.useState("medium"),[dueAt,setDueAt]=React.useState(""),[busy,setBusy]=React.useState(false),[editError,setEditError]=React.useState("");
 const initialFocus=React.useRef(focusedId);
 const open=(task:Task)=>{setSelected(task);setNotes(task.notes||"");setTaskPriority(task.priority||"medium");setDueAt(toLocalFollowUpInput(task.due_at));setEditError("");};
 React.useEffect(()=>{let active=true;setLoading(true);setError("");setResult(null);
 const params=new URLSearchParams({status,priority,type,due,q:query,page:String(page),...(initialFocus.current?{task:initialFocus.current}:{})});
 call("/api/admin/revenue-health/tasks?"+params).then((data:Page)=>{if(!active)return;if(!Array.isArray(data.tasks))throw Error("Task list unavailable.");setResult(data);if(initialFocus.current){const match=data.tasks.find(t=>t.id===initialFocus.current);initialFocus.current="";if(match){open(match);setRefresh(n=>n+1);}else setError("The selected task is no longer available.");}}).catch(e=>{if(active)setError(e.message||"Task list unavailable.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[status,priority,type,due,query,page,refresh]);
 const change=(setter:(s:string)=>void,value:string)=>{setter(value);setPage(1);};
 const locked=selected?.task_type==="review_request_delivery";
 const save=async(nextStatus?:string)=>{
  if(!selected||busy)return;
  if(nextStatus&&!window.confirm(nextStatus==="completed"?"Confirm the task was actually completed. No email will be sent.":nextStatus==="dismissed"?"Dismiss this task after checking the linked record?":"Reopen this task?"))return;
  setBusy(true);setEditError("");
  try{
   const body:Record<string,unknown>={notes:notes.trim()||null,...(selected.updated_at?{expectedUpdatedAt:selected.updated_at}:{})};
   if(!locked){body.priority=taskPriority;body.dueAt=dueAt?new Date(dueAt).toISOString():null;if(nextStatus)body.status=nextStatus;}
   await call("/api/admin/sales-tasks/"+encodeURIComponent(selected.id),body);setSelected(null);setPage(1);setRefresh(n=>n+1);onUpdated();
  }catch(e){setEditError(e instanceof Error?e.message:"Task update failed.");}finally{setBusy(false);}
 };
 const link=(t:Task)=>t.lead_id?"/admin/inbound_leads?lead="+encodeURIComponent(t.lead_id)+"&detail=1":t.prospect_id?"/admin/prospect_explorer?prospect="+encodeURIComponent(t.prospect_id):null;
 const pages=Math.max(1,Math.ceil((result?.total||0)/(result?.pageSize||25)));
 return <section className="space-y-4 rounded-2xl border bg-white p-4 dark:bg-slate-900">
 <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-bold">Task manager</h2><p className="text-sm text-slate-500">Filter all sales tasks, open the linked record, edit reminders and resolve completed work.</p></div><Button type="button" variant="outline" onClick={()=>setRefresh(n=>n+1)}>Refresh</Button></div>
 <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();setQuery(search.trim());setPage(1);setRefresh(n=>n+1);}}>
 <label className="min-w-40 flex-1 space-y-1 text-sm">Search title or notes<Input value={search} maxLength={100} onChange={e=>setSearch(e.target.value)}/></label><Button type="submit" variant="outline">Search</Button></form>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
 {([{label:"Status",value:status,set:setStatus,options:["open","completed","dismissed","all"]},{label:"Priority",value:priority,set:setPriority,options:["all","high","medium","low"]},{label:"Task type",value:type,set:setType,options:["all",...types]},{label:"Due date",value:due,set:setDue,options:["all","overdue","upcoming","unscheduled"]}]).map(field=><label key={field.label} className="space-y-1 text-sm">{field.label}<select className="block w-full rounded-lg border bg-transparent p-2 capitalize" value={field.value} onChange={e=>change(field.set,e.target.value)}>{field.options.map(o=><option key={o} value={o}>{format(o)}</option>)}</select></label>)}
 </div>
 <Button type="button" variant="ghost" onClick={()=>{setStatus("open");setPriority("all");setType("all");setDue("all");setSearch("");setQuery("");setPage(1);setRefresh(n=>n+1);}}>Reset filters</Button>
 {loading?<p role="status">Loading tasks…</p>:error?<p role="alert" className="text-rose-700">{error}</p>:result&&<><p className="text-sm font-semibold">{result.total.toLocaleString()} matching tasks · Page {page} of {pages}</p>
 {result.tasks.length===0?<p className="py-8 text-sm text-slate-500">No tasks match these filters.</p>:<div className="divide-y">{result.tasks.map(t=><div key={t.id} className="flex flex-wrap items-start justify-between gap-3 py-4"><div className="min-w-0 flex-1"><p className="break-words font-semibold">{t.title}</p><p className="mt-1 text-sm text-slate-500">{t.lead?.name||t.prospect?.name||"Unlinked task"} · {format(t.task_type)}</p><p className="mt-1 text-xs capitalize">{t.status} · {t.priority} priority · {t.due_at?new Date(t.due_at).toLocaleString():"No due date"}</p>{t.notes&&<p className="mt-1 line-clamp-2 text-sm">{t.notes}</p>}</div><Button type="button" variant="outline" onClick={()=>open(t)}>View / update</Button></div>)}</div>}
 <div className="flex items-center justify-between"><Button type="button" variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button type="button" variant="outline" disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>Next</Button></div></>}
 {selected&&<Dialog open onOpenChange={v=>{if(!v&&!busy)setSelected(null);}}><DialogContent showCloseButton={false} className="max-h-[90vh] max-w-2xl overflow-y-auto"><DialogTitle>{selected.title}</DialogTitle><DialogDescription>{format(selected.task_type)} · {selected.status}</DialogDescription>
 <p className="break-words text-sm">{selected.lead?.name||selected.prospect?.name||"Unlinked task"} · {selected.lead?.email||selected.prospect?.contact_email||"No email recorded"}</p>
 {link(selected)&&<Link className="font-semibold text-indigo-600" to={link(selected)!}>Open linked CRM record</Link>}
 <label className="space-y-1 text-sm">Task notes / next action<Textarea value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)} disabled={busy} className="min-h-28"/></label>
 <label className="space-y-1 text-sm">Due date (local time)<Input type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)} disabled={busy||locked}/></label>
 <label className="space-y-1 text-sm">Priority<select className="block w-full rounded-lg border bg-transparent p-2" value={taskPriority} onChange={e=>setTaskPriority(e.target.value)} disabled={busy||locked}>{["high","medium","low"].map(x=><option key={x}>{x}</option>)}</select></label>
 <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-sm"><p className="font-semibold text-indigo-900">Suggested next action</p><p className="mt-1 leading-6 text-slate-700">{suggested(selected)}</p></div>
 {locked&&<p className="rounded-lg border border-amber-200 p-3 text-sm">Review delivery is evidence-controlled. Notes can be updated; due date, priority and closure remain locked until report submission is verified. Open the linked request to resolve delivery.</p>}
 {editError&&<p role="alert" className="text-sm text-rose-700">{editError}</p>}
 <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void save()}>Save changes</Button>{!locked&&(selected.status==="open"?<><Button variant="outline" disabled={busy} onClick={()=>void save("completed")}>Complete task</Button><Button variant="outline" disabled={busy} onClick={()=>void save("dismissed")}>Dismiss task</Button></>:<Button variant="outline" disabled={busy} onClick={()=>void save("open")}>Reopen task</Button>)}<Button variant="destructive" disabled={busy||locked} onClick={()=>{if(!window.confirm("Remove this task from the active queue? It will be marked dismissed and remain available in the Dismissed filter for audit/recovery."))return;void (async()=>{setBusy(true);setEditError("");try{const deletionNote=[notes.trim(),"[Removed from active queue by admin on "+new Date().toLocaleString()+"]"].filter(Boolean).join("\n\n");await call("/api/admin/sales-tasks/"+encodeURIComponent(selected.id),{status:"dismissed",notes:deletionNote});setSelected(null);setPage(1);setRefresh(n=>n+1);onUpdated();}catch(e){setEditError(e instanceof Error?e.message:"Task could not be removed.");}finally{setBusy(false);}})();}}>Delete from active queue</Button><Button variant="ghost" disabled={busy} onClick={()=>setSelected(null)}>Close</Button></div>
 </DialogContent></Dialog>}
 </section>;
}
