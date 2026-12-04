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

export function publicRouteHtml(): Plugin {
  return {
    name: "public-route-html",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        // Homepage crawler HTML and the generic SPA shell are distinct assets.
        // The guarded startup script requests the hero only on the platform homepage.
        const home = bundle["index.html"];
        const homeModule = Object.values(bundle).find(item => item.type === "chunk"
          && item.facadeModuleId?.replaceAll("\\", "/").endsWith("/src/components/BrandLedLandingPage.tsx"));
        if (home?.type === "asset" && homeModule?.type === "chunk") {
          home.source = String(home.source).replace('src="/public-start.js"', 'src="/public-start.js" data-bt-home-module="/' + homeModule.fileName + '"');
        }
        if (!home || home.type !== "asset") throw Error("Missing built homepage");
        // Preserve the hidden startup markup for existing private-route loading
        // behavior, but never send homepage-specific SEO to unrelated routes.
        const shell = String(home.source).replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head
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
