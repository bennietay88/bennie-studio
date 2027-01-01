import { publicAuditDescription } from "../src/lib/publicAuditDescriptions";
import type { Plugin } from "vite";
import { RESOURCE_ARTICLES } from "../src/content/resources";
import { findOwnSalesSeoPage } from "../src/constants/ownSalesSeoPages";
import { COMPARISON_GUIDES } from "../src/content/comparisonGuides";
import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { WORK_SAMPLES } from "../src/lib/unifiedPortfolioStudies";
import { portfolioSeoTitle, PERSONAL_PROFILE_SEO_TITLE, PERSONAL_PROFILE_SEO_DESCRIPTION, DENTAL_SAMPLE_SEO } from "../src/lib/publicSeoTitles";
import {mainProjectServices,formatCustomServicePrice,customServiceQuotePath} from "../src/lib/customServiceCatalogue";


function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}


// Build-time first-paint HTML for known public documents. No CMS requests,
// client storage or private data enter the static content.
export function withPublicFirstPaint(html: string, pathname: string) {
  if (pathname === "/" || html.includes('id="bt-public-start"')) return html;
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s*\|\s*Bennie Studio\s*$/i, "") || "Bennie Studio";
  const description = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] || "Explore managed website design and ongoing care.";
  const path = escapeHtml(pathname);
  const shell = '<div id="bt-public-start" data-bt-path="' + path + '" hidden>' +
    '<header class="bt-start-nav"><a class="bt-start-brand" href="/"><b>B</b> Bennie Studio</a><nav aria-label="Main navigation"><a href="/services">Managed Websites</a><a href="/portfolio">Portfolio</a><a href="/pricing">Pricing</a></nav><a class="bt-start-cta" href="/generate-preview">Free website preview</a></header>' +
    '<section class="bt-start-hero bt-start-interior" aria-label="Page introduction"><div><p class="bt-start-kicker">BENNIE STUDIO</p><div class="bt-start-title" role="heading" aria-level="1">' + title + '</div><p>' + description + '</p><div class="bt-start-actions"><a class="bt-start-cta" href="/generate-preview">Get a free website preview ↗</a><a href="/pricing">Explore pricing ↗</a></div></div></section></div>' +
    '<script src="/public-start.js"></script>';
  if (!/<div\s+id="root"\s*><\/div>/.test(html)) throw new Error("Missing public route root: " + pathname);
  return html.replace("</head>", '<link rel="stylesheet" href="/public-start.css" /></head>')
    .replace(/<div\s+id="root"\s*><\/div>/, shell + '<div id="root"></div>');
}



/** Serve real article and catalogue content in ordinary HTML, not a noscript
 * duplicate. RouteReady removes the summary once the React route commits. */
export function publicDocumentSummary(html: string, pathname: string) {
  const article = RESOURCE_ARTICLES.find(item => pathname === "/resources/" + item.slug);
  const study = DEFAULT_PORTFOLIO_ITEMS.find(item => item.published && pathname === "/case-studies/showcase/" + item.slug);
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s*\|\s*Bennie Studio\s*$/i, "") || "Bennie Studio";
  const paragraph = (value: string) => "<p>" + escapeHtml(value) + "</p>";
  const section = (heading: string, value: string) => "<h2>" + escapeHtml(heading) + "</h2>" + paragraph(value);
  let body = "";
  if (article) body = "<h1>" + escapeHtml(article.title) + "</h1>" + paragraph(article.excerpt) + paragraph(article.intro) + article.sections.map(item => section(item.heading,item.body)).join("") + '<p><a href="/resources">More website guides</a></p>';
  if (study) body = "<h1>" + escapeHtml(study.headline) + "</h1>" + paragraph("Illustrative website design concept by Bennie Studio, not a commissioned customer project.") + section("The business challenge",study.challenge) + section("Our design approach",study.approach) + section("Primary enquiry goal",study.goal) + "<h2>Website sections</h2><ul>" + study.sections.map(item => "<li>" + escapeHtml(item) + "</li>").join("") + '</ul><p><a href="/examples">Browse website examples</a></p>';
  const importedStudy = WORK_SAMPLES.find(item => pathname === "/portfolio/studies/" + item.id);
  if (importedStudy) body = "<h1>" + escapeHtml(importedStudy.title) + "</h1>" + paragraph("Independent concept study, not commissioned client work.") + paragraph(importedStudy.description) + section("The brief", importedStudy.challenge || "") + section("Design approach", importedStudy.approach || "") + '<p><a href="/portfolio">Browse portfolio</a> · <a href="/book-demo">Discuss a similar website</a></p>';
  if (pathname === "/portfolio") {
    const featuredIds = new Set([
      "kinfolk-property-group",
      "form-and-field-architecture",
      "solace-physiotherapy",
      "arcana-creative-agency",
    ]);
    const featured = [
      "kinfolk-property-group",
      "form-and-field-architecture",
      "solace-physiotherapy",
      "arcana-creative-agency",
    ].map(id => WORK_SAMPLES.find(item => item.id === id)).filter((item): item is typeof WORK_SAMPLES[number] => Boolean(item));
    const archive = WORK_SAMPLES.filter(item => !featuredIds.has(item.id));
    const studyLink = (item: typeof WORK_SAMPLES[number]) =>
      '<a href="/portfolio/studies/' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + '</a>';
    body = [
      '<p style="color:#49684f;font-size:12px;font-weight:800;letter-spacing:2px">BENNIE STUDIO / SELECTED WORK</p>',
      '<h1>Good websites <em>make things clear.</em></h1>',
      paragraph("Twenty design directions across different industries. One shared belief: a website should feel unmistakably yours and make the next step easy."),
      paragraph("Independent design studies, not commissioned client projects. Approved client work is shown separately."),
      '<p><a href="/book-demo?product=custom-wordpress&amp;market=INTL&amp;source=portfolio">Start a website conversation ↗</a> · <a href="#portfolio-featured">Explore the work ↓</a></p>',
      '<h2 id="portfolio-featured">Four distinct points of view.</h2>',
      paragraph("Start with four of our most developed concepts. Each has its own visual language, content structure and visitor journey."),
      featured.map(item =>
        '<article><p style="color:#58765e;font-size:11px;font-weight:800;letter-spacing:1.5px">' + escapeHtml(item.industry.toUpperCase()) + ' / SIGNATURE CONCEPT</p>' +
        '<h3>' + studyLink(item) + '</h3>' +
        paragraph(item.headline || item.description) +
        paragraph(item.description) + '</article>'
      ).join(""),
      '<h2>More ways to make an impression.</h2>',
      paragraph(archive.length + " more design concepts across professional services, hospitality, commerce, education and technology."),
      '<ul>' + archive.map(item =>
        '<li>' + studyLink(item) + ' <span>— ' + escapeHtml(item.industry) + '</span></li>'
      ).join("") + '</ul>',
      '<h2>Let\'s make your next website feel like yours.</h2>',
      paragraph("Tell us what your website needs to do. We will help shape the right direction before anything is built."),
      '<p><a href="/book-demo?product=custom-wordpress&amp;market=INTL&amp;source=portfolio">Discuss your project ↗</a> · <a href="/examples">Managed website examples</a></p>',
    ].join("");
  }
  if (pathname === "/ecommerce") body = "<h1>Build an online store you can manage.</h1>" + paragraph("A scoped WooCommerce build. The starting budget is "+formatCustomServicePrice(mainProjectServices.find(s=>s.id==="online-store")!,"INTL").replace("From ","")+" USD, subject to written scope and quotation.") + section("What we agree before the build", "Product catalogue size, payment provider, shipping regions, taxes, fulfilment, licences, hosting, integrations and acceptance criteria are agreed in writing. No payment is collected from this enquiry.") + '<p><a href="/book-demo?product=custom-wordpress&amp;market=INTL&amp;service=online-store&amp;package=online-store">Request a store quotation</a> · <a href="/custom-websites">Compare custom website projects</a></p>';
  if (pathname === "/agency-partners") body = "<h1>Extend your agency\'s website delivery capacity.</h1>" + paragraph("Discuss scoped website builds, white-label delivery and ownership. Written terms and feasibility are confirmed before commitments.") + '<p><a href="/book-demo?product=agency-partner">Discuss a partnership</a></p>';
  if (pathname === "/custom-websites") {
    body = "<h1>Custom websites and business systems</h1><ul>" + mainProjectServices.map(item=>'<li><a href="'+escapeHtml(customServiceQuotePath(item.id,"INTL")!)+'">'+escapeHtml(item.name)+' · '+escapeHtml(formatCustomServicePrice(item,"INTL"))+' USD</a></li>').join("")+"</ul>"+paragraph("Hosting, domains and third-party licences are purchased separately.");
  }
  if (pathname === "/resources") body = "<h1>Make better decisions about your website.</h1>" + RESOURCE_ARTICLES.map(item => '<h2><a href="/resources/' + escapeHtml(item.slug) + '">' + escapeHtml(item.title) + "</a></h2>" + paragraph(item.excerpt)).join("");
  if (pathname === "/generate-preview") body = "<h1>See your website before you commit.</h1>"
    + paragraph("Start with your business type and business name to explore an illustrative five-page website concept. No email, account or payment is needed for this first look.")
    + section("What you need for your first look", "Choose the closest business type and enter your business name. Your main service and service area are optional at this stage; the preview uses category-based starting content when you leave them blank.")
    + section("What the preview includes", "A preliminary five-page website direction, suggested page structure, customer enquiry path, design, and illustrative copy and imagery. The concept is not saved, sent or published.")
    + section("Save it and compare a plan", "Only if you choose to save the concept will we ask for your email to connect it to an enquiry. This does not subscribe you to marketing updates. Marketing consent is separate and optional.")
    + section("What happens after checkout", "Review the setup fee, first-month fee and monthly recurring amount before paying through Stripe. After successful payment, activate your account using the same email address and provide any remaining business details, real images, copy and domain information. Bennie Studio prepares the first draft within the target shown for your selected plan. You review and approve the website before it is published; your initial concept does not go live automatically.")
    + '<p><a href="/portfolio/sample/dental">See a website sample</a> · <a href="/pricing">Compare plans</a> · <a href="/privacy">Read the privacy policy</a></p>';
  if (pathname === "/design-lab") body = "<h1>One business brief. Three design directions.</h1>" + paragraph("Explore real renderer outputs across ten industries. These are illustrative concepts, not commissioned client projects or proof of commercial results.") + '<p><a href="/examples">Browse website examples</a> · <a href="/generate-preview">Request a free website preview</a></p>';
  const fallback = /<noscript\b[^>]*>([\s\S]*?)<\/noscript>/i;
  if (!body) body = html.match(fallback)?.[1]?.replace(/<\/?main\b[^>]*>/gi,"") || "<h1>" + title + "</h1>";
  const summary = '<section id="server-page-summary" style="max-width:960px;margin:auto;padding:32px 24px;font:16px/1.65 system-ui,sans-serif;color:#0f172a">' + body + '</section>';
  return fallback.test(html) ? html.replace(fallback, () => summary) : html.replace("</body>", () => summary + "</body>");
}

function applyAuditDescription(html: string, pathname: string) {
  const description = publicAuditDescription(pathname, "");
  if (!description) return html;
  return html.replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, (_,prefix) => prefix + escapeHtml(description) + '"');
}

// Refresh crawler-visible prices using the same public catalogue consumed by checkout.
// If the catalogue is unavailable or malformed, fail closed rather than advertise stale rates.
const htmlPriceSection = /<section id="public-html-pricing"[^>]*>[\s\S]*?<\/section>/;
async function currentPublicPricingHtml(fetcher: typeof fetch) {
  const names = ["Managed Website", "Website Growth", "Growth Partner"];
  const slugs = ["managed-website", "website-growth", "growth-partner"];
  const wrapper = (body: string) => '<section id="public-html-pricing" style="max-width:1080px;margin:32px auto;padding:24px;font:16px/1.6 system-ui,sans-serif;color:#172033"><h2>Managed website plans</h2>' + body + '</section>';
  try {
    const response = await fetcher("https://app.bennietay.com/api/public/pricing?market=INTL", { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!response.ok) throw new Error("Pricing unavailable");
    const data = await response.json();
    const cards = slugs.map((slug, index) => {
      const price = data.products?.find((product: {slug:string}) => product.slug === slug)?.price;
      if (price?.currency !== "USD" || price.recurringConfigStatus !== "live" || price.monthlyConfigured !== true || !Number.isFinite(price.setupFee) || price.setupFee < 0 || !Number.isFinite(price.monthlyPrice) || price.monthlyPrice < 0 || !Number.isInteger(price.minimumTermMonths) || price.minimumTermMonths < 0) throw new Error("Unverified pricing");
      const money = (value:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(value);
      const term = price.minimumTermMonths === 0 ? "Month-to-month (no minimum initial term)" : price.minimumTermMonths + "-month initial term";
      return '<article style="border:1px solid #dce2e8;padding:20px"><h3>'+ names[index] +'</h3><p><strong>USD '+money(price.monthlyPrice)+'/month</strong></p><p>USD '+money(price.setupFee)+' setup · '+term+'</p></article>';
    }).join("");
    return wrapper('<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:16px">'+cards+'</div><p>USD, before tax. Confirm current rates at checkout. No leads, rankings or sales are guaranteed.</p><p><a href="/pricing">Compare plan scope</a></p>');
  } catch {
    return wrapper('<p>Current prices could not be verified. <a href="/pricing">Check the live pricing page</a> before ordering.</p><p>No leads, rankings or sales are guaranteed.</p>');
  }
}

export function publicRouteHtml(fetcher: typeof fetch = fetch): Plugin {
  return {
    name: "public-route-html",
    apply: "build",
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        // Homepage crawler HTML and the generic SPA shell are distinct assets.
        // The guarded startup script requests the hero only on the platform homepage.
        const home = bundle["index.html"];
        const homeModule = Object.values(bundle).find(item => item.type === "chunk"
          && item.facadeModuleId?.replaceAll("\\", "/").endsWith("/src/components/BrandLedLandingPage.tsx"));
        if (home?.type === "asset" && homeModule?.type === "chunk") {
          home.source = String(home.source).replace('src="/public-start.js"', 'src="/public-start.js" data-bt-home-module="/' + homeModule.fileName + '"');
        }
        if (!home || home.type !== "asset") throw Error("Missing built homepage");
        const pricingHtml = await currentPublicPricingHtml(fetcher);
        home.source = String(home.source).replace(htmlPriceSection, () => pricingHtml);
        const pricingPage = bundle["pricing/index.html"];
        if (pricingPage?.type === "asset") pricingPage.source = String(pricingPage.source).replace(htmlPriceSection, () => pricingHtml);
        // Preserve the hidden startup markup for existing private-route loading
        // behavior, but never send homepage-specific SEO to unrelated routes.
        const shell = String(home.source).replace(htmlPriceSection, "").replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "").replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head
          .replace(/<title>[\s\S]*?<\/title>/i, "<title>Bennie Studio</title>")
          .replace(/<meta\s+(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/gi, "")
          .replace(/<link\s+rel="canonical"[^>]*>/gi, "")
          .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, ""));
        this.emitFile({ type: "asset", fileName: "app-shell.html", source: shell });
        home.source = publicDocumentSummary(String(home.source), "/");
        const examples = bundle["case-studies/index.html"];
        if (examples?.type === "asset") this.emitFile({type:"asset",fileName:"examples/index.html",source:publicDocumentSummary(withPublicFirstPaint(String(examples.source),"/examples"),"/examples")});
        const template = bundle["resources/index.html"];
        if (!template || template.type !== "asset") throw Error("Missing built resources entry");
        const pages = [
          { path: "/generate-preview", title: "Free Business Website Preview | Bennie Studio", description: "Explore an illustrative five-page website concept before choosing a managed website plan. No email is needed for the first look." },
          { path: "/portfolio", title: "Website Design Portfolio | Bennie Studio", description: "Explore independent website concepts and approved published work from Bennie Studio." },
          { path: "/custom-websites", title: "Custom websites and business systems | Bennie Studio", description: "Compare one-time USD prices for WordPress websites, online stores and custom sales systems with project handover." },
          { path: "/ecommerce", title: "WooCommerce Website Development | Bennie Studio", description: "Custom WooCommerce stores with agreed products, payment, shipping and ownership scope." },
          { path: "/agency-partners", title: "Agency Website Delivery Partnerships | Bennie Studio", description: "Scoped website development and white-label partnerships with agreed project scope, review and handover." },
          ...WORK_SAMPLES.map(item=>({path:"/portfolio/studies/"+item.id,title:portfolioSeoTitle(item.id,item.title),description:item.description})),
          DENTAL_SAMPLE_SEO,
          { path: "/design-lab", title: "Website Design Studies | Bennie Studio", description: publicAuditDescription("/design-lab", "") },
          { path: "/personal-profile", title: PERSONAL_PROFILE_SEO_TITLE, description: PERSONAL_PROFILE_SEO_DESCRIPTION },
          ...DEFAULT_PORTFOLIO_ITEMS.filter(item => item.published).map(item => ({
            path: "/case-studies/showcase/" + item.slug,
            title: portfolioSeoTitle(item.slug, item.title),
            description: `Illustrative Bennie Studio website design concept. ${item.challenge}`,
          })),
          ...RESOURCE_ARTICLES.map(article => ({
            path: "/resources/" + article.slug, title: article.title + " | Bennie Studio", description: article.excerpt,
          })),
          ...Object.values(COMPARISON_GUIDES),
          ...["/pay-monthly-websites", "/website-subscription-service"].map(path => {
            const page = findOwnSalesSeoPage(path);
            if (!page) throw Error("Missing service page " + path);
            return { path, title: page.seoTitle, description: page.metaDescription };
          }),
        ];
        for (const page of pages) {
          const title = escapeHtml(page.title);
          const description = escapeHtml(publicAuditDescription(page.path, page.description));
          const url = "https://app.bennietay.com" + page.path;
          const fileName = page.path.slice(1) + "/index.html";
          const existing = bundle[fileName];
          if (existing?.type === "asset") {
            existing.source = String(existing.source)
              .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${title}</title>`)
              .replace(/(<meta property="og:title" content=")[^"]*"/i, (_, prefix) => prefix + title + '"');
            continue;
          }
          const html = String(template.source)
            .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
            .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, (_, prefix) => prefix + description + '"')
            .replace(/(<meta property="og:title" content=")[^"]*"/, (_, prefix) => prefix + title + '"')
            .replaceAll("https://app.bennietay.com/resources", url)
            .replace(/<noscript>[\s\S]*?<\/noscript>/, () => `<noscript><main><h1>${title}</h1><p>${description}</p></main></noscript>`);
          this.emitFile({ type: "asset", fileName, source: publicDocumentSummary(applyAuditDescription(withPublicFirstPaint(html, page.path), page.path), page.path) });
        }
        for (const [filename, asset] of Object.entries(bundle)) {
          if (asset.type !== "asset" || !filename.endsWith("/index.html")) continue;
          const pathname = "/" + filename.slice(0, -"/index.html".length);
          const html = applyAuditDescription(withPublicFirstPaint(String(asset.source), pathname), pathname);
          if (pathname === "/generate-preview") {
            // Regenerate this summary on every build so pre-hydration copy cannot
            // drift back to the old email-required journey.
            const withoutOldSummary = html.replace(/<section id="server-page-summary"[\s\S]*?<\/section>\s*(?=<\/body>)/i, "");
            asset.source = publicDocumentSummary(withoutOldSummary, pathname);
          } else {
            asset.source = html.includes('id="server-page-summary"') ? html : publicDocumentSummary(html, pathname);
          }
        }
      },
    },
  };
}
