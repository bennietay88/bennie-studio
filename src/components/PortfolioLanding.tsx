import React from "react";
import { Link } from "react-router-dom";
import { WORK_SAMPLES, type WorkSample } from "../lib/unifiedPortfolioStudies";
import { portfolioStudyLayout } from "../lib/portfolioStudyLayouts";
import "../styles/portfolio-landing.css";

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

const HERO_ART_IDS = [
  "the-willow-house",
  "vaultcloud-saas",
  "forge-industrial-solutions",
] as const;

const FEATURE_LABELS: Record<string, string> = {
  "kinfolk-property-group": "PROPERTY / EDITORIAL",
  "form-and-field-architecture": "ARCHITECTURE / SPACE",
  "solace-physiotherapy": "HEALTHCARE / CARE",
  "arcana-creative-agency": "CREATIVE / IDENTITY",
};

function conceptPath(sample: WorkSample) {
  return "/portfolio/studies/" + sample.id;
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
  const heroArt = HERO_ART_IDS
    .map((id) => WORK_SAMPLES.find((sample) => sample.id === id))
    .filter((sample): sample is WorkSample => Boolean(sample));

  return (
    <div className="portfolio-experience">
      <section className="portfolio-hero" aria-labelledby="portfolio-hero-title">
        <div className="portfolio-hero__topline">
          <span>BENNIE STUDIO <i aria-hidden="true">/</i> SELECTED WORK</span>
          <span className="portfolio-hero__topnote">INDEPENDENT DESIGN CONCEPTS · 2027</span>
        </div>

        <div className="portfolio-hero__main">
          <div className="portfolio-hero__copy">
            <p className="portfolio-hero__eyebrow"><span /> DIGITAL EXPERIENCES, WITH INTENTION</p>
            <h1 id="portfolio-hero-title">Good websites <em>make things clear.</em></h1>
            <p className="portfolio-hero__intro">
              Twenty design directions. Different industries. One shared belief:
              a website should feel unmistakably yours and make the next step easy.
            </p>
            <div className="portfolio-hero__actions">
              <Link
                className="portfolio-hero__primary"
                to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio"
                onClick={onConsult}
              >
                Start a website conversation <span aria-hidden="true">↗</span>
              </Link>
              <a className="portfolio-hero__secondary" href="#portfolio-featured">
                Explore the work <span aria-hidden="true">↓</span>
              </a>
            </div>
            <div className="portfolio-hero__metrics" aria-label="Portfolio at a glance">
              <div><strong>20</strong><span>design studies</span></div>
              <div><strong>04</strong><span>signature templates</span></div>
              <div><strong>08</strong><span>sectors explored</span></div>
            </div>
          </div>

          <div className="portfolio-hero__art" aria-hidden="true">
            <div className="portfolio-hero__art-mark">20</div>
            {heroArt[0] && (
              <figure className="portfolio-hero__window portfolio-hero__window--main">
                <img src={"/portfolio-artwork/covers/" + heroArt[0].id + "-cover.webp"} alt="" />
                <figcaption>01 <span>{heroArt[0].title}</span></figcaption>
              </figure>
            )}
            {heroArt[1] && (
              <figure className="portfolio-hero__window portfolio-hero__window--second">
                <img src={"/portfolio-artwork/covers/" + heroArt[1].id + "-cover.webp"} alt="" />
                <figcaption>02 <span>{heroArt[1].title}</span></figcaption>
              </figure>
            )}
            {heroArt[2] && (
              <figure className="portfolio-hero__window portfolio-hero__window--third">
                <img src={"/portfolio-artwork/covers/" + heroArt[2].id + "-cover.webp"} alt="" />
                <figcaption>03 <span>{heroArt[2].title}</span></figcaption>
              </figure>
            )}
            <div className="portfolio-hero__art-caption">STRATEGY <b>·</b> STORY <b>·</b> EXPERIENCE</div>
          </div>
        </div>

        <div className="portfolio-hero__bottomline">
          <span>DESIGNED AROUND THE PEOPLE WHO USE IT</span>
          <span>SCROLL TO EXPLORE <b aria-hidden="true">↓</b></span>
        </div>
      </section>

      <p className="portfolio-disclosure">
        <span className="portfolio-disclosure__mark" aria-hidden="true">✳</span>
        These are independent design studies, not commissioned client projects. Approved client work is shown separately.
      </p>

      {items.length > 0 && (
        <section className="portfolio-published" aria-labelledby="portfolio-published-title">
          <div className="portfolio-section-heading">
            <div>
              <p className="portfolio-section-heading__eyebrow">01 / CLIENT WORK</p>
              <h2 id="portfolio-published-title">Published projects.</h2>
            </div>
            <p>Real client engagements, shown separately from independent concept studies.</p>
          </div>
          <div className="portfolio-published__grid">
            {items.map((item) => (
              <Link key={item.id} to={"/portfolio/project/" + encodeURIComponent(item.id)} className="portfolio-published-card">
                {item.image && <img src={item.image} alt="" loading="lazy" />}
                <div>
                  <p>{item.classification} <span>·</span> {item.industry}</p>
                  <h3>{item.title}</h3>
                  <span className="portfolio-published-card__link">VIEW PROJECT ↗</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {publishedState === "error" && (
        <p className="portfolio-published__status" role="status">
          Published client work is temporarily unavailable. The independent design collection remains available below.
        </p>
      )}

      <section className="portfolio-featured" id="portfolio-featured" aria-labelledby="portfolio-featured-title">
        <div className="portfolio-section-heading portfolio-section-heading--featured">
          <div>
            <p className="portfolio-section-heading__eyebrow">01 / SIGNATURE DIRECTIONS</p>
            <h2 id="portfolio-featured-title">Four distinct points of view.</h2>
          </div>
          <p>
            Start with four of our most developed concepts. Each has its own visual language,
            content structure and visitor journey.
          </p>
        </div>

        <div className="portfolio-featured__grid">
          {featured.map((sample, index) => (
            <Link
              key={sample.id}
              to={conceptPath(sample)}
              className={"portfolio-feature-card portfolio-feature-card--" + portfolioStudyLayout(sample.id)}
              aria-label={"Explore " + sample.title + " design concept. " + sample.description}
            >
              <div className="portfolio-feature-card__media">
                <img
                  src={"/portfolio-artwork/covers/" + sample.id + "-cover.webp"}
                  alt={sample.title + " website design concept"}
                  loading={index < 2 ? "eager" : "lazy"}
                />
                <span className="portfolio-feature-card__index">0{index + 1} <i>/</i> 04</span>
                <span className="portfolio-feature-card__open" aria-hidden="true">↗</span>
              </div>
              <div className="portfolio-feature-card__body">
                <p className="portfolio-feature-card__eyebrow">
                  {FEATURE_LABELS[sample.id] || sample.industry.toUpperCase()}
                </p>
                <h3>{sample.title}</h3>
                <p className="portfolio-feature-card__headline">{sample.headline}</p>
                <p className="portfolio-feature-card__description">{sample.description}</p>
                <span className="portfolio-feature-card__action">EXPLORE CONCEPT <b aria-hidden="true">↗</b></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="portfolio-archive" aria-labelledby="portfolio-archive-title">
        <div className="portfolio-section-heading portfolio-section-heading--archive">
          <div>
            <p className="portfolio-section-heading__eyebrow">02 / THE FULL COLLECTION</p>
            <h2 id="portfolio-archive-title">More ways to make an impression.</h2>
          </div>
          <p>{archive.length} more concepts across professional services, hospitality, commerce, education and technology.</p>
        </div>

        <div className="portfolio-archive__toolbar">
          <span>EXPLORE BY SECTOR</span>
          <div className="portfolio-archive__filters" aria-label="Filter concepts by sector">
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
          <span className="portfolio-archive__count">{String(visibleArchive.length).padStart(2, "0")} / {String(archive.length).padStart(2, "0")}</span>
        </div>

        <div className="portfolio-archive__grid">
          {visibleArchive.map((sample) => (
            <Link
              key={sample.id}
              to={conceptPath(sample)}
              className={"portfolio-archive-card portfolio-archive-card--" + portfolioStudyLayout(sample.id)}
              data-layout={portfolioStudyLayout(sample.id)}
              aria-label={"Explore " + sample.title + " design concept"}
            >
              <img
                src={"/portfolio-artwork/covers/" + sample.id + "-cover.webp"}
                alt=""
                loading="lazy"
              />
              <span className="portfolio-archive-card__shade" aria-hidden="true" />
              <span className="portfolio-archive-card__topline">{sample.industry}</span>
              <span className="portfolio-archive-card__content">
                <span className="portfolio-archive-card__category">{sample.category} <i> / </i> CONCEPT STUDY</span>
                <strong>{sample.title}</strong>
                <span className="portfolio-archive-card__description">{sample.description}</span>
                <span className="portfolio-archive-card__action">VIEW DIRECTION <b aria-hidden="true">↗</b></span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="portfolio-contact" aria-labelledby="portfolio-contact-title">
        <div>
          <p className="portfolio-contact__eyebrow">HAVE A PROJECT IN MIND?</p>
          <h2 id="portfolio-contact-title">Let's make your next website <em>feel like yours.</em></h2>
          <p>Tell us what your website needs to do. We'll help shape the right direction before anything is built.</p>
        </div>
        <Link
          to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio"
          onClick={onConsult}
          className="portfolio-contact__button"
        >
          Discuss your project <span aria-hidden="true">↗</span>
        </Link>
      </section>
    </div>
  );
}
