import { getConceptDemoNotes } from "../utils/conceptDemoNotes";
import { useState } from "react";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Menu, X } from "lucide-react";
import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import "./concept-website-demo.css";

type Section = "home" | "services" | "contact";
type Props = { sample: WorkSample; interactive?: boolean };

export function ConceptWebsiteDemo({ sample, interactive = false }: Props) {
  const [section, setSection] = useState<Section>("home");
  const [menu, setMenu] = useState(false);
  const open = (page: Section) => { if (!interactive) return; setSection(page); setMenu(false); };
  const services = sample.services || ["Our approach", "Services", "Start a project"];
  const brand = sample.brand || sample.title;
  const profile = sample.profile || "editorial";
  const image = sample.image || "/og-image.png";
  const eye = sample.eyebrow || "INDEPENDENT DESIGN STUDY";
  const intro = sample.intro || sample.description;
  const heading = sample.headline || sample.title;
  const cta = sample.action || "Explore services";
  const notes = interactive ? getConceptDemoNotes(sample) : null;
  return (
    <div
      className={`concept-site concept--${profile} concept-palette--${sample.palette || "stone"}`}
      data-testid="website-demo"
      data-mode={interactive ? "interactive" : "preview"}
    >
      <header className="concept-top">
        <button type="button" disabled={!interactive} onClick={() => open("home")} className="concept-brand">
          {brand}
        </button>
        <nav aria-label="Concept website navigation" className="concept-nav">
          <button type="button" disabled={!interactive} onClick={() => open("home")}>Home</button>
          <button type="button" disabled={!interactive} onClick={() => open("services")}>Services</button>
          <button type="button" disabled={!interactive} onClick={() => open("contact")} className="concept-nav-cta">
            Enquire <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </nav>
        {interactive && (
          <button type="button" className="concept-menu-btn" aria-label={menu ? "Close demo menu" : "Open demo menu"}
            aria-expanded={menu} onClick={() => setMenu((value) => !value)}>{menu ? <X size={19} /> : <Menu size={19} />}</button>
        )}
      </header>
      {menu && interactive && (
        <nav className="concept-mobile-nav" aria-label="Mobile concept navigation">
          <button type="button" onClick={() => open("home")}>Home</button>
          <button type="button" onClick={() => open("services")}>Services</button>
          <button type="button" onClick={() => open("contact")}>Contact</button>
        </nav>
      )}
      {section === "home" ? (
        <main className="concept-main">
          <div className="concept-hero">
            <div className="concept-copy">
              <p className="concept-eyebrow">{eye}</p>
              <h1>{heading}</h1>
              <p className="concept-intro">{intro}</p>
              <button type="button" className="concept-primary" disabled={!interactive} onClick={() => open("services")}>
                {cta} <ArrowUpRight size={16} aria-hidden="true" />
              </button>
              <div className="concept-index">DESIGNED TO MAKE THE NEXT STEP CLEAR <ArrowDownRight size={13} aria-hidden="true" /></div>
            </div>
            <div className="concept-media">
              <img src={image} alt={sample.industry + " design direction reference"} loading={interactive ? "eager" : "lazy"} decoding="async" />
              <span className="concept-media-label">{sample.industry} / STUDY 2026</span>
            </div>
          </div>
          <div className="concept-below">
            <span>WHAT WE DO</span>
            <div>{services.map((item, index) => (
              <button type="button" disabled={!interactive} key={item} onClick={() => open("services")}>
                <span>0{index + 1}</span><strong>{item}</strong><ArrowUpRight size={15} aria-hidden="true" />
              </button>
            ))}</div>
          </div>
        </main>
      ) : (
        <main className="concept-inner">
          <button className="concept-back" type="button" onClick={() => open("home")}><ArrowLeft size={15} /> Return to homepage</button>
          <p className="concept-eyebrow">{section === "services" ? "THE WORK / WHAT WE OFFER" : "START THE CONVERSATION"}</p>
          <h1>{section === "services" ? "Made with your needs in mind." : "Good things begin with a conversation."}</h1>
          <p>{section === "services" ? intro : "This is an interactive design demonstration. No enquiries are collected, no appointments are booked and no customer information is stored here."}</p>
          {section === "services" ? (
            <div className="concept-service-list">{services.map((service, i) =>
              <button key={service} onClick={() => open("contact")}>
                <span>0{i + 1}</span><strong>{service}</strong><ArrowUpRight size={17} />
              </button>
            )}</div>
          ) : (
            <div className="concept-contact-notice">
              <strong>Sample enquiry journey</strong>
              <p>In a commissioned project, this step would connect to the business's verified contact channel or booking system.</p>
            </div>
          )}
          <button className="concept-primary" type="button" onClick={() => open(section === "services" ? "contact" : "home")}>
            {section === "services" ? "Start an enquiry" : "Back to the design"} <ArrowRight size={16} />
          </button>
        </main>
      )}
      {notes && section === "home" && <section aria-label="About this website demonstration" style={{ background: "#fff", color: "#182f36", padding: "clamp(28px,6vw,80px)", lineHeight: 1.7, fontFamily: "Arial, sans-serif" }}>
        <div style={{ maxWidth: 850, margin: "0 auto" }}>
          <h2 style={{ fontSize: "clamp(22px,3vw,32px)", fontWeight: 700, marginBottom: 16 }}>{notes.heading}</h2>
          <p style={{ marginBottom: 12 }}>{notes.overview}</p>
          <p style={{ marginBottom: 16 }}>{notes.context}</p>
          <h3 style={{ fontWeight: 700 }}>Explore the service navigation</h3>
          <ul style={{ listStyle: "disc", paddingLeft: 24, margin: "8px 0 16px" }}>{notes.services.map(service => <li key={service}>{service}</li>)}</ul>
          <p style={{ marginBottom: 16 }}>{notes.instructions}</p>
          <a style={{ textDecoration: "underline", fontWeight: 600 }} href={notes.studyPath}>{notes.studyLabel}</a>
        </div>
      </section>}
      <footer className="concept-foot">
        <span>{brand}</span>
        <span>INDEPENDENT WEBSITE CONCEPT · NOT CLIENT WORK</span>
        <a href="/portfolio">Browse all website work</a>
      </footer>
    </div>
  );
}
