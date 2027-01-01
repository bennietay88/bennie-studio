import { Link } from "react-router-dom";
import type { WorkSample } from "../lib/unifiedPortfolioStudies";
import "../styles/portfolio-study-detail.css";

type PortfolioStudyCaseProps = {
  sample: WorkSample;
  showDemo: boolean;
  onConsult?: () => void;
};

export function PortfolioStudyCase({ sample, showDemo, onConsult }: PortfolioStudyCaseProps) {
  const focus = sample.services?.length
    ? sample.services
    : [sample.industry, sample.category, "Qualified enquiry path"];

  return (
    <article className="portfolio-study-detail">
      <Link to="/portfolio" className="portfolio-study-detail__back">
        <span aria-hidden="true">←</span> All portfolio studies
      </Link>

      <header className="portfolio-study-detail__hero">
        <div className="portfolio-study-detail__intro-panel">
          <p className="portfolio-study-detail__eyebrow">
            {sample.industry} <span aria-hidden="true">/</span> Independent concept study
          </p>
          <h1>{sample.headline || sample.title}</h1>
          <p className="portfolio-study-detail__lead">{sample.intro || sample.description}</p>
          <div className="portfolio-study-detail__meta" aria-label="Study classification">
            <span>{sample.category}</span>
            <span>Independent design study</span>
          </div>
          <aside className="portfolio-study-detail__intent">
            <p className="portfolio-study-detail__intent-label">Primary visitor action</p>
            <p className="portfolio-study-detail__intent-value">{sample.action || "Explore the service"}</p>
            <p className="portfolio-study-detail__intent-note">Strategic intent only · no performance result is implied</p>
          </aside>
        </div>
        <figure className="portfolio-study-detail__visual">
          <img
            src={"/portfolio-artwork/covers/" + sample.id + "-cover.webp"}
            alt={sample.title + " independent concept artwork"}
          />
          <figcaption>{sample.title} · visual direction</figcaption>
        </figure>
      </header>

      <section className="portfolio-study-detail__focus" aria-labelledby="portfolio-study-focus-title">
        <div>
          <p className="portfolio-study-detail__section-kicker">Experience architecture</p>
          <h2 id="portfolio-study-focus-title">Make the next step feel clear.</h2>
        </div>
        <ul>
          {focus.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className="portfolio-study-detail__story" aria-label="Case study explanation">
        <article className="portfolio-study-detail__panel">
          <p className="portfolio-study-detail__panel-number">01 / The brief</p>
          <h2>What the experience needs to solve</h2>
          <p>{sample.challenge || "Clarify the visitor's needs and make the most relevant next step easy to understand."}</p>
        </article>
        <article className="portfolio-study-detail__panel">
          <p className="portfolio-study-detail__panel-number">02 / Design response</p>
          <h2>How the journey is shaped</h2>
          <p>{sample.approach || "Organise the information around visitor questions, useful proof and a focused call to action."}</p>
        </article>
        <article className="portfolio-study-detail__panel portfolio-study-detail__panel--validation">
          <p className="portfolio-study-detail__panel-number">03 / Before launch</p>
          <h2>What must be verified in a real project</h2>
          <p>{sample.proofPlan || "Confirm real business information, permissions, qualifications and supporting evidence before launch."}</p>
        </article>
      </section>

      <footer className="portfolio-study-detail__footer">
        <div>
          <p className="portfolio-study-detail__footer-kicker">Concept boundaries</p>
          <p>Independent design concept, not a commissioned client project. Copy, imagery and examples are illustrative; no client results or commercial outcomes are claimed.</p>
        </div>
        <div className="portfolio-study-detail__actions">
          <Link
            className="portfolio-study-detail__primary"
            to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio"
            onClick={onConsult}
          >
            Discuss a similar website
          </Link>
          {showDemo && (
            <Link className="portfolio-study-detail__secondary" to={"/portfolio/demo/" + sample.id}>
              Open interactive demonstration
            </Link>
          )}
        </div>
      </footer>
    </article>
  );
}
