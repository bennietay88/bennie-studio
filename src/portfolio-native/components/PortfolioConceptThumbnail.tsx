import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { portfolioStudyLayout } from "../../lib/portfolioStudyLayouts";
import "./portfolio-concept-thumbnails.css";

type Props = { sample: WorkSample; loading?: "eager" | "lazy" };

export function PortfolioConceptThumbnail({ sample, loading = "lazy" }: Props) {
  const layout = portfolioStudyLayout(sample.id);
  const image = sample.image || ("/portfolio-artwork/covers/" + sample.id + "-cover.webp");
  const services = sample.services || ["Discover", "Our approach", "Get in touch"];
  return (
    <div className={"portfolio-concept-thumb portfolio-concept-thumb--" + layout} aria-hidden="true">
      <div className="portfolio-concept-thumb__top">
        <strong>{sample.brand || sample.title}</strong>
        <nav><span>{services[0]}</span><span>{services[1]}</span><span>{services[2]}</span></nav>
        <span className="portfolio-concept-thumb__top-cta">{sample.action || "Explore"} ↗</span>
      </div>
      <div className="portfolio-concept-thumb__hero">
        <div className="portfolio-concept-thumb__copy">
          <span className="portfolio-concept-thumb__eyebrow">{sample.eyebrow || sample.industry}</span>
          <h2>{sample.headline || sample.title}</h2>
          <p>{sample.intro || sample.description}</p>
          <span className="portfolio-concept-thumb__action">{sample.action || "Explore the experience"} ↗</span>
        </div>
        <div className="portfolio-concept-thumb__art">
          <img src={image} alt="" loading={loading} decoding="async"/>
          <span className="portfolio-concept-thumb__art-label">{sample.industry}</span>
          <span className="portfolio-concept-thumb__art-index">01</span>
        </div>
      </div>
      <div className="portfolio-concept-thumb__bottom">
        {services.map((service, index) => <span key={service}><i>0{index + 1}</i>{service}</span>)}
      </div>
      <span className="portfolio-concept-thumb__decoration"/>
    </div>
  );
}
