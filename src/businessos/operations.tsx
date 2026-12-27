import {useCallback,useEffect,useState,type FormEvent} from "react";
import {BusinessOSLink as Link,businessOSFetch as fetch} from "./client";
import {ArrowLeft,Plus,RefreshCw,Sparkles} from "lucide-react";

type Kind="content"|"social"|"marketplace"|"sales";
type Tab="campaigns"|Kind|"revenue";
type Business={id:string;name:string;currency:"MYR"|"SGD"|"GBP"|"USD"|"EUR";time_zone?:string};
type Campaign={id:string;business_id:string;business_name:string;name:string;channel:string;objective:string;success_metric:string;status:string};
type Item={id:string;business_id:string;business_name:string;campaign_id:string|null;campaign_name:string|null;kind:Kind;title:string;channel:string;brief:string;due_on:string|null;stage:string;outcome:string;task_id:string|null;task_status:string|null};
type Money={id:string;business_id:string;business_name:string;campaign_name:string|null;kind:string;amount:string;currency:string;occurred_on:string;source:string;external_ref:string;note:string;voided_at:string|null;void_reason:string|null};
type Total={currency:string;revenue:string;refunds:string;expenses:string;net:string;records:number};
type Attribution=Total&{business_id:string;business_name:string;campaign_id:string|null;campaign_name:string|null};
type Snapshot={businesses:Business[];campaigns:Campaign[];items:Item[];money:Money[];totals:Total[];attribution:Attribution[];month:string;limit:number};
type Draft={businessId:string;campaignId:string;title:string;channel:string;brief:string;dueOn:string;outcome:string;successMetric:string;kind:Kind;moneyKind:"revenue"|"refund"|"expense";amount:string;currency:"MYR"|"SGD"|"GBP"|"USD"|"EUR";source:string;externalRef:string};
const tabs:{id:Tab;label:string;desc:string}[]=[
 {id:"campaigns",label:"Campaigns",desc:"Coordinate acquisition initiatives and link work to measurable objectives."},
 {id:"content",label:"Content studio",desc:"Plan articles, email copy, scripts and creative assets; review draft AI outputs before use."},
 {id:"social",label:"Social distribution",desc:"Maintain a channel-specific calendar and record publication outcomes manually."},
 {id:"marketplace",label:"Marketplace",desc:"Track Etsy listings, KDP books and ESSPACE product improvement work."},
 {id:"sales",label:"Sales activities",desc:"Track company-level follow-up and conversion tasks. Existing CRM remains the source of contact records."},
 {id:"revenue",label:"Revenue",desc:"Record actual amounts from source reports, maintain campaign attribution and review results by currency."}
];
const campaignStates=["planned","active","paused","completed","archived"];
const itemStates=["draft","review","ready","done","archived"];
function localDate(currency:Business["currency"]="MYR"){
 const timeZone=currency==="MYR"?"Asia/Kuala_Lumpur":currency==="SGD"?"Asia/Singapore":currency==="GBP"?"Europe/London":"UTC";
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const part=(k:string)=>parts.find(p=>p.type===k)?.value||"";
 return part("year")+"-"+part("month")+"-"+part("day");
}
const day=(v:string|null)=>v?.slice(0,10)||"";
const blank=(kind:Kind,business?:Business):Draft=>({businessId:business?.id||"",campaignId:"",title:"",channel:"",brief:"",dueOn:localDate(business?.currency||"USD"),outcome:"",successMetric:"",kind,moneyKind:"revenue",amount:"",currency:business?.currency||"MYR",source:"",externalRef:""});
const money=(v:string)=>Number(v).toLocaleString("en-MY",{minimumFractionDigits:2,maximumFractionDigits:2});
export default function OperationsWorkspace(){
 const [tab,setTab]=useState<Tab>("campaigns");
 const [month,setMonth]=useState(()=>localDate().slice(0,7));
 const [data,setData]=useState<Snapshot|null>(null);
 const [business,setBusiness]=useState("");
 const [query,setQuery]=useState("");
 const [draft,setDraft]=useState<Draft|null>(null);
 const [editId,setEditId]=useState<string|null>(null);
 const [voidId,setVoidId]=useState<string|null>(null);
 const [voidReason,setVoidReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async(signal?:AbortSignal)=>{
  try{
   const response=await fetch("/api/businessos/operations?month="+encodeURIComponent(month),{cache:"no-store",signal});
   if(response.status===401||response.status===403){if(!signal?.aborted){setData(null);window.location.replace("/admin");}return false;}
   const json=await response.json() as Snapshot & {error?:string};
   if(!response.ok)throw new Error(json.error||"Unable to load operations.");
   if(!signal?.aborted){setData(json);setError("");}return true;
  }catch(e){if(!signal?.aborted){setData(null);setError(e instanceof Error?e.message:"Connection failed.");}return false;}
 },[month]);
 useEffect(()=>{const controller=new AbortController();void refresh(controller.signal);return()=>controller.abort();},[refresh]);
 async function mutate(payload:Record<string,unknown>,message:string){
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/businessos/operations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(res.status===401||res.status===403){setData(null);window.location.replace("/admin");return false;}
   const json=await res.json() as {error?:string;duplicate?:boolean};if(!res.ok)throw new Error(json.error||"Unable to save.");
   const loaded=await refresh();setNotice((json.duplicate?"An identical active draft already exists.":message)+(loaded?"":" Saved, but refresh failed."));return true;
  }catch(e){setError(e instanceof Error?e.message:"Connection failed.");return false;}
  finally{setBusy(false);}
 }
 function start(){
  const selected=data?.businesses.find(b=>b.id===business)||data?.businesses[0];
  setDraft(blank(tab==="campaigns"||tab==="revenue"?"content":tab,selected));setEditId(null);
 }
 function edit(item:Item){
  const b=data?.businesses.find(x=>x.id===item.business_id);
  setDraft({...blank(item.kind,b),campaignId:item.campaign_id||"",title:item.title,channel:item.channel,brief:item.brief,dueOn:day(item.due_on),outcome:item.outcome});setEditId(item.id);
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!draft)return;
  const base={businessId:draft.businessId};
  let payload:Record<string,unknown>;
  if(tab==="campaigns")payload={...base,action:"campaign",name:draft.title,channel:draft.channel,objective:draft.brief,successMetric:draft.successMetric};
  else if(tab==="revenue")payload={...base,action:"money",campaignId:draft.campaignId||null,kind:draft.moneyKind,amount:draft.amount,currency:draft.currency,occurredOn:draft.dueOn,source:draft.source,externalRef:draft.externalRef,note:draft.brief};
  else payload={...base,action:editId?"editItem":"item",...(editId?{id:editId}:{}),campaignId:draft.campaignId||null,kind:tab,title:draft.title,channel:draft.channel,brief:draft.brief,dueOn:draft.dueOn||null,outcome:draft.outcome};
  if(await mutate(payload,tab==="revenue"?"Financial record saved.":"Record saved.")){setDraft(null);setEditId(null);}
 }
 const current=data?.month===month?data:null;
 const matches=(id:string,text:string)=>(!business||id===business)&&(!query||text.toLowerCase().includes(query.toLowerCase()));
 const campaigns=current?.campaigns.filter(c=>matches(c.business_id,c.name+" "+c.channel+" "+c.business_name))||[];
 const items=current?.items.filter(i=>i.kind===tab&&matches(i.business_id,i.title+" "+i.channel+" "+i.business_name))||[];
 const records=current?.money.filter(m=>matches(m.business_id,m.external_ref+" "+m.source+" "+m.business_name))||[];
 const active=tabs.find(t=>t.id===tab)!;
 const attribution=current?.attribution.filter(a=>!business||a.business_id===business)||[];
 return <div className="bos-main"><header className="bos-topbar"><Link href="/businessos" className="bos-secondary"><ArrowLeft size={16}/> Business OS</Link><strong>Commercial operations</strong><button className="bos-secondary" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></header>
 <div className="bos-content">
  <div className="bos-heading"><div><p className="bos-kicker">BOS-09 / BOS-10 / BOS-11 / BOS-12</p><h1>Commercial operations</h1><p>Turn growth plans into tracked work and recorded commercial results.</p></div><button className="bos-primary" disabled={busy||!current} onClick={start}><Plus size={16}/> {tab==="revenue"?"Record transaction":"New record"}</button></div>
  {error&&<p className="bos-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{!current&&!error&&<p role="status">Loading commercial records…</p>}
  <nav className="bos-actions" aria-label="Commercial operations">{tabs.map(t=><button key={t.id} className={t.id===tab?"bos-primary":"bos-secondary"} aria-pressed={t.id===tab} disabled={busy} onClick={()=>{setTab(t.id);setDraft(null);setEditId(null);setVoidId(null);setQuery("");}}>{t.label}</button>)}</nav>
  <section className="bos-card"><h2>{active.label}</h2><p>{active.desc}</p><p>External publishing, messaging, marketplace updates and payment actions are not automated. AI is draft-only.</p></section>
  {draft&&<form className="bos-card bos-form" onSubmit={save}>
   <h2>{editId?"Edit record":"Create "+active.label.toLowerCase()+" record"}</h2>
   <label htmlFor="ops-business">Business</label><select id="ops-business" required disabled={!!editId} value={draft.businessId} onChange={e=>{const b=current?.businesses.find(v=>v.id===e.target.value);setDraft({...draft,businessId:e.target.value,campaignId:"",currency:b?.currency||"MYR"});}}><option value="">Choose business</option>{current?.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
   {tab!=="campaigns"&&<><label htmlFor="ops-campaign">Campaign (optional)</label><select id="ops-campaign" value={draft.campaignId} onChange={e=>setDraft({...draft,campaignId:e.target.value})}><option value="">Unattributed</option>{current?.campaigns.filter(c=>c.business_id===draft.businessId).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
   {tab==="revenue"?<>
    <label htmlFor="ops-type">Transaction type</label><select id="ops-type" value={draft.moneyKind} onChange={e=>setDraft({...draft,moneyKind:e.target.value as Draft["moneyKind"]})}><option value="revenue">Revenue</option><option value="refund">Refund</option><option value="expense">Expense</option></select>
    <label htmlFor="ops-amount">Actual amount (major currency units)</label><input id="ops-amount" type="number" min=".01" max="9999999999.99" step=".01" required value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})}/>
    <label htmlFor="ops-currency">Currency</label><select id="ops-currency" value={draft.currency} onChange={e=>setDraft({...draft,currency:e.target.value as Draft["currency"]})}><option>MYR</option><option>SGD</option><option>GBP</option><option>USD</option><option>EUR</option></select>
    <label htmlFor="ops-source">Source report / platform</label><input id="ops-source" required maxLength={100} value={draft.source} onChange={e=>setDraft({...draft,source:e.target.value})}/>
    <label htmlFor="ops-reference">Unique transaction or report reference</label><input id="ops-reference" required maxLength={200} value={draft.externalRef} onChange={e=>setDraft({...draft,externalRef:e.target.value})}/>
   </>:<>
    <label htmlFor="ops-title">Title / name</label><input id="ops-title" required maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
    <label htmlFor="ops-channel">Channel / platform</label><input id="ops-channel" required maxLength={100} placeholder="e.g. LinkedIn, Etsy, Google Search" value={draft.channel} onChange={e=>setDraft({...draft,channel:e.target.value})}/>
   </>}
   {tab!=="campaigns"&&<><label htmlFor="ops-date">{tab==="revenue"?"Transaction date":"Planned due date"}</label><input id="ops-date" type="date" required={tab==="revenue"} value={draft.dueOn} onChange={e=>setDraft({...draft,dueOn:e.target.value})}/></>}
   <label htmlFor="ops-brief">{tab==="campaigns"?"Objective":tab==="revenue"?"Notes / evidence":"Brief, draft or working copy"}</label><textarea id="ops-brief" rows={5} required={tab==="campaigns"} maxLength={tab==="campaigns"||tab==="revenue"?1000:4000} value={draft.brief} onChange={e=>setDraft({...draft,brief:e.target.value})}/>
   {tab==="campaigns"?<><label htmlFor="ops-metric">Success criterion</label><input id="ops-metric" maxLength={300} value={draft.successMetric} onChange={e=>setDraft({...draft,successMetric:e.target.value})}/></>:tab!=="revenue"&&<><label htmlFor="ops-outcome">Review notes / actual outcome / publication reference</label><textarea id="ops-outcome" maxLength={2000} rows={3} value={draft.outcome} onChange={e=>setDraft({...draft,outcome:e.target.value})}/></>}
   {tab==="revenue"&&<p>Enter actual recorded amounts only. Do not enter estimates or overlapping report totals. Assign a revenue event to only one business to avoid double counting.</p>}
   <div className="bos-actions"><button className="bos-primary" disabled={busy}>Save record</button><button type="button" className="bos-secondary" disabled={busy} onClick={()=>{setDraft(null);setEditId(null);}}>Cancel</button></div>
  </form>}
  <section className="bos-card bos-form"><h2>Filters</h2>
   <label htmlFor="ops-filter-business">Business</label><select id="ops-filter-business" value={business} onChange={e=>setBusiness(e.target.value)}><option value="">All businesses</option>{current?.businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
   <label htmlFor="ops-filter-search">Search records</label><input id="ops-filter-search" value={query} onChange={e=>setQuery(e.target.value)}/>
   {tab==="revenue"&&<><label htmlFor="ops-month">Reporting month (MYT)</label><input id="ops-month" type="month" disabled={busy} value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></>}
   {current&&<small>Record lists are capped at {current.limit} rows. Financial summaries cover all non-voided records in the selected month; search does not alter summaries.</small>}
  </section>
  {tab==="campaigns"&&<div className="bos-business-grid">{campaigns.map(c=><article className="bos-card bos-form" key={c.id}><span className="bos-kicker">{c.business_name} · {c.channel}</span><h2>{c.name}</h2><p>{c.objective}</p><strong>Success criterion</strong><p>{c.success_metric||"Not specified"}</p><label htmlFor={"campaign-"+c.id}>Status</label><select id={"campaign-"+c.id} disabled={busy} value={c.status} onChange={e=>void mutate({action:"campaignStatus",id:c.id,status:e.target.value},"Campaign status saved.")}>{campaignStates.map(s=><option key={s}>{s}</option>)}</select></article>)}</div>}
  {tab!=="campaigns"&&tab!=="revenue"&&<div className="bos-business-grid">{items.map(i=><article className="bos-card bos-form" key={i.id}><span className="bos-kicker">{i.business_name} · {i.channel}</span><h2>{i.title}</h2><small>{day(i.due_on)||"No due date"} · {i.campaign_name||"Unattributed"}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{i.brief||"No brief"}</p><strong>Outcome / review</strong><p>{i.outcome||"Not recorded"}</p>{i.task_id&&<small>Linked draft task: {i.task_status||"Unknown"} · {i.task_id}</small>}<label htmlFor={"item-"+i.id}>Stage (owner recorded)</label><select id={"item-"+i.id} value={i.stage} disabled={busy} onChange={e=>void mutate({action:"itemStage",id:i.id,stage:e.target.value},"Stage saved.")}>{itemStates.map(s=><option key={s}>{s}</option>)}</select><div className="bos-actions"><button className="bos-secondary" disabled={busy} onClick={()=>edit(i)}>Edit</button><button className="bos-primary" disabled={busy||["done","archived"].includes(i.stage)} onClick={()=>void mutate({action:"draft",id:i.id},"AI draft queued. Review results in Task centre.")}><Sparkles size={15}/> Queue draft</button></div></article>)}</div>}
  {tab==="sales"&&<section className="bos-card"><h2>Existing customer and outreach records</h2><p>Use the existing CRM for customer details, permissions and contact history. Business OS sales records are activity plans, not a duplicate contact database.</p><Link className="bos-secondary" href="/admin?view=customers">Open existing CRM</Link></section>}
  {tab==="revenue"&&current&&<>
   <section className="bos-card"><h2>Portfolio recorded amounts · {month}</h2><p>All businesses, grouped by currency. Recorded net is revenue minus refunds and expenses; it is not audited profit, and missing records do not imply zero revenue.</p>{current.totals.length===0?<p>No financial records for this period.</p>:<div style={{overflowX:"auto"}}><table className="bos-table"><thead><tr><th>Currency</th><th>Revenue</th><th>Refunds</th><th>Expenses</th><th>Recorded net</th></tr></thead><tbody>{current.totals.map(t=><tr key={t.currency}><td>{t.currency}</td><td>{money(t.revenue)}</td><td>{money(t.refunds)}</td><td>{money(t.expenses)}</td><td>{money(t.net)}</td></tr>)}</tbody></table></div>}</section>
   <section className="bos-card"><h2>Business and campaign attribution</h2><p>Owner-assigned attribution, not inferred incremental campaign revenue.</p>{attribution.length===0?<p>No matching attributed records.</p>:<div style={{overflowX:"auto"}}><table className="bos-table"><thead><tr><th>Business / campaign</th><th>Currency</th><th>Revenue</th><th>Refunds</th><th>Expenses</th><th>Net</th></tr></thead><tbody>{attribution.map(a=><tr key={a.business_id+"-"+(a.campaign_id||"none")+"-"+a.currency}><td>{a.business_name}<br/>{a.campaign_name||"Unattributed"}</td><td>{a.currency}</td><td>{money(a.revenue)}</td><td>{money(a.refunds)}</td><td>{money(a.expenses)}</td><td>{money(a.net)}</td></tr>)}</tbody></table></div>}</section>
   <section className="bos-card"><h2>Transaction records</h2>{records.length===0?<p>No matching records.</p>:records.map(m=><article key={m.id} className="bos-task"><div><strong>{m.business_name} · {m.kind} · {m.currency} {money(m.amount)}</strong><p>{day(m.occurred_on)} · {m.source} · {m.external_ref}</p><small>{m.note} {m.voided_at?"Voided: "+m.void_reason:""}</small></div>{!m.voided_at&&<button className="bos-secondary" disabled={busy} onClick={()=>{setVoidId(m.id);setVoidReason("");}}>Void</button>}</article>)}
    {voidId&&<form className="bos-form" onSubmit={async e=>{e.preventDefault();if(await mutate({action:"voidMoney",id:voidId,reason:voidReason},"Record voided; original retained."))setVoidId(null);}}><label htmlFor="void-reason">Reason for excluding this record from totals</label><textarea id="void-reason" required maxLength={1000} value={voidReason} onChange={e=>setVoidReason(e.target.value)}/><div className="bos-actions"><button className="bos-primary" disabled={busy}>Confirm void</button><button type="button" className="bos-secondary" onClick={()=>setVoidId(null)}>Cancel</button></div></form>}
   </section>
  </>}
  {current&&((tab==="campaigns"&&campaigns.length===0)||(tab!=="campaigns"&&tab!=="revenue"&&items.length===0))&&<section className="bos-card"><p>No matching records. Create one to begin.</p></section>}
 </div></div>;
}
