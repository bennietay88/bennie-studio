import React,{useEffect,useState} from "react";
import {Button} from "../ui/button";
import {supabase} from "../../lib/supabase";
import {Link} from "react-router-dom";
async function request(body?:unknown){
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");
 const response=await fetch("/api/local-outreach/automation",{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok)throw Error(data.error||"Request unavailable");return data;
}
export function LocalCampaignAutomationPanel(){
 const [data,setData]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[mailbox,setMailbox]=useState(""),[probeId,setProbe]=useState(""),[limit,setLimit]=useState(20),[confirm,setConfirm]=useState("");
 async function load(){setBusy(true);setError("");try{const r=await request();setData(r);setMailbox(r.policy?.mailbox||"");setLimit(r.policy?.dailyLimit||20);}catch(e){setError(e instanceof Error?e.message:"Unavailable");}finally{setBusy(false);}}
 useEffect(()=>{void load();},[]);
 async function change(action:string){
  setBusy(true);setError("");
  try{await request({action,confirm,...(["enable","resume"].includes(action)?{mailbox,probeId,dailyLimit:limit}:{})});setData(await request());setConfirm("");setProbe("");}
  catch(e){setError(e instanceof Error?e.message:"Unavailable");}finally{setBusy(false);}
 }
 const state=data?.policy?.state||"not configured",ready=confirm==="CHANGE LOCAL CAMPAIGN AUTOMATION";
 return <section className="space-y-5"><div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-3xl font-semibold">Campaign automation</h1><p className="text-sm text-muted-foreground">Day 0 / 4 / 10 · permissioned local outreach only</p></div><Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button></div>
 <div className="grid gap-3 md:grid-cols-3">{[["Day 0","Individually approved introduction"],["Day 4","Automatic relevant follow-up"],["Day 10","Final automatic check-in; then stop"]].map(([k,v])=><div className="rounded-lg border bg-card p-4" key={k}><p className="font-semibold">{k}</p><p className="mt-2 text-sm text-muted-foreground">{v}</p></div>)}</div>
 {error&&<p role="alert" className="rounded border p-3 text-sm text-red-600">{error}</p>}
 <div className="rounded-lg border bg-card p-4 space-y-2"><p className="font-semibold">State: {state}</p><p className="text-sm">Worker: {data?.running?"Processing":data?.lastResult||"Not checked"}</p><p className="text-xs text-muted-foreground">Last check: {data?.lastCheck||"—"} · Last successful reply scan: {data?.lastSync||"—"}</p><p className="text-xs">The local process must remain open. No sending while asleep or off. Existing introductions and experiments are not automatically enrolled. Follow-ups are pinned neutral text, not fabricated reviews or designs.</p></div>
 <div className="rounded-lg border bg-card p-4 space-y-3"><h2 className="font-semibold">Owner controls</h2><p className="text-sm text-muted-foreground">Apply the evidence-first pack and activate local mode first. To enable or resume, the current sales Reply-To must be monitored by Resend Receiving. Send a test message yourself to that mailbox with subject <strong>Bennie Outreach reply sync test</strong>, then enter its Resend received-email ID (within 24 hours). No messages are sent by these controls.</p>
 <label className="block text-sm">Monitored sales reply address<input className="mt-1 block w-full rounded border bg-background p-2" type="email" value={mailbox} onChange={e=>setMailbox(e.target.value)}/></label>
 <label className="block text-sm">Received probe ID<input className="mt-1 block w-full rounded border bg-background p-2" value={probeId} onChange={e=>setProbe(e.target.value)}/></label>
 <label className="block text-sm">Rolling 24-hour automatic follow-up attempt ceiling (1–20)<input className="mt-1 block rounded border bg-background p-2" type="number" min={1} max={20} value={limit} onChange={e=>setLimit(Number(e.target.value))}/></label>
 <p className="text-xs text-muted-foreground">Automatic sending only Mon–Fri 09:00–17:00 in verified GB, MY or SG jurisdiction. Other markets remain manual until verified timezone support. Reply, bounce, complaint, suppression, missing consent or unavailable provider records stop/defer sending.</p>
 <label className="block text-sm">Type CHANGE LOCAL CAMPAIGN AUTOMATION<input className="mt-1 block w-full rounded border bg-background p-2" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2">{["enable","resume","pause","stop"].map(action=><Button key={action} variant={action==="stop"?"outline":"default"} disabled={busy||!ready||!data||(action==="enable"?state!=="not configured"&&state!=="stopped":action==="resume"?state!=="paused":action==="pause"?state!=="active":state==="not configured"||state==="stopped")||(["enable","resume"].includes(action)&&(!mailbox||!probeId||limit<1||limit>20))} onClick={()=>void change(action)}>{action[0].toUpperCase()+action.slice(1)}</Button>)}</div><p className="text-xs text-muted-foreground">Pause retains pending drafts; stop cancels pending automatic stages. An already-started provider request cannot be recalled.</p></div>
 <div className="rounded-lg border bg-card p-4 overflow-x-auto"><h2 className="font-semibold mb-3">Upcoming / overdue follow-ups (up to 50)</h2><table className="w-full text-sm text-left"><thead><tr><th className="p-2">Prospect</th><th>Subject</th><th>Due</th><th>Status</th><th>Review</th></tr></thead><tbody>{(data?.upcoming||[]).map((r:any)=><tr className="border-t" key={r.id}><td className="p-2"><Link className="underline" to={"/admin/prospect_explorer?prospect="+encodeURIComponent(r.prospect_id)}>Open</Link></td><td>{r.subject}</td><td>{new Date(r.scheduled_at).toLocaleString()}</td><td>{r.status}</td><td>{r.error||"—"}</td></tr>)}</tbody></table>{!data?.upcoming?.length&&<p className="text-sm text-muted-foreground">No pending automatic follow-ups.</p>}</div></section>;
}
