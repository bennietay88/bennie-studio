import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";

async function request(path:string,body?:unknown){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again.");
 const response=await fetch(path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||"Local preview worker unavailable.");
 return data;
}
export function LocalOperationsCenter(){
 const [state,setState]=React.useState<any>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[concurrency,setConcurrency]=React.useState(1),[pollSeconds,setPollSeconds]=React.useState(30);
 async function refresh(){setBusy(true);setError("");try{setState(await request("/api/local-operations/status"));}catch(e){setError(e instanceof Error?e.message:"Unavailable");}finally{setBusy(false);}}
 React.useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),10000);return()=>window.clearInterval(timer);},[]);
 async function control(action:"enable"|"pause"|"resume"|"return_online"){
  if(action==="enable"&&!window.confirm("Route explicitly requested prospect previews to this computer? This does not create previews automatically."))return;
  if(action==="pause"&&!window.confirm("Pause the local preview worker and return queued previews to online execution? Online execution may use Vercel CPU."))return;
  if(action==="return_online"&&!window.confirm("Return queued preview jobs to online execution? This may use Vercel CPU."))return;
  setBusy(true);setError("");try{setState(await request("/api/local-operations/control",{action,concurrency,pollSeconds,confirm:"CHANGE LOCAL JOB ROUTING"}));}catch(e){setError(e instanceof Error?e.message:"Control unavailable");}finally{setBusy(false);}
 }
 function exportSummary(){if(!state)return;const summary={exportedAt:new Date().toISOString(),counts:state.counts,completed:state.completed,failed:state.failed,retried:state.retried,lastError:state.lastError,latestIssue:state.latestIssue,lastPollAt:state.lastPollAt,workerState:state.workerState,localCpuMs:state.localCpuMs,lastRun:state.lastRun};const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="bennie-local-preview-summary.json";a.click();URL.revokeObjectURL(url);}
 return <section className="space-y-5">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-semibold">Local Preview Worker</h1><p className="text-sm text-muted-foreground">Runs explicitly requested prospect previews on this computer.</p></div><Button variant="outline" disabled={busy} onClick={()=>void refresh()}>Refresh</Button></header>
  {error&&<p role="alert" className="rounded-lg border p-3 text-red-600">{error}</p>}
  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{["queued","processing","completed","failed"].map(k=><div key={k} className="rounded-xl border p-4"><p className="text-sm capitalize">{k}</p><p className="text-2xl font-bold">{state?.counts?.[k]??"—"}</p></div>)}</div>
  <div className="space-y-3 rounded-xl border p-4"><h2 className="font-semibold">Worker · {state?.enabled?"Enabled":"Paused"}</h2><p className="text-sm">Active: {state?.active??"—"} · Available RAM: {state?.freeMemoryPercent??"—"}% · CPU time this session: {state?.localCpuMs??"—"} ms</p>
   <div className="rounded-lg bg-muted p-3 text-sm" role="status"><p>{state?.workerState||"Waiting for status"}</p><p>Preview concurrency: {state?.memoryAdmission?.slots??"—"}</p><p>Last poll: {state?.lastPollAt?new Date(state.lastPollAt).toLocaleTimeString():"Not yet polled"}</p>{state?.preparationError&&<p className="text-amber-700">{state.preparationError}</p>}</div>
   <div className="flex flex-wrap gap-3"><label className="text-sm">Concurrent previews<select className="ml-2 rounded border p-2" value={concurrency} onChange={e=>setConcurrency(Number(e.target.value))}><option value={1}>1</option><option value={2}>2</option></select></label><label className="text-sm">Poll interval<select className="ml-2 rounded border p-2" value={pollSeconds} onChange={e=>setPollSeconds(Number(e.target.value))}><option value={30}>30 s</option><option value={60}>60 s</option><option value={120}>120 s</option></select></label></div>
   <div className="flex flex-wrap gap-2"><Button disabled={busy||!state?.queueAvailable} onClick={()=>void control("enable")}>Enable local preview routing</Button><Button variant="outline" disabled={busy} onClick={()=>void control("pause")}>Pause worker</Button><Button variant="outline" disabled={busy||!state?.queueAvailable} onClick={()=>void control("resume")}>Resume worker</Button><Button variant="outline" disabled={busy||!state?.queueAvailable||Boolean(state?.active)} onClick={()=>void control("return_online")}>Return queued previews online</Button><Button variant="outline" disabled={!state} onClick={exportSummary}>Export summary</Button></div>
   <p className="text-xs text-muted-foreground">No preview is created by default. Preparing a follow-up explicitly requests one. When local routing is enabled, preview generation runs here; pausing sends queued previews to online execution. No review or audit jobs run in this worker.</p>
   {state?.lastError&&<p role="alert" className="text-sm text-red-600">Preview queue issue: {state.lastError}. The worker will poll again automatically.</p>}
   {state?.latestIssue&&<div className="rounded-lg border p-3 text-sm"><p className="font-medium">Latest preview issue · {new Date(state.latestIssue.at).toLocaleTimeString()}</p><p>{state.latestIssue.code} · {state.latestIssue.stage} · attempt {state.latestIssue.attempt}/{state.latestIssue.maxAttempts}</p><p className="text-muted-foreground">{state.latestIssue.disposition==="queued"?"Retry scheduled for "+new Date(state.latestIssue.retryAt).toLocaleTimeString():state.latestIssue.disposition==="failed"?"This preview needs attention; other previews can continue.":state.latestIssue.disposition==="lease_changed"?"The queue owns the current job status.":"Job status unconfirmed; worker will poll again."}</p><p className="text-xs text-muted-foreground">Job: {state.latestIssue.jobId}</p></div>}
  </div>
  <div className="rounded-xl border p-4"><h2 className="font-semibold">Recent preview jobs</h2>{(state?.recent||[]).map((r:any)=><div key={r.id} className="border-t py-3 text-sm"><p>{r.status} · attempt {r.attempts}/{r.max_attempts}</p><p className="text-muted-foreground">{r.last_error||"Awaiting processing"}</p><p className="text-xs">{r.id}</p></div>)}</div>
 </section>;
}
