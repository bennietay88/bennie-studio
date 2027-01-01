import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { WORK_SAMPLES, type WorkSample } from "../lib/unifiedPortfolioStudies";
import { portfolioStudyLayout } from "../lib/portfolioStudyLayouts";
import { isActiveDemo } from "../portfolio-native/data/flagshipSelection";
import "../styles/portfolio-redesign.css";

export type PublishedPortfolioItem = {
  id: string;
  title: string;
  description: string;
  image: string;
  classification: string;
  industry: string;
  challenge: string;
  solution: string;
};

type PortfolioLandingProps = {
  items: PublishedPortfolioItem[];
  publishedState: "loading" | "ready" | "error";
  onConsult?: () => void;
};

const FEATURED_IDS = [
  "kinfolk-property-group",
  "form-and-field-architecture",
  "solace-physiotherapy",
  "arcana-creative-agency",
] as const;

const conceptPath = (sample: WorkSample) => "/portfolio/studies/" + sample.id;

function InteractivePreviewLink({ sample }: { sample: WorkSample }) {
  if (!isActiveDemo(sample.id)) return null;
  return <Link to={"/portfolio/demo/" + sample.id}>Interactive preview <ArrowUpRight size={14} aria-hidden="true"/></Link>;
}

export function PortfolioLanding({ items, publishedState, onConsult }: PortfolioLandingProps) {
  const [activeCategory, setActiveCategory] = React.useState("All");
  const featured = FEATURED_IDS
    .map((id) => WORK_SAMPLES.find((sample) => sample.id === id))
    .filter((sample): sample is WorkSample => Boolean(sample));
  const featuredIds = new Set(featured.map((sample) => sample.id));
  const archive = WORK_SAMPLES.filter((sample) => !featuredIds.has(sample.id));
  const categories = ["All", ...new Set(archive.map((sample) => sample.category))];
  const visibleArchive = activeCategory === "All"
    ? archive
    : archive.filter((sample) => sample.category === activeCategory);

  return (
    <div className="portfolio-redesign">
      <section className="portfolio-intro" aria-labelledby="portfolio-title">
        <div className="portfolio-intro__copy">
          <h1 id="portfolio-title">Website design portfolio</h1>
          <p>Explore website concepts for service businesses, professional firms, shops and digital products.</p>
          <div className="portfolio-intro__actions">
            <Link
              className="portfolio-button"
              to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio"
              onClick={onConsult}
            >
              Discuss a project <ArrowUpRight size={16} aria-hidden="true"/>
            </Link>
            <a className="portfolio-text-link" href="#selected-concepts">View selected concepts <ArrowRight size={15} aria-hidden="true"/></a>
          </div>
        </div>
        <p className="portfolio-intro__note">The concepts below are independent design studies, not commissioned client projects. Published client work is shown separately.</p>
      </section>

      {items.length > 0 && (
        <section className="portfolio-published" aria-labelledby="published-work-title">
          <div className="portfolio-section-heading">
            <h2 id="published-work-title">Client projects</h2>
          </div>
          <div className="portfolio-published__grid">
            {items.map((item) => (
              <Link key={item.id} to={"/portfolio/project/" + encodeURIComponent(item.id)} className="portfolio-published-card">
                {item.image && <img src={item.image} alt="" loading="lazy"/>}
                <div>
                  <p>{item.industry}</p>
                  <h3>{item.title}</h3>
                  <span>View project <ArrowUpRight size={14} aria-hidden="true"/></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {publishedState === "error" && items.length === 0 && (
        <p className="portfolio-status" role="status">
          Published client projects are temporarily unavailable. The design concepts are still available below.
        </p>
      )}

      <section className="portfolio-selected" id="selected-concepts" aria-labelledby="selected-concepts-title">
        <div className="portfolio-section-heading">
          <h2 id="selected-concepts-title">Selected concepts</h2>
          <p>Four examples from different industries.</p>
        </div>
        <div className="portfolio-selected__grid">
          {featured.map((sample, index) => (
            <article key={sample.id} className="portfolio-selected-card" data-layout={portfolioStudyLayout(sample.id)}>
              <Link to={conceptPath(sample)} className="portfolio-selected-card__image" aria-label={"View " + sample.title + " design study"}>
                <img
                  src={"/portfolio-artwork/covers/" + sample.id + "-cover.webp"}
                  alt={sample.title + " website design concept"}
                  loading={index < 2 ? "eager" : "lazy"}
                />
              </Link>
              <div className="portfolio-selected-card__body">
                <p className="portfolio-card-category">{sample.industry}</p>
                <h3><Link to={conceptPath(sample)}>{sample.title}</Link></h3>
                <p>{sample.description}</p>
                <div className="portfolio-card-links">
                  <Link to={conceptPath(sample)}>View design study <ArrowUpRight size={14} aria-hidden="true"/></Link>
                  <InteractivePreviewLink sample={sample}/>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="portfolio-more" aria-labelledby="more-concepts-title">
        <div className="portfolio-section-heading">
          <h2 id="more-concepts-title">More concepts</h2>
          <p>Browse the rest of the collection by industry.</p>
        </div>
        <div className="portfolio-filters" role="group" aria-label="Filter concepts by industry">
          {categories.map((category) => (
            <button
              type="button"
              key={category}
              aria-pressed={activeCategory === category}
              onClick={() => setActiveCategory(category)}
              className={activeCategory === category ? "is-active" : ""}
            >
              {category}
            </button>
          ))}
        </div>
        <div className="portfolio-more__grid">
          {visibleArchive.map((sample) => (
            <article key={sample.id} className="portfolio-more-card" data-layout={portfolioStudyLayout(sample.id)}>
              <Link to={conceptPath(sample)} className="portfolio-more-card__image" aria-label={"View " + sample.title + " design study"}>
                <img src={"/portfolio-artwork/covers/" + sample.id + "-cover.webp"} alt={sample.title + " website design concept"} loading="lazy"/>
              </Link>
              <div className="portfolio-more-card__body">
                <p className="portfolio-card-category">{sample.industry}</p>
                <h3><Link to={conceptPath(sample)}>{sample.title}</Link></h3>
                <p>{sample.description}</p>
                <div className="portfolio-card-links">
                  <Link to={conceptPath(sample)}>View design study <ArrowUpRight size={14} aria-hidden="true"/></Link>
                  <InteractivePreviewLink sample={sample}/>
                </div>
              </div>
            </article>
          ))}
        </div>
        {visibleArchive.length === 0 && <p className="portfolio-empty">No concepts in this category yet.</p>}
      </section>

      <section className="portfolio-contact" aria-labelledby="portfolio-contact-title">
        <div>
          <h2 id="portfolio-contact-title">Have a website project in mind?</h2>
          <p>Tell us what you need and we can discuss the right approach.</p>
        </div>
        <Link
          to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio"
          onClick={onConsult}
          className="portfolio-button"
        >
          Discuss your project <ArrowUpRight size={16} aria-hidden="true"/>
        </Link>
      </section>
    </div>
  );
}
