import { publicAuditDescription } from "../lib/publicAuditDescriptions";
import React from "react";
import { demoDesign } from "../lib/demoDesignProfiles";
import "../styles/demoDesigns.css";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { portfolioSeoTitle } from "../lib/publicSeoTitles";
import { ArrowLeft, ArrowRight, ArrowUpRight, Monitor, Smartphone } from "lucide-react";
import { TemplatePreviewThumbnail } from "./TemplatePreviewThumbnail";
import { trackPublicEvent } from "../lib/publicTracking";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";
import { useStudioPortfolioCatalog, useStudioPortfolioStatus } from "../lib/studioShowcaseCms";
import { PortfolioShowcaseVisual } from "./PortfolioShowcaseVisual";
import { portfolioDemoSlug } from "../lib/studioInteractiveDemos";

import { type StudioShowcase } from "../lib/studioShowcaseDefaults";
export { STUDIO_SHOWCASES, type StudioShowcase } from "../lib/studioShowcaseDefaults";
export function StudioShowcaseVisual({study,compact=false}:{study:StudioShowcase,compact?:boolean}){
 return <div className="c27-visual" style={{background:study.colour}}><div className="c27-rendered"><TemplatePreviewThumbnail templateId={study.id} templateName={study.title} className={compact?"h-[218px]":"h-[340px] sm:h-[440px]"}/></div></div>
}
function LiveStudyPreview({path,title}:{path:string;title:string}) {
  const [device,setDevice]=React.useState<"desktop"|"mobile">("desktop");
  return <section aria-label={title+" live website"} data-testid="study-live-preview" className="overflow-hidden rounded-xl border border-slate-300 bg-[#e9eef3]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-white px-4 py-3">
      <div className="flex flex-wrap gap-2" aria-label="Preview viewport">
        <button type="button" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")} className={"inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold "+(device==="desktop"?"bg-[#17334b] !text-white":"bg-white !text-slate-800")}><Monitor size={16} aria-hidden="true"/>Desktop</button>
        <button type="button" aria-pressed={device==="mobile"} onClick={()=>setDevice("mobile")} className={"inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold "+(device==="mobile"?"bg-[#17334b] !text-white":"bg-white !text-slate-800")}><Smartphone size={16} aria-hidden="true"/>Mobile</button>
      </div>
      <Link to={path} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold !text-[#1741ed]" target="_blank" rel="noopener noreferrer">Open full website <ArrowUpRight size={16} aria-hidden="true"/></Link>
    </div>
    <div className="p-2 sm:p-4">
      <iframe data-testid="study-live-frame" title={title+" — interactive website demo"} src={path} className="mx-auto block h-[680px] w-full rounded-md border border-slate-300 bg-white sm:h-[760px]" style={{maxWidth:device==="mobile"?390:"100%"}} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/>
    </div>
    <p className="px-4 pb-4 text-xs leading-5 !text-slate-600">Demo interactions do not submit bookings or transactions.</p>
  </section>;
}
export default function StudioCaseStudyDetail() {
  const { slug } = useParams();
  const catalog = useStudioPortfolioCatalog();
  const contentStatus = useStudioPortfolioStatus();
  const study = catalog.find((item) => item.slug === slug && item.published);
  if (!study && contentStatus !== "ready") return <div className="brand-public min-h-screen bg-[#f8f8f5]"><PublicSiteHeader/><main className="brand-shell py-24" aria-live="polite"><h1 className="c27-section-title">{contentStatus === "pending" ? "Website sample" : "Website sample temporarily unavailable."}</h1><p className="mt-4 text-slate-600">{contentStatus === "pending" ? "Retrieving the published design details…" : "The catalogue could not be reached. Please retry."}</p>{contentStatus === "unavailable" && <button type="button" onClick={()=>window.location.reload()} className="c27-button mt-6">Retry</button>}<Link to="/examples" className="c27-quiet mt-6">Browse the portfolio →</Link></main><PublicSiteFooter/></div>;
  if (!study) return <div className="brand-public min-h-screen bg-[#f8f8f5]"><Helmet><title>Sample Not Found | Bennie Studio</title><meta name="robots" content="noindex,nofollow" /></Helmet><PublicSiteHeader/><main className="brand-shell py-24"><h1 className="c27-section-title">Website sample not found.</h1><p className="mt-4 text-slate-600">This design may be unpublished or no longer available.</p><Link to="/examples" className="c27-quiet mt-6">Browse the portfolio →</Link></main><PublicSiteFooter/></div>;
  const activeDemoSlug = portfolioDemoSlug(study.slug,study.livePreviewSlug);
  const previewPath = activeDemoSlug ? "/case-studies/showcase/" + activeDemoSlug + "/preview" : "";
  return <div className="brand-public c27-public sfn-study-page min-h-screen bg-[#f8f8f5]" data-study-layout={demoDesign(study.slug).layout} style={{"--sfn-study-accent":study.category === "Healthcare" ? "#4e877c" : study.category === "Home services" ? "#bd7e4b" : study.category === "Beauty & wellness" ? "#aa788b" : "#7776ab"} as React.CSSProperties}>
    <Helmet>
      <title>{portfolioSeoTitle(study.slug, study.title)}</title>
      <meta name="description" content={study.slug==="tuition-centre"?"Explore a sample tuition centre website by Bennie Studio, designed to present classes, build parent trust and make trial class enquiries easier.":publicAuditDescription("/case-studies/showcase/" + study.slug, study.challenge || study.headline)}/>
      <link rel="canonical" href={"https://app.bennietay.com/case-studies/showcase/" + study.slug}/>
      {(study.coverImage || study.desktopImage) && <meta property="og:image" content={study.coverImage || study.desktopImage}/>}
    </Helmet>
    <PublicSiteHeader/>
    <main>
      <section className="c27-editorial sfn-study-intro">
        <div className="brand-shell py-12 sm:py-20">
          <Link to="/examples" className="c27-quiet"><ArrowLeft size={16}/> All examples</Link>
          <div className="mt-10 max-w-4xl">
            <div>
              <p className="sfn-study-kicker">{study.category} / {study.style}</p>
              <h1 data-testid="study-title" className="c27-major mt-5">{study.title}</h1>
              {study.headline&&study.headline!==study.title&&<p data-testid="study-subtitle" className="mt-4 text-xl font-semibold leading-snug sm:text-2xl">{study.headline}</p>}
              <p className="mt-6 text-base leading-8 text-[#525b66]">{study.challenge}</p>
              <span className="mt-3 inline-block rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">Sample</span><p className="mt-2 text-sm leading-6 text-slate-600">Illustrative design concept, not a claimed client commission or business result.</p>
              <div className="mt-8 flex flex-wrap gap-4">
                {previewPath && <Link to={previewPath} className="c27-button" onClick={() => trackPublicEvent({eventType:"showcase_live_preview_clicked",label:study.title,target:previewPath,metadata:{showcase:study.slug}})}>Explore interactive demo <ArrowUpRight size={18}/></Link>}
                <Link to={"/generate-preview?industry=" + encodeURIComponent(study.industry)} className={previewPath ? "c27-quiet" : "c27-button"}>Get a preview for my business <ArrowRight size={16}/></Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="border-y border-slate-200 bg-white">
        <div className="brand-shell py-10 sm:py-16">
          <p className="text-xs font-bold uppercase tracking-[.18em] !text-[#1741ed]">Website experience</p>
          <h2 className="c27-section-title mt-3">{previewPath?"Try the interactive demo.":"Website design preview."}</h2>
          <div className="mt-6">{previewPath?<LiveStudyPreview key={previewPath} title={study.title} path={previewPath}/>:<><PortfolioShowcaseVisual item={study} priority/><p className="mt-3 text-sm text-slate-600">A live demo has not been published for this sample.</p></>}</div>
        </div>
      </section>
      <section className="brand-shell py-20 sfn-study-decisions">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4"><h2 className="c27-section-title">A website built around the customer's next decision.</h2></div>
          <div className="lg:col-span-8">
            {([["01","The business challenge",study.challenge],["02","Our design approach",study.approach],["03","Primary enquiry goal",study.goal]] as const).map(([num,title,body]) =>
              <div key={num} className="c27-decision"><span>{num}</span><div><h3>{title}</h3><p>{body}</p></div></div>)}
            <div className="c27-decision"><span>04</span><div><h3>Website structure</h3><div className="mt-4 flex flex-wrap gap-2">{(study.sections || []).map((section) => <span className="c27-chip" key={section}>{section}</span>)}</div></div></div>
          </div>
        </div>
      </section>
      <section className="c27-bottom"><div className="brand-shell grid gap-7 py-16 lg:grid-cols-[1fr_auto] lg:items-center"><div><h2>Make this approach your own.</h2><p className="mt-3 !text-white/80">Explore a free website direction for your business, then review managed hosting and ongoing support.</p></div><Link to={"/generate-preview?industry=" + encodeURIComponent(study.industry)} className="c27-button !bg-white !text-[#172033]">Get my free preview <ArrowRight size={18}/></Link></div></section>
    </main>
    <PublicSiteFooter/>
  </div>;
}
