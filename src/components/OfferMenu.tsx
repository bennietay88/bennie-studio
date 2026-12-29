import {useServiceRates} from "../lib/useServiceRates";
import React from "react";
import {Link, useLocation} from "react-router-dom";
import {mainProjectServices, quickJobServices, recurringServices, customServiceQuotePath,  type CustomService} from "../lib/customServiceCatalogue";
import {trackPublicEvent} from "../lib/publicTracking";

export function useOfferView(){
 const view=new URLSearchParams(useLocation().search).get("view");
 return view==="individual" || view==="custom" ? view : "managed";
}
export function PriceLinks(){
 const view=useOfferView();
 return <nav aria-label="Pricing categories" className="brand-shell flex flex-wrap gap-2 py-6">
 {([["managed","Managed Websites"],["custom","Custom Websites"],["individual","Individual Services"]] as const).map(([id,label])=>
 <Link key={id} aria-current={view===id?"page":undefined} className={"rounded-full border px-5 py-3 text-sm font-semibold "+(view===id?"bg-slate-950 !text-white":"bg-white !text-slate-800")} to={id==="managed"?"/pricing":"/pricing?view="+id}>{label}</Link>)}
 </nav>
}
function Offer({service,monthly=false,compact=false}:{service:CustomService;monthly?:boolean;compact?:boolean}){
const rates=useServiceRates();
 const url=customServiceQuotePath(service.id,"INTL")!;
 const featured=service.id==="cms-crm-website";
 return <article className={"flex min-w-0 flex-col rounded-2xl border p-6 "+(featured?"border-blue-400 bg-blue-50":"border-slate-200 bg-white")}>
 <h3 className="!text-xl font-semibold">{service.name}</h3>
 <p className="my-4 text-2xl font-semibold text-blue-800">{rates.format(service)} USD{monthly?" / month":""}</p>
 <p className="mb-5 leading-7 text-slate-700">{service.summary}</p>
 {!compact&&<ul className="mb-6 list-disc space-y-2 pl-5 text-sm text-slate-700">{service.scope.map(item=><li key={item}>{item}</li>)}</ul>}
 <Link className="mt-auto self-start rounded-full bg-blue-700 px-5 py-3 text-sm font-semibold !text-white" to={url} onClick={()=>trackPublicEvent({eventType:"sales_cta_clicked",label:service.name,target:url})}>{compact?"Request this service":"Discuss your project"}</Link></article>
}
export function OfferMenu({individual=false}:{individual?:boolean}){
 const grid="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3";
 return <div className="space-y-14 pb-12">
 <header className="max-w-3xl">
 <p className="mb-4 text-sm font-bold uppercase tracking-widest text-blue-700">{individual?"Individual services":"Custom websites"} · One-time projects</p>
 <h1 className="!text-4xl font-semibold tracking-tight sm:!text-5xl">{individual?"What needs fixing on your website?":"A website built around how you work."}</h1>
 <p className="mt-5 text-lg leading-8 text-slate-700">{individual?"Choose a focused update for your existing site. Send the page URL and describe the change you want. We’ll confirm the fee and turnaround before work begins.":"Show your work, collect better enquiries and track quotes through to a sale. Choose WordPress for easy editing or a custom build for more complex workflows."}</p>
 <div className="mt-6 flex flex-wrap gap-5 items-center"><Link className="c27-button" to={individual?"/book-demo?product=custom-wordpress&market=INTL&source=services":"/book-demo?product=custom-wordpress&market=INTL&source=custom-websites"}>{individual?"Describe your task":"Discuss your project"}</Link><Link className="underline" to="/portfolio">View examples</Link></div>
 </header>
 <section><h2>{individual?"One task at a time":"Choose your project"}</h2>
 <p className="mt-3 max-w-3xl">Starting prices in US dollars. You own and pay for hosting, domains and third-party licences separately. We confirm scope, timing and revisions in writing.</p>
 <div className={grid}>{(individual?quickJobServices:mainProjectServices).map(s=><Offer key={s.id} service={s} compact={individual}/>)}</div></section>
 {!individual&&<>
 <section className="rounded-2xl bg-slate-50 p-6 sm:p-9"><h2>From brief to handover</h2>
 <ol className="mt-6 grid gap-6 sm:grid-cols-3">{["Agree the scope, launch date and revision rounds. A 50% deposit books the project.","Review the design and test the working site. Approve the staging version before the next 30%.","Pay the final 20% before handover. Deployment to one agreed environment and editor training are included."].map((v,i)=><li key={v}><strong className="block mb-3 text-blue-700">0{i+1}</strong>{v}</li>)}</ol>
 <p className="mt-6">Your agreement lists the files, access and rights transferred to you, along with any third-party terms.</p></section>
 <section><h2>Optional care after launch</h2><div className={grid}>{recurringServices.map(s=><Offer key={s.id} service={s} monthly/>)}</div></section>
 </>}
 <aside className="border-t pt-8"><h2>Prefer one team to run your website?</h2><p className="my-4">Our managed plans combine setup, hosting, maintenance and monthly edits within the plan allowance.</p><Link className="c27-button" to="/pricing">Compare managed plans</Link></aside>
 </div>
}
