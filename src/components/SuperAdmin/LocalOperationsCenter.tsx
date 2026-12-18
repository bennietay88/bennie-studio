import {Link} from "react-router-dom";
import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";

async function request(path:string,body?:unknown){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again.");
 const response=await fetch(path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||"Local operations unavailable.");
 return data;
}
export function LocalOperationsCenter(){
 const [state,setState]=React.useState<any>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[concurrency,setConcurrency]=React.useState(2),[pollSeconds,setPollSeconds]=React.useState(60);
 const [requests,setRequests]=React.useState<any[]>([]),[requestsError,setRequestsError]=React.useState("");
 async function refresh(){
  setBusy(true);setError("");
  try{setState(await request("/api/local-operations/status"));}catch(e){setError(e instanceof Error?e.message:"Unavailable");}
  finally{setBusy(false);}
  const {data,error}=await supabase.from("sales_tasks").select("id,lead_id,title,notes,due_at").eq("task_type","review_request_delivery").eq("status","open").order("due_at",{ascending:true}).limit(50);
  setRequestsError(error?"Customer request status unavailable. Check hosted inbox.":"");setRequests(data||[]);
 }
 React.useEffect(()=>{void refresh();},[]);
 async function control(action:"enable"|"pause"|"resume"|"return_online"){
  if(action==="enable"&&!window.confirm("Move queued internal prospect audits and future internal audit jobs to local processing? Customer requests remain hosted. No emails will be sent."))return;\n  if(action==="pause"&&!window.confirm("Pause local processing and return queued internal jobs to online execution? Online processing may use Vercel CPU."))return;
  if(action==="return_online"&&!window.confirm("Return queued internal jobs to online execution? This may consume Vercel CPU."))return;
  setBusy(true);setError("");
  try{setState(await request("/api/local-operations/control",{action,concurrency,pollSeconds,confirm:"CHANGE LOCAL JOB ROUTING"}));}
  catch(e){setError(e instanceof Error?e.message:"Control unavailable");}finally{setBusy(false);}
 }
 function exportSummary(){
  if(!state)return;
  const summary={exportedAt:new Date().toISOString(),counts:state.counts,completed:state.completed,failed:state.failed,localCpuMs:state.localCpuMs,lastRun:state.lastRun};
  const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="bennie-local-operations-summary.json";a.click();URL.revokeObjectURL(url);
 }
 return <section className="space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-semibold">Local Operations Center</h1><p className="text-sm text-muted-foreground">Internal website audits and design jobs · Shared database · Customer services stay online</p></div><Button variant="outline" disabled={busy} onClick={()=>void refresh()}>Refresh</Button></header>
 {error&&<p role="alert" className="rounded-lg border p-3 text-red-600">{error}</p>}
 <div className="rounded-xl border border-amber-200 p-4"><h2 className="font-semibold">Priority: customer review requests</h2>{requestsError&&<p role="alert" className="text-red-600">{requestsError}</p>}{requests.map(r=><div key={r.id} className="mt-3 border-t pt-3 text-sm"><p>{r.title}: {r.notes}</p><Link className="underline" to={"/admin/local_customers?lead="+encodeURIComponent(r.lead_id)}>Open customer request</Link></div>)}<Link className="mt-3 inline-block text-sm underline" to="/admin/local_customers?view=reviews">Open local review inbox</Link></div>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{["queued","processing","completed","failed"].map(k=><div key={k} className="rounded-xl border p-4"><p className="text-sm capitalize">{k}</p><p className="text-2xl font-bold">{state?.counts?.[k]??"—"}</p></div>)}</div>
 <div className="space-y-3 rounded-xl border p-4"><h2 className="font-semibold">Worker control · {state?.enabled?"Enabled":"Paused"}</h2><p className="text-sm">Active: {state?.active??"—"} · Free memory: {state?.freeMemoryPercent??"—"}% · CPU time (current session): {state?.localCpuMs??"—"} ms</p><div className="flex flex-wrap gap-3"><label className="text-sm">Concurrent jobs<select className="ml-2 rounded border p-2" value={concurrency} onChange={e=>setConcurrency(Number(e.target.value))}><option value={1}>1</option><option value={2}>2</option></select></label><label className="text-sm">Poll interval<select className="ml-2 rounded border p-2" value={pollSeconds} onChange={e=>setPollSeconds(Number(e.target.value))}><option value={30}>30 s</option><option value={60}>60 s</option><option value={120}>120 s</option></select></label></div><div className="flex flex-wrap gap-2"><Button disabled={busy||!state?.queueAvailable} onClick={()=>void control("enable")}>Enable local audit routing</Button><Button variant="outline" disabled={busy} onClick={()=>void control("pause")}>Pause worker</Button><Button variant="outline" disabled={busy||!state?.queueAvailable} onClick={()=>void control("resume")}>Resume worker</Button><Button variant="outline" disabled={busy||!state?.queueAvailable||Boolean(state?.active)} onClick={()=>void control("return_online")}>Return queued work online</Button><Button variant="outline" disabled={!state} onClick={exportSummary}>Export summary</Button></div><p className="text-xs text-muted-foreground">Pause does not move jobs back online. Worker restores its last saved enabled/paused preference after restart. Failed or stale jobs require reconciliation; no bulk retry or email dispatch.</p>{state?.lastError&&<p className="text-sm text-red-600">{state.lastError}</p>}</div>
 <div className="rounded-xl border p-4"><h2 className="font-semibold">Recent outstanding jobs</h2>{(state?.recent||[]).map((r:any)=><div key={r.id} className="border-t py-3 text-sm"><p>{r.status} · attempt {r.attempts}/{r.max_attempts}</p><p className="text-muted-foreground">{r.last_error||"Awaiting processing"}</p><p className="text-xs">{r.id}</p></div>)}</div>
 </section>;
}
