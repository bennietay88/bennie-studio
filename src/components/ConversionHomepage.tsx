import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check } from "lucide-react";
import { DEFAULT_PORTFOLIO_ITEMS } from "../lib/portfolioCatalog";
import { PortfolioShowcaseVisual } from "./PortfolioShowcaseVisual";
import "../styles/conversionHomepage.css";
const sample = DEFAULT_PORTFOLIO_ITEMS.find(item => item.slug === "renovation-contractor")!;
export function ConversionHomepage({onCta}: {onCta:(path:string,label:string)=>void}) {
 return <div className="conversion-home sfn-home">
  <section className="c26-hero sfn-hero" aria-labelledby="c26-title"><div className="c26-hero-grid brand-shell">
   <div className="c26-hero-copy"><p className="sfn-hero-eyebrow">WEBSITE DESIGN &amp; ONGOING CARE</p><h1 id="c26-title">Managed websites for renovation contractors.</h1><p className="c26-intro">Show your renovation projects, explain your services and make quote requests easy. We design, build, host and maintain your website.</p>
   <div className="c26-actions"><button type="button" className="c26-button c26-button-blue" onClick={()=>onCta("/generate-preview?industry=contractor","Homepage preview")}>See my free website preview <ArrowUpRight size={19} aria-hidden="true"/></button></div>
   <ul className="c26-assurances"><li><Check size={14}/> No card required</li><li><Check size={14}/> Hosting &amp; ongoing care</li></ul></div>
   <figure className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><PortfolioShowcaseVisual item={sample} priority/><figcaption className="p-5"><span className="inline-block rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">Sample</span><h2 className="mt-2 text-xl font-semibold">Renovation contractor website</h2><p className="mt-2 text-sm text-slate-600">Project gallery, services and a quotation request.</p><Link className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700" to="/case-studies/showcase/renovation-contractor">View sample <ArrowUpRight size={16}/></Link></figcaption></figure>
  </div></section>
  <section className="brand-shell py-12"><h2 className="text-2xl font-semibold">What you get</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">{[["Project-focused website","Show your work, services and service areas."],["Clear enquiry paths","Make it easy to request a quotation or contact you."],["Ongoing care","Hosting, maintenance and updates within your plan."]].map(([title,copy])=><article key={title} className="rounded-lg border border-slate-200 bg-white p-5"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm text-slate-600">{copy}</p></article>)}</div></section>
 </div>;
}
