import React from "react";
import { Link } from "react-router-dom";
import { WORK_SAMPLES, type WorkSample } from "../lib/unifiedPortfolioStudies";
import { portfolioStudyLayout } from "../lib/portfolioStudyLayouts";
import { isActiveDemo } from "../portfolio-native/data/flagshipSelection";
import "../styles/portfolio-redesign.css";

export type PublishedPortfolioItem = {
  id:string; title:string; description:string; image:string; classification:string; industry:string; challenge:string; solution:string;
};
type PortfolioLandingProps={items:PublishedPortfolioItem[];publishedState:"loading"|"ready"|"error";onConsult?:()=>void};
const FEATURED_IDS=["kinfolk-property-group","form-and-field-architecture","solace-physiotherapy","arcana-creative-agency"] as const;
const FEATURE_LABELS:Record<string,string>={
 "kinfolk-property-group":"PROPERTY / EDITORIAL",
 "form-and-field-architecture":"ARCHITECTURE / SPACE",
 "solace-physiotherapy":"HEALTHCARE / CARE",
 "arcana-creative-agency":"CREATIVE / IDENTITY"
};
const conceptPath=(sample:WorkSample)=>"/portfolio/studies/"+sample.id;
function DemoLink({sample}:{sample:WorkSample}){
 return isActiveDemo(sample.id)?<Link className="portfolio-redesign__demo-link" to={"/portfolio/demo/"+sample.id}>Try interactive concept <span aria-hidden="true">↗</span></Link>:null;
}

export function PortfolioLanding({items,publishedState,onConsult}:PortfolioLandingProps){
 const [activeCategory,setActiveCategory]=React.useState("All");
 const featured=FEATURED_IDS.map(id=>WORK_SAMPLES.find(sample=>sample.id===id)).filter((sample):sample is WorkSample=>Boolean(sample));
 const featuredIds=new Set(featured.map(sample=>sample.id));
 const archive=WORK_SAMPLES.filter(sample=>!featuredIds.has(sample.id));
 const categories=["All",...new Set(archive.map(sample=>sample.category))];
 const visibleArchive=activeCategory==="All"?archive:archive.filter(sample=>sample.category===activeCategory);
 const heroSample=featured.find(sample=>sample.id==="form-and-field-architecture")||featured[0];

 return <div className="portfolio-redesign">
  <section className="portfolio-redesign__hero portfolio-hero" aria-labelledby="portfolio-redesign-title">
   <div className="portfolio-redesign__hero-topline">
    <Link to="/" className="portfolio-redesign__wordmark">BENNIE STUDIO <span>/</span> SELECTED WORK</Link>
    <span className="portfolio-redesign__hero-note">20 INDEPENDENT CONCEPT STUDIES</span>
   </div>
   <div className="portfolio-redesign__hero-grid">
    <div className="portfolio-redesign__hero-copy">
     <p className="portfolio-redesign__eyebrow"><span/> WEBSITE DESIGN / STRATEGY / EXPERIENCE</p>
     <h1 id="portfolio-redesign-title">Every good website begins with a <em>clear next step.</em></h1>
     <p className="portfolio-redesign__intro">Explore independent website concepts built around how people choose, compare, book and buy — from property and architecture to healthcare, creative studios and digital products.</p>
     <div className="portfolio-redesign__hero-actions">
      <Link className="portfolio-redesign__primary" to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio" onClick={onConsult}>Discuss your website <span aria-hidden="true">↗</span></Link>
      <a className="portfolio-redesign__quiet" href="#portfolio-signature">Explore selected work <span aria-hidden="true">↓</span></a>
     </div>
     <div className="portfolio-redesign__hero-foot"><span><strong>20</strong> original design directions</span><span><strong>04</strong> signature templates</span></div>
    </div>
    {heroSample&&<div className="portfolio-redesign__hero-visual">
     <div className="portfolio-redesign__browser">
      <div className="portfolio-redesign__browser-bar"><span className="portfolio-redesign__browser-dots" aria-hidden="true"><i/><i/><i/></span><span>formandfield.studio / concept preview</span><span className="portfolio-redesign__browser-lock" aria-hidden="true">●</span></div>
      <Link to={conceptPath(heroSample)} className="portfolio-redesign__browser-image" aria-label="Explore Form & Field architecture design concept">
       <img src={"/portfolio-artwork/covers/"+heroSample.id+"-cover.webp"} alt="Form & Field architecture independent website design concept" fetchPriority="high"/>
       <span>VIEW THE DESIGN <b aria-hidden="true">↗</b></span>
      </Link>
     </div>
     <div className="portfolio-redesign__hero-caption"><span>FEATURED DIRECTION / 01</span><strong>{heroSample.title}</strong><p>{heroSample.headline}</p></div>
    </div>}
   </div>
   <div className="portfolio-redesign__disclosure"><span aria-hidden="true">✳</span> Independent design studies, not commissioned client projects. Published client work is identified separately.</div>
  </section>

  {items.length>0&&<section className="portfolio-redesign__published" aria-labelledby="portfolio-published-title">
   <div className="portfolio-redesign__section-heading"><div><p className="portfolio-redesign__section-kicker">CLIENT ENGAGEMENTS</p><h2 id="portfolio-published-title">Published projects.</h2></div><p>Approved client projects are shown separately from our self-initiated design studies.</p></div>
   <div className="portfolio-redesign__published-grid">{items.map(item=><Link key={item.id} to={"/portfolio/project/"+encodeURIComponent(item.id)} className="portfolio-redesign__published-card">
    {item.image&&<img src={item.image} alt="" loading="lazy"/>}<div><p>{item.classification} <span>·</span> {item.industry}</p><h3>{item.title}</h3><span>VIEW PROJECT ↗</span></div>
   </Link>)}</div>
  </section>}
  {publishedState==="error"&&items.length===0&&<p className="portfolio-redesign__status" role="status">Published client work is temporarily unavailable. The independent design collection remains available below.</p>}

  <section className="portfolio-redesign__signature" id="portfolio-signature" aria-labelledby="portfolio-signature-title">
   <div className="portfolio-redesign__section-heading"><div><p className="portfolio-redesign__section-kicker">THE SIGNATURE COLLECTION / 01—04</p><h2 id="portfolio-signature-title">Four directions. Four different journeys.</h2></div><p>Explore the challenge each concept addresses, how the experience is structured and where its visitor journey leads.</p></div>
   <div className="portfolio-redesign__signature-list">{featured.map((sample,index)=><article key={sample.id} className={"portfolio-redesign__case portfolio-feature-card portfolio-redesign__case--"+(index%2===0?"image-first":"copy-first")} data-layout={portfolioStudyLayout(sample.id)}>
    <Link to={conceptPath(sample)} className="portfolio-redesign__case-visual" aria-label={"View "+sample.title+" design study"}>
     <img src={"/portfolio-artwork/covers/"+sample.id+"-cover.webp"} alt={sample.title+" independent website design concept"} loading="lazy"/>
     <span className="portfolio-redesign__case-number">0{index+1} <i>/ 04</i></span><span className="portfolio-redesign__case-image-action">VIEW CONCEPT <b aria-hidden="true">↗</b></span>
    </Link>
    <div className="portfolio-redesign__case-copy">
     <p className="portfolio-redesign__case-label">{FEATURE_LABELS[sample.id]||sample.industry.toUpperCase()} <span>INDEPENDENT STUDY</span></p>
     <h3>{sample.title}</h3><p className="portfolio-redesign__case-headline">{sample.headline||sample.title}</p><p className="portfolio-redesign__case-summary">{sample.description}</p>
     <div className="portfolio-redesign__case-thinking"><div><span>THE CHALLENGE</span><p>{sample.challenge}</p></div><div><span>THE DESIGN RESPONSE</span><p>{sample.approach}</p></div></div>
     <div className="portfolio-redesign__visitor-action"><span>PRIMARY VISITOR ACTION</span><strong>{sample.action||"Explore the service"}</strong></div>
     <div className="portfolio-redesign__case-services">{(sample.services||[]).slice(0,3).map(service=><span key={service}>{service}</span>)}</div>
     <div className="portfolio-redesign__case-actions"><Link to={conceptPath(sample)} className="portfolio-redesign__case-detail">Read the design rationale <span aria-hidden="true">↗</span></Link><DemoLink sample={sample}/></div>
    </div>
   </article>)}</div>
  </section>

  <section className="portfolio-redesign__method" aria-labelledby="portfolio-method-title">
   <div className="portfolio-redesign__method-heading"><p className="portfolio-redesign__section-kicker">THE THINKING BEHIND THE DESIGN</p><h2 id="portfolio-method-title">A good-looking page is only the beginning.</h2><p>Each concept is shaped around the person using it — not just the business presenting it.</p></div>
   <div className="portfolio-redesign__method-steps">
    <article><span>01</span><h3>Make it understood.</h3><p>Help visitors recognise what is offered and whether it is relevant to them.</p></article>
    <article><span>02</span><h3>Make choices easier.</h3><p>Organise the information, services and proof around real visitor questions.</p></article>
    <article><span>03</span><h3>Make action obvious.</h3><p>Give people a useful next step, without inventing trust signals or results.</p></article>
   </div>
  </section>

  <section className="portfolio-redesign__archive" aria-labelledby="portfolio-archive-title">
   <div className="portfolio-redesign__section-heading"><div><p className="portfolio-redesign__section-kicker">THE FULL COLLECTION / 05—20</p><h2 id="portfolio-archive-title">More concepts, more contexts.</h2></div><p>{archive.length} further independent studies across professional services, hospitality, commerce, education, technology and local businesses.</p></div>
   <div className="portfolio-redesign__toolbar"><span>FILTER BY SECTOR</span><div className="portfolio-redesign__filters" aria-label="Filter concepts by sector">
    {categories.map(category=><button type="button" key={category} aria-pressed={activeCategory===category} onClick={()=>setActiveCategory(category)} className={activeCategory===category?"is-active":""}>{category}</button>)}
   </div><span className="portfolio-redesign__count portfolio-archive__count">{String(visibleArchive.length).padStart(2,"0")} / {String(archive.length).padStart(2,"0")}</span></div>
   <div className="portfolio-redesign__archive-grid">{visibleArchive.map(sample=><article key={sample.id} className="portfolio-redesign__archive-card portfolio-archive-card" data-layout={portfolioStudyLayout(sample.id)}>
    <Link to={conceptPath(sample)} className="portfolio-redesign__archive-image" aria-label={"View "+sample.title+" design study"}><img src={"/portfolio-artwork/covers/"+sample.id+"-cover.webp"} alt={sample.title+" independent design concept"} loading="lazy"/><span>CONCEPT STUDY</span></Link>
    <div className="portfolio-redesign__archive-copy"><p>{sample.category} <span>·</span> {sample.industry}</p><h3><Link to={conceptPath(sample)}>{sample.title}</Link></h3><p className="portfolio-redesign__archive-description">{sample.description}</p>
     <div className="portfolio-redesign__archive-links"><Link to={conceptPath(sample)}>View design rationale ↗</Link>{isActiveDemo(sample.id)&&<Link to={"/portfolio/demo/"+sample.id}>Try concept ↗</Link>}</div>
    </div>
   </article>)}</div>
  </section>

  <section className="portfolio-redesign__contact" aria-labelledby="portfolio-contact-title">
   <div><p className="portfolio-redesign__section-kicker">HAVE A PROJECT IN MIND?</p><h2 id="portfolio-contact-title">Let's make your next website <em>feel like yours.</em></h2><p>Tell us what your website needs to do. We'll help shape the right direction before anything is built.</p></div>
   <Link to="/book-demo?product=custom-wordpress&market=INTL&source=portfolio" onClick={onConsult} className="portfolio-redesign__contact-button">Discuss your project <span aria-hidden="true">↗</span></Link>
  </section>
 </div>;
}
