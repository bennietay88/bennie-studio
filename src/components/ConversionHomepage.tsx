import "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check } from "lucide-react";
import { DEFAULT_PORTFOLIO_ITEMS, type PortfolioItem } from "../lib/portfolioCatalog";
import { PortfolioShowcaseVisual } from "./PortfolioShowcaseVisual";
import "../styles/conversionHomepage.css";
const sampleSlugs = ["professional-advisory", "dental-clinic", "tuition-centre", "renovation-contractor"] as const;
const samples = sampleSlugs.map(slug => DEFAULT_PORTFOLIO_ITEMS.find(item => item.slug === slug && item.published)).filter((item): item is PortfolioItem => Boolean(item));
export function ConversionHomepage({onCta}: {onCta:(path:string,label:string)=>void}) {
 return <div className="conversion-home sfn-home">
  <section className="c26-hero sfn-hero" aria-labelledby="c26-title"><div className="c26-hero-grid brand-shell">
   <div className="c26-hero-copy"><p className="sfn-hero-eyebrow">WEBSITE DESIGN &amp; ONGOING CARE</p><h1 id="c26-title">Build trust. Make enquiries easier.</h1><p className="c26-intro">Get a professional website that helps customers understand your business and contact you. We handle the design, hosting and ongoing care.</p>
   <div className="c26-actions"><button type="button" className="c26-button c26-button-blue" onClick={()=>onCta("/generate-preview","Homepage preview")}>See my free website preview <ArrowUpRight size={19} aria-hidden="true"/></button></div>
   <ul className="c26-assurances"><li><Check size={14}/> No card required</li><li><Check size={14}/> Transparent pricing</li><li><Check size={14}/> Ongoing website care</li></ul></div>
   <figure className="my-5 min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5"><div className="grid grid-cols-2 gap-3">{samples.map((item,index)=><Link key={item.slug} to={"/case-studies/showcase/"+item.slug} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white hover:border-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600" aria-label={"View "+item.title+" website sample"}><PortfolioShowcaseVisual item={item} compact priority={index===0}/><div className="px-3 py-2 text-xs font-semibold text-slate-800 sm:text-sm">{item.category}</div></Link>)}</div><figcaption className="px-2 pt-4 pb-1"><h2 className="text-xl font-semibold">See ideas for your own website.</h2><p className="mt-2 text-sm text-slate-600">Website samples for different industries, from local services to established companies.</p><Link className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700" to="/examples">Explore website samples <ArrowUpRight size={16}/></Link></figcaption></figure>
  </div></section>
  <section className="brand-shell py-12"><h2 className="text-2xl font-semibold">A website that works for your business</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{[["Professional business website","Showcase your business, services and expertise."],["Clear enquiry paths","Make it easy for customers to contact you, book or request a quote."],["Ongoing care","Hosting, maintenance and updates within your plan."]].map(([title,copy])=><article key={title} className="rounded-lg border border-slate-200 bg-white p-5"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm text-slate-600">{copy}</p></article>)}</div></section>
 </div>;
}
