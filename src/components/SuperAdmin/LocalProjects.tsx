import {defaults,rateKey,validRates,type Rates} from "../../lib/serviceRates";
import React,{useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {selectDiscoveryWindow,csvProjects,exportProjects,mergeProjects,rank,stages,today,type Project} from "../../lib/localProjectDiscovery";

const input="w-full rounded-lg border bg-white p-2 text-slate-950";
const btn="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-900";
const links=["https://jobs.wordpress.net/","https://www.peopleperhour.com/freelance-wordpress-jobs","https://contra.com/","https://www.linkedin.com/search/results/content/?keywords=looking%20for%20a%20web%20designer","https://www.reddit.com/r/forhire/new/","https://www.facebook.com/groups/","https://www.google.com/search?q=website+redesign+request+for+proposals&tbs=qdr:w"];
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
export default function LocalProjects({owner,request}:{owner:string;request:(url:string)=>Promise<any>}){
 const key="bennie.projects.v1."+owner;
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
 const [rows,set]=useState<Project[]>(()=>mergeProjects([],JSON.parse(localStorage.getItem(key)||"[]")));
 const [status,note]=useState(""),[view,select]=useState("All"),[query,search]=useState(""),[order,sort]=useState("Score");
 const [interval,period]=useState(()=>Number(localStorage.getItem(key+".hours"))||0);
 const [busy,wait]=useState(false),[error,warn]=useState("");
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(rows));localStorage.setItem(key+".hours",String(interval));warn("")}catch{warn("Storage full. Export before closing.")}},[rows,interval,key]);
 function add(items:Partial<Project>[]){
  set(prev=>mergeProjects(prev,items));select("All");search("");
 }
 async function scan(){
  if(busy)return;wait(true);
  try{
   const result=await request("/api/local-workspace/project-feed");
   const {items:candidates,window:period}=selectDiscoveryWindow<Partial<Project>>(result.items);
   add(candidates);
   note(new Date().toLocaleString()+" · "+candidates.length+" listings ("+period+") before deduplication. "+(result.unavailable.length?"Unavailable: "+result.unavailable.join(", "):""));
  }catch{note("Could not refresh. Check your local session and network. Saved projects are unchanged.")}
  finally{wait(false)}
 }
 useEffect(()=>{
  if(!interval||busy)return;
  const timer=setTimeout(()=>void scan(),interval*3600000);
  return ()=>clearTimeout(timer);
 },[interval,busy]);
 function update(url:string,patch:Partial<Project>){set(list=>list.map(p=>p.url===url?{...p,...patch}:p))}
 const all=rows.map(p=>({p,r:rank(p,Date.now(),book)}));
 const filtered=all.filter(({p,r})=>{
  if(!(p.title+" "+p.buyer+" "+p.url+" "+p.brief+" "+r.offer).toLowerCase().includes(query.toLowerCase()))return false;
  if(view==="All")return p.stage!=="Archived";
  if(view==="Today")return r.fresh&&!r.skip&&p.stage==="New";
  if(view==="Priority")return r.priority&&p.stage==="New";
  if(view==="Due")return !!p.follow&&p.follow<=today()&&["Applied","Follow-up"].includes(p.stage);
  if(view==="Proposals")return !!p.draft;
  return view===p.stage;
 }).sort((a,b)=>order==="Score"?b.r.score-a.r.score:(Date.parse(b.p.posted)||0)-(Date.parse(a.p.posted)||0));
 const [limit,expand]=useState(25);
 return <section className="space-y-5 p-4 text-sm">
 <h1 className="text-2xl font-semibold">Project discovery</h1>
 <p>Local browser storage · {rows.length}/500 saved · Review eligibility, deadline, budget and free application access on the original listing. No automatic applications or messages.</p>
 <div className="flex flex-wrap items-center gap-3"><button disabled={busy} className={btn} onClick={scan}>{busy?"Checking…":"Discover now"}</button>
 <label>Refresh while open <select value={interval} onChange={e=>period(+e.target.value)} className={btn}>{[0,1,3,6,12].map(n=><option key={n} value={n}>{n?n+"h":"Off"}</option>)}</select></label>
 <button className={btn} onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([exportProjects(rows)],{type:"text/csv"}));a.download="projects-"+today()+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}}>Export CSV</button>
 <Link className="underline" to="/admin/studio/crm">Studio CRM</Link></div>
 <p>WordPress Jobs and <a className="underline" href="https://jobicy.com/" target="_blank" rel="noreferrer">Jobicy</a> · Last 24 hours, falling back to seven days if empty. Results cached for 15 minutes. Import other sources manually.</p>
 <p className="text-sm">{book?"Published service rates loaded.":"Using release estimates. Confirm live rates before quoting."}</p>
 <p role="status">{status}</p>{error&&<p role="alert">{error}</p>}
 <div className="flex flex-wrap gap-4">{links.map(url=><a className="underline" key={url} href={url} target="_blank" rel="noreferrer">{new URL(url).hostname}</a>)}</div>
 <details className="rounded-xl border p-4"><summary>Add listing, pasted alert, RSS or CSV</summary>
 <form className="my-4 grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const data=Object.fromEntries(f) as Record<string,string>;if(!/^https?:\/\//i.test(data.url)){note("Use an HTTP or HTTPS project link.");return}add([data]);note("Checked for duplicate URLs. Existing entries are preserved.");e.currentTarget.reset()}}>
 {["url","title","buyer","posted","deadline","budget","competition"].map(k=><label key={k}>{k}<input className={input} name={k} type={k==="url"?"url":k==="posted"?"datetime-local":k==="deadline"?"date":"text"} required={k==="url"} maxLength={500}/></label>)}
 <label>Original brief or alert text<textarea name="brief" maxLength={2500} className={input}/></label><button className={btn}>Add project</button></form>
 <label>Import CSV with url column or RSS / Atom XML <input type="file" accept=".csv,.xml,.rss,.atom" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>4000000)throw Error("Maximum 4 MB.");const items=importFeed(await file.text());add(items);note(items.length+" records read. Duplicates and invalid links skipped. Limit 500.")}catch(ex){note(String(ex))}}}/></label></details>
 <details><summary>Revenue and conversion by source</summary>
 {[...new Set(rows.map(p=>new URL(p.url).hostname))].map(host=>{
 const list=rows.filter(p=>new URL(p.url).hostname===host),applied=list.filter(p=>["Applied","Follow-up","Won","Lost"].includes(p.stage)),won=list.filter(p=>p.stage==="Won");
 return <p key={host}>{host} · {applied.length} applications · {won.length} wins · {applied.length?Math.round(100*won.length/applied.length)+"%":"—"} · USD {won.reduce((n,p)=>n+Number(p.received||0),0).toFixed(2)} collected</p>})}</details>
 <div className="flex flex-wrap gap-2">{["All","Today","Priority","Due","Proposals",...stages].map(v=><button key={v} className={btn+" aria-pressed:!bg-blue-100"} aria-pressed={view===v} onClick={()=>select(v)}>{v}</button>)}</div>
 <div className="flex gap-3"><input className={input} placeholder="Search title, buyer, service or source" value={query} onChange={e=>search(e.target.value)}/><select aria-label="Sort results" className={btn} value={order} onChange={e=>sort(e.target.value)}><option>Score</option><option>Newest</option></select></div>
 <p>{filtered.length} matches · Priority requires a confirmed fit, free access and at least 70 points. Scores are estimates.</p>
 {filtered.slice(0,limit).map(({p,r})=><details key={p.url} className="rounded-xl border p-4">
 <summary className="cursor-pointer break-words font-semibold">{r.expired?"Expired":r.skip?"Skip":r.score+"/100"} · {p.title} · {r.offer} · {p.stage} · {p.budget||"Budget unknown"}</summary>
 <div className="mt-4 grid gap-3"><a href={p.url} target="_blank" rel="noreferrer" className="underline">Open original at {new URL(p.url).hostname}</a>
 <p>{p.buyer} · {p.posted||"Date unknown"} · {r.recent?"Recent":"Verify listing"}</p>
 <p className="break-words whitespace-pre-line">{p.brief}</p>
 <p>{r.eligibility}</p><p>{Object.entries(r.points).map(([k,v])=>k+" "+v).join(" · ")}</p>
 <p>Suggested scope · {r.scope} · {r.price} · Effort estimate (hours) {r.hours} · {r.demo||"Check portfolio fit"}</p>
 <div className="grid gap-3 sm:grid-cols-3">{([["stage",stages],["fit",["Check","Confirmed","Mismatch"]],["access",["Unknown","Free","Paid"]]] as const).map(([k,list])=><label key={k}>{k}<select className={input} value={p[k]} onChange={e=>update(p.url,{[k]:e.target.value})}>{list.map(v=><option key={v}>{v}</option>)}</select></label>)}
 {(["deadline","follow","budget","competition","received"] as const).map(k=><label key={k}>{k==="received"?"Collected USD":k==="follow"?"Follow-up date":k}<input className={input} type={k==="deadline"||k==="follow"?"date":k==="received"||k==="competition"?"number":"text"} min="0" step="any" value={p[k]} onChange={e=>update(p.url,{[k]:e.target.value})}/></label>)}</div>
 <label>Proposal draft · edit and submit manually<textarea maxLength={2500} className={input} rows={7} value={p.draft||r.draft} onChange={e=>update(p.url,{draft:e.target.value})}/></label>
 <button type="button" className={btn} onClick={()=>update(p.url,{draft:p.draft||r.draft})}>Save to proposals</button>
 </div></details>)}
 {filtered.length>limit&&<button className={btn} onClick={()=>expand(limit+25)}>Show more</button>}
 </section>
}
