import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { DEFAULT_PORTFOLIO_ITEMS, type PortfolioItem } from "../lib/portfolioCatalog";
import { portfolioDemoSlug } from "../lib/studioInteractiveDemos";

/** Real design-study assets already shipped with Bennie Studio. Keep stored CMS
 * media authoritative; use these curated built-in screenshots when empty. */
const bundledDesignScreenshots: Record<string,{full:string;thumbnail:string}> = {
  "dental-clinic": { full:"/images/case-studies/optimized/dental-clinic-desktop.jpg", thumbnail:"/images/case-studies/optimized/dental-clinic-desktop-768.jpg" },
  "renovation-contractor": { full:"/images/case-studies/optimized/renovation-contractor-desktop.jpg", thumbnail:"/images/case-studies/optimized/renovation-contractor-desktop-768.jpg" },
  "professional-advisory": { full:"/images/case-studies/optimized/consultant-desktop.jpg", thumbnail:"/images/case-studies/optimized/consultant-desktop-768.jpg" },
  "tuition-centre": { full:"/images/case-studies/optimized/tuition-centre-desktop.jpg", thumbnail:"/images/case-studies/optimized/tuition-centre-desktop-768.jpg" },
  "beauty-wellness": { full:"/images/case-studies/optimized/beauty-studio-desktop.jpg", thumbnail:"/images/case-studies/optimized/beauty-studio-desktop-768.jpg" },
};

/** A deliberately labelled concept composition is safer than an empty,
 * broken or fabricated client screenshot. Always distinguish it from demos. */
function PortfolioConceptFallback({item}:{item:PortfolioItem}) {
  const category=item.category.toLowerCase();
  const theme=category.includes("health") || category.includes("pet")
    ? "care" : category.includes("property") || category.includes("creative") || category.includes("event")
    ? "editorial" : category.includes("home") || category.includes("automotive")
    ? "service" : category.includes("finance") || category.includes("professional")
    ? "corporate" : "warm";
  return <div className={`portfolio-concept-preview portfolio-concept-${theme}`}
    role="img" aria-label={`Illustrative ${item.category.toLowerCase()} website direction for ${item.title}`}>
    <div className="portfolio-concept-nav"><span>{item.title}</span><span aria-hidden="true">SERVICES &nbsp; · &nbsp; ABOUT &nbsp; · &nbsp; CONTACT</span></div>
    <div className="portfolio-concept-content">
      <div className="portfolio-concept-message">
        <span className="portfolio-concept-kicker">{item.category.toUpperCase()} / DESIGN CONCEPT</span>
        <strong>{item.headline}</strong>
        <span className="portfolio-concept-cta">{item.goal} <ArrowUpRight size={15} aria-hidden="true"/></span>
      </div>
      <div className="portfolio-concept-art" aria-hidden="true">
        <span className="portfolio-concept-orbit"/>
        <span className="portfolio-concept-illustration">{category.includes("property") ? "01" : category.includes("health") ? "+" : category.includes("home") ? "↗" : "B"}</span>
        <span className="portfolio-concept-art-caption">{item.style}</span>
      </div>
    </div>
    <div className="portfolio-concept-footer"><span>EXPLORATORY WEBSITE DIRECTION</span><span>NOT A CLIENT SCREENSHOT</span></div>
  </div>;
}

export function PortfolioShowcaseVisual({ item, compact = false, priority = false }: {
  item: PortfolioItem;
  compact?: boolean;
  priority?: boolean;
}) {
  const bundledImage = bundledDesignScreenshots[item.slug];
  const captured = DEFAULT_PORTFOLIO_ITEMS.find(entry => entry.slug === item.slug);
  const sources = [...new Set([item.coverImage, item.desktopImage, captured?.coverImage, captured?.desktopImage, bundledImage?.full].filter((value): value is string => Boolean(value)))];
  const signature = sources.join("|");
  const [failure, setFailure] = React.useState({ signature: "", index: 0 });
  const index = failure.signature === signature ? failure.index : 0;
  const image = sources[index];
  return <div className="portfolio-motion-image relative min-w-0 overflow-hidden border-b border-slate-200 bg-[#eef2f7]">
    {image ? <img data-testid="portfolio-screenshot"
      src={image}
      sizes={compact ? "(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 560px" : "(max-width: 768px) 100vw, 50vw"}
      width={960}
      height={600}
      alt={item.imageAlt || `${item.title} illustrative website design study`}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      onError={() => setFailure({ signature, index: index + 1 })}
      className={`block w-full object-cover object-top ${compact ? "aspect-[8/5]" : "aspect-[8/5]"}`}
    /> : <PortfolioConceptFallback item={item}/>}
    {item.featured && <span className="absolute left-3 top-3 rounded bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-900 shadow-sm">Featured concept</span>}
  </div>;
}

export function PortfolioShowcaseCard({ item }: { item: PortfolioItem }) {
  const detailPath="/case-studies/showcase/"+item.slug;
  const demoSlug=portfolioDemoSlug(item.slug,item.livePreviewSlug);
  const livePath=demoSlug?"/case-studies/showcase/"+demoSlug+"/preview":"";
  return <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#dce2e8] bg-white shadow-[0_12px_28px_-25px_rgba(20,24,33,.25)]" data-testid="portfolio-card">
    <header className="px-5 pb-4 pt-5 bg-white text-slate-900">
      <p className="text-xs font-semibold tracking-wide !text-[#526073]">{item.category} · {item.style}</p>
      <h3 data-testid="portfolio-card-title" className="mt-2 !text-xl !font-bold !leading-tight !text-[#141821]"><Link to={detailPath} aria-label={`View ${item.title} design study`} className="!text-[#141821] hover:underline">{item.title}</Link></h3>
    </header>
    <Link to={livePath||detailPath} className="relative block" aria-label={livePath?`Open ${item.title} live website`:`Preview ${item.title} design`}>
      <PortfolioShowcaseVisual item={item} compact />
      {livePath&&<span className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-bold !text-slate-900 shadow-md">Open live website <ArrowUpRight size={16} aria-hidden="true"/></span>}
    </Link>
    <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
      <p className="text-sm leading-6 !text-slate-600">{item.headline}</p>
      <p className="mt-3 text-xs !text-slate-500">Illustrative design concept · {item.goal}</p>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-5 text-sm font-semibold">
        {livePath&&<Link to={livePath} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#17334b] px-4 py-2 !text-white hover:bg-[#244967]">Live demo <ArrowUpRight size={16} aria-hidden="true"/></Link>}
        <Link to={detailPath} className="inline-flex min-h-11 items-center !text-[#1741ed] hover:underline">Case study details →</Link>
      </div>
    </div>
  </article>;
}
