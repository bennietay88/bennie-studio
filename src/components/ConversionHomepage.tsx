import {useServiceRates} from "../lib/useServiceRates";
import "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, Globe2, MonitorSmartphone, ShieldCheck, Sparkles } from "lucide-react";
import { StudioProcessTimeline } from "./StudioFieldNotes";
import { StudioSignatureStage, StudioSelectedWork } from "./StudioCreativeShowcase";
import { StudioComparisonDemo } from "./InteractiveSiteSections";
import { STUDIO_SHOWCASES } from "../lib/studioShowcaseDefaults";
import { useStudioShowcaseCatalog } from "../lib/studioShowcaseCms";
import "../styles/conversionHomepage.css";

/** Editorial sales layout with concise copy and interactive design demonstrations. */
export function ConversionHomepage({ onCta }: { onCta: (path: string, label: string) => void }) {
const rates=useServiceRates();
  const cta = (label: string) => onCta("/generate-preview", label);
  const showcases = useStudioShowcaseCatalog(STUDIO_SHOWCASES);
  return (
    <div className="conversion-home sfn-home">
      <section className="c26-hero sfn-hero" aria-labelledby="c26-title">
        <div className="c26-hero-grid brand-shell">
          <div className="c26-hero-copy">
            <h1 id="c26-title">Your website, built and managed for you.</h1>
            <p className="c26-intro">Show customers your work and make it easy to request a quote. We handle design, hosting, maintenance and updates within your plan.</p>
            <div className="c26-actions">
              <Link className="c26-button c26-button-blue" to="/generate-preview">Get my free website preview <ArrowUpRight aria-hidden="true" size={19} /></Link>
              <Link className="c26-quiet-link" to="/pricing">Compare managed plans <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
          <StudioSignatureStage studies={showcases}/>
        </div>
      </section>

      <section className="brand-shell py-12 sm:py-16" aria-labelledby="website-options-title">
        <div className="mx-auto max-w-3xl text-center"><h2 id="website-options-title">Choose how you want your website handled</h2><p className="mt-3 text-slate-600">Choose ongoing care or a one-time build with handover.</p></div>
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          <article className="bt-premium-card flex flex-col border-blue-200 bg-blue-50/40 p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-wider text-blue-700">Recommended for busy businesses</p><h3 className="mt-2 text-2xl font-semibold">Managed Websites</h3><p className="mt-3 text-slate-600">We plan, design, launch, host and maintain your website, with a clear customer enquiry path and defined support.</p><Link to="/services" className="c27-button mt-6 self-start">Explore Managed Websites <ArrowRight className="ml-2 h-4 w-4"/></Link></article>
          <article className="bt-premium-card flex flex-col p-6 sm:p-8"><h3 className="text-2xl font-semibold">Custom Websites</h3><p className="mt-3 text-slate-600">Need your own WordPress site, a quote workflow or a sales dashboard? Projects start at {rates.projects} USD with handover to your team.</p><Link to="/custom-websites" className="c27-quiet mt-6 self-start">Explore custom projects <ArrowRight size={16}/></Link></article><Link className="underline md:col-span-2" to="/services?view=individual">Already have a site? Individual tasks from {rates.tasks} USD</Link>
        </div>
      </section>

      <section className="c26-value" aria-labelledby="c26-value-title">
        <div className="brand-shell c26-value-grid">
          <div><h2 id="c26-value-title">More than a beautiful website.</h2></div>
          <p className="c26-value-description">Clear messaging, a credible presence and easy ways for customers to contact you.</p>
          <div className="c26-value-items">
            {[
              [Globe2,"Clear messaging","Explain what you do."],
              [MonitorSmartphone,"Built for every screen","Mobile and desktop ready."],
              [ShieldCheck,"Hosting and updates","We handle ongoing care."],
              [Sparkles,"Focused enquiry paths","Make contact easy."],
            ].map(([Icon,title,detail]:any)=><div className="c26-value-item" key={title}><Icon size={23} strokeWidth={1.5} aria-hidden="true"/><h3>{title}</h3><p>{detail}</p></div>)}
          </div>
        </div>
      </section>


      <StudioSelectedWork studies={showcases}/>
      <StudioComparisonDemo />

      <section className="c27-studio-proof" aria-labelledby="c27-proof-title">
        <div className="brand-shell c27-studio-proof-layout">
          <div className="c27-proof-copy">
            <p className="c27-kicker">Meet the studio</p>
            <h2 id="c27-proof-title">A real person behind the work.</h2>
            <div className="c27-founder-byline">
              <div className="c27-founder-avatar" aria-hidden="true">BT</div>
              <div><strong>Bennie Tay</strong><span>Founder, Bennie Studio</span></div>
            </div>
            <p>A hands-on studio for businesses that want a professional website and ongoing support.</p>
            <div className="c27-proof-actions">
              <Link to="/about" className="c27-proof-link">Meet Bennie and the studio <ArrowUpRight size={17} aria-hidden="true"/></Link>
            </div>
          </div>
          <div className="c27-proof-visual">
            <div className="c27-proof-browser" aria-label="Visual of the Bennie Studio homepage">
              <div className="c27-browser-bar"><span aria-hidden="true"><i/><i/><i/></span><strong>app.bennietay.com</strong></div>
              <div className="c27-browser-content">
                <div className="c27-browser-brand">B<span> / </span>BENNIE STUDIO <small>WEBSITE DESIGN & CARE</small></div>
                <div className="c27-browser-message"><span>THE STUDIO, IN PRACTICE</span><strong>Websites that earn trust.</strong><p>Design, build, launch and ongoing care for businesses.</p><b>Explore a free website preview ↗</b></div>
                <div className="c27-browser-footer">Real studio website · Browse freely</div>
              </div>
            </div>
            <div className="c27-proof-side-note"><span className="c27-proof-line" aria-hidden="true"/><strong>Built for clarity. Maintained with care.</strong><p>Design, launch and ongoing care.</p></div>
          </div>
        </div>
      </section>

      <section className="c26-process c27-unified-process" aria-labelledby="c26-process-title">
        <div className="brand-shell">
          <div className="c27-process-header">
            <div><p className="c27-kicker">One process, from first idea to ongoing care</p><h2 id="c26-process-title">From free preview to a managed website.</h2></div>
            <p>Review your free preview. Approve the scope, then we build, launch and maintain your website.</p>
          </div>
          <StudioProcessTimeline steps={[
            {number:"01",title:"Share your business",description:"Tell us what you offer and who you want to reach.",detail:"Your business goals guide the design."},
            {number:"02",title:"Review your preview",description:"Explore an initial site direction before paying.",detail:"No card needed for the free preview."},
            {number:"03",title:"Approve, build and launch",description:"Review scope and pricing, then we design, build and launch.",detail:"Confirm fees and terms first."},
            {number:"04",title:"Ongoing website care",description:"We host and maintain your website.",detail:"Support follows your plan."},
          ]} />
          <div className="c27-process-cta"><button onClick={() => cta("Homepage unified process free preview")} className="c26-button c26-button-blue" type="button">Get my free website preview <ArrowUpRight size={18} aria-hidden="true"/></button><Link to="/services" className="c27-proof-link">What is included <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
        </div>
      </section>
    </div>
  );
}
