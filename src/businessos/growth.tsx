import { useCallback,useEffect,useState,type FormEvent } from "react";
import {BusinessOSLink as Link,businessOSFetch as fetch} from "./client";
import { ArrowLeft,Plus,RefreshCw,Sparkles } from "lucide-react";

type Kind="opportunity"|"prospect"|"seo"|"affiliate";
type Stage="research"|"ready"|"testing"|"completed"|"archived";
type Priority="high"|"medium"|"low";
type Business={id:string;name:string};
type Item={id:string;business_id:string;business_name:string;kind:Kind;title:string;evidence:string;source_url:string|null;next_action:string;metric:string;priority:Priority;stage:Stage;updated_at:string};
type Snapshot={businesses:Business[];items:Item[];outreach:{stage:string|null;total:number;suppressed:number;due:number}[]|null;limit:number};
type Draft={businessId:string;kind:Kind;title:string;evidence:string;sourceUrl:string;nextAction:string;metric:string;priority:Priority};
const kinds:{id:Kind;label:string;description:string;example:string}[]=[
 {id:"opportunity",label:"Opportunities",description:"Capture demand signals, offer ideas and measurable acquisition experiments.",example:"Test a website audit offer for UK service businesses"},
 {id:"prospect",label:"Prospecting",description:"Record company-level prospect research. Use the existing outreach CRM for contacts, suppression and sending.",example:"Company or target segment to qualify"},
 {id:"seo",label:"SEO",description:"Track target queries, search intent, evidence and content briefs without invented search volume.",example:"Target keyword or comparison query"},
 {id:"affiliate",label:"Affiliate",description:"Plan programme-specific traffic experiments, offers and conversion measurements.",example:"HighLevel comparison content experiment"}
];
const stages:Stage[]=["research","ready","testing","completed","archived"];
const blank=(kind:Kind,businessId=""):Draft=>({businessId,kind,title:"",evidence:"",sourceUrl:"",nextAction:"",metric:"",priority:"medium"});
const display=(value:string)=>value.charAt(0).toUpperCase()+value.slice(1);
export default function GrowthWorkspace(){
 const [data,setData]=useState<Snapshot|null>(null);
 const [tab,setTab]=useState<Kind>("opportunity");
 const [business,setBusiness]=useState("");
 const [stage,setStage]=useState("");
 const [query,setQuery]=useState("");
 const [draft,setDraft]=useState<Draft|null>(null);
 const [editId,setEditId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  try{
   const res=await fetch("/api/businessos/growth",{cache:"no-store"});
   if(res.status===401||res.status===403){setData(null);window.location.replace("/admin");return false;}
   const body=await res.json() as Snapshot & {error?:string};if(!res.ok)throw new Error(body.error||"Unable to load growth planning.");
   setData(body);setError("");return true;
  }catch(e){setData(null);setError(e instanceof Error?e.message:"Connection failed.");return false;}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function mutate(payload:Record<string,unknown>,message:string){
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/businessos/growth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(res.status===401||res.status===403){setData(null);window.location.replace("/admin");return false;}
   const body=await res.json() as {error?:string;duplicate?:boolean};if(!res.ok)throw new Error(body.error||"Unable to save.");
   const loaded=await refresh();
   setNotice((body.duplicate?"An identical active draft task already exists.":message)+(loaded?"":" Saved, but refresh failed."));
   return true;
  }catch(e){setError(e instanceof Error?e.message:"Connection failed.");return false;}
  finally{setBusy(false);}
 }
 function openNew(){setEditId(null);setDraft(blank(tab,business||data?.businesses[0]?.id||""));}
 function openEdit(i:Item){setEditId(i.id);setDraft({businessId:i.business_id,kind:i.kind,title:i.title,evidence:i.evidence,sourceUrl:i.source_url||"",nextAction:i.next_action,metric:i.metric,priority:i.priority});}
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!draft)return;
  if(await mutate({...draft,sourceUrl:draft.sourceUrl.trim()||null,action:editId?"edit":"create",...(editId?{id:editId}:{})},"Planning record saved.")){setDraft(null);setEditId(null);}
 }
 const current=kinds.find(k=>k.id===tab)!;
 const items=data?.items.filter(i=>i.kind===tab&&(!business||i.business_id===business)&&(!stage||i.stage===stage)&&(!query||[i.title,i.evidence,i.business_name].join(" ").toLowerCase().includes(query.toLowerCase())))||[];
 return <div className="bos-shell"><main className="bos-main">
  <header className="bos-topbar"><Link className="bos-secondary" href="/businessos"><ArrowLeft size={16}/> Business OS</Link><strong>Growth centre</strong><button className="bos-secondary" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></header>
  <div className="bos-content">
   <div className="bos-heading"><div><p className="bos-kicker">BOS-06 / BOS-07 / BOS-08</p><h1>Acquisition pipeline</h1><p>Research, qualify, plan and test growth ideas across your businesses.</p></div><button className="bos-primary" disabled={busy||!data} onClick={openNew}><Plus size={16}/> New record</button></div>
   {error&&<p role="alert" className="bos-error">{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   {!data&&!error&&<p role="status">Loading growth records…</p>}
   <nav className="bos-actions" aria-label="Growth categories">{kinds.map(k=><button key={k.id} className={tab===k.id?"bos-primary":"bos-secondary"} aria-pressed={tab===k.id} disabled={busy} onClick={()=>{setTab(k.id);setDraft(null);setEditId(null);}}>{k.label}</button>)}</nav>
   <section className="bos-card"><h2>{current.label}</h2><p>{current.description}</p><p>Evidence and metrics are owner-entered planning data, not verified market findings. Draft tasks cannot execute outreach, publishing, spending or live research.</p></section>
   {tab==="prospect"&&<section className="bos-card"><h2>Existing SiteFoundry outreach CRM</h2><p>Read-only stage counts from the existing lead table. These are SiteFoundry CRM records; they are not assigned to other businesses automatically.</p>
    {data?.outreach===null?<p>CRM data unavailable. Check the existing outreach schema.</p>:data?.outreach&&<div style={{overflowX:"auto"}}><table className="bos-table"><thead><tr><th>Stage</th><th>Leads</th><th>Suppressed</th><th>Due follow-ups</th></tr></thead><tbody>{data.outreach.map(r=><tr key={r.stage??"unknown"}><td>{r.stage||"Unknown"}</td><td>{r.total}</td><td>{r.suppressed}</td><td>{r.due}</td></tr>)}</tbody></table></div>}
    <p>Manage contact information and sending permissions in the existing admin outreach workspace; do not duplicate personal contact details in these research records.</p><Link href="/admin?view=outreach" className="bos-secondary">Open existing outreach admin</Link>
   </section>}
   {draft&&<form className="bos-card bos-form" onSubmit={save}>
    <h2>{editId?"Edit planning record":"New "+current.label.toLowerCase()+" record"}</h2>
    <label htmlFor="growth-business">Business</label><select required id="growth-business" value={draft.businessId} onChange={e=>setDraft({...draft,businessId:e.target.value})}><option value="">Select business</option>{data?.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
    <label htmlFor="growth-title">Title / target</label><input required id="growth-title" value={draft.title} maxLength={200} placeholder={current.example} onChange={e=>setDraft({...draft,title:e.target.value})}/>
    <label htmlFor="growth-evidence">Evidence, assumptions and observations (no personal contact data)</label><textarea id="growth-evidence" rows={4} maxLength={3000} value={draft.evidence} onChange={e=>setDraft({...draft,evidence:e.target.value})}/>
    <label htmlFor="growth-source">Source URL (optional, not automatically verified)</label><input id="growth-source" type="url" maxLength={1000} value={draft.sourceUrl} onChange={e=>setDraft({...draft,sourceUrl:e.target.value})}/>
    <label htmlFor="growth-action">Next action</label><textarea required id="growth-action" rows={3} maxLength={1000} value={draft.nextAction} onChange={e=>setDraft({...draft,nextAction:e.target.value})}/>
    <label htmlFor="growth-metric">Success criterion</label><input id="growth-metric" maxLength={300} value={draft.metric} placeholder="e.g. qualified enquiries / 100 visits" onChange={e=>setDraft({...draft,metric:e.target.value})}/>
    <label htmlFor="growth-priority">Priority</label><select id="growth-priority" value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value as Priority})}>{["high","medium","low"].map(p=><option key={p} value={p}>{display(p)}</option>)}</select>
    <div className="bos-actions"><button className="bos-primary" disabled={busy}>Save record</button><button type="button" className="bos-secondary" disabled={busy} onClick={()=>{setDraft(null);setEditId(null);}}>Cancel</button></div>
   </form>}
   <section className="bos-card bos-form">
    <h2>Filter records</h2>
    <label htmlFor="growth-filter-business">Business</label><select id="growth-filter-business" value={business} onChange={e=>setBusiness(e.target.value)}><option value="">All businesses</option>{data?.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
    <label htmlFor="growth-filter-stage">Stage</label><select id="growth-filter-stage" value={stage} onChange={e=>setStage(e.target.value)}><option value="">All stages</option>{stages.map(s=><option key={s} value={s}>{display(s)}</option>)}</select>
    <label htmlFor="growth-filter-query">Search</label><input id="growth-filter-query" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title, evidence or business"/>
    {data&&<small>Showing {items.length} matching records from up to {data.limit} most relevant records.</small>}
   </section>
   {data&&items.length===0&&<section className="bos-card"><p>No matching records. Add one to begin collecting evidence.</p></section>}
   <div className="bos-business-grid">{items.map(i=><article className="bos-card bos-form" key={i.id}>
    <span className="bos-kicker">{i.business_name} · {display(i.priority)} priority</span><h2>{i.title}</h2>
    <p>{i.evidence||"No evidence recorded."}</p>{i.source_url&&<small style={{overflowWrap:"anywhere"}}>Source recorded: {i.source_url}</small>}
    <strong>Next action</strong><p>{i.next_action}</p><strong>Success criterion</strong><p>{i.metric||"Not defined"}</p>
    <label htmlFor={"growth-stage-"+i.id}>Stage</label><select id={"growth-stage-"+i.id} value={i.stage} disabled={busy} onChange={e=>void mutate({action:"stage",id:i.id,stage:e.target.value},"Stage updated.")}>{stages.map(s=><option key={s} value={s}>{display(s)}</option>)}</select>
    <div className="bos-actions"><button className="bos-secondary" disabled={busy} onClick={()=>openEdit(i)}>Edit</button><button className="bos-primary" disabled={busy||i.stage==="archived"||i.stage==="completed"} onClick={()=>void mutate({action:"draft",id:i.id},"Draft queued. Review its output in Task centre.")}><Sparkles size={15}/> Queue AI brief</button></div>
   </article>)}</div>
  </div>
 </main></div>;
}
