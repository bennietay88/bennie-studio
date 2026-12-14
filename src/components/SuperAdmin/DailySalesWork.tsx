import React from "react";
import {useNavigate} from "react-router-dom";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {useAuth} from "../../contexts/AuthContext";
import type {SalesWorkItem,SalesWorkLog} from "../../lib/dailySalesWork";
type Row=SalesWorkItem&{log:SalesWorkLog|null;finished:boolean};
type Queue={day:string;generatedAt:string;items:Row[];unavailable:string[];totals:Record<string,number|null>;limits:Record<string,number>;historyAvailable:boolean};
const label=["P0 · Close revenue now","P1 · Warm opportunities","P2 · Qualified pipeline","P3 · Build tomorrow's demand"];
async function api(path:string,body?:unknown){
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");
 const r=await fetch("/api/admin/monetisation/daily-work"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const p=await r.json();if(!r.ok)throw Error(p.error||"Daily work unavailable");return p;
}
export function DailySalesWork(){
 const {profile}=useAuth();
 if(profile?.role!=="super_admin")return null;
 return <OwnerDailySalesWork/>;
}
function OwnerDailySalesWork(){
 const navigate=useNavigate(),[queue,setQueue]=React.useState<Queue|null>(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[notice,setNotice]=React.useState(""),[budget,setBudget]=React.useState(60),[all,setAll]=React.useState(false),[showFinished,setShowFinished]=React.useState(false),[selected,setSelected]=React.useState<Row|null>(null),[outcome,setOutcome]=React.useState<"reviewed"|"completed"|"blocked">("reviewed"),[note,setNote]=React.useState("");
 const load=React.useCallback(async()=>{setBusy(true);setError("");try{setQueue(await api(""));}catch(e:any){setError(e.message||"Daily work unavailable");}finally{setBusy(false);}},[]);
 React.useEffect(()=>{void load();},[load]);
 const pending=(queue?.items||[]).filter(x=>!x.finished),finished=(queue?.items||[]).filter(x=>x.finished);
 // Review/blocked CRM records remain visible. Within the same priority,
 // prefer today's unreviewed items, then already-reviewed ones.
 const ordered=[...pending].sort((a,b)=>a.priority-b.priority||Number(Boolean(a.log))-Number(Boolean(b.log)));
 let used=0;const planned:Row[]=[];for(const item of ordered){if(planned.length===0||used+item.minutes<=budget){planned.push(item);used+=item.minutes;}else break;}
 const visible=all?ordered:planned;
 const select=(r:Row)=>{setSelected(r);setOutcome(r.kind==="routine"?"completed":"reviewed");setNote(r.log?.note||"");setNotice("");};
 const save=async()=>{if(!selected||!queue||note.trim().length<10)return;setBusy(true);setError("");try{await api("/outcome",{day:queue.day,key:selected.key,outcome,note:note.trim()});setSelected(null);setNote("");setNotice("Outcome recorded. Actual CRM status stays unchanged; refresh after completing the source workflow.");await load();}catch(e:any){setError(e.message||"Could not record outcome");}finally{setBusy(false);}};
 return <section className="space-y-4 rounded-2xl border border-indigo-200 p-4 sm:p-6" aria-label="Prioritised daily sales work">
  <header className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Revenue first · Malaysia day {queue?.day||"—"}</p><h2 className="text-2xl font-bold">Today's sales priorities</h2><p className="text-sm text-slate-500">Work in order. Open the real record, complete the action and record the outcome. Refresh to reconcile the live queue.</p></div><Button variant="outline" onClick={()=>void load()} disabled={busy}>Refresh live tasks</Button></header>
  {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}{notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
  {queue?.unavailable.length!==0&&queue&&<p className="text-sm text-amber-700">Some data sources are unavailable: {queue.unavailable.join(", ")}. Missing data is not zero. Do not assume the queue is clear.</p>}
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Unanswered enquiries",queue?.totals.enquiries],["High-priority overdue",queue?.totals.highPriorityTasks],["Open proposal records",queue?.totals.proposals],["Routine tasks completed today",queue?finished.length:null]].map(([name,n])=><div className="rounded-lg border p-3" key={String(name)}><p className="text-xs text-slate-500">{name}</p><p className="text-2xl font-semibold">{typeof n==="number"?n:"—"}</p></div>)}</div>
  <div className="flex flex-wrap items-center gap-2"><label className="text-sm">Time available today <select className="ml-1 rounded border bg-transparent p-2" value={budget} onChange={e=>setBudget(Number(e.target.value))}>{[30,60,90,120,180].map(n=><option value={n} key={n}>{n} min</option>)}</select></label><Button variant="outline" onClick={()=>setAll(v=>!v)}>{all?"Show focus plan":"Show all loaded priorities"}</Button><span className="text-sm text-slate-500">{all?ordered.length:planned.length} shown · {all?ordered.reduce((n,r)=>n+r.minutes,0):used} estimated minutes</span></div>
  {!queue&&busy&&<p role="status">Loading live priorities…</p>}
  {queue&&<p className="text-xs text-slate-500">Bounded first pages: up to {queue.limits.enquiries} enquiries, {queue.limits.bookings} bookings, {queue.limits.proposals} proposal records and {queue.limits.tasks} high-priority tasks. Full queues remain in the CRM. Estimates are planning guidance, not promises of sales.</p>}
  {visible.map((r,i)=><article key={r.key} className="rounded-xl border p-3 space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold text-indigo-600">{i+1}. {label[r.priority]} · {r.minutes} min</p><h3 className="font-semibold">{r.title}</h3></div>{r.log&&<span className="text-xs font-medium text-slate-500">{r.log.outcome==="blocked"?"Blocked today":r.kind==="crm"?"Reviewed today":"Outcome saved"}</span>}</div><p className="text-sm text-slate-600">{r.reason}</p><p className="text-sm">{r.instructions}</p><p className="text-xs font-semibold">Complete when: {r.doneWhen}</p>{r.log&&<p className="rounded bg-slate-50 p-2 text-xs text-slate-600">Latest recorded note: {r.log.note}</p>}<div className="flex flex-wrap gap-2"><Button size="sm" onClick={()=>navigate(r.href)}>Open actual workflow</Button>{r.key.startsWith("task:")&&<Button size="sm" variant="outline" onClick={()=>navigate("/admin/overdue_followups?priority=high&task="+encodeURIComponent(r.key.slice(5)))}>Complete or dismiss CRM task</Button>}<Button size="sm" variant="outline" disabled={!queue?.historyAvailable||busy} onClick={()=>select(r)}>{r.kind==="routine"?"Record completion / blocker":"Record review / blocker"}</Button></div></article>)}
  {queue&&<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>navigate("/admin/overdue_followups?priority=high")}>All high-priority CRM tasks</Button><Button variant="outline" onClick={()=>navigate("/admin/sales_home")}>Monetisation and growth tools</Button><Button variant="ghost" onClick={()=>setShowFinished(v=>!v)}>{showFinished?"Hide completed routines":"Show completed routines"} ({finished.length})</Button></div>}
  {showFinished&&finished.map(r=><div key={r.key} className="rounded border p-3 text-sm"><p className="font-semibold">{r.title} · completed (operator recorded)</p><p>{r.log?.note}</p><Button variant="ghost" size="sm" disabled={busy} onClick={()=>select(r)}>Record correction</Button></div>)}
  {selected&&<div className="rounded-xl border border-indigo-300 p-4 space-y-3" aria-label="Record work outcome"><h3 className="font-semibold">{selected.title}</h3><p className="text-xs text-slate-500">Do not enter credentials or unnecessary personal data. This is an operator work note, not verified revenue or a CRM status change.</p><label className="block text-sm">Outcome<select className="block w-full rounded border bg-transparent p-2" value={outcome} onChange={e=>setOutcome(e.target.value as typeof outcome)}>{selected.kind==="routine"&&<option value="completed">Completed — actual work done</option>}<option value="reviewed">Reviewed / in progress</option><option value="blocked">Blocked — action needed</option></select></label><label className="block text-sm">Specific result and next step<textarea rows={3} maxLength={700} className="block w-full rounded border bg-transparent p-2" value={note} onChange={e=>setNote(e.target.value)} placeholder="What did you actually do? What needs to happen next?"/></label><div className="flex gap-2"><Button disabled={busy||note.trim().length<10} onClick={()=>void save()}>Save outcome</Button><Button variant="outline" onClick={()=>setSelected(null)}>Cancel</Button></div></div>}
 </section>;
}
