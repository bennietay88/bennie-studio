import React,{useCallback,useEffect,useMemo,useState} from "react";
import {Activity,Pause,Play,RefreshCw,Search,ShieldAlert,Target,Timer,ExternalLink} from "lucide-react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Badge} from "../ui/badge";

type Provider="hn"|"hn-comments"|"uk"|"freelancer"|"github"|"jobicy";
type Watch={id:string;kind:"watch";stream:string;title:string;day:string;notes:string;source:string;query:string;provider:Provider;enabled:boolean};
type Candidate={key:string;stream?:string;source:string;title:string;buyer:string;url:string;day:string;evidence:string;deadline:string;budget:number|null;currency:string;status:string;query:string};
type Run={at:string;stream?:string;provider:string;query:string;count:number;error:string};
type RevenueStore={revision:number;rows:any[];candidates?:Candidate[];runs?:Run[]};
type Payload={store:RevenueStore;monitorEnabled?:boolean;monitorExpires?:string|number|null};
const providers:Array<{id:Provider;label:string;detail:string}>=[
 {id:"hn",label:"Hacker News posts",detail:"Public discussions and requests"},
 {id:"hn-comments",label:"Hacker News comments",detail:"Public comments and requests"},
 {id:"github",label:"GitHub issues",detail:"Public open issues"},
 {id:"jobicy",label:"Jobicy",detail:"Public contract/freelance listings"},
 {id:"uk",label:"UK Contracts Finder",detail:"Public UK tender notices"},
 {id:"freelancer",label:"Freelancer.com",detail:"Requires a separately configured owner token"}
];
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const dt=(s?:string|number|null)=>{if(s===undefined||s===null||s==="")return "Not recorded";const d=typeof s==="number"?new Date(s):new Date(s);return Number.isNaN(d.valueOf())?"Not recorded":d.toLocaleString("en-MY");};
async function call(path:string,body?:Record<string,unknown>){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again to use the local Resources research engine.");
 const response=await fetch(path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw Error(data?.error||"Local research request failed.");
 return data;
}
export function LocalResourcesAcquisition(){
 const [scoped,setScoped]=useState<Payload|null>(null),[all,setAll]=useState<Payload|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [query,setQuery]=useState("Etsy OR print on demand OR digital product"),[provider,setProvider]=useState<Provider>("hn");
 const refresh=useCallback(async()=>{
  setBusy(true);setError("");
  try{
   const [r,g]=await Promise.all([call("/api/local-workspace/revenue-os?business=resources"),call("/api/local-workspace/revenue-os")]);
   setScoped(r);setAll(g);
  }catch(e){setError(e instanceof Error?e.message:"Unable to read the local Resources research store.");}
  finally{setLoading(false);setBusy(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 const watches=useMemo(()=>((scoped?.store?.rows||[]).filter((r:any)=>r.kind==="watch"&&r.stream==="Bennie Resources") as Watch[]).sort((a,b)=>a.title.localeCompare(b.title)),[scoped]);
 const candidates=useMemo(()=>((all?.store?.candidates||[]).filter((c:any)=>(c.stream||"Bennie Studio")==="Bennie Resources") as Candidate[]).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,60),[all]);
 const runs=useMemo(()=>((all?.store?.runs||[]).filter((r:any)=>(r.stream||"Bennie Studio")==="Bennie Resources") as Run[]).slice(0,30),[all]);
 const status=all?.monitorEnabled?"Active":"Off";
 async function addWatch(){
  if(!scoped||query.trim().length<2)return;
  setBusy(true);setError("");setNotice("");
  try{
   const record={id:crypto.randomUUID(),kind:"watch",stream:"Bennie Resources",title:query.trim().slice(0,150),day:today(),notes:"Saved in Bennie Resources demand research.",source:"",query:query.trim().slice(0,120),provider,enabled:true};
   const next=await call("/api/local-workspace/revenue-os?business=resources",{kind:"upsert",revision:scoped.store.revision,record});
   setScoped(next);setNotice("Research watch saved. It will run only while the local owner monitor is active.");
  }catch(e){setError(e instanceof Error?e.message:"Could not save research watch.");}
  finally{setBusy(false);}
 }
 async function toggleWatch(w:Watch){
  if(!scoped)return;setBusy(true);setError("");setNotice("");
  try{
   const record={...w,enabled:!w.enabled};
   const next=await call("/api/local-workspace/revenue-os?business=resources",{kind:"upsert",revision:scoped.store.revision,record});
   setScoped(next);setNotice(record.enabled?"Research watch enabled.":"Research watch paused.");
  }catch(e){setError(e instanceof Error?e.message:"Could not update research watch.");}
  finally{setBusy(false);}
 }
 async function scanNow(){
  if(query.trim().length<2)return;setBusy(true);setError("");setNotice("");
  try{
   const result=await call("/api/local-workspace/revenue-os/discover",{provider,query:query.trim().slice(0,120),stream:"Bennie Resources"});
   setNotice(result.error?("Scan completed with provider error: "+result.error):"Scan complete: "+result.count+" public matches retrieved; "+result.fresh+" new.");
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Public-source scan failed.");}
  finally{setBusy(false);}
 }
 async function setMonitor(enabled:boolean){
  if(enabled&&!window.confirm("Enable the local owner-wide monitor? It can process enabled research watches for both Bennie Studio and Bennie Resources while this local app is running."))return;
  setBusy(true);setError("");setNotice("");
  try{
   const result=await call("/api/local-workspace/revenue-os/monitor",{enabled});
   setNotice(result.enabled?"Local owner monitor enabled.":"Local owner monitor stopped.");
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not change the local monitor.");}
  finally{setBusy(false);}
 }
 return <section className="space-y-5">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">Bennie Resources · Local acquisition</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Demand & opportunity research</h2><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Search permitted public sources and monitor saved queries on this Mac. These results are research signals, not qualified buyers, SEO rankings, website visits or sales.</p></div><Button variant="outline" onClick={()=>void refresh()} disabled={busy}><RefreshCw className={"mr-2 h-4 w-4 "+(busy?"animate-spin":"")}/>Refresh</Button></header>
  {error&&<p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  <div className="grid gap-3 sm:grid-cols-3">
   <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Local owner monitor</p><div className="mt-2 flex items-center gap-2"><Badge variant={all?.monitorEnabled?"default":"outline"}>{loading?"Checking…":status}</Badge><span className="text-xs text-muted-foreground">{all?.monitorExpires?"Lease until "+dt(all.monitorExpires):"Local worker lease"}</span></div><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={busy||!!all?.monitorEnabled} onClick={()=>void setMonitor(true)}><Play className="mr-1 h-3.5 w-3.5"/>Start monitor</Button><Button size="sm" variant="outline" disabled={busy||!all?.monitorEnabled} onClick={()=>void setMonitor(false)}><Pause className="mr-1 h-3.5 w-3.5"/>Stop</Button></div></div>
   <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Enabled Resources watches</p><p className="mt-2 text-2xl font-semibold tabular-nums">{loading?"—":watches.filter(w=>w.enabled).length}</p><p className="mt-1 text-xs text-muted-foreground">{watches.length} saved across this workspace</p></div>
   <div className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">Research matches retrieved</p><p className="mt-2 text-2xl font-semibold tabular-nums">{loading?"—":candidates.length}</p><p className="mt-1 text-xs text-muted-foreground">Latest 60 Resources-scoped results</p></div>
  </div>
  <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-4 text-sm text-amber-950"><div className="flex items-start gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0"/><div><strong>Local processing only.</strong> The monitor runs on the local server, not Vercel. Starting it is owner-wide: it can also process enabled Bennie Studio watches. It does not publish posts, contact prospects, import live Google Search Console data or guarantee traffic.</div></div></div>
  <div className="rounded-xl border bg-card p-4 space-y-3"><div><h3 className="font-semibold">Run a public-source scan</h3><p className="mt-1 text-xs text-muted-foreground">A manual scan runs now and stores the result in the private local Revenue OS file.</p></div><div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_230px_auto]"><Input value={query} onChange={e=>setQuery(e.target.value)} maxLength={120} placeholder="e.g. Etsy seller needs product photography"/><select aria-label="Research provider" className="h-10 rounded-md border bg-background px-3 text-sm" value={provider} onChange={e=>setProvider(e.target.value as Provider)}>{providers.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select><Button disabled={busy||query.trim().length<2} onClick={()=>void scanNow()}><Search className="mr-2 h-4 w-4"/>Search now</Button></div><p className="text-xs text-muted-foreground">{providers.find(p=>p.id===provider)?.detail}. Freelancer scans require the owner token to be configured in the local environment.</p></div>
  <div className="rounded-xl border bg-card"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h3 className="font-semibold">Saved Resources watches</h3><p className="mt-1 text-xs text-muted-foreground">Add this query as a saved watch, then start the local owner monitor.</p></div><Button size="sm" variant="outline" disabled={busy||!scoped||query.trim().length<2} onClick={()=>void addWatch()}><Target className="mr-2 h-4 w-4"/>Save as watch</Button></div><div className="divide-y">{watches.map(w=><div key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="break-words text-sm font-semibold">{w.title}</p><Badge variant={w.enabled?"default":"outline"}>{w.enabled?"Enabled":"Paused"}</Badge><Badge variant="secondary">{w.provider}</Badge></div><p className="mt-1 break-all text-xs text-muted-foreground">{w.query} · {w.day}</p></div><Button size="sm" variant="outline" disabled={busy} onClick={()=>void toggleWatch(w)}>{w.enabled?"Pause":"Enable"}</Button></div>)}{!loading&&!watches.length&&<p className="p-6 text-center text-sm text-muted-foreground">No saved Resources watches. Create one from the search field above.</p>}</div></div>
  <div className="rounded-xl border bg-card"><div className="border-b p-4"><h3 className="font-semibold">Recent public-source results</h3><p className="mt-1 text-xs text-muted-foreground">Review the original source before recording an opportunity. A search match is not a lead.</p></div><div className="divide-y">{candidates.slice(0,25).map(c=><div key={c.stream+":"+c.key} className="p-4"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{c.title}</p><Badge variant="outline">{c.source}</Badge><Badge variant="secondary">{c.day}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{c.buyer||"Buyer not identified"}{c.deadline?" · Deadline "+c.deadline:""}</p><p className="mt-2 text-sm">{c.evidence||"No description supplied by source."}</p><a className="mt-2 inline-flex items-center gap-1 break-all text-xs text-indigo-600 underline" href={c.url} target="_blank" rel="noreferrer">Review original source <ExternalLink className="h-3 w-3"/></a></div>)}{!loading&&!candidates.length&&<p className="p-6 text-center text-sm text-muted-foreground">No Resources-scoped source results yet. Run a scan or activate a saved watch.</p>}</div></div>
  <div className="rounded-xl border bg-card"><div className="border-b p-4"><h3 className="font-semibold">Scan history</h3><p className="mt-1 text-xs text-muted-foreground">Provider failures are recorded and subject to the same cooldown as successful scans.</p></div><div className="divide-y">{runs.slice(0,12).map((r,i)=><div key={r.at+"-"+i} className="flex flex-wrap items-center justify-between gap-3 p-3"><div><p className="text-sm font-medium">{r.provider} · {r.query}</p><p className="text-xs text-muted-foreground">{dt(r.at)} · {r.count} matches</p></div><Badge variant={r.error?"destructive":"outline"}>{r.error?"Failed":"Recorded"}</Badge></div>)}{!loading&&!runs.length&&<p className="p-5 text-sm text-muted-foreground">No Resources scans have been recorded.</p>}</div></div>
  <p className="text-xs text-muted-foreground"><Timer className="mr-1 inline h-3.5 w-3.5"/>The background loop checks enabled watches every minute and applies a 30-minute per-query cooldown. Each cycle is bounded; provider availability and source terms still apply.</p>
 </section>;
}
