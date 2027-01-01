import { useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import "./portfolio-preview-chrome.css";

export function PortfolioPreviewChrome({ sample }: { sample: WorkSample }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const contact = "/book-demo?source=portfolio";
  return (
    <header className="portfolio-preview-chrome">
      <div className="portfolio-preview-chrome__inner">
        <div className="portfolio-preview-chrome__identity">
          <Link to="/portfolio" className="portfolio-preview-chrome__brand" aria-label="Bennie Studio portfolio">
            <span className="portfolio-preview-chrome__mark">B</span>
            <span>BENNIE STUDIO</span>
          </Link>
          <span className="portfolio-preview-chrome__divider" aria-hidden="true"/>
          <Link className="portfolio-preview-chrome__back" to={"/portfolio/studies/" + sample.id}>Back to study <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="portfolio-preview-chrome__status">
          <span className="portfolio-preview-chrome__status-dot"/>
          <span>Concept preview</span>
          <span className="portfolio-preview-chrome__status-note">Independent design · no real transactions</span>
        </div>
        <nav className="portfolio-preview-chrome__nav" aria-label="Bennie Studio navigation">
          <Link to="/custom-websites">Custom website</Link>
          <Link to="/pricing">Managed website</Link>
          <Link to={contact} className="portfolio-preview-chrome__cta">Talk to us <ArrowUpRight size={15}/></Link>
        </nav>
        <button type="button" className="portfolio-preview-chrome__menu" aria-label={menuOpen ? "Close Bennie Studio menu" : "Open Bennie Studio menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>
          {menuOpen ? <X size={19}/> : <Menu size={19}/>}
        </button>
      </div>
      {menuOpen && (
        <nav className="portfolio-preview-chrome__mobile" aria-label="Bennie Studio navigation">
          <Link to={"/portfolio/studies/" + sample.id} onClick={() => setMenuOpen(false)}>Back to website study</Link>
          <Link to="/custom-websites" onClick={() => setMenuOpen(false)}>Custom website</Link>
          <Link to="/pricing" onClick={() => setMenuOpen(false)}>Managed website</Link>
          <Link to={contact} onClick={() => setMenuOpen(false)}>Talk to us <ArrowUpRight size={15}/></Link>
        </nav>
      )}
    </header>
  );
}
