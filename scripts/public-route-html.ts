import { publicAuditDescription } from "../src/lib/publicAuditDescriptions";
import type { Plugin } from "vite";
import { RESOURCE_ARTICLES } from "../src/content/resources";
import { findOwnSalesSeoPage } from "../src/constants/ownSalesSeoPages";
import { COMPARISON_GUIDES } from "../src/content/comparisonGuides";
import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { WORK_SAMPLES } from "../src/lib/unifiedPortfolioStudies";
import { portfolioSeoTitle, PERSONAL_PROFILE_SEO_TITLE, PERSONAL_PROFILE_SEO_DESCRIPTION, DENTAL_SAMPLE_SEO } from "../src/lib/publicSeoTitles";
import { projectOfferList } from "../src/lib/customProjectOffers";
import { packageList } from "../src/lib/customWebsitePackages";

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
    '<header class="bt-start-nav"><a class="bt-start-brand" href="/"><b>B</b> Bennie Studio</a><nav aria-label="Main navigation"><a href="/services">Services</a><a href="/examples">Website Examples</a><a href="/pricing">Pricing</a></nav><a class="bt-start-cta" href="/generate-preview">Free website preview</a></header>' +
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
  if (pathname === "/portfolio") body = "<h1>Explore our website work.</h1>" + paragraph("Independent design studies, not commissioned client work.") + WORK_SAMPLES.map(item => '<h2><a href="/portfolio/studies/' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + "</a></h2>" + paragraph(item.description)).join("") + '<p><a href="/examples">Managed website examples</a></p>';
  if (pathname === "/ecommerce") body = "<h1>Build an online store you can manage.</h1>" + paragraph("A scoped WooCommerce build. The starting budget is RM 7,800 (MYR), subject to written scope and quotation.") + section("What we agree before the build", "Product catalogue size, payment provider, shipping regions, taxes, fulfilment, licences, hosting, integrations and acceptance criteria are agreed in writing. No payment is collected from this enquiry.") + '<p><a href="/book-demo?product=custom-wordpress&amp;market=MY&amp;package=online-store">Request a store quotation</a> · <a href="/custom-websites">Compare custom website projects</a></p>';
  if (pathname === "/agency-partners") body = "<h1>Extend your agency\'s website delivery capacity.</h1>" + paragraph("Discuss scoped website builds, white-label delivery and ownership. Written terms and feasibility are confirmed before commitments.") + '<p><a href="/book-demo?product=agency-partner">Discuss a partnership</a></p>';
  if (pathname === "/custom-websites") {
    const offers = projectOfferList.map(item => "<li><strong>" + escapeHtml(item.name) + " — from " + escapeHtml(item.displayPrice) + " (MYR)</strong><p>" + escapeHtml(item.summary) + "</p><a href=\"/book-demo?product=custom-wordpress&amp;market=MY&amp;package=" + encodeURIComponent(item.id) + "\">Discuss this project</a></li>").join("");
    const starter = packageList.map(item => "<li><strong>" + escapeHtml(item.name) + " — " + escapeHtml(item.displayPrice) + " (MYR)</strong><p>" + escapeHtml(item.description) + "</p></li>").join("");
    body = "<h1>Custom WordPress websites, scoped around your business.</h1>" +
      paragraph("Custom WordPress design for businesses that need a distinct brand experience, more involved content structure, ecommerce or agreed integrations. Project enquiries are scoped and quoted in Malaysian ringgit (MYR).") +
      "<h2>Custom project starting budgets</h2><ul>" + offers + "</ul>" +
      "<h2>Smaller WordPress starter projects</h2><ul>" + starter + "</ul>" +
      section("How the project works", "We review your brief, agree deliverables and exclusions, design and build the approved scope, test the agreed functions, obtain your approval and provide a documented handover.") +
      section("What is agreed before payment", "Your written proposal defines pages, functionality, revisions, hosting and licences, payment milestones, acceptance criteria and any ongoing support. Domain registration, premium third-party services, complex migrations and advanced integrations are separate unless explicitly included.") +
      '<p><a href="/book-demo?product=custom-wordpress&amp;market=MY">Request a scoped quotation</a> · <a href="/portfolio">Explore our portfolio</a> · <a href="/pricing">Compare managed website plans</a></p>';
  }
  if (pathname === "/resources") body = "<h1>Make better decisions about your website.</h1>" + RESOURCE_ARTICLES.map(item => '<h2><a href="/resources/' + escapeHtml(item.slug) + '">' + escapeHtml(item.title) + "</a></h2>" + paragraph(item.excerpt)).join("");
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
          { path: "/portfolio", title: "Website Design Portfolio | Bennie Studio", description: "Explore independent website concepts and approved published work from Bennie Studio." },
          { path: "/custom-websites", title: "Custom WordPress Website Design in Malaysia | Bennie Studio", description: "Compare custom Brand, Growth and Online Store website starting budgets in MYR. Agree scope, milestones and WordPress handover before payment." },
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
          asset.source = html.includes('id="server-page-summary"') ? html : publicDocumentSummary(html, pathname);
        }
      },
    },
  };
}
