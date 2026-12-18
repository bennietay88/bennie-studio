import "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Globe2, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { ManagedWebsiteVisual } from "./ManagedWebsiteVisual";
import type { PlatformCmsPage } from "../lib/platformSiteCms";
import { Pricing } from "./Pricing";
import { StudioEmailOptIn } from "./StudioEmailOptIn";
import { trackPublicEvent } from "../lib/publicTracking";
import "../styles/studioSales.css";
import "../styles/studioSalesRefinements.css";
import "../styles/studioSalesRound1.css";

const salesLink=(label:string,target:string)=>()=>trackPublicEvent({eventType:"sales_cta_clicked",label,target});

const serviceFaqs=[
  ["Is this a one-time website project or an ongoing service?","Bennie Studio sells managed website plans. Setup covers the initial build; the recurring plan covers hosting, maintenance and the support specified in your agreement. Your first payment includes setup and month one; service bills monthly after that."],
  ["Will my website be different from the other examples?","Yes. The built-in designs provide a starting structure, but your final pages depend on your services, content, brand assets, approved evidence and the agreed scope. "],
  ["Do you write the content and source images?","We help plan content and guide your messaging within the plan scope. You provide accurate business details, approvals and any essential proof. Additional copywriting, bespoke photography or integrations can require separate scoping."],
  ["What happens after the website launches?","Your plan determines the included updates, turnaround targets and support. Hosting and agreed maintenance remain managed during your subscription."],
  ["Can I try the website preview without paying?","Yes. The initial website direction is free and requires no payment card. It is a preview, not a finished production website or a trial of the paid service. Starting a plan charges setup plus the first service month; monthly billing follows."],
];

function SalesFaqs({questions=serviceFaqs,heading="Questions before you begin?"}:{questions?:string[][];heading?:string}){
  return <section className="s28-faq brand-shell" aria-labelledby="s28-faq-title">
    <div className="s28-faq-intro"><h2 id="s28-faq-title">{heading}</h2><p>Useful answers before you decide. <Link to="/book-demo" onClick={salesLink("Sales FAQ consultation","/book-demo")}>Talk to the studio <ArrowUpRight size={14}/></Link></p></div>
    <div className="s28-faq-questions">{questions.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={19} aria-hidden="true"/></summary><p>{a}</p></details>)}</div>
  </section>
}
const websiteItems=[
  ["01","Discovery & positioning","Get the fundamentals right before building.","The offer, your customer, your competitors and the decision someone needs to make on your website.","A clearer page hierarchy and messaging direction."],
  ["02","Website design & launch","Make the right impression—and a useful next step.","Responsive page designs, service content structure, enquiry actions and agreed integrations, with human review before launch.","An approved, ready-to-use website within the selected plan scope."],
  ["03","Hosting & ongoing care","Avoid the website becoming another job on your list.","Managed hosting, routine maintenance and a defined allowance for updates and support, according to your plan.","One accountable service relationship after go-live."],
] as const;

export function ServicesSalesPage({ cmsPage }: { cmsPage?: PlatformCmsPage }){
 return <main id="main-content" className="bs-sales bs-sales-services s31-sales">
  <section className="s28-hero s28-services-hero s31-services-hero" aria-labelledby="s28-services-title">
   <div className="brand-shell s28-services-layout">
    <div className="s28-services-copy">
     <h1 id="s28-services-title">{cmsPage?.heroTitle || <>A professional website, without the technical workload.</>}</h1>
     <p className="s28-large-copy">{cmsPage?.heroDescription || "Strategy, design, build and ongoing care—so the right customers understand your offer and know what to do next."}</p>
     <div className="s28-hero-actions">
      <Link to={cmsPage?.primaryCtaHref || "/generate-preview"} onClick={salesLink("Services hero free preview",cmsPage?.primaryCtaHref || "/generate-preview")} className="s28-button">{cmsPage?.primaryCtaLabel || "Get your free website preview"} <ArrowUpRight size={19}/></Link>
      <Link to="/pricing" onClick={salesLink("Services hero pricing","/pricing")} className="s28-text-link">See plans & pricing <ArrowRight size={17}/></Link>
     </div>
     <p className="s28-tiny-note"><Check size={14}/> Free initial direction. No card required. No obligation to proceed.</p>
    </div>
    <ManagedWebsiteVisual />
   </div>
  </section>

  <section className="s28-strip" aria-label="Website service overview"><div className="brand-shell">
    <span>DESIGNED FOR BUSINESSES</span><div><MonitorSmartphone size={18}/> Responsive website design</div><div><Globe2 size={18}/> Build & technical launch</div><div><ShieldCheck size={18}/> Managed hosting & support</div>
   </div></section>

  <section className="s31-outcomes" aria-labelledby="s31-outcomes-title">
   <div className="brand-shell s31-outcomes-layout">
    <div className="s31-outcome-lead">
     <span className="s31-eyebrow">The outcome we're working toward</span>
     <h2 id="s31-outcomes-title">Make it easy to understand your business—and easier to enquire.</h2>
     <p>Help customers understand your offer, trust your business and take the next step.</p>
    </div>
    <div className="s31-outcome-stack">
     {[
      ["01","Clarity","Explain services and who they are for, without burying the message."],
      ["02","Credibility","Present genuine team details, work, policies and proof you can substantiate."],
      ["03","Action","Make a call, booking, WhatsApp enquiry or quote request obvious."],
     ].map(([num,title,copy])=><div className="s31-outcome-row" key={num}><span>{num}</span><div><h3>{title}</h3><p>{copy}</p></div><ArrowUpRight size={21} aria-hidden="true"/></div>)}
    </div>
   </div>
  </section>

  <section className="s28-service-chapters" aria-labelledby="s28-service-chapters-title">
   <div className="brand-shell">
    <div className="s28-chapters-top"><h2 id="s28-service-chapters-title">What we deliver, from the first brief to ongoing care.</h2><p>Three connected parts of one managed website service. The exact number of pages, revisions and updates depends on the plan you select.</p></div>
    {websiteItems.map(([n,eyebrow,title,copy,result],idx)=><article className="s28-chapter" key={n}><span className="s28-chapter-number">{n} / 03</span><div><p className="s28-kicker">{eyebrow}</p><h3>{title}</h3></div><div className="s28-chapter-body"><p>{copy}</p><div><Check size={17}/> {result}</div></div></article>)}
    <div className="s28-chapter-footer"><Link to="/pricing" onClick={salesLink("Services compare plan scopes","/pricing")} className="s28-button">Compare what's included in each plan <ArrowRight size={18}/></Link><span>Clear setup costs and monthly billing before checkout.</span></div>
   </div>
  </section>


  <section className="s31-services-close">
   <div className="brand-shell s31-services-close-layout">
    <div><p className="s31-eyebrow">Start without a commitment</p><h2>See a direction for your business before choosing a plan.</h2></div>
    <div><p>See a free preview, then choose your plan and confirm the scope.</p>
     <Link to="/generate-preview" onClick={salesLink("Services final preview","/generate-preview")} className="s28-button">Get your free website preview <ArrowUpRight size={18}/></Link>
     <p className="s31-quiet-note">No card required for the preview.</p>
    </div>
   </div>
  </section>
  <SalesFaqs/>
 </main>
}

const pricingFaqs=[
 ["Is the setup fee separate from the monthly fee?","Yes. The one-time setup fee covers the initial website build. The first payment includes setup and the first month of service; the recurring monthly fee is billed after that. Prices are before applicable taxes."],
 ["Can I start without paying?","Yes. You can create a preliminary website preview without a payment card. It does not reserve a paid service or guarantee a finished website."],
 ["Are search rankings or leads guaranteed?","No leads, rankings or sales are guaranteed."],
 ["Can I change or cancel my plan?","Plans bill month-to-month. Review the cancellation notice period and applicable change terms before payment. Any changes are subject to your selected service agreement."],
];

export function WebsiteBuilderSalesPage(){
 return <main id="main-content" className="bs-sales bs-sales-services s31-sales">
  <section className="s28-hero s28-services-hero s31-services-hero" aria-labelledby="website-builder-title">
   <div className="brand-shell s28-services-layout">
    <div className="s28-services-copy"><p className="s31-eyebrow">Build your own website</p><h1 id="website-builder-title">Your website, built by you.</h1><p className="s28-large-copy">Use the Bennie Studio website builder to create and manage your business website in your account. Choose a design, shape your pages and content, preview your site and publish it when it is ready.</p><div className="s28-hero-actions"><Link to="/signup" className="s28-button">Start Building Your Website <ArrowUpRight size={19}/></Link><Link to="/templates" className="s28-text-link">Explore templates <ArrowRight size={17}/></Link></div><p className="s28-tiny-note">Already have an account? <Link to="/login" className="font-semibold underline">Log in</Link>.</p></div>
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:p-5"><img src="/images/design-directions/editorial-premium-desktop.webp" alt="Example website design direction available to explore" className="w-full rounded-xl"/><p className="px-2 pb-1 pt-3 text-xs font-medium text-slate-500">Example website direction. Browse the full collection before you start.</p></div>
   </div>
  </section>
  <section className="brand-shell py-12 sm:py-16" aria-labelledby="builder-flow-title"><p className="s31-eyebrow">A clear path from idea to live website</p><h2 id="builder-flow-title" className="mt-3">Create, preview and publish from your account.</h2><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[["01","Choose a starting point","Browse available website designs and start with one that fits your business."],["02","Shape your pages","Customise your website pages and business content in the editor."],["03","Preview your site","Review the website before you publish it."],["04","Publish and manage","Publish your website and return to your account to manage it."]].map(([n,title,copy])=><article key={n} className="bt-premium-card p-5"><span className="text-xs font-bold text-blue-700">{n}</span><h3 className="mt-3 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{copy}</p></article>)}</div><div className="mt-8 flex flex-wrap gap-4"><Link to="/signup" className="c27-button">Start Building Your Website <ArrowRight className="ml-2 h-4 w-4"/></Link><Link to="/pricing" className="c27-quiet">Compare managed website plans <ArrowRight className="ml-2 h-4 w-4"/></Link></div></section>
  <section className="brand-shell pb-14"><div className="rounded-2xl bg-slate-950 p-7 text-white sm:p-10"><p className="text-xs font-bold uppercase tracking-widest text-blue-200">Prefer a done-for-you service?</p><h2 className="mt-3 max-w-2xl text-3xl font-semibold text-white">Let Bennie Studio handle the website for you.</h2><p className="mt-3 max-w-2xl leading-7 text-slate-200">Explore managed website plans for design, build, launch and ongoing care within an agreed plan scope.</p><Link to="/services" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-950">Explore Managed Websites <ArrowRight className="ml-2 h-4 w-4"/></Link></div></section>
 </main>
}

export function PricingSalesPage({ cmsPage }: { cmsPage?: PlatformCmsPage }){
 return <main id="main-content" className="bs-sales bs-sales-pricing s31-sales">
  <section className="s28-pricing-hero">
   <div className="brand-shell">
    <div className="s28-pricing-hero-grid"><div className="s28-pricing-hero-content"><p className="s31-eyebrow">Transparent website plans</p>
     <h1>{cmsPage?.heroTitle || <>Choose how you want to build and manage your website.</>}</h1>
     <p>{cmsPage?.heroDescription || "Use the Bennie Studio website builder to create your own site, or choose a managed plan and let the studio handle the work. Compare the published managed plan fees and scope below."}</p>
     <div className="s28-pricing-hero-links"><a href="#plans" className="s28-button" onClick={salesLink("Pricing hero compare","/pricing#plans")}>Compare the plans <ArrowRight size={18}/></a><Link to="/generate-preview" className="s28-text-link" onClick={salesLink("Pricing hero preview","/generate-preview")}>Try a free website preview <ArrowUpRight size={17}/></Link></div>
    </div>
    <div className="s31-pricing-decision" aria-label="Illustration of four managed website service levels">
      <div className="s31-pricing-decision-label">Two common starting points</div>
      <div className="s31-pricing-path s31-pricing-path-primary"><span>01 / A managed presence</span><strong>Get the essentials live.</strong><p>Professional pages, clearer enquiries and ongoing website care.</p></div>
      <div className="s31-pricing-path"><span>02 / Grow with purpose</span><strong>Build on that foundation.</strong><p>Expand content, conversion work and growth support by plan.</p></div>
      <div className="s31-pricing-decision-footer">Two further options for personal profiles or expanded partnerships are compared below.</div>
    </div></div>
    <div className="s28-pricing-trust"><div><Check size={17}/> Setup + recurring costs visible</div><div><Check size={17}/> Setup + first month shown</div><div><Check size={17}/> Secure checkout after review</div></div>
   </div>
  </section>
  <section className="brand-shell py-10" aria-labelledby="builder-pricing-title"><article className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8"><div><p className="s31-eyebrow">Option 1 · Build your own</p><h2 id="builder-pricing-title" className="mt-2 text-2xl font-semibold">Website Builder</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Create and manage your site through your Bennie Studio account. A separate website-builder subscription price is not listed in this public pricing catalogue.</p></div><Link to="/website-builder" className="c27-button">Explore the Website Builder <ArrowRight className="ml-2 h-4 w-4"/></Link></article></section>
  <section className="s28-pricing-body">
   <div className="brand-shell pt-10"><p className="s31-eyebrow">Option 2 · Let us manage it</p><h2 className="mt-2 text-2xl font-semibold">Managed Website subscriptions</h2><p className="mt-2 max-w-2xl text-sm text-slate-600">Compare the setup fee, monthly service, plan scope and terms before choosing.</p></div>
   <Pricing hideIntro editorial />
  </section>
  <section className="s28-pricing-explain s31-pricing-explain"><div className="brand-shell"><div className="s28-intro-grid"><div><h2>Understand what's included, and what needs separate scoping.</h2></div><div><p>We want you to understand the service before making a purchase. Plan scope, delivery targets and ongoing changes are defined; advertising spend, custom applications and other out-of-scope work aren't automatically included.</p><Link to="/terms" className="s28-text-link">Read service terms <ArrowUpRight size={17}/></Link></div></div>
   <div className="s28-explain-grid">{[
    ["01","The initial build","Planning, design, agreed pages, revisions and launch work within your plan's scope."],
    ["02","The monthly service","Managed hosting, routine maintenance and the plan's specific ongoing update/support allowance."],
    ["03","Additional work","Special integrations, extensive new content, ad campaigns or work beyond plan allowances need separate scoping."],
   ].map(([n,t,d])=><article key={n}><span>{n}</span><h3>{t}</h3><p>{d}</p></article>)}</div>
  </div></section>
  <section className="brand-shell s31-pricing-optin" aria-label="Optional website checklist">
    <details className="s31-pricing-optin-details">
     <summary><span><strong>Not ready to choose?</strong><span>Get the optional website checklist by email instead.</span></span><span className="s31-optin-toggle" aria-hidden="true">+</span></summary>
     <div className="s31-optin-form"><StudioEmailOptIn sourcePage="/pricing" title="Get the free website checklist" description="Occasional practical website advice. Signing up is optional and unrelated to requesting a free preview." /></div>
    </details>
  </section>
  <section className="brand-shell py-12" aria-labelledby="website-ownership"><div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"><h2 id="website-ownership" className="text-2xl font-semibold">What you keep</h2><div className="mt-5 grid gap-4 sm:grid-cols-3"><div><h3 className="font-semibold">Your domain</h3><p className="mt-1 text-sm text-slate-600">You keep control of your domain.</p></div><div><h3 className="font-semibold">Your content</h3><p className="mt-1 text-sm text-slate-600">Your supplied content, logos and images, subject to third-party rights.</p></div><div><h3 className="font-semibold">Your website export</h3><p className="mt-1 text-sm text-slate-600">Download a portable static website from your account before your service ends.</p></div></div><p className="mt-5 text-sm text-slate-600">Platform code and proprietary tools are not included. Dynamic features must be reconnected when moving. <Link to="/terms" className="underline">Read the terms</Link>.</p></div></section>
  <SalesFaqs questions={pricingFaqs} heading="Understand your plan before committing." />
  <section className="s28-pricing-end"><div className="brand-shell"><h2>{cmsPage?.finalCtaTitle || <>Start by seeing what your <em>business could look like.</em></>}</h2><p>{cmsPage?.finalCtaDescription || "The first direction is free. Review it before choosing whether a managed website makes sense."}</p><div className="flex flex-wrap items-center gap-5"><Link to={cmsPage?.primaryCtaHref || "/generate-preview"} onClick={salesLink("Pricing bottom free preview",cmsPage?.primaryCtaHref || "/generate-preview")} className="s28-button s28-button-white">{cmsPage?.primaryCtaLabel || "Get your free website preview"} <ArrowUpRight size={18}/></Link><Link to="/book-demo" onClick={salesLink("Pricing bottom consult","/book-demo")} className="s28-text-link">Prefer to speak first? <ArrowRight size={17}/></Link></div></div></section>
 </main>
}
