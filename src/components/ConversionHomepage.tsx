import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, Globe2, MonitorSmartphone, ShieldCheck, Sparkles } from "lucide-react";
import { useServiceRates } from "../lib/useServiceRates";
import { StudioProcessTimeline } from "./StudioFieldNotes";
import { StudioSignatureStage, StudioSelectedWork } from "./StudioCreativeShowcase";
import { StudioComparisonDemo } from "./InteractiveSiteSections";
import { STUDIO_SHOWCASES } from "../lib/studioShowcaseDefaults";
import { useStudioShowcaseCatalog } from "../lib/studioShowcaseCms";
import "../styles/homepageFreshDirection.css";

export function ConversionHomepage({ onCta }: { onCta: (path: string, label: string) => void }) {
  const rates = useServiceRates();
  const showcases = useStudioShowcaseCatalog(STUDIO_SHOWCASES);
  const preview = () => onCta("/generate-preview", "Homepage free website preview");
  const benefits = [
    [Globe2, "Say what you do", "Make your services and audience easy to understand."],
    [ShieldCheck, "Build confidence", "Use thoughtful design to answer visitor questions."],
    [MonitorSmartphone, "Work on every screen", "Create a clear experience on mobile and desktop."],
    [Sparkles, "Make contact simple", "Keep quote requests, calls and bookings within reach."],
  ] as const;
  return <div className="conversion-home sfn-home bs-home-refresh">
    <section className="bs-hero" aria-labelledby="bs-hero-title">
      <div className="bs-shell bs-hero-grid brand-shell">
        <div className="bs-hero-copy">
          <p className="bs-eyebrow"><span/> WEBSITE DESIGN <i>/</i> BUILD <i>/</i> CARE</p>
          <h1 id="bs-hero-title">Make the next step <em>clear.</em></h1>
          <p className="bs-hero-intro">A professional website should do more than look good. We design, build and look after websites that explain what you do, build confidence and make it easy to get in touch.</p>
          <div className="bs-hero-actions">
            <button type="button" className="bs-primary-cta" onClick={preview}>Explore your free website preview <ArrowUpRight size={18}/></button>
            <a className="bs-secondary-cta" href="#selected-work">Explore design studies <ArrowRight size={16}/></a>
          </div>
          <ul className="bs-hero-assurances" aria-label="Before you get started">
            <li><Check size={15}/> No card needed to explore</li><li><Check size={15}/> You review before launch</li><li><Check size={15}/> Ongoing care available</li>
          </ul>
          <div className="bs-studio-note"><span className="bs-monogram" aria-hidden="true">B.</span><p><strong>A hands-on studio, with care in the details.</strong><span>Thoughtful design and practical support from first idea to launch.</span></p></div>
        </div>
        <div className="bs-hero-visual">
          <StudioSignatureStage studies={showcases}/>
          <div className="bs-visual-caption"><span>01—03</span> Design directions shaped around different businesses</div>
        </div>
      </div>
      <div className="bs-hero-baseline"><span>BUILT AROUND YOUR BUSINESS</span><span>SCROLL TO EXPLORE <b>↓</b></span></div>
    </section>

    <section className="bs-principles" aria-labelledby="bs-principles-title"><div className="bs-shell">
      <div className="bs-principles-heading"><p className="bs-section-kicker">THE DETAILS THAT MATTER</p><h2 id="bs-principles-title">A useful website earns its place.</h2><p>Every decision should help visitors understand your business and feel confident about contacting you.</p></div>
      <div className="bs-principles-grid">{benefits.map(([Icon,title,detail],i)=><article className="bs-principle" key={title}><span className="bs-principle-number">0{i+1}</span><Icon size={22} strokeWidth={1.6}/><h3>{title}</h3><p>{detail}</p></article>)}</div>
    </div></section>

    <div id="selected-work" className="bs-work-anchor"><StudioSelectedWork studies={showcases}/></div>

    <section className="bs-service-paths" aria-labelledby="bs-service-paths-title"><div className="bs-shell">
      <div className="bs-section-heading"><div><p className="bs-section-kicker">WAYS TO WORK TOGETHER</p><h2 id="bs-service-paths-title">The right kind of help, for the job at hand.</h2></div><p>Choose ongoing website care or a one-time custom build with a defined handover.</p></div>
      <div className="bs-service-grid">
        <article className="bs-service-card bs-service-card-featured"><div className="bs-service-card-top"><span>01 / ONGOING CARE</span><span>●</span></div><h3>Managed Websites</h3><p>For busy businesses that want a professional website without managing the technical details themselves.</p><ul><li><Check size={16}/> Planning, design and launch</li><li><Check size={16}/> Hosting and routine maintenance</li><li><Check size={16}/> Defined updates and support</li></ul><Link to="/services" className="bs-service-link">Explore Managed Websites <ArrowUpRight size={17}/></Link></article>
        <article className="bs-service-card"><div className="bs-service-card-top"><span>02 / PROJECT BUILD</span><span>↗</span></div><h3>Custom Websites</h3><p>For teams that need a tailored WordPress website, online store, quote workflow or a more specific business system.</p><p className="bs-starting-price">Projects from <strong>{rates.projects} USD</strong></p><Link to="/custom-websites" className="bs-service-link">Explore custom projects <ArrowUpRight size={17}/></Link></article>
      </div>
      <p className="bs-service-footnote">Already have a website? <Link to="/services?view=individual">Individual website tasks start from {rates.tasks} USD <ArrowRight size={14}/></Link></p>
    </div></section>

    <div className="bs-comparison-wrap"><div className="bs-shell bs-comparison-intro"><p className="bs-section-kicker">DESIGN WITH A PURPOSE</p><h2>Good design makes the important things easier to find.</h2><p>Explore how clearer structure and a more focused page can change the visitor experience.</p></div><StudioComparisonDemo/></div>

    <section className="bs-founder-section" aria-labelledby="bs-founder-title"><div className="bs-shell bs-founder-grid">
      <div className="bs-founder-copy"><p className="bs-section-kicker">MEET THE STUDIO</p><h2 id="bs-founder-title">Personal attention. Practical website care.</h2><div className="bs-founder-byline"><span className="bs-founder-avatar">BT</span><span><strong>Bennie Tay</strong><small>Founder, Bennie Studio</small></span></div><p>A hands-on studio for businesses that want a professional online presence, clear communication and ongoing support.</p><Link to="/about" className="bs-text-link">Meet Bennie and the studio <ArrowUpRight size={17}/></Link></div>
      <div className="bs-founder-visual" aria-label="Illustrative preview of a Bennie Studio website"><div className="bs-founder-browser"><div className="bs-browser-bar"><span><i/><i/><i/></span><strong>YOUR BUSINESS / ONLINE</strong><span>↗</span></div><div className="bs-browser-inner"><div className="bs-browser-brand">YOUR BRAND <small>ABOUT&nbsp;&nbsp; SERVICES&nbsp;&nbsp; CONTACT</small></div><div className="bs-browser-message"><span>A CLEAR FIRST IMPRESSION</span><strong>Make it easy to take the next step.</strong><p>Show what you do. Explain why it matters. Invite people to get in touch.</p><b>Start a conversation ↗</b></div><div className="bs-browser-foot">A considered experience, from first visit to enquiry</div></div></div><p className="bs-founder-caption">A website should feel like your business, not a generic template.</p></div>
    </div></section>

    <section className="bs-process-section" aria-labelledby="bs-process-title"><div className="bs-shell">
      <div className="bs-section-heading bs-process-heading"><div><p className="bs-section-kicker">A CLEAR PROCESS</p><h2 id="bs-process-title">From first look to launch.</h2></div><p>See a direction first. Confirm the scope and pricing. Then review the website before it goes live.</p></div>
      <StudioProcessTimeline steps={[
        {number:"01",title:"Share your business",description:"Tell us what you offer and who you want to reach.",detail:"Your goals guide the direction."},
        {number:"02",title:"Explore your preview",description:"Review an initial website concept before paying.",detail:"No card needed for the first look."},
        {number:"03",title:"Approve the scope",description:"Confirm the plan, fees and agreed work before we begin.",detail:"No hidden commitment."},
        {number:"04",title:"Launch and care",description:"Review the finished website, then we publish and support it.",detail:"Support follows your plan."},
      ]}/>
      <div className="bs-process-cta"><button type="button" onClick={preview} className="bs-primary-cta">Get your free website preview <ArrowUpRight size={18}/></button><Link to="/services" className="bs-text-link">See what is included <ArrowRight size={16}/></Link></div>
    </div></section>
  </div>;
}
