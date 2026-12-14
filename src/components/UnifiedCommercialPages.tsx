import React from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";
import { trackPublicEvent } from "../lib/publicTracking";
import { WORK_SAMPLES } from "../lib/unifiedPortfolioStudies";

const ORIGIN = "https://app.bennietay.com";
import { isActiveDemo } from "../portfolio-native/data/flagshipSelection";
import { packageList, type PackageId } from "../lib/customWebsitePackages";
const customQuote=(id?:PackageId)=>"/book-demo?product=custom-wordpress&market=MY"+(id?"&package="+id:"");
const cta = "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1d4ed8] px-5 py-3 text-sm font-semibold text-white";
const outline = "inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-900";
function record(label:string,target:string){trackPublicEvent({eventType:"sales_cta_clicked",label,target});}
function Shell({title,description,path,children}:{title:string;description:string;path:string;children:React.ReactNode}){
 return <div className="brand-public min-h-screen bg-[#f6f7fb] text-slate-900"><Helmet><title>{title} | Bennie Studio</title><meta name="description" content={description}/><link rel="canonical" href={ORIGIN+path}/></Helmet><PublicSiteHeader/><main className="mx-auto max-w-7xl px-6 py-16 lg:px-12">{children}</main><PublicSiteFooter/></div>;
}
type PublishedItem={id:string;title:string;description:string;image:string;classification:string;industry:string;challenge:string;solution:string};
function cleanItem(raw:unknown):PublishedItem|null{
 if(!raw||typeof raw!=="object")return null;
 const r=raw as Record<string,unknown>;
 const str=(key:string)=>typeof r[key]==="string"?String(r[key]).trim().slice(0,2000):"";
 const id=str("id"),title=str("title"),description=str("description"),classification=str("classification");
 if(!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(id)||!title||!description||!["Client Project","Internal Product","Internal Demo","Concept Project","Template","Redesign Exercise"].includes(classification))return null;
 let image="";try{const u=new URL(str("image"));if(u.protocol==="https:"&&!u.username&&!u.password)image=u.href;}catch{}
 return {id,title,description,classification,image,industry:str("industry"),challenge:str("challenge"),solution:str("solution")};
}
function usePublishedItems(){
 const [items,setItems]=React.useState<PublishedItem[]>([]);
 const [state,setState]=React.useState<"loading"|"ready"|"error">("loading");
 React.useEffect(()=>{const controller=new AbortController();fetch("/api/public/portfolio-cms/portfolio",{signal:controller.signal,headers:{Accept:"application/json"}}).then(async r=>{if(!r.ok)throw new Error("Portfolio unavailable");const data:unknown=await r.json();if(!Array.isArray(data))throw new Error("Invalid portfolio");setItems(data.map(cleanItem).filter((i):i is PublishedItem=>i!==null));setState("ready");}).catch(()=>{if(!controller.signal.aborted)setState("error");});return ()=>controller.abort();},[]);
 return {items,state};
}
export function UnifiedPortfolio(){
 const {items,state}=usePublishedItems();
 const [filter,setFilter]=React.useState("All");
 const categories=["All",...new Set(WORK_SAMPLES.map(s=>s.category))];
 const studies=WORK_SAMPLES.filter(s=>filter==="All"||s.category===filter);
 return <Shell title="Portfolio and website design studies" path="/portfolio" description="Explore independent website concepts and approved published work from Bennie Studio.">
 <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Bennie Studio / Selected work</p><h1 className="mt-4 text-5xl font-semibold tracking-tight sm:text-6xl">Explore our website work.</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Independent design studies demonstrate our approach. Published client projects are identified separately; concepts are not commissioned work or evidence of commercial results.</p>
 <div className="mt-8 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?source=portfolio" onClick={()=>record("Unified portfolio consultation","/book-demo")}>Discuss your website</Link><Link className={outline} to="/examples">Explore managed website examples</Link></div>
 {items.length>0&&<section className="mt-14"><h2 className="text-3xl font-semibold">Published portfolio</h2><div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item=><Link key={item.id} to={"/portfolio/project/"+encodeURIComponent(item.id)} className="overflow-hidden rounded-2xl border bg-white p-5">{item.image&&<img src={item.image} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover"/>}<p className="mt-4 text-xs font-semibold uppercase">{item.classification}</p><h3 className="mt-2 text-xl font-semibold">{item.title}</h3><p className="mt-2 text-sm text-slate-600">{item.description}</p></Link>)}</div></section>}
 {state==="error"&&<p role="status" className="mt-8 text-sm text-slate-600">Published work is temporarily unavailable. Independent studies remain available below.</p>}
 <section className="mt-14"><h2 className="text-3xl font-semibold">Independent design studies</h2><div className="mt-5 flex flex-wrap gap-2" aria-label="Filter studies">{categories.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)} className={"rounded-full border px-4 py-2 text-sm "+(filter===c?"bg-slate-900 text-white":"bg-white text-slate-700")}>{c}</button>)}</div><div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{studies.map(s=><Link key={s.id} to={"/portfolio/studies/"+s.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white"><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" independent concept artwork"} loading="lazy" className="aspect-video w-full bg-slate-100 object-cover"/><div className="p-6"><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">{s.industry} · Concept</p><h3 className="mt-2 text-2xl font-semibold">{s.title}</h3><p className="mt-3 text-sm leading-6 text-slate-600">{s.description}</p><span className="mt-4 inline-block font-semibold text-blue-700">View design study →</span></div></Link>)}</div></section>
 </Shell>;
}
export function UnifiedPortfolioStudy(){
 const {slug}=useParams();const s=WORK_SAMPLES.find(x=>x.id===slug);
 if(!s)return <Shell title="Study not found" path="/portfolio" description="Return to the portfolio."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><h1>Study not found</h1><Link to="/portfolio">Browse all studies</Link></Shell>;
 return <Shell title={s.title+" design study"} description={s.description} path={"/portfolio/studies/"+s.id}><Link to="/portfolio" className="text-sm font-semibold text-blue-700">← All portfolio studies</Link><p className="mt-8 text-xs font-bold uppercase tracking-widest text-blue-700">{s.industry} / Independent concept study</p><h1 className="mt-3 text-5xl font-semibold">{s.title}</h1><p className="mt-4 max-w-3xl text-lg text-slate-600">{s.description}</p><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" concept artwork"} className="mt-8 w-full rounded-2xl border"/><div className="mt-10 grid gap-6 md:grid-cols-3">{[["The brief",s.challenge],["Design approach",s.approach],["Evidence to establish before launch",s.proofPlan]].map(([title,body])=><section key={title} className="rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 leading-7 text-slate-600">{body}</p></section>)}</div><p className="mt-8 text-sm text-slate-600">Independent design concept, not a commissioned client project.</p><div className="mt-5 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?source=portfolio" onClick={()=>record("Portfolio study consultation","/book-demo")}>Discuss a similar website</Link>{isActiveDemo(s.id)&&<Link className={outline} to={"/portfolio/demo/"+s.id}>Open interactive website demonstration</Link>}</div></Shell>;
}
export function UnifiedPortfolioProject(){
 const {id}=useParams();const {items,state}=usePublishedItems();const item=items.find(x=>x.id===id);
 if(!item)return <Shell title="Published project" path="/portfolio" description="Published portfolio work."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><p role="status">{state==="loading"?"Loading project…":state==="error"?"Published project temporarily unavailable.":"Project not found."}</p><Link to="/portfolio">Return to portfolio</Link></Shell>;
 return <Shell title={item.title} description={item.description} path={"/portfolio/project/"+item.id}><Link to="/portfolio">← Portfolio</Link><p className="mt-6 text-sm font-bold text-blue-700">{item.classification} · {item.industry}</p><h1 className="mt-3 text-5xl font-semibold">{item.title}</h1><p className="mt-4 text-lg">{item.description}</p>{item.image&&<img src={item.image} alt={item.title} className="mt-8 w-full rounded-xl"/>}<div className="mt-8 grid gap-6 md:grid-cols-2"><section><h2 className="text-xl font-semibold">Brief</h2><p className="mt-2">{item.challenge}</p></section><section><h2 className="text-xl font-semibold">Approach</h2><p className="mt-2">{item.solution}</p></section></div><Link className={cta+" mt-8"} to="/book-demo?source=portfolio">Discuss your website</Link></Shell>;
}
export function CustomWebsiteServices(){
 return <Shell title="Custom WordPress websites" path="/custom-websites" description="Choose a scoped WordPress website project by Bennie Studio with clear deliverables and ownership handover."><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Bennie Studio / Custom projects</p><h1 className="mt-4 max-w-4xl text-5xl font-semibold tracking-tight sm:text-6xl">A custom website built around your business.</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Choose a one-time WordPress build with ownership handover instead of a managed monthly website service. Our team confirms the scope and written quotation before any payment.</p><div className="mt-7 flex flex-wrap gap-3"><Link to={customQuote()} className={cta} onClick={()=>record("Custom WordPress consultation",customQuote())}>Discuss my project</Link><Link to="/portfolio" className={outline}>Explore our portfolio</Link></div>
 <section className="mt-12"><h2 className="text-3xl font-semibold">Choose a starting package</h2><p className="mt-3 text-slate-600">Reference package prices for Malaysia. The final quotation, currency, payment schedule, hosting, domain and delivery terms are confirmed individually before purchase.</p><div className="mt-6 grid gap-5 md:grid-cols-3">{packageList.map(p=><section key={p.id} className="flex flex-col rounded-2xl border bg-white p-6"><h3 className="text-2xl font-semibold">{p.name}</h3><p className="mt-4 text-3xl font-semibold">{p.displayPrice}<span className="text-sm font-normal text-slate-500"> reference</span></p><p className="mt-3 leading-7 text-slate-600">{p.description}</p><ul className="my-5 space-y-2 text-sm text-slate-700">{p.features.map(f=><li key={f}>✓ {f}</li>)}</ul><Link className={cta+" mt-auto"} to={customQuote(p.id)} onClick={()=>record("Custom package: "+p.id,customQuote(p.id))}>Request a written quote</Link></section>)}</div></section>
 <section className="mt-10 grid gap-5 md:grid-cols-2"><div className="rounded-2xl border bg-white p-6"><h2 className="text-2xl font-semibold">Agency partnerships</h2><p className="mt-3 text-slate-600">Discuss white-label website delivery, review and handover requirements.</p><Link className={outline+" mt-5"} to="/book-demo?product=agency-partner">Discuss partnership</Link></div><div className="rounded-2xl border bg-white p-6"><h2 className="text-2xl font-semibold">Prefer ongoing website care?</h2><p className="mt-3 text-slate-600">Compare managed plans, hosting and ongoing updates.</p><Link className={outline+" mt-5"} to="/pricing">Compare managed plans</Link></div></section></Shell>;
}
