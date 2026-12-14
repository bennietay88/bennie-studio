import {useEffect,useState,useCallback} from "react";
import {BusinessOSLink as Link,businessOSFetch as fetch} from "./client";
import {ArrowLeft,RefreshCw,Sparkles} from "lucide-react";
type Work={id:string;name:string;high_priority_opportunities:number;overdue:number;due_today:number;review:number;active_campaigns:number};
type Due={business_name:string;title:string;kind:string;stage:string;due_on:string};
type Brief={briefing_on:string;created_at:string;task_id:string|null;task_status:string|null;snapshot:{work:Work[];next:Due[];queue:{status:string;total:number}[];note:string;source:string}};
export default function DailyWorkspace(){
 const [rows,setRows]=useState<Brief[]|null>(null);
 const [date,setDate]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  try{
   const res=await fetch("/api/businessos/daily",{cache:"no-store"});
   if(res.status===401||res.status===403){setRows(null);window.location.replace("/admin");return false;}
   const body=await res.json() as {briefings:Brief[]} & {error?:string};if(!res.ok)throw new Error(body.error||"Unable to load briefings.");
   setRows(body.briefings);setError("");return true;
  }catch(e){setRows(null);setError(e instanceof Error?e.message:"Connection failed.");return false;}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function mutate(payload:Record<string,unknown>){
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/businessos/daily",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(res.status===401||res.status===403){setRows(null);window.location.replace("/admin");return;}
   const body=await res.json() as {error?:string;duplicate?:boolean;briefing?:{briefing_on:string}};if(!res.ok)throw new Error(body.error||"Unable to save.");
   if(payload.action==="generate"){
    if(!body.briefing?.briefing_on)throw new Error("Briefing response is incomplete.");
    setDate(body.briefing.briefing_on);
   }
   const loaded=await refresh();
   setNotice((payload.action==="generate"?"Daily snapshot saved or retrieved.":body.duplicate?"A draft task already exists.":"AI draft queued. Review its result in Task centre.")+(loaded?"":" Refresh failed."));
  }catch(e){setError(e instanceof Error?e.message:"Connection failed.");}
  finally{setBusy(false);}
 }
 const active=rows?.find(r=>r.briefing_on===date)||rows?.[0];
 const work=active?.snapshot.work||[];
 const sum=(key:"overdue"|"due_today"|"review"|"high_priority_opportunities")=>work.reduce((n,r)=>n+r[key],0);
 return <main className="bos-main">
  <header className="bos-topbar"><Link className="bos-secondary" href="/businessos"><ArrowLeft size={15}/> Business OS</Link><strong>Daily operations</strong><button className="bos-secondary" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></header>
  <div className="bos-content">
   <div className="bos-heading"><div><p className="bos-kicker">BOS-13 / DAILY OPERATIONS</p><h1>Know what needs attention today.</h1><p>One saved operational snapshot per Malaysia date. No AI usage is required to generate it.</p></div><button className="bos-primary" disabled={busy||rows===null} onClick={()=>void mutate({action:"generate"})}>Generate today's briefing</button></div>
   {error&&<p className="bos-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   {rows===null&&!error&&<p role="status">Loading briefings…</p>}
   {rows?.length===0&&<section className="bos-card"><p>No saved briefing yet. Generate today's snapshot to begin.</p></section>}
   {active&&<>
    <section className="bos-card bos-form"><label htmlFor="bos-brief-date">Snapshot date (MYT)</label><select id="bos-brief-date" value={active.briefing_on} disabled={busy} onChange={e=>setDate(e.target.value)}>{rows?.map(r=><option key={r.briefing_on}>{r.briefing_on}</option>)}</select><p>Saved {new Date(active.created_at).toLocaleString("en-MY",{timeZone:"Asia/Kuala_Lumpur"})}. Snapshots are historical; they do not change after generation.</p><button className="bos-primary" disabled={busy||!!active.task_id} onClick={()=>void mutate({action:"draft",date:active.briefing_on})}><Sparkles size={16}/> Queue AI priorities</button>{active.task_id&&<p>Draft task: {active.task_status||"Unknown"} · {active.task_id}. Open Task centre to review or retry eligible failures.</p>}</section>
    <div className="bos-metrics">{[["Overdue",sum("overdue")],["Due today",sum("due_today")],["In review",sum("review")],["High-priority opportunities",sum("high_priority_opportunities")]].map(([label,value])=><div className="bos-card" key={String(label)}><small>{label}</small><strong className="bos-number">{value}</strong></div>)}</div>
    <section className="bos-card"><h2>Business priorities</h2><div style={{overflowX:"auto"}}><table className="bos-table"><thead><tr><th>Business</th><th>Overdue</th><th>Due today</th><th>Review</th><th>Opportunities</th><th>Active campaigns</th></tr></thead><tbody>{work.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.overdue}</td><td>{r.due_today}</td><td>{r.review}</td><td>{r.high_priority_opportunities}</td><td>{r.active_campaigns}</td></tr>)}</tbody></table></div></section>
    <section className="bos-card"><h2>Due activities</h2>{active.snapshot.next.length===0?<p>No recorded due activities.</p>:active.snapshot.next.map((r,i)=><div className="bos-task" key={i}><div><strong>{r.title}</strong><p>{r.business_name} · {r.kind} · {r.stage}</p></div><small>{r.due_on}</small></div>)}<Link className="bos-secondary" href="/businessos/operations">Open operations</Link></section>
    <section className="bos-card"><h2>Task queue at snapshot time</h2>{active.snapshot.queue.length===0?<p>No recorded tasks.</p>:active.snapshot.queue.map(r=><p key={r.status}>{r.status}: {r.total}</p>)}<p>{active.snapshot.note}</p></section>
   </>}
  </div>
 </main>;
}
