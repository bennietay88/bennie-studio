import {ServiceRateEditor} from "./ServiceRateEditor";
import React from "react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card,CardContent,CardHeader,CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { supabase } from "../../lib/supabase";
import { PlatformSiteCms } from "./PlatformSiteCms";
import { PortfolioCms } from "./PortfolioCms";

type Workspace="studio"|"resources";
type RecordRow={id:string;workspace:Workspace;record_type:string;record_key:string;title:string;status:string;data:Record<string,unknown>;revision:number;updated_at:string};
type Schedule={id:string;name:string;workspace:Workspace;task_type:string;interval_minutes:number;execution_mode:string;enabled:boolean;next_run_at:string;last_status?:string;last_error?:string};
type Agent={agent_id:string;host_label:string;last_seen_at:string;online:boolean};
type Job={id:string;job_type:string;status:string;execution_plane?:string;execution_mode:string;attempts:number;max_attempts:number;created_at:string;last_error?:string;result?:Record<string,unknown>};
const input="w-full rounded-md border bg-background px-3 py-2 text-sm";
const date=(v?:string)=>v?new Date(v).toLocaleString():"Not recorded";
async function api<T>(path:string,method="GET",body?:unknown):Promise<T>{
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw new Error("Sign in again to use shared owner operations.");
 const response=await fetch(path,{method,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Owner operations request failed.");
 return data as T;
}
const parse=(raw:string)=>{const value=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Enter a JSON object.");return value as Record<string,unknown>;};

function StudioCmsRelease(){
 const [runAt,setRunAt]=React.useState("");const [busy,setBusy]=React.useState(false);const [error,setError]=React.useState("");const [notice,setNotice]=React.useState("");
 const queue=async()=>{setBusy(true);setError("");setNotice("");try{
   const {content}=await api<any>("/api/admin/platform-site-cms");
   const draft=content?.draft||content?.published;if(!draft)throw new Error("No saved Studio CMS draft was found. Save your changes in the editor first.");
   const {records}=await api<{records:RecordRow[]}>("/api/owner-operations/records?workspace=studio&recordType=cms_document");
   const previous=records.find(r=>r.record_key==="platform_site_cms");
   const saved=await api<{record:RecordRow}>("/api/owner-operations/records","POST",{workspace:"studio",recordType:"cms_document",recordKey:"platform_site_cms",title:"Studio website CMS release",status:"draft",data:{content:draft},expectedRevision:previous?.revision||0});
   const approved=await api<{record:RecordRow}>("/api/owner-operations/records","POST",{workspace:"studio",recordType:"cms_document",recordKey:"platform_site_cms",title:saved.record.title,status:"approved",data:saved.record.data,expectedRevision:saved.record.revision});
   const job=await api<{job:Job}>("/api/owner-operations/jobs","POST",{workspace:"studio",jobType:"publish_studio_platform_cms",payload:{recordId:approved.record.id},...(runAt?{runAt:new Date(runAt).toISOString()}:{})});
   setNotice("Approved CMS release queued. Job "+job.job.id.slice(0,8)+". The hosted publisher executes it even when the Mac is unavailable.");
 }catch(e){setError(e instanceof Error?e.message:"CMS release could not be queued.");}finally{setBusy(false);}};
 return <Card><CardHeader><CardTitle>Studio CMS release</CardTitle><p className="text-sm text-muted-foreground">Edit in the CMS below, save the draft, then optionally queue a one-time approved cloud release.</p></CardHeader><CardContent className="space-y-3">{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}<label className="block text-xs font-semibold">Optional publication time (local)<Input className="mt-1" type="datetime-local" value={runAt} onChange={e=>setRunAt(e.target.value)}/></label><Button disabled={busy} onClick={()=>void queue()}>{busy?"Queueing…":runAt?"Approve and schedule CMS release":"Approve and publish on next cloud run"}</Button></CardContent></Card>;
}

type PriceRow={id:string;product_id:string;market:string;currency:string;name:string;updated_at:string;
 recurring_monthly_price:number;recurring_setup_fee:number;recurring_stripe_monthly_price_id:string;
 recurring_stripe_setup_price_id:string;recurring_config_status:string;minimum_term_months:number};
function StudioPriceDrafts({onMessage}:{onMessage:(v:string)=>void}){
 const [prices,setPrices]=React.useState<PriceRow[]>([]);
 const [drafts,setDrafts]=React.useState<Record<string,RecordRow>>({});
 const [error,setError]=React.useState("");
 const [busy,setBusy]=React.useState(false);
 const [runAt,setRunAt]=React.useState("");
 const [market,setMarket]=React.useState("INTL");
 const load=React.useCallback(async()=>{
   const [catalogue,records]=await Promise.all([
     api<{prices:PriceRow[];products:{name:string;slug:string;id:string}[]}>("/api/admin/commercial-catalogue"),
     api<{records:RecordRow[]}>("/api/owner-operations/records?workspace=studio&recordType=price_draft&includeArchived=true")
   ]);
   const names=new Map(catalogue.products.filter(p=>["personal-profile","managed-website","website-growth","growth-partner"].includes(p.slug)).map(p=>[p.id,p.name]));
   setPrices(catalogue.prices.filter(p=>names.has(p.product_id)).map(p=>({...p,name:names.get(p.product_id)!})));
   setDrafts(Object.fromEntries(records.records.map(r=>[r.record_key,r])));
 },[]);
 async function perform(work:()=>Promise<void>){
   setBusy(true);setError("");
   try{await work();}catch(e){setError(e instanceof Error?e.message:"Catalogue unavailable");}finally{setBusy(false);}
 }
 React.useEffect(()=>{void perform(load);},[load]);
 const save=(p:PriceRow,form:FormData)=>perform(async()=>{
   const changes:Record<string,number|string>={};
   for(const kind of ["Monthly","Setup"] as const){
     const amount=Number(form.get(kind));
     const id=String(form.get(kind+"Id")||"").trim();
     const setup=kind==="Setup";
     const old=setup?p.recurring_setup_fee:p.recurring_monthly_price;
     const oldId=setup?p.recurring_stripe_setup_price_id:p.recurring_stripe_monthly_price_id;
     if(amount===Number(old)&&id===(oldId||""))continue;
     if(!Number.isFinite(amount)||amount<=0||!/^price_[A-Za-z0-9_]+$/.test(id))throw Error("Enter a positive amount and the corresponding Stripe Price ID.");
     changes[setup?"recurringSetupFee":"recurringMonthlyPrice"]=amount;
     changes[setup?"recurringStripeSetupPriceId":"recurringStripeMonthlyPriceId"]=id;
   }
   const term=Number(form.get("term"));
   if(term!==Number(p.minimum_term_months??0))changes.minimumTermMonths=term;
   if(!Object.keys(changes).length)throw Error("Change an amount, Stripe price or term before saving.");
   await api("/api/owner-operations/records","POST",{workspace:"studio",recordType:"price_draft",recordKey:p.id,
     title:p.name+" · "+p.currency,status:"draft",data:{marketPriceId:p.id,baseUpdatedAt:p.updated_at,changes},expectedRevision:drafts[p.id]?.revision||0});
   onMessage("Draft saved. Review the changes before approval.");await load();
 });
 const approve=(p:PriceRow,draft:RecordRow)=>perform(async()=>{
   if(!window.confirm("Approve the displayed "+p.name+" changes for "+p.currency+" and queue Stripe validation?"))return;
   const approved=draft.status==="approved"?draft:(await api<{record:RecordRow}>("/api/owner-operations/records","POST",{workspace:"studio",recordType:"price_draft",recordKey:p.id,title:draft.title,status:"approved",data:draft.data,expectedRevision:draft.revision})).record;
   try{
     const {job}=await api<{job:Job}>("/api/owner-operations/jobs","POST",{workspace:"studio",jobType:"apply_studio_price",payload:{priceDraftRecordId:approved.id,priceRevision:approved.revision},...(runAt?{runAt:new Date(runAt).toISOString()}:{})});
     onMessage("Queued "+job.id.slice(0,8)+". Check Jobs for the Stripe validation result before quoting.");
   } finally {await load();}
 });
 return <>
 <ServiceRateEditor api={api}/>
 <Card><CardHeader><CardTitle>Managed website checkout</CardTitle>
 <p className="text-sm">Live USD pricing applies to new sales. Prices in draft markets stay inactive. Existing subscriptions are unchanged. Supply a matching monthly Stripe price and a one-time setup price for any fees you change.</p>
 </CardHeader><CardContent className="space-y-4">
 <div className="flex flex-wrap gap-3 items-end">
 <label>Market<select className={input} value={market} onChange={e=>setMarket(e.target.value)}><option value="INTL">USD</option><option value="MY">MYR</option><option value="SG">SGD</option><option value="GB">GBP</option></select></label>
 <label>Optional change time (local)<Input type="datetime-local" value={runAt} onChange={e=>setRunAt(e.target.value)}/></label>
 <Button variant="outline" disabled={busy} onClick={()=>void perform(load)}>Refresh checkout</Button></div>
 {error&&<p role="alert" className="text-red-700">{error}</p>}
 {prices.filter(p=>p.market===market).map(p=>{
   const record=drafts[p.id];
   const draft=record&&["approved","draft"].includes(record.status)?record:null;
   const changes=(draft?.data.changes||{}) as Record<string,string|number>;
   const stale=draft&&draft.data.baseUpdatedAt!==p.updated_at;
   return <details className="rounded-xl border p-4" key={p.id}>
     <summary className="cursor-pointer font-semibold">{p.name} · {p.currency} {p.recurring_setup_fee??"—"} setup + {p.recurring_monthly_price??"—"}/month · {p.recurring_config_status} {draft&&"· "+draft.status}</summary>
     <form key={p.id+record?.revision+p.updated_at} className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void save(p,new FormData(e.currentTarget));}}>
       <label>Monthly price<Input name="Monthly" type="number" min="0" step="0.01" defaultValue={changes.recurringMonthlyPrice??p.recurring_monthly_price??0} required/></label>
       <label>Monthly Stripe Price ID<Input name="MonthlyId" defaultValue={changes.recurringStripeMonthlyPriceId??p.recurring_stripe_monthly_price_id??""}/></label>
       <label>Setup fee<Input name="Setup" type="number" min="0" step="0.01" defaultValue={changes.recurringSetupFee??p.recurring_setup_fee??0} required/></label>
       <label>Setup Stripe Price ID<Input name="SetupId" defaultValue={changes.recurringStripeSetupPriceId??p.recurring_stripe_setup_price_id??""}/></label>
       <label>Minimum term (months)<Input name="term" type="number" min="0" max="120" step="1" required defaultValue={changes.minimumTermMonths??p.minimum_term_months??0}/></label>
       <Button type="submit" disabled={busy} className="self-end">Save checkout draft</Button>
     </form>
     {draft&&<div className="mt-4 rounded-lg bg-slate-50 p-4 text-slate-900">
       <strong>Saved changes for approval</strong>
       {Object.entries(changes).map(([key,value])=><p className="break-all text-sm" key={key}>{key.replace(/([A-Z])/g," $1")} · {String(value)}</p>)}
       {stale?<p>Refresh and save a new draft against the current rates.</p>:<Button className="mt-3" disabled={busy} onClick={()=>void approve(p,draft)}>Approve saved changes and queue</Button>}
     </div>}
   </details>;
 })}
 </CardContent></Card></>;
}

export function OwnerOperations({local=false,initialView="records",initialWorkspace="studio"}:{local?:boolean;initialView?:"records"|"schedules"|"jobs"|"studio-cms"|"studio-pricing";initialWorkspace?:Workspace}){
 const [workspace,setWorkspace]=React.useState<Workspace>(initialWorkspace);const [view,setView]=React.useState(initialView);
 const [records,setRecords]=React.useState<RecordRow[]>([]);const [schedules,setSchedules]=React.useState<Schedule[]>([]);const [jobs,setJobs]=React.useState<Job[]>([]);const [agents,setAgents]=React.useState<Agent[]>([]);
 const [busy,setBusy]=React.useState(false);const [error,setError]=React.useState("");const [notice,setNotice]=React.useState("");const [search,setSearch]=React.useState("");
 const [editing,setEditing]=React.useState<RecordRow|null>(null);const [type,setType]=React.useState(workspace==="studio"?"cms_document":"editorial");const [key,setKey]=React.useState("");const [title,setTitle]=React.useState("");const [status,setStatus]=React.useState("draft");const [json,setJson]=React.useState("{}");
 const [scheduleName,setScheduleName]=React.useState("");const [task,setTask]=React.useState("workspace_snapshot");const [interval,setInterval]=React.useState("1440");const [mode,setMode]=React.useState("local_preferred");
 const refresh=React.useCallback(async()=>{setBusy(true);setError("");try{
  const [r,s,j,a]=await Promise.all([api<{records:RecordRow[]}>(`/api/owner-operations/records?workspace=${workspace}`),api<{schedules:Schedule[]}>(`/api/owner-operations/schedules?workspace=${workspace}`),api<{jobs:Job[]}>(`/api/owner-operations/jobs?workspace=${workspace}`),api<{agents:Agent[]}>("/api/owner-operations/agents")]);
  setRecords(r.records||[]);setSchedules(s.schedules||[]);setJobs(j.jobs||[]);setAgents(a.agents||[]);
 }catch(e){setError(e instanceof Error?e.message:"Shared owner data unavailable. The shared workspace migration must be applied.");}finally{setBusy(false);}},[workspace]);
 React.useEffect(()=>{void refresh();},[refresh]);
 const filtered=records.filter(r=>[r.title,r.record_key,r.record_type,r.status].some(x=>String(x||"").toLowerCase().includes(search.toLowerCase())));
 const newRecord=()=>{setEditing(null);setType(workspace==="studio"?"cms_document":"editorial");setKey("");setTitle("");setStatus("draft");setJson("{}");};
 const editRecord=(r:RecordRow)=>{setEditing(r);setType(r.record_type);setKey(r.record_key);setTitle(r.title);setStatus(r.status);setJson(JSON.stringify(r.data,null,2));};
 const saveRecord=async()=>{setBusy(true);setError("");setNotice("");try{const data=parse(json);const out=await api<{record:RecordRow}>("/api/owner-operations/records","POST",{workspace,recordType:type,recordKey:key,title,status,data,expectedRevision:editing?.revision||0});setNotice("Saved to shared Supabase. The same record is available in local and hosted admin (revision "+out.record.revision+").");await refresh();}catch(e){setError(e instanceof Error?e.message:"Record save failed.");}finally{setBusy(false);}};
 const archive=async(r:RecordRow)=>{if(!window.confirm("Archive "+r.title+"? This does not delete public content."))return;try{await api("/api/owner-operations/records/"+r.id+"/archive","POST",{expectedRevision:r.revision});await refresh();}catch(e){setError(e instanceof Error?e.message:"Archive failed.");}};
 const createSchedule=async()=>{setBusy(true);setError("");try{await api("/api/owner-operations/schedules","POST",{workspace,name:scheduleName,taskType:task,payload:{},intervalMinutes:Number(interval),timezone:"Asia/Kuala_Lumpur",executionMode:mode});setScheduleName("");setNotice("Schedule saved centrally. Local preferred jobs fall back to hosted when the Mac heartbeat expires.");await refresh();}catch(e){setError(e instanceof Error?e.message:"Schedule could not be saved.");}finally{setBusy(false);}};
 const scheduleAction=async(s:Schedule,action:"run"|"toggle")=>{setBusy(true);try{await api(action==="run"?"/api/owner-operations/schedules/"+s.id+"/run":"/api/owner-operations/schedules/"+s.id,action==="run"?"POST":"PATCH",action==="run"?{}:{enabled:!s.enabled});await refresh();}catch(e){setError(e instanceof Error?e.message:"Schedule action failed.");}finally{setBusy(false);}};
 return <main className="mx-auto max-w-[1500px] space-y-4 pb-12">
  <header className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Bennie Business OS · shared owner controls</p><h1 className="text-2xl font-black">Owner Operations</h1><p className="text-sm text-muted-foreground">Manage Studio and Resources from local or hosted admin. Shared records and schedules sync through Supabase.</p></div><div className="flex flex-wrap gap-2"><Badge variant="outline">{local?"Local Mac agent":"Hosted control"}</Badge>{agents.map(agent=><Badge key={agent.agent_id} variant={agent.online?"default":"outline"}>{agent.host_label}: {agent.online?"online":"offline"}</Badge>)}</div></div><div className="mt-4 flex flex-wrap items-center gap-2"><select className={input+" max-w-56"} value={workspace} onChange={e=>{setWorkspace(e.target.value as Workspace);setView("records");setEditing(null);}}><option value="studio">Bennie Studio</option><option value="resources">Bennie Resources</option></select>{(["records","schedules","jobs",...(workspace==="studio"?["studio-cms","studio-pricing"]:[])] as string[]).map(v=><Button key={v} size="sm" variant={view===v?"default":"outline"} onClick={()=>setView(v as typeof view)}>{({records:"Shared records",schedules:"Schedules",jobs:"Job history","studio-cms":"Studio CMS","studio-pricing":"Studio prices"} as Record<string,string>)[v]}</Button>)}<Button size="sm" variant="ghost" onClick={()=>void refresh()}>Refresh</Button></div></header>
  {error&&<p role="alert" className="rounded-lg border border-red-300 p-3 text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">{notice}</p>}
  {view==="records"&&<div className="grid gap-4 xl:grid-cols-[1fr_420px]"><Card><CardHeader><div className="flex justify-between gap-2"><CardTitle>{workspace==="studio"?"Studio records":"Resources records"}</CardTitle><Button size="sm" onClick={newRecord}>New record</Button></div><Input placeholder="Search records" value={search} onChange={e=>setSearch(e.target.value)}/></CardHeader><CardContent className="space-y-2">{filtered.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><p className="font-semibold">{r.title}</p><p className="text-xs text-muted-foreground">{r.record_type} · {r.record_key} · rev {r.revision} · {r.status}</p><p className="text-[11px] text-muted-foreground">{date(r.updated_at)}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>editRecord(r)}>Edit</Button><Button size="sm" variant="ghost" onClick={()=>void archive(r)}>Archive</Button></div></div>)}{!filtered.length&&<p className="text-sm text-muted-foreground">No shared records yet.</p>}</CardContent></Card><Card><CardHeader><CardTitle>{editing?"Edit shared record":"Create shared record"}</CardTitle><p className="text-xs text-muted-foreground">JSON is validated and revision-guarded. Saving a record does not publish it publicly.</p></CardHeader><CardContent className="space-y-3"><label className="block text-xs">Type<select className={input+" mt-1"} value={type} onChange={e=>setType(e.target.value)}>{["cms_document","catalogue_item","price_draft","affiliate_partner","campaign","editorial","operation_note"].map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs">Record key<Input className="mt-1" value={key} onChange={e=>setKey(e.target.value)} disabled={!!editing}/></label><label className="block text-xs">Title<Input className="mt-1" value={title} onChange={e=>setTitle(e.target.value)}/></label><label className="block text-xs">Status<select className={input+" mt-1"} value={status} onChange={e=>setStatus(e.target.value)}>{["draft","review","approved","published","active","paused","archived"].map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs">Data (JSON)<Textarea className="mt-1 min-h-[260px] font-mono text-xs" value={json} onChange={e=>setJson(e.target.value)}/></label><div className="flex gap-2"><Button disabled={busy||!key.trim()||!title.trim()} onClick={()=>void saveRecord()}>{busy?"Saving…":"Save shared record"}</Button><Button variant="outline" onClick={newRecord}>Clear</Button></div></CardContent></Card></div>}
  {view==="schedules"&&<div className="grid gap-4 xl:grid-cols-[1fr_400px]"><Card><CardHeader><CardTitle>Shared schedules</CardTitle><p className="text-sm text-muted-foreground">Cloud fallback runs every 15 minutes. The Mac agent polls while online and preferred jobs fall back to hosted after three minutes without a heartbeat.</p></CardHeader><CardContent className="space-y-2">{schedules.map(s=><div key={s.id} className="rounded-lg border p-3"><div className="flex justify-between gap-2"><div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{s.task_type} · every {s.interval_minutes}m · {s.execution_mode}</p><p className="text-xs text-muted-foreground">Next: {date(s.next_run_at)}</p>{s.last_error&&<p className="text-xs text-red-600">{s.last_error}</p>}</div><Badge>{s.enabled?"Enabled":"Paused"}</Badge></div><div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={()=>void scheduleAction(s,"toggle")}>{s.enabled?"Pause":"Enable"}</Button><Button size="sm" variant="outline" onClick={()=>void scheduleAction(s,"run")}>Run now</Button></div></div>)}{!schedules.length&&<p className="text-sm text-muted-foreground">No schedules created.</p>}</CardContent></Card><Card><CardHeader><CardTitle>Create recurring schedule</CardTitle><p className="text-xs text-muted-foreground">Safe repeatable checks only. Live publishing and price changes are one-time approved jobs.</p></CardHeader><CardContent className="space-y-3"><label className="block text-xs">Name<Input className="mt-1" value={scheduleName} onChange={e=>setScheduleName(e.target.value)} placeholder="Daily Resources catalogue audit"/></label><label className="block text-xs">Task<select className={input+" mt-1"} value={task} onChange={e=>setTask(e.target.value)}>{["workspace_snapshot","catalogue_integrity_check","content_integrity_check"].map(v=><option key={v}>{v}</option>)}</select></label><label className="block text-xs">Interval minutes (15 min minimum)<Input className="mt-1" type="number" min="15" max="43200" value={interval} onChange={e=>setInterval(e.target.value)}/></label><label className="block text-xs">Execution preference<select className={input+" mt-1"} value={mode} onChange={e=>setMode(e.target.value)}><option value="local_preferred">Local preferred, cloud fallback</option><option value="cloud_only">Cloud only</option></select></label><Button disabled={busy||scheduleName.trim().length<2} onClick={()=>void createSchedule()}>Create schedule</Button></CardContent></Card></div>}
  {view==="jobs"&&<Card><CardHeader><CardTitle>Execution history</CardTitle><p className="text-xs text-muted-foreground">Shared history is available from both apps. Customer-facing endpoints and payment fulfilment remain hosted.</p></CardHeader><CardContent className="space-y-2">{jobs.map(j=><div key={j.id} className="rounded-lg border p-3"><div className="flex justify-between gap-2"><div><p className="font-semibold">{j.job_type}</p><p className="text-xs text-muted-foreground">{date(j.created_at)} · {j.execution_plane||j.execution_mode} · {j.attempts}/{j.max_attempts} attempts</p></div><Badge variant={j.status==="failed"?"destructive":"outline"}>{j.status}</Badge></div>{j.last_error&&<p className="text-xs text-red-600">{j.last_error}</p>}{j.result&&<pre className="mt-2 max-h-44 overflow-auto bg-muted p-2 text-xs">{JSON.stringify(j.result,null,2)}</pre>}</div>)}{!jobs.length&&<p className="text-sm text-muted-foreground">No jobs recorded.</p>}</CardContent></Card>}
  {view==="studio-cms"&&workspace==="studio"&&<><StudioCmsRelease/><PlatformSiteCms/><Card><CardHeader><CardTitle>Studio customer website CMS</CardTitle><p className="text-sm text-muted-foreground">Manage portfolio and customer showcase content through the shared hosted CMS service from either environment.</p></CardHeader><CardContent><PortfolioCms/></CardContent></Card></>}
  {view==="studio-pricing"&&workspace==="studio"&&<StudioPriceDrafts onMessage={setNotice}/>}
  {workspace==="resources"&&<Card><CardContent className="p-4 text-sm text-muted-foreground">Resources content, product catalogue metadata, affiliate records and scheduled checks are shared between local and hosted Owner Operations. Public Resources publishing, live product pricing, checkout and protected file delivery still use the Resources service; the authenticated Resources write connector is not yet available in this repository.</CardContent></Card>}
 </main>;
}
