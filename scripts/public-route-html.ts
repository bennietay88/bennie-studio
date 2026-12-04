import type { Plugin } from "vite";
import { RESOURCE_ARTICLES } from "../src/content/resources";
import { findOwnSalesSeoPage } from "../src/constants/ownSalesSeoPages";
import { COMPARISON_GUIDES } from "../src/content/comparisonGuides";
import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { portfolioSeoTitle, PERSONAL_PROFILE_SEO_TITLE, PERSONAL_PROFILE_SEO_DESCRIPTION, DENTAL_SAMPLE_SEO } from "../src/lib/publicSeoTitles";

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
        const shell = String(home.source).replace(htmlPriceSection, "").replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head
          .replace(/<title>[\s\S]*?<\/title>/i, "<title>Bennie Studio</title>")
          .replace(/<meta\s+(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/gi, "")
          .replace(/<link\s+rel="canonical"[^>]*>/gi, "")
          .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, ""));
        this.emitFile({ type: "asset", fileName: "app-shell.html", source: shell });
        const examples = bundle["case-studies/index.html"];
        if (examples?.type === "asset") this.emitFile({type:"asset",fileName:"examples/index.html",source:withPublicFirstPaint(String(examples.source),"/examples")});
        const template = bundle["resources/index.html"];
        if (!template || template.type !== "asset") throw Error("Missing built resources entry");
        const pages = [
          DENTAL_SAMPLE_SEO,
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
          const description = escapeHtml(page.description);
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
          this.emitFile({ type: "asset", fileName, source: withPublicFirstPaint(html, page.path) });
        }
        for (const [filename, asset] of Object.entries(bundle)) {
          if (asset.type !== "asset" || !filename.endsWith("/index.html")) continue;
          const pathname = "/" + filename.slice(0, -"/index.html".length);
          asset.source = withPublicFirstPaint(String(asset.source), pathname);
        }
      },
    },
  };
}
