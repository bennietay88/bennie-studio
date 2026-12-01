import React from "react";
import { demoDesign } from "../lib/demoDesignProfiles";
import "../styles/demoDesigns.css";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { TemplatePreviewThumbnail } from "./TemplatePreviewThumbnail";
import { trackPublicEvent } from "../lib/publicTracking";
import { PublicSiteHeader, PublicSiteFooter } from "./PublicSiteChrome";
import { useStudioPortfolioCatalog, useStudioPortfolioStatus } from "../lib/studioShowcaseCms";
import { PortfolioShowcaseVisual } from "./PortfolioShowcaseVisual";
import { portfolioDemoSlug } from "../lib/studioInteractiveDemos";

import { STUDIO_SHOWCASES, type StudioShowcase } from "../lib/studioShowcaseDefaults";
export { STUDIO_SHOWCASES, type StudioShowcase } from "../lib/studioShowcaseDefaults";
export function StudioShowcaseVisual({study,compact=false}:{study:StudioShowcase,compact?:boolean}){
 return <div className="c27-visual" style={{background:study.colour}}><div className="c27-rendered"><TemplatePreviewThumbnail templateId={study.id} templateName={study.title} className={compact?"h-[218px]":"h-[340px] sm:h-[440px]"}/></div></div>
}
export default function StudioCaseStudyDetail() {
  const { slug } = useParams();
  const catalog = useStudioPortfolioCatalog();
  const contentStatus = useStudioPortfolioStatus();
  const study = catalog.find((item) => item.slug === slug && item.published);
  if (!study && contentStatus !== "ready") return <div className="brand-public min-h-screen bg-[#f8f8f5]"><PublicSiteHeader/><main className="brand-shell py-24" aria-live="polite"><h1 className="c27-section-title">{contentStatus === "pending" ? "Design study" : "Design study temporarily unavailable."}</h1><p className="mt-4 text-slate-600">{contentStatus === "pending" ? "Retrieving the published design details…" : "The catalogue could not be reached. Please retry."}</p>{contentStatus === "unavailable" && <button type="button" onClick={()=>window.location.reload()} className="c27-button mt-6">Retry</button>}<Link to="/case-studies" className="c27-quiet mt-6">Browse the portfolio →</Link></main><PublicSiteFooter/></div>;
  if (!study) return <div className="brand-public min-h-screen bg-[#f8f8f5]"><PublicSiteHeader/><main className="brand-shell py-24"><h1 className="c27-section-title">Design study not found.</h1><p className="mt-4 text-slate-600">This design may be unpublished or no longer available.</p><Link to="/case-studies" className="c27-quiet mt-6">Browse the portfolio →</Link></main><PublicSiteFooter/></div>;
  const activeDemoSlug = portfolioDemoSlug(study.slug,study.livePreviewSlug);
  const previewPath = activeDemoSlug ? "/case-studies/showcase/" + activeDemoSlug + "/preview" : "";
  return <div className="brand-public c27-public sfn-study-page min-h-screen bg-[#f8f8f5]" data-study-layout={demoDesign(study.slug).layout} style={{"--sfn-study-accent":study.category === "Healthcare" ? "#4e877c" : study.category === "Home services" ? "#bd7e4b" : study.category === "Beauty & wellness" ? "#aa788b" : "#7776ab"} as React.CSSProperties}>
    <Helmet>
      <title>{study.title} Website Concept | Bennie Studio Portfolio</title>
      <meta name="description" content={study.challenge || study.headline}/>
      <link rel="canonical" href={"https://app.bennietay.com/case-studies/showcase/" + study.slug}/>
      {(study.coverImage || study.desktopImage) && <meta property="og:image" content={study.coverImage || study.desktopImage}/>}
    </Helmet>
    <PublicSiteHeader/>
    <main>
      <section className="c27-editorial sfn-study-intro">
        <div className="brand-shell py-12 sm:py-20">
          <Link to="/case-studies" className="c27-quiet"><ArrowLeft size={16}/> All design studies</Link>
          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="sfn-study-kicker">{study.category} / {study.style} / STUDIO CONCEPT</p>
              <h1 className="c27-major mt-5">{study.headline || study.title}</h1>
              <p className="mt-6 text-base leading-8 text-[#525b66]">{study.challenge}</p>
              <p className="mt-3 text-sm font-medium text-[#566273]">Illustrative design concept, not a claimed client commission or business result.</p>
              <div className="mt-8 flex flex-wrap gap-4">
                {previewPath && <Link to={previewPath} className="c27-button" onClick={() => trackPublicEvent({eventType:"showcase_live_preview_clicked",label:study.title,target:previewPath,metadata:{showcase:study.slug}})}>Explore interactive demo <ArrowUpRight size={18}/></Link>}
                <Link to={"/generate-preview?industry=" + encodeURIComponent(study.industry)} className={previewPath ? "c27-quiet" : "c27-button"}>Get a preview for my business <ArrowRight size={16}/></Link>
              </div>
            </div>
            <div className="min-w-0 lg:col-span-7">
              <div className="sfn-study-art"><div className="sfn-study-art-title"><span>BENNIE / VISUAL STUDIES</span><span>{study.category.toUpperCase()}</span></div><div className="sfn-study-art-window"><PortfolioShowcaseVisual item={study} priority/></div><div className="sfn-study-art-bottom"><span>INDUSTRY-LED CREATIVE DIRECTION</span><span>01 / CONCEPT</span></div></div>
            </div>
          </div>
        </div>
      </section>
      {(study.desktopImage || study.mobileImage) && <section className="border-y border-slate-200 bg-white">
        <div className="brand-shell py-16 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#1741ed]">Visual walkthrough</p>
          <h2 className="c27-section-title mt-4">See the design across devices.</h2>
          <div className="mt-9 grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,.35fr)]">
            {study.desktopImage && <div data-testid="study-desktop-screenshot" className="min-w-0"><div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-bold">Desktop</h3><a href={study.desktopImage} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-indigo-700 underline">View full image</a></div>
              <div className="max-h-[720px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50"><img src={study.desktopImage} alt={study.imageAlt || study.title + " desktop website screenshot"} loading="lazy" decoding="async" className="block h-auto w-full"/></div></div>}
            {study.mobileImage && <div data-testid="study-mobile-screenshot" className="min-w-0"><div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-bold">Mobile</h3><a href={study.mobileImage} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-indigo-700 underline">View full image</a></div>
              <div className="mx-auto max-h-[720px] max-w-[390px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50"><img src={study.mobileImage} alt={study.title + " mobile website screenshot"} loading="lazy" decoding="async" className="block h-auto w-full"/></div></div>}
          </div>
        </div>
      </section>}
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
