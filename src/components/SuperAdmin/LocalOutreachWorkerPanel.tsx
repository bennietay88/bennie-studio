import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
type QueueRow={request_id:string;prospect_id:string;status:string;created_at:string;started_at:string|null;finished_at:string|null;message_id:string|null;error_code:string|null};
type Status={mode:"local"|"cloud";queue:{counts:Record<string,number>;recent:QueueRow[]}|null};
export function LocalOutreachWorkerPanel(){
 const [status,setStatus]=React.useState<Status|null>(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState("");
 async function load(){
  setBusy(true);setError("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw Error("Sign in first.");
   const r=await fetch("/api/admin/sales-automation/local-worker",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
   if(!r.ok)throw Error("Local outreach status unavailable.");
   setStatus(await r.json());
  }catch(e){setStatus(null);setError(e instanceof Error?e.message:"Status unavailable.");}finally{setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border p-4" aria-label="Local outreach worker">
  <div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-xl font-semibold">Local outreach execution</h2><p className="text-sm text-slate-500">Run explicitly approved prospect email work on your trusted computer. Transactional customer delivery remains hosted.</p></div><Button variant="outline" disabled={busy} onClick={()=>void load()}>{status?"Refresh worker queue":"Check execution mode"}</Button></div>
  {error&&<p role="alert" className="text-sm text-rose-600">{error}</p>}
  {status&&<p className="text-sm font-medium">Execution mode: {status.mode==="local"?"Local worker (queued until your computer runs)":"Hosted delivery + direct local workspace"}</p>}
  {status?.queue&&<><div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{["queued","processing","submitted","failed","cancelled"].map(key=><div className="rounded border p-3" key={key}><p className="text-xs capitalize text-slate-500">{key==="submitted"?"Provider submitted":key}</p><p className="text-xl font-semibold">{status.queue?.counts[key]??"—"}</p></div>)}</div><p className="text-xs text-slate-500">Last 20 requests. Queued is not sent. Processing or failed may require provider reconciliation; never blindly retry. Submitted is provider acceptance, not inbox delivery.</p><div className="overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Prospect</th><th>Status</th><th>Created</th><th>Review</th></tr></thead><tbody>{status.queue.recent.map(row=><tr className="border-t" key={row.request_id}><td className="p-2"><a className="text-indigo-600 underline" href={"/admin/prospect_explorer?prospect="+row.prospect_id}>Open prospect</a></td><td>{row.status}</td><td>{new Date(row.created_at).toLocaleString()}</td><td>{row.error_code||"—"}</td></tr>)}</tbody></table></div></>}
  <p className="text-xs text-slate-500">The normal hosted mode supports direct sends from both workspaces. Exclusive local queue mode remains an optional controlled migration.</p>
 </section>;
}
