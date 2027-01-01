import {useServiceRates} from "../lib/useServiceRates";
import React from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { ServicePathChooser } from "./ServicePathChooser";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";
import { trackPublicEvent } from "../lib/publicTracking";
import { WORK_SAMPLES } from "../lib/unifiedPortfolioStudies";
import { portfolioStudyLayout } from "../lib/portfolioStudyLayouts";
import "../styles/portfolio-study-layouts.css";

const ORIGIN = "https://app.bennietay.com";
import { isActiveDemo } from "../portfolio-native/data/flagshipSelection";
import {projectOffers} from "../lib/customProjectOffers";
import {customServiceQuotePath, getCustomServiceInterest} from "../lib/customServiceCatalogue";
import {OfferMenu} from "./OfferMenu";
import {WorkflowDemo} from "./WorkflowDemo";
const cta = "c27-button";
const outline = "c27-quiet";
function record(label:string,target:string){trackPublicEvent({eventType:"sales_cta_clicked",label,target});}
function Shell({title,description,path,children}:{title:string;description:string;path:string;children:React.ReactNode}){
 return <div className="brand-public c27-no-template-look min-h-screen"><Helmet><title>{title} | Bennie Studio</title><meta name="description" content={description}/><link rel="canonical" href={ORIGIN+path}/></Helmet><PublicSiteHeader/><main id="main-content" className="brand-shell py-16 lg:py-24">{children}</main><PublicSiteFooter/></div>;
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
 <p className="brand-kicker text-xs font-semibold uppercase tracking-widest">Selected work</p><h1 className="mt-4 text-5xl font-semibold tracking-tight sm:text-6xl">Explore our website work.</h1><p className="mt-5 max-w-2xl brand-copy">Independent design studies demonstrate our approach. Published client projects are identified separately; concepts are not commissioned work or evidence of commercial results.</p>
 <div className="mt-8 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio" onClick={()=>record("Unified portfolio consultation","/book-demo")}>Discuss your website</Link><Link className={outline} to="/examples">Explore managed website examples</Link></div>
 <WorkflowDemo/>{items.length>0&&<section className="mt-14"><h2 className="text-3xl font-semibold">Published portfolio</h2><div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item=><Link key={item.id} to={"/portfolio/project/"+encodeURIComponent(item.id)} className="overflow-hidden bt-premium-card p-5">{item.image&&<img src={item.image} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover"/>}<p className="mt-4 text-xs font-semibold uppercase">{item.classification}</p><h3 className="mt-2 text-xl font-semibold">{item.title}</h3><p className="mt-2 text-sm text-slate-600">{item.description}</p></Link>)}</div></section>}
 {state==="error"&&<p role="status" className="mt-8 text-sm text-slate-600">Published work is temporarily unavailable. Independent studies remain available below.</p>}
 <section className="mt-14"><h2 className="text-3xl font-semibold">Independent design studies</h2><div className="mt-5 flex flex-wrap gap-2" aria-label="Filter studies">{categories.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)} className={"rounded-full border px-4 py-2 text-sm "+(filter===c?"bg-slate-900 text-white":"bg-white text-slate-700")}>{c}</button>)}</div><div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{studies.map(s=>{const layout=portfolioStudyLayout(s.id);return <Link key={s.id} data-layout={layout} to={"/portfolio/studies/"+s.id} className={"portfolio-study-card portfolio-study-card--"+layout}><div className="portfolio-study-card__media"><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" independent concept artwork"} loading="lazy"/></div><div className="portfolio-study-card__body"><p className="portfolio-study-card__eyebrow">{s.industry} · Concept</p><h3>{s.title}</h3><p>{s.description}</p><span className="portfolio-study-card__action">View design study →</span></div></Link>})}</div></section>
 </Shell>;
}
export function UnifiedPortfolioStudy(){
 const {slug}=useParams();const s=WORK_SAMPLES.find(x=>x.id===slug);
 if(!s)return <Shell title="Study not found" path="/portfolio" description="Return to the portfolio."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><h1>Study not found</h1><Link to="/portfolio">Browse all studies</Link></Shell>;
 return <Shell title={s.title+" design study"} description={s.description} path={"/portfolio/studies/"+s.id}><Link to="/portfolio" className="text-sm font-semibold text-[var(--brand-accent)]">← All portfolio studies</Link><p className="mt-8 brand-kicker text-xs font-semibold uppercase tracking-widest">{s.industry} / Independent concept study</p><h1 className="mt-3 text-5xl font-semibold">{s.title}</h1><p className="mt-4 max-w-3xl brand-copy">{s.description}</p><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" concept artwork"} className="mt-8 w-full rounded-2xl border"/><div className="mt-10 grid gap-6 md:grid-cols-3">{[["The brief",s.challenge],["Design approach",s.approach],["Evidence to establish before launch",s.proofPlan]].map(([title,body])=><section key={title} className="bt-premium-card p-6"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 leading-7 text-slate-600">{body}</p></section>)}</div><p className="mt-8 text-sm text-slate-600">Independent design concept, not a commissioned client project.</p><div className="mt-5 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio" onClick={()=>record("Portfolio study consultation","/book-demo")}>Discuss a similar website</Link>{isActiveDemo(s.id)&&<Link className={outline} to={"/portfolio/demo/"+s.id}>Open interactive website demonstration</Link>}</div></Shell>;
}
export function UnifiedPortfolioProject(){
 const {id}=useParams();const {items,state}=usePublishedItems();const item=items.find(x=>x.id===id);
 if(!item)return <Shell title="Published project" path="/portfolio" description="Published portfolio work."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><p role="status">{state==="loading"?"Loading project…":state==="error"?"Published project temporarily unavailable.":"Project not found."}</p><Link to="/portfolio">Return to portfolio</Link></Shell>;
 return <Shell title={item.title} description={item.description} path={"/portfolio/project/"+item.id}><Link to="/portfolio">← Portfolio</Link><p className="mt-6 text-sm font-bold text-[var(--brand-accent)]">{item.classification} · {item.industry}</p><h1 className="mt-3 text-5xl font-semibold">{item.title}</h1><p className="mt-4 text-lg">{item.description}</p>{item.image&&<img src={item.image} alt={item.title} className="mt-8 w-full rounded-xl"/>}<div className="mt-8 grid gap-6 md:grid-cols-2"><section><h2 className="text-xl font-semibold">Brief</h2><p className="mt-2">{item.challenge}</p></section><section><h2 className="text-xl font-semibold">Approach</h2><p className="mt-2">{item.solution}</p></section></div><Link className={cta+" mt-8"} to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio">Discuss your website</Link></Shell>;
}
export function CustomWebsiteServices(){
 return <Shell title="Custom websites and business systems" path="/custom-websites" description="Compare USD prices for WordPress, ecommerce and custom sales systems with project handover."><OfferMenu/><WorkflowDemo/></Shell>;
}
export function EcommerceServices(){
 const rates=useServiceRates();

 const p=projectOffers["online-store"];
 return <Shell title="WooCommerce website development" path="/ecommerce" description="Custom WooCommerce online stores for businesses worldwide, with agreed product, payment, shipping and ownership scope.">
 <div className="grid gap-10 lg:grid-cols-2 lg:items-center"><div><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">E-commerce / Bennie Studio</p><h1 className="mt-4">Build an online store you can manage.</h1><p className="mt-5 brand-copy">A scoped WooCommerce build for businesses ready to sell online. We agree your products, checkout, fulfilment requirements and handover before accepting payment.</p><div className="mt-7 flex flex-wrap gap-3"><Link className={cta} to={customServiceQuotePath("online-store","INTL")!}>Request a bespoke store quotation</Link><Link className={outline} to="/portfolio/studies/bloom-and-root-florist">See an illustrative concept</Link></div></div><article className="bt-premium-card p-7"><p className="brand-kicker text-sm font-semibold">Starting budget · USD</p><p className="mt-3 text-4xl font-semibold">{rates.format(getCustomServiceInterest("online-store")!)}</p><p className="mt-3 text-slate-600">Final written quote required. No automatic payment or guaranteed sales.</p><ul className="mt-5 space-y-3">{p.includes.map(f=><li key={f}>✓ {f}</li>)}</ul><p className="mt-5 text-sm text-slate-600">The displayed amount is a starting budget, not a fixed checkout price. Catalogue size, payment and shipping requirements are confirmed in a written quotation.</p></article></div>
 <section className="mt-16"><h2>From product catalogue to handover</h2><div className="mt-6 grid gap-5 md:grid-cols-3">{[["01","Scope","Agree the product catalogue, payment provider, shipping rules and customer journey."],["02","Build and review","Develop the agreed storefront, product pages, cart and checkout. Test using non-production payments."],["03","Launch and own","Confirm approvals, connect the agreed live services and hand over access. Ongoing care is separately agreed."]].map(([n,t,b])=><article className="bt-premium-card p-6" key={n}><p className="brand-kicker">{n}</p><h3 className="mt-3">{t}</h3><p className="mt-3 text-slate-600">{b}</p></article>)}</div></section><section className="mt-12"><h2>What your quote confirms</h2><p className="mt-4 brand-copy">Product limits, payment gateway eligibility, shipping regions, taxes, licences, hosting renewal and any integrations must be agreed in writing. Card-processing and third-party costs are not automatically included.</p><Link className={cta+" mt-6"} to={customServiceQuotePath("online-store","INTL")!}>Discuss your store</Link></section></Shell>;
}
export function AgencyPartners(){
 return <Shell title="Website delivery for agency partners" path="/agency-partners" description="Scoped website delivery and white-label partnership enquiries for agencies. Agree scope, review, ownership, client communication and commercial terms before work begins."><div className="max-w-3xl"><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">Agency partnerships / Bennie Studio</p><h1 className="mt-4">Extend your agency's website delivery capacity.</h1><p className="mt-5 brand-copy">Bring a real client brief or recurring project requirement. We can assess custom website delivery, design support and managed website services under an agreed partnership scope.</p><div className="mt-7 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=agency-partner">Discuss a partnership</Link><Link className={outline} to="/portfolio">Review our design work</Link></div></div><section className="mt-14 grid gap-5 md:grid-cols-3">{[["Website delivery","Agree the platform, scope, milestones and acceptance criteria for each build."],["White-label options","Confirm brand presentation, communication ownership and permissions before sharing client information."],["Ongoing collaboration","Discuss project volume, handover, support and agreed payment terms. No automatic commissions or guaranteed capacity."]].map(([t,b])=><article key={t} className="bt-premium-card p-6"><h3>{t}</h3><p className="mt-4 text-slate-600">{b}</p></article>)}</section><section className="mt-14"><h2>Start with one project brief.</h2><p className="mt-4 brand-copy">Share the type of clients you serve, preferred platform, timelines and delivery expectations. We'll confirm feasibility and written commercial terms before any commitments.</p><Link className={cta+" mt-6"} to="/book-demo?product=agency-partner">Request a partnership consultation</Link></section></Shell>;
}
