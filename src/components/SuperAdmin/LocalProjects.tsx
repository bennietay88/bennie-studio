import {defaults,rateKey,validRates,type Rates} from "../../lib/serviceRates";
import React,{useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {selectDiscoveryWindow,csvProjects,exportProjects,mergeProjects,parseAlertEmail,project,projectCountries,rank,restoreLegacyScheduleHours,stages,today,type Project} from "../../lib/localProjectDiscovery";

const input="w-full rounded-lg border bg-white p-2 text-slate-950";
const btn="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-900";
const links=["https://jobs.wordpress.net/","https://www.peopleperhour.com/freelance-wordpress-jobs","https://contra.com/","https://www.linkedin.com/search/results/content/?keywords=looking%20for%20a%20web%20designer","https://www.reddit.com/r/forhire/new/","https://www.facebook.com/groups/","https://www.google.com/search?q=website+redesign+request+for+proposals&tbs=qdr:w","https://www.gov.uk/contracts-finder","https://www.find-tender.service.gov.uk/Search","https://www.gebiz.gov.sg/","https://www.eperolehan.gov.my/","https://www.tenders.gov.au/","https://sam.gov/content/opportunities","https://canadabuys.canada.ca/en/tender-opportunities","https://www.google.com/search?q=agency+recruitment+WordPress+website+developer+contract+opportunities"];
function importFeed(raw:string){
 if(!raw.trim().startsWith("<"))return csvProjects(raw);
 if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error("Unsupported XML.");
 const doc=new DOMParser().parseFromString(raw,"application/xml");
 if(doc.querySelector("parsererror"))throw Error("Invalid XML.");
 return Array.from(doc.querySelectorAll("item,entry")).slice(0,100).map(e=>{
  const value=(s:string)=>e.querySelector(s)?.textContent||"";
  return {title:value("title"),url:e.querySelector("link")?.getAttribute("href")||value("link"),posted:value("pubDate,published,updated"),brief:value("description,summary,content").replace(/<[^>]*>/g," ")};
 });
}
export default function LocalProjects({owner,request}:{owner:string;request:(url:string,body?:unknown)=>Promise<any>}){
 const legacyKey="bennie.projects.v1."+owner;
 const legacyMigrationPending=useRef(false);
 const [book,setBook]=useState<Rates>();
 useEffect(()=>{
  let active=true;
  const sync=async()=>{
   try{
    const data=await request("/api/owner-operations/records?workspace=studio&recordType=catalogue_item&recordKey="+rateKey);
    const published=data.records.find((row:{record_key:string})=>row.record_key===rateKey)?.data?.live??defaults;
    if(active)setBook(validRates(published)?published:undefined);
   }catch{if(active)setBook(undefined)}
  };
  void sync();
  window.addEventListener("focus",sync);
  window.addEventListener("studio-rates-published",sync);
  return ()=>{active=false;window.removeEventListener("focus",sync);window.removeEventListener("studio-rates-published",sync)};
 },[request]);
 const [rows,set]=useState<Project[]>([]);
 const [loaded,setLoaded]=useState(false),[saveStatus,setSaveStatus]=useState("Loading local records…"),[loadError,setLoadError]=useState("");
 const [targets,setTargets]=useState<string[]>([...projectCountries]);
 const [alertText,setAlertText]=useState("");
 const [status,note]=useState(""),[view,select]=useState("All"),[query,search]=useState(""),[order,sort]=useState("Score");
 const [interval,period]=useState(0);
 const [busy,wait]=useState(false),[error,warn]=useState("");
 useEffect(()=>{
  let active=true;
  request("/api/local-workspace/projects").then(data=>{
   if(!active)return;
   const existing=mergeProjects([],Array.isArray(data.projects)?data.projects:[]);
   let legacyRows:Partial<Project>[]=[];
   let legacyHours:unknown=undefined;
   let canRemoveLegacy=false;
   let legacyNotice="";
   try{
    const raw=window.localStorage.getItem(legacyKey);
    const rawHours=window.localStorage.getItem(legacyKey+".hours");
    if(raw!==null||rawHours!==null){
     let valid=true;
     if(raw!==null){
      const parsed:unknown=JSON.parse(raw);
      if(!Array.isArray(parsed)||parsed.length>500||parsed.some((row:unknown)=>!row||typeof row!=="object"||Array.isArray(row)||!project(row as Partial<Project>)))valid=false;
      else legacyRows=parsed as Partial<Project>[];
     }
     if(rawHours!==null){
      const parsedHours=Number(rawHours);
      if(![0,1,3,6,12].includes(parsedHours))valid=false;
      else legacyHours=parsedHours;
     }
     canRemoveLegacy=valid&&existing.length+legacyRows.length<=500;
     if(!canRemoveLegacy)legacyNotice="Older browser data was retained as a backup because it could not be migrated completely.";
    }
   }catch{
    legacyNotice="Older browser data could not be read; the original browser backup was retained.";
   }
   set(mergeProjects(existing,legacyRows));
   period(restoreLegacyScheduleHours(data.scheduleHours,legacyHours));
   setTargets(Array.isArray(data.targetCountries)?data.targetCountries:[...projectCountries]);
   setSaveStatus("Local records loaded.");
   setLoadError("");
   legacyMigrationPending.current=canRemoveLegacy;
   const discoveryStatus=data.unavailableSources?.length
    ?"Unavailable sources: "+data.unavailableSources.join(", ")
    :data.lastDiscoveryAt
     ?"Scheduled discovery last ran "+new Date(data.lastDiscoveryAt).toLocaleString()+" · "+data.lastDiscoveryCount+" listings"
     :"No scheduled discovery run recorded yet.";
   note(legacyNotice||discoveryStatus);
   setLoaded(true);
  }).catch(error=>{
   if(!active)return;
   setLoadError(error instanceof Error?error.message:"Local records unavailable.");
   setSaveStatus("No changes will be saved until local records load.");
  });
  return ()=>{active=false};
 },[legacyKey,request]);
 useEffect(()=>{
  if(!loaded)return;
  const timer=setTimeout(()=>{
   setSaveStatus("Saving to this Mac…");
   request("/api/local-workspace/projects",{projects:rows,scheduleHours:interval,targetCountries:targets}).then(()=>{
    setSaveStatus("Saved on this Mac · "+new Date().toLocaleTimeString());
    warn("");
    if(legacyMigrationPending.current){
     try{
      window.localStorage.removeItem(legacyKey);
      window.localStorage.removeItem(legacyKey+".hours");
      legacyMigrationPending.current=false;
      note("Previous browser-saved projects and refresh interval were migrated to this Mac.");
     }catch{
      note("Local records saved; the original browser backup was retained because browser storage could not be cleared.");
     }
    }
   }).catch(error=>{
    setSaveStatus("Local save failed. Export a backup before closing.");
    warn(error instanceof Error?error.message:"Local save failed.");
   });
  },350);
  return ()=>clearTimeout(timer);
 },[rows,interval,targets,loaded,request,legacyKey]);
 useEffect(()=>{
  const timer=setInterval(()=>{
   request("/api/local-workspace/projects").then(data=>{
    const incoming=Array.isArray(data.projects)?data.projects:[];
    const latest=new Map<string,Project>(incoming.map((project:Project)=>[project.url,project] as const));
    set(current=>mergeProjects(current.map(project=>{
     const saved=latest.get(project.url);
     if(!saved)return project;
     return {...project,sourceId:saved.sourceId||project.sourceId,listingStatus:saved.listingStatus&&saved.listingStatus!=="Unverified"?saved.listingStatus:project.listingStatus,deadline:saved.deadline||project.deadline,compensation:saved.compensation||project.compensation,compensationPeriod:saved.compensationPeriod||project.compensationPeriod};
    }),incoming));
    if(data.lastDiscoveryAt)note("Local worker last refreshed "+new Date(data.lastDiscoveryAt).toLocaleString()+" · "+data.lastDiscoveryCount+" listings");
   }).catch(()=>{});
  },60_000);
  return ()=>clearInterval(timer);
 },[owner,request]);
 function add(items:Partial<Project>[]){
  set(prev=>mergeProjects(prev,items));select("All");search("");
 }
 async function scan(){
  if(busy)return;wait(true);
  try{
   const result=await request("/api/local-workspace/project-discover",{});
   const {items:candidates,window:period}=result.window?{items:result.items||[],window:result.window}:selectDiscoveryWindow<Partial<Project>>(result.items||[]);
   add(candidates);
   note(new Date().toLocaleString()+" · "+candidates.length+" listings ("+period+") before deduplication. "+(result.unavailable.length?"Unavailable: "+result.unavailable.join(", "):""));
  }catch{note("Could not refresh. Check your local session and network. Saved projects are unchanged.")}
  finally{wait(false)}
 }
 function update(url:string,patch:Partial<Project>){set(list=>list.map(p=>p.url===url?{...p,...patch}:p))}
 const all=rows.map(p=>({p,r:rank(p,Date.now(),book,targets)}));
 const filtered=all.filter(({p,r})=>{
  if(!(p.title+" "+p.buyer+" "+p.url+" "+p.brief+" "+r.offer).toLowerCase().includes(query.toLowerCase()))return false;
  if(view==="All")return p.stage!=="Archived";
  if(view==="Today")return r.due&&!r.skip&&p.stage==="New";
  if(view==="Priority")return r.priority&&p.stage==="New";
  if(view==="Due")return !!p.follow&&p.follow<=today()&&["Applied","Follow-up"].includes(p.stage);
  if(view==="Proposals")return !!p.draft;
  if(view==="Won and Lost")return ["Won","Lost"].includes(p.stage);
  return view===p.stage;
 }).sort((a,b)=>order==="Score"?b.r.score-a.r.score:(Date.parse(b.p.posted)||0)-(Date.parse(a.p.posted)||0));
 const [limit,expand]=useState(25);
 const followUpCount=rows.filter(p=>!!p.follow&&p.follow<=today()&&["Applied","Follow-up"].includes(p.stage)).length;
 return <section className="mx-auto max-w-[1480px] space-y-6 p-4 text-sm text-slate-900">
 <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[.16em] text-indigo-600">Local opportunity pipeline</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Project Discovery</h1><p className="mt-2 text-sm leading-6 text-slate-600">Find, qualify and manage website projects from public sources. All discovery processing and saved records stay on this Mac.</p><div className="mt-3 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-slate-100 px-3 py-1">{rows.length}/500 saved</span><span className="rounded-full bg-slate-100 px-3 py-1">No Supabase discovery records</span><span className="rounded-full bg-slate-100 px-3 py-1">No Vercel processing</span></div></div>
  <div className="flex flex-wrap gap-2"><button disabled={busy||!loaded} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50" onClick={scan}>{busy?"Discovering…":"Discover projects"}</button><button className={btn} disabled={!loaded} onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([exportProjects(rows)],{type:"text/csv"}));a.download="projects-"+today()+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}}>Export CSV</button><Link className={btn} to="/admin/studio/crm">Studio CRM</Link></div>
 </header>
 <section className="grid gap-3 sm:grid-cols-3">
  <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Saved opportunities</p><p className="mt-1 text-2xl font-bold">{rows.length}</p><p className="mt-1 text-xs text-slate-500">Stored locally on this Mac</p></div>
  <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Priority new projects</p><p className="mt-1 text-2xl font-bold">{all.filter(({p,r})=>r.priority&&p.stage==="New").length}</p><p className="mt-1 text-xs text-slate-500">Confirmed fit, free access and score threshold</p></div>
  <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Follow-ups due</p><p className="mt-1 text-2xl font-bold">{followUpCount}</p><p className="mt-1 text-xs text-slate-500">Applied or follow-up opportunities</p></div>
 </section>
 <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><div><p className="font-semibold">Local discovery schedule</p><p className="mt-1 text-xs text-slate-500">Scheduled refresh runs only while the local worker is running.</p></div><label className="text-xs font-medium">Refresh interval <select value={interval} disabled={!loaded} onChange={e=>period(+e.target.value)} className={btn}>{[0,1,3,6,12].map(n=><option key={n} value={n}>{n?n+" hours":"Off"}</option>)}</select></label><span role="status" className="text-xs text-slate-600">{saveStatus}</span></div>
 {loadError&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">Local records could not load: {loadError}. This module is read-only until the local worker is available.</p>}
 <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
  <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold">Discovery sources</h2><p className="mt-1 text-xs leading-5 text-slate-500">Automatic public feeds are limited to WordPress Jobs RSS and Jobicy. Other sources require manual import; no scraping or restricted account access.</p><div className="mt-3 flex flex-wrap gap-2 text-sm"><a className={btn} href="https://jobs.wordpress.net/" target="_blank" rel="noreferrer">WordPress Jobs</a><a className={btn} href="https://jobicy.com/" target="_blank" rel="noreferrer">Jobicy</a></div><details className="mt-4 border-t pt-3"><summary className="cursor-pointer font-medium">Manual sources (PeoplePerHour, Contra, LinkedIn, Facebook, Reddit, RFPs and agencies)</summary><div className="mt-3 flex flex-wrap gap-2">{links.slice(1).map(url=><a className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700 underline" key={url} href={url} target="_blank" rel="noreferrer">{new URL(url).hostname}</a>)}</div></details>
   <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">Latest 24 hours are checked first, with a seven-day fallback when empty. Jobicy's public feed may be delayed. Profitability is only an indicative USD budget-to-guide-price fit, not net margin; other currencies and costs need manual review.</p>
  </section>
  <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold">Target markets</h2><p className="mt-1 text-xs text-slate-500">Unknown-country listings remain visible for manual review. Selected countries affect prioritisation, not data deletion.</p><div className="mt-3 flex flex-wrap gap-3">{projectCountries.map(country=><label key={country} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={targets.includes(country)} onChange={e=>setTargets(old=>e.target.checked?[...old,country]:old.filter(v=>v!==country))}/>{country}</label>)}</div><p className="mt-4 text-xs text-slate-500">{book?"Published service rates loaded.":"Using release estimates; confirm live rates before quoting."}</p></section>
 </div>
 {followUpCount>0&&<p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{followUpCount} application follow-up(s) are due or overdue. Open Follow-ups below.</p>}
 <p role="status" className="text-sm text-slate-600">{status}</p>{error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 <details className="rounded-xl border p-4"><summary>Add listing, pasted alert, RSS or CSV</summary>
 <form className="my-4 grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const data=Object.fromEntries(f) as Record<string,string>;if(!/^https?:\/\//i.test(data.url)){note("Use an HTTP or HTTPS project link.");return}add([data]);note("Checked for duplicate URLs. Existing entries are preserved.");e.currentTarget.reset()}}>
 {["url","source","title","buyer","posted","deadline","budget","budgetCurrency","competition","location"].map(k=><label key={k}>{k}<input className={input} name={k} type={k==="url"?"url":k==="posted"?"datetime-local":k==="deadline"?"date":"text"} required={k==="url"} maxLength={500}/></label>)}
 <label>Country<select className={input} name="country"><option value="">Detect from location or brief</option>{projectCountries.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
 <label>Original brief or alert text<textarea name="brief" maxLength={2500} className={input}/></label><button className={btn} disabled={!loaded}>Add project</button></form>
 <label>Import CSV with url column or downloaded public RSS / Atom XML <input type="file" accept=".csv,.xml,.rss,.atom" disabled={!loaded} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>4000000)throw Error("Maximum 4 MB.");const items=importFeed(await file.text());add(items);note(items.length+" records read. Duplicates and invalid links skipped. Limit 500.")}catch(ex){note(String(ex))}}}/></label>
 <label className="mt-3 block">Paste a job-alert email, search-result text or RSS / Atom XML<textarea className={input} rows={5} maxLength={20000} value={alertText} onChange={e=>setAlertText(e.target.value)} placeholder="Paste the alert, including its original listing URL…"/></label>
 <button type="button" className={btn} disabled={!loaded||!alertText.trim()} onClick={()=>{if(alertText.trim().startsWith("<")){try{const items=importFeed(alertText);add(items);note(items.length+" RSS / Atom records imported. Verify each source listing.");setAlertText("");}catch(error){note(error instanceof Error?error.message:"RSS / Atom import failed.");}return;}const parsed=parseAlertEmail(alertText);if(!parsed.url){note("No original HTTP(S) listing URL found. Add the URL manually and verify the source.");return}add([parsed]);note("Pasted alert imported. Verify date, buyer, currency and eligibility.");setAlertText("")}}>Import pasted alert / feed</button></details>
 <details><summary>Revenue analytics by source</summary>
 {[...new Set(rows.map(p=>p.source||new URL(p.url).hostname))].map(source=>{
  const list=rows.filter(p=>(p.source||new URL(p.url).hostname)===source);
  const applied=list.filter(p=>["Applied","Follow-up","Won","Lost"].includes(p.stage));
  const won=list.filter(p=>p.stage==="Won"),lost=list.filter(p=>p.stage==="Lost");
  const follow=list.filter(p=>p.stage==="Follow-up");
  return <p key={source}>{source} · {applied.length} applications · {won.length} won · {lost.length} lost · {follow.length} follow-ups · {applied.length?Math.round(100*won.length/applied.length)+"% conversion":"—"} · USD {won.reduce((n,p)=>n+Number(p.received||0),0).toFixed(2)} collected</p>;
 })}</details>
 <div className="flex flex-wrap gap-2">{[["All","All active"],["Today","Today’s Projects"],["Priority","Priority Opportunities"],["Proposals","Proposal Centre"],["Applied","Applied"],["Due","Follow-ups"],["Won and Lost","Won and Lost"],["Archived","Archived"]].map(([v,label])=><button key={v} className={btn+" aria-pressed:!bg-blue-100"} aria-pressed={view===v} onClick={()=>select(v)}>{label}</button>)}</div>
 <div className="flex gap-3"><input className={input} placeholder="Search title, buyer, service or source" value={query} onChange={e=>search(e.target.value)}/><select aria-label="Sort results" className={btn} value={order} onChange={e=>sort(e.target.value)}><option>Score</option><option>Newest</option></select></div>
 <p>{filtered.length} matches · Priority requires a confirmed fit, free access and at least 70 points. Scores are estimates.</p>
 {filtered.slice(0,limit).map(({p,r})=><details key={p.url} className="rounded-xl border p-4">
 <summary className="cursor-pointer break-words font-semibold">{r.expired?"Expired":r.skip?"Ineligible":r.stale?"Stale · verify active":r.score+"/100"} · {p.title} · {r.offer} · {p.stage} · {p.budget||"Budget unknown"}</summary>
 <div className="mt-4 grid gap-3"><a href={p.url} target="_blank" rel="noreferrer" className="underline">Open original at {new URL(p.url).hostname}</a>
 <p>{p.buyer||"Buyer not identified"} · {p.posted||"Date unknown"} · {p.country||"Country unknown"} · {p.source||new URL(p.url).hostname} · {r.recent?"Recent":"Verify listing"}</p>
 <p className="break-words whitespace-pre-line">{p.brief}</p>
 <p>Listing status: {p.listingStatus}{p.statusOverride==="true"?" (manually verified)":""} · Project budget: {p.budget||"Not disclosed"} {p.budgetCurrency} · Source-reported compensation: {p.compensation||"Not supplied"} {p.compensationPeriod}</p>
 <p>{r.eligibility}</p><p>{Object.entries(r.points).map(([k,v])=>k+" "+v).join(" · ")}</p>
 <p>Recommended scope and price · {r.scope} · {r.price} · Estimated delivery effort (hours) {r.hours} · Portfolio match: {r.demo||"No confirmed match; review portfolio manually"}</p>
 <Link to={r.portfolioUrl} className="underline">{r.demo?"Open matched renovation showcase":"Review portfolio for a possible match"}</Link>
 <div className="grid gap-3 sm:grid-cols-3">{([["stage",stages],["listingStatus",["Unverified","Active","Closed","Unknown"]],["fit",["Check","Confirmed","Mismatch"]],["access",["Unknown","Free","Paid"]],["eligibility",["Review","Eligible","Ineligible"]]] as const).map(([k,list])=><label key={k}>{k}<select className={input} value={p[k]} onChange={e=>update(p.url,{[k]:e.target.value,...(k==="listingStatus"?{statusOverride:"true"}:{})})}>{list.map(v=><option key={v}>{v}</option>)}</select></label>)}
 {(["deadline","follow","budget","competition","received"] as const).map(k=><label key={k}>{k==="received"?"Collected USD":k==="follow"?"Follow-up date":k}<input className={input} type={k==="deadline"||k==="follow"?"date":k==="received"||k==="competition"?"number":"text"} min="0" step="any" value={p[k]} onChange={e=>update(p.url,{[k]:e.target.value})}/></label>)}</div>
 <label>Proposal draft · edit and submit manually<textarea maxLength={2500} className={input} rows={7} value={p.draft||r.draft} onChange={e=>update(p.url,{draft:e.target.value})}/></label>
 <button type="button" className={btn} onClick={()=>update(p.url,{draft:p.draft||r.draft})}>Save to proposals</button>
 </div></details>)}
 {filtered.length>limit&&<button className={btn} onClick={()=>expand(limit+25)}>Show more</button>}
 </section>
}
