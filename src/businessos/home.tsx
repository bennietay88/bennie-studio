import { useEffect, useState, useCallback, type FormEvent } from "react";
import {BusinessOSLink as Link,businessOSFetch as fetch} from "./client";
import { Activity, ArrowUpRight, Building2, Command, LayoutDashboard, ListChecks, Settings2, Sparkles, RefreshCw, Plus, Menu, X } from "lucide-react";

type Business={id:string;slug:string;name:string;kind:string;objective:string;currency:string;monthly_target:string|null};
type Task={id:string;instruction:string;status:string;result:string|null;error:string|null;attempts:number;created_at:string;updated_at:string;business_name:string|null};
type Snapshot={businesses:Business[];tasks:Task[];counts:{status:string;total:number}[];worker:{last_seen:string;state:string}|null};
type View="overview"|"agent"|"businesses"|"tasks"|"settings";
const nav=[{id:"overview",title:"Overview",icon:LayoutDashboard},{id:"agent",title:"AI Chief of Staff",icon:Sparkles},{id:"businesses",title:"Business portfolio",icon:Building2},{id:"tasks",title:"Task centre",icon:ListChecks},{id:"settings",title:"Execution settings",icon:Settings2}] as const;
const time=(s:string)=>new Date(s).toLocaleString("en-MY",{timeZone:"Asia/Kuala_Lumpur"});
export default function BusinessOS(){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [view,setView]=useState<View>("overview");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [mobile,setMobile]=useState(false);
 const [businessId,setBusinessId]=useState("");
 const [instruction,setInstruction]=useState("");
 const [selected,setSelected]=useState<Task|null>(null);
 const [editing,setEditing]=useState<Business|null>(null);
 const [objective,setObjective]=useState("");
 const [target,setTarget]=useState("");
 const refresh=useCallback(async()=>{
  try{
   const res=await fetch("/api/businessos",{cache:"no-store"});
   if(res.status===401||res.status===403){setSnapshot(null);window.location.replace("/admin");return;}
   const json=await res.json() as Snapshot & {error?:string};
   if(!res.ok)throw new Error(json.error||"Unable to load Business OS.");
   setSnapshot(json);setError("");
  }catch(e){setSnapshot(null);setError(e instanceof Error?e.message:"Connection failed.");}
 },[]);
 useEffect(()=>{void refresh();const interval=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh();},15000);return()=>window.clearInterval(interval);},[refresh]);
 async function mutate(data:Record<string,unknown>){
  setBusy(true);setError("");
  try{
   const res=await fetch("/api/businessos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   const json=await res.json() as {error?:string};
   if(res.status===401||res.status===403){setSnapshot(null);window.location.replace("/admin");return false;}
   if(!res.ok)throw new Error(json.error||"Unable to save.");
   await refresh();return true;
  }catch(e){setError(e instanceof Error?e.message:"Connection failed.");return false;}
  finally{setBusy(false);}
 }
 async function queue(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(await mutate({action:"queue",businessId:businessId||null,instruction})){setInstruction("");setView("tasks");}
 }
 const count=(status:string)=>snapshot?.counts.find(c=>c.status===status)?.total??0;
 const selectView=(v:View)=>{setView(v);setMobile(false);setSelected(null);};
 const worker=snapshot?.worker;
 const workerLabel=worker?worker.state==="running"?"Last reported: running":worker.state==="blocked"?"Last reported: blocked":"Last reported: idle":"Not connected";
 const currentTask=snapshot?.tasks.find(t=>t.id===selected?.id)??selected;
 const active=nav.find(n=>n.id===view);
 return <div className="bos-shell">
  {mobile&&<button className="bos-backdrop" onClick={()=>setMobile(false)} aria-label="Close navigation"/>}
  <aside className={"bos-sidebar"+(mobile?" bos-open":"")}>
   <div className="bos-brand"><div className="bos-mark"><Command size={21}/></div><div><strong>Business OS</strong><small>by SiteFoundry</small></div><button className="bos-mobile-close" onClick={()=>setMobile(false)} aria-label="Close menu"><X size={20}/></button></div>
   <div className="bos-nav-label">WORKSPACE</div>
   <nav aria-label="Business OS navigation">{nav.map(n=>{const Icon=n.icon;return <button key={n.id} aria-current={view===n.id?"page":undefined} className={view===n.id?"bos-active":""} onClick={()=>selectView(n.id)}><Icon size={17}/>{n.title}</button>;})}</nav>
   <nav aria-label="Growth analytics"><Link className="bos-nav-link" href="/businessos/analytics"><Activity size={17}/> Traffic intelligence</Link></nav>
   <nav aria-label="Acquisition planning"><Link className="bos-nav-link" href="/businessos/growth"><Sparkles size={17}/> Growth centre</Link></nav>
   <nav aria-label="Commercial operations"><Link className="bos-nav-link" href="/businessos/operations"><ListChecks size={17}/> Commercial operations</Link></nav>
   <nav aria-label="Daily operations"><Link className="bos-nav-link" href="/businessos/daily"><ListChecks size={17}/> Daily priorities</Link></nav>
   <nav aria-label="Growth execution"><Link className="bos-nav-link" href="/businessos/execution"><Sparkles size={17}/> Growth execution</Link></nav>
   <div className="bos-sidebar-bottom"><div className="bos-policy"><span>EXECUTION POLICY</span><strong>Subscription only</strong><small>No paid LLM API fallback</small></div><Link href="/admin">Bennie Studio Admin <ArrowUpRight size={14}/></Link></div>
  </aside>
  <main className="bos-main">
   <header className="bos-topbar"><div><button className="bos-menu" onClick={()=>setMobile(true)} aria-label="Open menu"><Menu size={20}/></button><span className="bos-breadcrumb">Business OS /</span> <strong>{active?.title}</strong></div><button className="bos-secondary" onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></header>
   <div className="bos-content">
    {error&&<div role="alert" className="bos-error">{error}</div>}
    {!snapshot&&!error&&<p role="status">Loading business data…</p>}
    {view==="overview"&&<>
     <div className="bos-heading"><div><p className="bos-kicker">EXECUTIVE COMMAND CENTRE</p><h1>Build growth, not busywork.</h1><p>Coordinate acquisition priorities and execution across your businesses.</p></div><button className="bos-primary" onClick={()=>selectView("agent")}><Plus size={17}/> New AI task</button></div>
     <section className="bos-metrics" aria-label="Operational metrics">
      {[[ "Businesses",snapshot?.businesses.length],["Queued",snapshot?count("queued"):undefined],["Running",snapshot?count("running"):undefined],["Completed",snapshot?count("completed"):undefined]].map(([label,value])=><div className="bos-card" key={String(label)}><small>{label}</small><strong className="bos-number">{value??"—"}</strong></div>)}
     </section>
     <div className="bos-split">
      <section className="bos-card"><div className="bos-card-head"><h2><Sparkles size={18}/> AI Chief of Staff</h2><span className="bos-chip">Draft-only MVP</span></div><p>Queue a research, analysis or content-planning task. The local worker returns the output for review; it cannot publish, send emails or spend money.</p><button className="bos-primary" onClick={()=>selectView("agent")}>Create instruction <ArrowUpRight size={16}/></button></section>
      <section className="bos-card"><div className="bos-card-head"><h2><Activity size={18}/> Execution health</h2></div><strong>{workerLabel}</strong><p>{worker?"Last contact: "+time(worker.last_seen):"No worker has contacted this dashboard."}</p><p>SiteFoundry traffic data is available through Traffic intelligence once the existing database connection is verified. Other business metrics are not connected yet.</p><div className="bos-actions"><Link className="bos-secondary" href="/businessos/analytics">Traffic intelligence</Link><button className="bos-secondary" onClick={()=>selectView("settings")}>View setup</button></div></section>
     </div>
     <section className="bos-card"><div className="bos-card-head"><h2>Acquisition pipeline</h2><Link className="bos-secondary" href="/businessos/growth">Open growth centre</Link></div><p>Capture opportunities, company research, SEO targets and affiliate experiments, then queue draft briefs for review.</p></section>
     <section className="bos-card"><div className="bos-card-head"><h2>Growth execution</h2><Link className="bos-secondary" href="/businessos/execution">Open execution centre</Link></div><p>Queue evidence-based growth recommendations, import channel reports and approve exact draft deliverables.</p></section>
     <section className="bos-card"><div className="bos-card-head"><h2>Daily priorities</h2><Link className="bos-secondary" href="/businessos/daily">Open daily briefing</Link></div><p>Review overdue activities, work awaiting review, high-priority opportunities and active campaigns across the portfolio.</p></section>
     <section className="bos-card"><div className="bos-card-head"><h2>Commercial operations</h2><Link className="bos-secondary" href="/businessos/operations">Open operations</Link></div><p>Manage campaigns, content schedules, marketplace activities, sales follow-ups and manually recorded financial results.</p></section>
     <section className="bos-card"><div className="bos-card-head"><h2>Business portfolio</h2><button className="bos-secondary" onClick={()=>selectView("businesses")}>Manage</button></div><div className="bos-business-grid">{snapshot?.businesses.map(b=><article className="bos-business" key={b.id}><span className="bos-kicker">{b.kind}</span><h3>{b.name}</h3><p>{b.objective}</p><small>{b.monthly_target===null?"Target not set":b.currency+" "+Number(b.monthly_target).toLocaleString()+" / month"}</small></article>)}</div></section>
    </>}
    {view==="agent"&&<>
     <div className="bos-heading"><div><p className="bos-kicker">AI COMMAND CENTRE</p><h1>AI Chief of Staff</h1><p>Submit a bounded instruction to your local agent.</p></div></div>
     <form className="bos-card bos-form" onSubmit={queue}>
      <label htmlFor="bos-business">Business scope</label><select id="bos-business" value={businessId} onChange={e=>setBusinessId(e.target.value)}><option value="">All businesses</option>{snapshot?.businesses.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select>
      <label htmlFor="bos-instruction">Instruction</label><textarea id="bos-instruction" rows={7} value={instruction} maxLength={8000} required onChange={e=>setInstruction(e.target.value)} placeholder="Prepare a 7-day customer acquisition plan with measurable outcomes…"/>
      <div className="bos-examples">{["Prepare a 7-day customer acquisition plan.","Propose three testable B2B outreach offers.","Identify gaps in our business growth measurement."].map(t=><button type="button" className="bos-secondary" key={t} onClick={()=>setInstruction(t)}>{t}</button>)}</div>
      <p>Business objectives and your instruction are supplied. Use the Execution centre to queue a task with recorded performance evidence. The output is a draft, not a verified market report.</p>
      <button className="bos-primary" disabled={busy||!snapshot||!instruction.trim()} type="submit"><Sparkles size={17}/> Queue task</button>
     </form>
    </>}
    {view==="businesses"&&<>
     <div className="bos-heading"><div><p className="bos-kicker">BUSINESS PORTFOLIO</p><h1>Your businesses</h1><p>Manage business goals in the reporting currency of each business.</p></div></div>
     <div className="bos-business-grid">{snapshot?.businesses.map(b=><article className="bos-card bos-business" key={b.id}><span className="bos-kicker">{b.kind}</span><h2>{b.name}</h2><p>{b.objective}</p><strong>{b.monthly_target===null?"No monthly target":b.currency+" "+Number(b.monthly_target).toLocaleString()}</strong><button className="bos-secondary" onClick={()=>{setEditing(b);setObjective(b.objective);setTarget(b.monthly_target??"");}}>Edit objectives</button></article>)}</div>
     {editing&&<form className="bos-card bos-form" onSubmit={async e=>{e.preventDefault();if(await mutate({action:"updateBusiness",id:editing.id,objective,monthlyTarget:target===""?null:Number(target)}))setEditing(null);}}><h2>Edit {editing.name}</h2><label htmlFor="bos-objective">Objective</label><textarea id="bos-objective" required maxLength={500} value={objective} onChange={e=>setObjective(e.target.value)}/><label htmlFor="bos-target">Monthly target ({editing.currency})</label><input id="bos-target" type="number" min="0" max="100000000" step=".01" value={target} onChange={e=>setTarget(e.target.value)}/><div className="bos-actions"><button className="bos-primary" disabled={busy}>Save</button><button type="button" className="bos-secondary" onClick={()=>setEditing(null)}>Cancel</button></div></form>}
    </>}
    {view==="tasks"&&<>
     <div className="bos-heading"><div><p className="bos-kicker">EXECUTION CENTRE</p><h1>Tasks</h1><p>Latest 100 tasks. Inspect results, cancel queued tasks and retry reviewed failures.</p></div><button className="bos-primary" onClick={()=>selectView("agent")}><Plus size={17}/> New task</button></div>
     <section className="bos-card"><div className="bos-task-list">{snapshot?.tasks.length===0&&<p>No tasks yet. Create your first instruction.</p>}{snapshot?.tasks.map(t=><article className="bos-task" key={t.id}><div><span className={"bos-status bos-status-"+t.status}>{t.status}</span><small>{t.business_name||"All businesses"} · {time(t.created_at)}</small><button className="bos-task-title" onClick={()=>setSelected(t)}>{t.instruction}</button></div><div className="bos-actions"><button className="bos-secondary" onClick={()=>setSelected(t)}>Details</button>{t.status==="queued"&&<button className="bos-secondary" disabled={busy} onClick={()=>void mutate({action:"cancel",id:t.id})}>Cancel</button>}{["failed","blocked"].includes(t.status)&&t.attempts<3&&<button className="bos-secondary" disabled={busy} onClick={()=>void mutate({action:"retry",id:t.id})}>Retry</button>}</div></article>)}</div></section>
     {currentTask&&<section className="bos-card"><div className="bos-card-head"><h2>Task details</h2><button className="bos-secondary" onClick={()=>setSelected(null)}>Close</button></div><p>{currentTask.instruction}</p><span className="bos-chip">{currentTask.status} · {currentTask.attempts} attempts</span><h3>Output</h3><pre className="bos-output">{currentTask.result||currentTask.error||"No output yet."}</pre></section>}
    </>}
    {view==="settings"&&<>
     <div className="bos-heading"><div><p className="bos-kicker">PLATFORM CONTROL</p><h1>Execution settings</h1><p>Subscription-based execution with explicit local control.</p></div></div>
     <section className="bos-card"><h2>AI policy</h2><dl className="bos-definition"><dt>Provider</dt><dd>Local Codex CLI (feasibility test pending)</dd><dt>Paid LLM API fallback</dt><dd>Disabled</dd><dt>Concurrent jobs</dt><dd>1</dd><dt>Execution mode</dt><dd>Owner-started continuous or single-task worker (20 claims per MYT day)</dd><dt>External actions</dt><dd>Draft-only; external actions require separate approved execution</dd><dt>Worker contact</dt><dd>{worker?time(worker.last_seen):"Never"}</dd></dl><p>Disable paid credits or automatic purchases in your Codex account separately. This dashboard cannot inspect or guarantee account-level billing settings.</p></section>
     <section className="bos-card"><h2>Worker setup</h2><p>Follow the Business OS setup guide in the repository. Configure a scoped worker token server-side and locally, authenticate Codex with ChatGPT, run the no-job preflight, then execute a single test job in an isolated environment.</p><p>When the worker is unavailable, queued tasks remain stored. Expired leases are blocked for review.</p></section>
    </>}
   </div>
  </main>
 </div>;
}
