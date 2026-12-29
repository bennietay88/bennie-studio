import React from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { ServicePathChooser } from "./ServicePathChooser";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";
import { trackPublicEvent } from "../lib/publicTracking";
import { WORK_SAMPLES } from "../lib/unifiedPortfolioStudies";

const ORIGIN = "https://app.bennietay.com";
import { isActiveDemo } from "../portfolio-native/data/flagshipSelection";
import { packageList, type PackageId } from "../lib/customWebsitePackages";
import type { ProjectOfferId } from "../lib/customProjectOffers";
import {projectOffers} from "../lib/customProjectOffers";
import {
  customServiceGroups,
  customServiceQuotePath,
  formatCustomServicePrice,
  type CustomService,
  type CustomServiceMarket,
} from "../lib/customServiceCatalogue";
const customQuote=(id?:PackageId|ProjectOfferId)=>"/book-demo?product=custom-wordpress&market=MY"+(id?"&package="+id:"");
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
 <div className="mt-8 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=custom-wordpress&market=MY&source=portfolio" onClick={()=>record("Unified portfolio consultation","/book-demo")}>Discuss your website</Link><Link className={outline} to="/examples">Explore managed website examples</Link></div>
 {items.length>0&&<section className="mt-14"><h2 className="text-3xl font-semibold">Published portfolio</h2><div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item=><Link key={item.id} to={"/portfolio/project/"+encodeURIComponent(item.id)} className="overflow-hidden bt-premium-card p-5">{item.image&&<img src={item.image} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover"/>}<p className="mt-4 text-xs font-semibold uppercase">{item.classification}</p><h3 className="mt-2 text-xl font-semibold">{item.title}</h3><p className="mt-2 text-sm text-slate-600">{item.description}</p></Link>)}</div></section>}
 {state==="error"&&<p role="status" className="mt-8 text-sm text-slate-600">Published work is temporarily unavailable. Independent studies remain available below.</p>}
 <section className="mt-14"><h2 className="text-3xl font-semibold">Independent design studies</h2><div className="mt-5 flex flex-wrap gap-2" aria-label="Filter studies">{categories.map(c=><button type="button" key={c} aria-pressed={filter===c} onClick={()=>setFilter(c)} className={"rounded-full border px-4 py-2 text-sm "+(filter===c?"bg-slate-900 text-white":"bg-white text-slate-700")}>{c}</button>)}</div><div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{studies.map(s=><Link key={s.id} to={"/portfolio/studies/"+s.id} className="group overflow-hidden bt-premium-card"><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" independent concept artwork"} loading="lazy" className="aspect-video w-full bg-slate-100 object-cover"/><div className="p-6"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-accent)]">{s.industry} · Concept</p><h3 className="mt-2 text-2xl font-semibold">{s.title}</h3><p className="mt-3 text-sm leading-6 text-slate-600">{s.description}</p><span className="mt-4 inline-block font-semibold text-[var(--brand-accent)]">View design study →</span></div></Link>)}</div></section>
 </Shell>;
}
export function UnifiedPortfolioStudy(){
 const {slug}=useParams();const s=WORK_SAMPLES.find(x=>x.id===slug);
 if(!s)return <Shell title="Study not found" path="/portfolio" description="Return to the portfolio."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><h1>Study not found</h1><Link to="/portfolio">Browse all studies</Link></Shell>;
 return <Shell title={s.title+" design study"} description={s.description} path={"/portfolio/studies/"+s.id}><Link to="/portfolio" className="text-sm font-semibold text-[var(--brand-accent)]">← All portfolio studies</Link><p className="mt-8 brand-kicker text-xs font-semibold uppercase tracking-widest">{s.industry} / Independent concept study</p><h1 className="mt-3 text-5xl font-semibold">{s.title}</h1><p className="mt-4 max-w-3xl brand-copy">{s.description}</p><img src={"/portfolio-artwork/covers/"+s.id+"-cover.webp"} alt={s.title+" concept artwork"} className="mt-8 w-full rounded-2xl border"/><div className="mt-10 grid gap-6 md:grid-cols-3">{[["The brief",s.challenge],["Design approach",s.approach],["Evidence to establish before launch",s.proofPlan]].map(([title,body])=><section key={title} className="bt-premium-card p-6"><h2 className="text-xl font-semibold">{title}</h2><p className="mt-3 leading-7 text-slate-600">{body}</p></section>)}</div><p className="mt-8 text-sm text-slate-600">Independent design concept, not a commissioned client project.</p><div className="mt-5 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=custom-wordpress&market=MY&source=portfolio" onClick={()=>record("Portfolio study consultation","/book-demo")}>Discuss a similar website</Link>{isActiveDemo(s.id)&&<Link className={outline} to={"/portfolio/demo/"+s.id}>Open interactive website demonstration</Link>}</div></Shell>;
}
export function UnifiedPortfolioProject(){
 const {id}=useParams();const {items,state}=usePublishedItems();const item=items.find(x=>x.id===id);
 if(!item)return <Shell title="Published project" path="/portfolio" description="Published portfolio work."><Helmet><meta name="robots" content="noindex,follow"/></Helmet><p role="status">{state==="loading"?"Loading project…":state==="error"?"Published project temporarily unavailable.":"Project not found."}</p><Link to="/portfolio">Return to portfolio</Link></Shell>;
 return <Shell title={item.title} description={item.description} path={"/portfolio/project/"+item.id}><Link to="/portfolio">← Portfolio</Link><p className="mt-6 text-sm font-bold text-[var(--brand-accent)]">{item.classification} · {item.industry}</p><h1 className="mt-3 text-5xl font-semibold">{item.title}</h1><p className="mt-4 text-lg">{item.description}</p>{item.image&&<img src={item.image} alt={item.title} className="mt-8 w-full rounded-xl"/>}<div className="mt-8 grid gap-6 md:grid-cols-2"><section><h2 className="text-xl font-semibold">Brief</h2><p className="mt-2">{item.challenge}</p></section><section><h2 className="text-xl font-semibold">Approach</h2><p className="mt-2">{item.solution}</p></section></div><Link className={cta+" mt-8"} to="/book-demo?product=custom-wordpress&market=MY&source=portfolio">Discuss your website</Link></Shell>;
}
function CustomServiceCards({ services, market, monthly = false }: { services: CustomService[]; market: CustomServiceMarket; monthly?: boolean }) {
 return <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{services.map(service=>{
  const target=customServiceQuotePath(service.id,market) || "/book-demo?product=custom-wordpress";
  return <article key={service.id} className="flex flex-col bt-premium-card p-6">
   <p className="brand-kicker text-xs font-semibold uppercase tracking-widest">{monthly?"Monthly support":"Project service"}</p>
   <h3 className="mt-3 text-xl font-semibold">{service.name}</h3>
   <p className="mt-3 min-h-16 text-sm leading-6 text-slate-600">{service.summary}</p>
   <p className="mt-5 text-2xl font-semibold">{formatCustomServicePrice(service,market)}{monthly?<span className="ml-1 text-xs font-normal text-slate-500">/ month</span>:null}</p>
   <ul className="my-5 space-y-2 text-sm text-slate-700">{service.scope.map(item=><li key={item}>✓ {item}</li>)}</ul>
   <p className="mt-auto text-xs leading-5 text-slate-500">Indicative guide only. Final scope, exclusions and quote are confirmed in writing.</p>
   <Link className={cta+" mt-4"} to={target} onClick={()=>record("Custom service: "+service.id,target)}>Discuss this service</Link>
  </article>;
 })}</div>;
}

export function CustomWebsiteServices(){
 const [market,setMarket]=React.useState<CustomServiceMarket>("MY");
 const marketLabel=market==="MY"?"Malaysia · MYR":"International · USD";
 return <Shell title="Custom website design, development and support" path="/custom-websites" description="Custom WordPress websites, focused website improvements, business applications and ongoing website support. View MYR or USD guide prices.">
  <section className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,.8fr)] lg:items-end">
   <div className="max-w-4xl">
    <p className="brand-kicker text-xs font-semibold uppercase tracking-widest">Custom websites · Development · Ongoing care</p>
    <h1 className="mt-4 text-5xl font-semibold tracking-tight sm:text-6xl">Website help that fits the job you actually need done.</h1>
    <p className="mt-5 max-w-3xl brand-copy">Need one important fix, a complete business website or a reliable team to look after the site? Choose a clear starting point. We confirm the requirements, deliverables and price in writing before work begins.</p>
    <div className="mt-7 flex flex-wrap gap-3"><Link to={"/book-demo?product=custom-wordpress&market="+(market==="MY"?"MY":"INTL")+"&source=custom-websites"} className={cta} onClick={()=>record("Custom website consultation","/book-demo?product=custom-wordpress")}>Tell us what you need</Link><Link to="/portfolio" className={outline}>Explore design work</Link></div>
   </div>
   <aside className="bt-premium-card p-5 sm:p-6">
    <p className="text-sm font-semibold">View guide prices for</p>
    <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Choose pricing currency">
     <button type="button" aria-pressed={market==="MY"} onClick={()=>setMarket("MY")} className={"min-h-11 rounded-lg border px-3 text-sm font-semibold "+(market==="MY"?"border-slate-900 bg-slate-900 text-white":"border-slate-300 bg-white text-slate-700")}>Malaysia · MYR</button>
     <button type="button" aria-pressed={market==="INTL"} onClick={()=>setMarket("INTL")} className={"min-h-11 rounded-lg border px-3 text-sm font-semibold "+(market==="INTL"?"border-slate-900 bg-slate-900 text-white":"border-slate-300 bg-white text-slate-700")}>International · USD</button>
    </div>
    <p className="mt-3 text-xs leading-5 text-slate-500">Separate local and international price books. USD prices are not automatically converted from MYR. Your written proposal confirms the billing currency.</p>
   </aside>
  </section>
  <nav className="mt-12 grid gap-3 sm:grid-cols-3" aria-label="Custom website service categories">
   {customServiceGroups.map(group=><a key={group.id} href={"#"+group.id} className="bt-premium-card p-5 transition hover:-translate-y-0.5"><h2 className="text-lg font-semibold">{group.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{group.description}</p><span className="mt-4 inline-block text-sm font-semibold text-[var(--brand-accent)]">Explore services ↓</span></a>)}
  </nav>
  {customServiceGroups.map(group=><section key={group.id} id={group.id} className="mt-16 scroll-mt-24" aria-labelledby={group.id+"-title"}>
   <div className="max-w-3xl"><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">{marketLabel}</p><h2 id={group.id+"-title"} className="mt-3 text-3xl font-semibold">{group.title}</h2><p className="mt-3 brand-copy">{group.description}</p></div>
   <CustomServiceCards services={group.services as unknown as CustomService[]} market={market} monthly={group.id==="recurring-support"}/>
  </section>)}
  <section className="mt-16" aria-labelledby="starter-website-options">
   <div className="max-w-3xl"><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">New WordPress websites</p><h2 id="starter-website-options" className="mt-3 text-3xl font-semibold">A smaller website built from the ground up.</h2><p className="mt-3 brand-copy">These starter builds are different from quick jobs, which improve an existing website. They are compact new WordPress websites with defined page limits and inclusions.</p></div>
   {market==="MY"?<div className="mt-6 grid gap-5 md:grid-cols-3">{packageList.map(p=>{const target="/book-demo?product=custom-wordpress&market=MY&source=custom-websites&package="+p.id;return <article key={p.id} className="flex flex-col bt-premium-card p-6"><h3 className="text-xl font-semibold">{p.name}</h3><p className="mt-4 text-3xl font-semibold">{p.displayPrice}</p><p className="mt-3 text-sm leading-6 text-slate-600">{p.description}</p><ul className="my-5 space-y-2 text-sm text-slate-700">{p.features.map(f=><li key={f}>✓ {f}</li>)}</ul><Link className={outline+" mt-auto"} to={target} onClick={()=>record("WordPress starter: "+p.id,target)}>Request a written quote</Link></article>;})}</div>:<p className="mt-6 rounded-xl border border-slate-200 p-5 text-sm leading-6 text-slate-600">International starter-site projects are quoted in USD after we confirm your pages, content, hosting and functionality. <Link className="font-semibold underline" to="/book-demo?product=custom-wordpress&market=INTL&source=custom-websites">Request an international quotation</Link>.</p>}
  </section>
  <section className="mt-16 grid gap-5 md:grid-cols-2" aria-label="How custom website projects are delivered">
   <article className="bt-premium-card p-6"><h2 className="text-2xl font-semibold">Why work with Bennie Studio?</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-slate-700">{["We start with your buyer, offer and business goals—not just a visual template.","The agreed website is editable in WordPress, with Gutenberg as the default and Elementor Pro available when specified.","Forms, links and enquiry paths are tested against the agreed scope.","A human review, customer approval and documented handover are part of the delivery process."].map(item=><li key={item}>✓ {item}</li>)}</ul></article>
   <article className="bt-premium-card p-6"><h2 className="text-2xl font-semibold">What your quote will make clear</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-slate-700">{["Pages, functionality, integrations and content responsibilities","Revision rounds, acceptance criteria and delivery milestones","Hosting, domain renewals, licences and third-party costs","Support allowance, exclusions and what happens after launch"].map(item=><li key={item}>✓ {item}</li>)}</ul><p className="mt-4 text-xs leading-5 text-slate-500">No guaranteed traffic, rankings or sales. Any launch date is confirmed against actual project capacity.</p></article>
  </section>
  <section className="mt-16" aria-labelledby="custom-project-process"><h2 id="custom-project-process" className="text-3xl font-semibold">A clear process, from brief to handover.</h2><div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[["01","Understand","We review your buyer, offer, current site and the job to be done."],["02","Scope and quote","You receive agreed deliverables, exclusions, currency and payment milestones in writing."],["03","Build and review","We complete the agreed work, test the relevant pages and functions, and collect your approval."],["04","Handover or support","You receive the agreed access and handover. Recurring care is separately scoped and agreed."]].map(([n,t,d])=><article className="bt-premium-card p-5" key={n}><p className="brand-kicker">{n}</p><h3 className="mt-3 text-lg font-semibold">{t}</h3><p className="mt-3 text-sm leading-6 text-slate-600">{d}</p></article>)}</div></section>
  <section className="mt-16" aria-labelledby="custom-project-faq"><h2 id="custom-project-faq" className="text-3xl font-semibold">Before you request a quote</h2><div className="mt-5 space-y-3">
   <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">Are these fixed prices?</summary><p className="mt-3 text-sm leading-6 text-slate-600">No. These are guide ranges for typical briefs. The final price depends on the website, existing setup, content, functionality, integrations and delivery requirements. We confirm the scope and total price in writing before work begins.</p></details>
   <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">Why are there separate MYR and USD prices?</summary><p className="mt-3 text-sm leading-6 text-slate-600">The MYR guide is for Malaysia and the USD guide is for international projects. They are independently set market prices, not a live currency conversion. Your proposal and invoice will state one agreed currency.</p></details>
   <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">Are quick jobs suitable for a brand-new website?</summary><p className="mt-3 text-sm leading-6 text-slate-600">Quick jobs are for focused work on an existing site. For a new site, compare the starter WordPress builds or the main project options above.</p></details>
   <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">Can you build custom apps as well as websites?</summary><p className="mt-3 text-sm leading-6 text-slate-600">Yes. Application work starts with discovery and technical feasibility. We confirm users, workflows, integrations, security, hosting and acceptance criteria before issuing a fixed scope or phased proposal.</p></details>
   <details className="rounded-xl border p-5"><summary className="cursor-pointer font-semibold">Is monthly support the same as a managed website plan?</summary><p className="mt-3 text-sm leading-6 text-slate-600">No. These custom-site support services are separately scoped for existing WordPress sites. Managed Website plans are a distinct recurring service with their own inclusions and pricing. <Link to="/pricing" className="font-semibold underline">Compare managed plans</Link>.</p></details>
  </div></section>
  <div className="mt-12 flex flex-wrap gap-3"><Link to="/book-demo?product=custom-wordpress&market=MY&source=custom-websites" className={cta}>Discuss your requirements</Link><Link to="/ecommerce" className={outline}>Explore ecommerce delivery</Link><Link to="/portfolio" className={outline}>View portfolio</Link></div>
  <ServicePathChooser current="custom-websites"/>
 </Shell>;
}
export function EcommerceServices(){
 const p=projectOffers["online-store"];
 return <Shell title="WooCommerce website development" path="/ecommerce" description="Custom WooCommerce online stores for businesses worldwide, with agreed product, payment, shipping and ownership scope.">
 <div className="grid gap-10 lg:grid-cols-2 lg:items-center"><div><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">E-commerce / Bennie Studio</p><h1 className="mt-4">Build an online store you can manage.</h1><p className="mt-5 brand-copy">A scoped WooCommerce build for businesses ready to sell online. We agree your products, checkout, fulfilment requirements and handover before accepting payment.</p><div className="mt-7 flex flex-wrap gap-3"><Link className={cta} to={customQuote("online-store")}>Request a bespoke store quotation</Link><Link className={outline} to="/portfolio/studies/bloom-and-root-florist">See an illustrative concept</Link></div></div><article className="bt-premium-card p-7"><p className="brand-kicker text-sm font-semibold">Starting budget · MYR</p><p className="mt-3 text-4xl font-semibold"><span className="text-base font-normal">From </span>{p.displayPrice}</p><p className="mt-3 text-slate-600">Final written quote required. No automatic payment or guaranteed sales.</p><ul className="mt-5 space-y-3">{p.includes.map(f=><li key={f}>✓ {f}</li>)}</ul><p className="mt-5 text-sm text-slate-600">The displayed amount is a starting budget, not a fixed checkout price. Catalogue size, payment and shipping requirements are confirmed in a written quotation.</p></article></div>
 <section className="mt-16"><h2>From product catalogue to handover</h2><div className="mt-6 grid gap-5 md:grid-cols-3">{[["01","Scope","Agree the product catalogue, payment provider, shipping rules and customer journey."],["02","Build and review","Develop the agreed storefront, product pages, cart and checkout. Test using non-production payments."],["03","Launch and own","Confirm approvals, connect the agreed live services and hand over access. Ongoing care is separately agreed."]].map(([n,t,b])=><article className="bt-premium-card p-6" key={n}><p className="brand-kicker">{n}</p><h3 className="mt-3">{t}</h3><p className="mt-3 text-slate-600">{b}</p></article>)}</div></section><section className="mt-12"><h2>What your quote confirms</h2><p className="mt-4 brand-copy">Product limits, payment gateway eligibility, shipping regions, taxes, licences, hosting renewal and any integrations must be agreed in writing. Card-processing and third-party costs are not automatically included.</p><Link className={cta+" mt-6"} to={customQuote("online-store")}>Discuss your store</Link></section></Shell>;
}
export function AgencyPartners(){
 return <Shell title="Website delivery for agency partners" path="/agency-partners" description="Scoped website delivery and white-label partnership enquiries for agencies. Agree scope, review, ownership, client communication and commercial terms before work begins."><div className="max-w-3xl"><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">Agency partnerships / Bennie Studio</p><h1 className="mt-4">Extend your agency's website delivery capacity.</h1><p className="mt-5 brand-copy">Bring a real client brief or recurring project requirement. We can assess custom website delivery, design support and managed website services under an agreed partnership scope.</p><div className="mt-7 flex flex-wrap gap-3"><Link className={cta} to="/book-demo?product=agency-partner">Discuss a partnership</Link><Link className={outline} to="/portfolio">Review our design work</Link></div></div><section className="mt-14 grid gap-5 md:grid-cols-3">{[["Website delivery","Agree the platform, scope, milestones and acceptance criteria for each build."],["White-label options","Confirm brand presentation, communication ownership and permissions before sharing client information."],["Ongoing collaboration","Discuss project volume, handover, support and agreed payment terms. No automatic commissions or guaranteed capacity."]].map(([t,b])=><article key={t} className="bt-premium-card p-6"><h3>{t}</h3><p className="mt-4 text-slate-600">{b}</p></article>)}</section><section className="mt-14"><h2>Start with one project brief.</h2><p className="mt-4 brand-copy">Share the type of clients you serve, preferred platform, timelines and delivery expectations. We'll confirm feasibility and written commercial terms before any commitments.</p><Link className={cta+" mt-6"} to="/book-demo?product=agency-partner">Request a partnership consultation</Link></section></Shell>;
}
