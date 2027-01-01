import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { useServiceRates } from "../lib/useServiceRates";
import { StudioSignatureStage, StudioSelectedWork } from "./StudioCreativeShowcase";
import { STUDIO_SHOWCASES } from "../lib/studioShowcaseDefaults";
import { useStudioShowcaseCatalog } from "../lib/studioShowcaseCms";
import "../styles/homepageRefined.css";

export function ConversionHomepage({ onCta }: { onCta: (path: string, label: string) => void }) {
  const rates = useServiceRates();
  const showcases = useStudioShowcaseCatalog(STUDIO_SHOWCASES);
  const preview = () => onCta("/generate-preview", "Homepage free website preview");

  return (
    <div className="conversion-home sfn-home bs-home-clean">
      <section className="bs-hero" aria-labelledby="bs-hero-title">
        <div className="bs-shell bs-hero-grid">
          <div className="bs-hero-copy">
            <h1 id="bs-hero-title">Website design, hosting and support.</h1>
            <p>We build and manage professional websites for service businesses. Explore a free preview, then decide how you want to move forward.</p>
            <div className="bs-hero-actions">
              <button type="button" className="bs-primary-cta" onClick={preview}>Get a free website preview <ArrowUpRight size={17} aria-hidden="true"/></button>
              <a className="bs-secondary-cta" href="#selected-work">View website examples <ArrowRight size={16} aria-hidden="true"/></a>
            </div>
          </div>
          <div className="bs-hero-visual">
            <StudioSignatureStage studies={showcases}/>
          </div>
        </div>
      </section>

      <div id="selected-work" className="bs-work-anchor">
        <StudioSelectedWork studies={showcases}/>
      </div>

      <section className="bs-service-paths" aria-labelledby="bs-service-paths-title">
        <div className="bs-shell">
          <div className="bs-section-heading">
            <h2 id="bs-service-paths-title">Website services</h2>
            <p>Choose ongoing website care or a one-time custom build.</p>
          </div>
          <div className="bs-service-grid">
            <article className="bs-service-card">
              <h3>Managed Websites</h3>
              <p>We take care of the setup, hosting, maintenance and agreed website updates, so you can focus on running your business.</p>
              <ul>
                <li><Check size={16} aria-hidden="true"/> Website planning, design and launch</li>
                <li><Check size={16} aria-hidden="true"/> Hosting and routine maintenance</li>
                <li><Check size={16} aria-hidden="true"/> Ongoing support within your plan</li>
              </ul>
              <Link to="/services" className="bs-service-link">View managed website plans <ArrowUpRight size={16} aria-hidden="true"/></Link>
            </article>
            <article className="bs-service-card">
              <h3>Custom Websites</h3>
              <p>For businesses that need a tailored WordPress website, online store or a specific workflow. Scope and handover are agreed before work begins.</p>
              <p className="bs-starting-price">Projects from <strong>{rates.projects} USD</strong></p>
              <Link to="/custom-websites" className="bs-service-link">View custom website projects <ArrowUpRight size={16} aria-hidden="true"/></Link>
            </article>
          </div>
          <p className="bs-service-footnote">Already have a website? <Link to="/services?view=individual">See individual website tasks from {rates.tasks} USD <ArrowRight size={14} aria-hidden="true"/></Link></p>
        </div>
      </section>

      <section className="bs-process-section" aria-labelledby="bs-process-title">
        <div className="bs-shell">
          <div className="bs-section-heading">
            <h2 id="bs-process-title">How it works</h2>
          </div>
          <ol className="bs-steps">
            <li><span>01</span><h3>Tell us about your business</h3><p>Share what you do and what the website needs to achieve.</p></li>
            <li><span>02</span><h3>Review a free preview</h3><p>Explore an initial direction before choosing a plan.</p></li>
            <li><span>03</span><h3>Confirm the scope</h3><p>Review the agreed work, price and terms before we start.</p></li>
            <li><span>04</span><h3>Approve and launch</h3><p>Review the finished website before it goes live.</p></li>
          </ol>
          <div className="bs-process-cta">
            <button type="button" onClick={preview} className="bs-primary-cta">Get a free website preview <ArrowUpRight size={17} aria-hidden="true"/></button>
          </div>
        </div>
      </section>
    </div>
  );
}
