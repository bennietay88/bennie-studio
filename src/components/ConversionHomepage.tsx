import {projectOfferList} from "../lib/customProjectOffers";
import {packageList} from "../lib/customWebsitePackages";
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
export function ConversionHomepage({ onCta, managedPrice }: { onCta: (path: string, label: string) => void; managedPrice?: string }) {
  const cta = (label: string) => onCta("/generate-preview", label);
  const showcases = useStudioShowcaseCatalog(STUDIO_SHOWCASES);
  return (
    <div className="conversion-home sfn-home">
      <section className="c26-hero sfn-hero" aria-labelledby="c26-title">
        <div className="c26-hero-grid brand-shell">
          <div className="c26-hero-copy">
            <p className="sfn-hero-eyebrow"><span className="sfn-hero-dot" aria-hidden="true"/> YOUR COMPLETE WEBSITE PLATFORM</p>
            <h1 id="c26-title">Your business deserves a website that <em>works for you.</em></h1>
            <p className="c26-intro">Create, launch and manage your business website with Bennie Studio. Build it yourself with our website builder, or let us handle the design, development and ongoing management.</p>
            {managedPrice && <p className="mt-4 text-sm font-semibold">Managed business websites: {managedPrice} before tax.</p>}
            <div className="c26-actions">
              <Link className="c26-button c26-button-blue" to="/signup">Start Building <ArrowUpRight aria-hidden="true" size={19} /></Link>
              <Link className="c26-quiet-link" to="/services">Explore Managed Websites <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
            <p className="mt-3 text-sm leading-relaxed">Already have a website or prefer to speak to a person? <Link to="/book-demo?product=custom-wordpress&market=MY" onClick={(event) => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onCta("/book-demo?product=custom-wordpress&market=MY", "Homepage direct consultation"); } }} className="font-semibold underline underline-offset-4">Book a website consultation</Link>.</p>
            <ul className="c26-assurances" aria-label="What to expect">
              <li><Check size={14} aria-hidden="true" /> No card required</li>
              <li><Check size={14} aria-hidden="true" /> Scope and billing shown up front</li>
              <li><Check size={14} aria-hidden="true" /> Agreed ownership &amp; care</li>
            </ul>
          </div>
          <StudioSignatureStage studies={showcases}/>
        </div>
      </section>

      <section className="brand-shell py-12 sm:py-16" aria-labelledby="website-options-title">
        <div className="mx-auto max-w-3xl text-center"><p className="brand-kicker">Two ways to get online</p><h2 id="website-options-title" className="mt-3">Choose how hands-on you want to be.</h2><p className="mt-3 brand-copy">Use the existing website builder to create and manage your site, or have Bennie Studio take care of the work for you.</p></div>
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          <article className="bt-premium-card flex flex-col p-6 sm:p-8"><p className="brand-kicker">Option 1</p><h3 className="mt-2 text-2xl font-semibold">Build it yourself</h3><p className="mt-3 text-slate-600">Create and manage your business website from your Bennie Studio account. Choose a starting design, edit your pages and content, preview the result and publish when ready.</p><Link to="/website-builder" className="c27-button mt-6 self-start">Explore the Website Builder <ArrowRight className="ml-2 h-4 w-4"/></Link></article>
          <article className="bt-premium-card flex flex-col p-6 sm:p-8"><p className="brand-kicker">Option 2</p><h3 className="mt-2 text-2xl font-semibold">Let us manage it</h3><p className="mt-3 text-slate-600">Bennie Studio handles the website design, build, launch, hosting and ongoing care according to the plan you choose.</p><Link to="/services" className="c27-button mt-6 self-start">Explore Managed Websites <ArrowRight className="ml-2 h-4 w-4"/></Link></article>
        </div>
      </section>

      <section className="brand-shell py-12 sm:py-16" aria-labelledby="custom-offers-title"><p className="brand-kicker text-xs font-semibold uppercase tracking-widest">Custom project options</p><h2 id="custom-offers-title" className="mt-3">Custom websites, scoped around your goals.</h2><p className="mt-3 brand-copy">Quoted one-time projects for larger requirements. Malaysian starting budgets; every final quotation is agreed in writing.</p><div className="mt-6 grid gap-5 md:grid-cols-3">{projectOfferList.map(offer=><article key={offer.id} className="bt-premium-card flex flex-col p-6"><h3 className="text-xl font-semibold">{offer.name}</h3><p className="mt-3 text-2xl font-semibold">From {offer.displayPrice}</p><p className="my-4 text-sm text-slate-600">{offer.summary}</p><Link className="c27-button mt-auto self-start" to={"/book-demo?product=custom-wordpress&market=MY&package="+offer.id}>Discuss {offer.name}</Link></article>)}</div><Link className="c27-quiet mt-6" to="/pricing">Prefer a managed monthly website? Compare plans</Link></section>
      <section className="brand-shell pb-12" aria-labelledby="starter-offers-title"><h2 id="starter-offers-title" className="text-2xl font-semibold">Smaller projects, clearly scoped.</h2><p className="mt-2 text-sm text-slate-600">Existing Malaysian reference packages. Confirm your scope, currency and payment terms in writing before purchase.</p><div className="mt-5 grid gap-4 sm:grid-cols-3">{packageList.map(p=><article key={p.id} className="bt-premium-card flex flex-col p-5"><h3 className="font-semibold">{p.name}</h3><p className="mt-2 text-xl font-semibold">{p.displayPrice} reference</p><p className="my-3 text-sm text-slate-600">{p.pages}</p><Link className="c27-quiet mt-auto self-start" to={"/book-demo?product=custom-wordpress&market=MY&package="+p.id}>Request a written quote <ArrowUpRight size={15} aria-hidden="true"/></Link></article>)}</div></section>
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
          <div className="c27-process-cta"><button onClick={() => cta("Homepage unified process free preview")} className="c26-button c26-button-blue" type="button">See my free website preview <ArrowUpRight size={18} aria-hidden="true"/></button><Link to="/services" className="c27-proof-link">What is included <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
        </div>
      </section>
    </div>
  );
}
