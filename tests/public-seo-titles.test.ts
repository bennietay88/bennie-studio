import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { portfolioSeoTitle, preferShortStudioTitle, HOME_SEO_TITLE } from "../src/lib/publicSeoTitles";
test("curated portfolio titles are unique and within 60 characters", () => {
 const titles = DEFAULT_PORTFOLIO_ITEMS.map(item => portfolioSeoTitle(item.slug, item.title));
 assert.equal(new Set(titles).size, titles.length);
 assert.ok(titles.every(title => Array.from(title).length <= 60));
});
test("oversized CMS titles keep complete words and brand", () => {
 assert.equal(preferShortStudioTitle("x".repeat(61), HOME_SEO_TITLE), HOME_SEO_TITLE);
 assert.equal(preferShortStudioTitle("Managed Web Design | Bennie Studio", HOME_SEO_TITLE), "Managed Web Design | Bennie Studio");
 const value = portfolioSeoTitle("new-design", "A very long custom title for an impressive new website design portfolio example");
 assert.ok(value.length <= 60 && value.endsWith(" | Bennie Studio"));
});

// Exercise the actual build-time HTML generator with real entry templates.
import { readFileSync } from "node:fs";
import { publicRouteHtml } from "../scripts/public-route-html";
import { DENTAL_SAMPLE_SEO } from "../src/lib/publicSeoTitles";
test("dental sample has crawler-visible metadata and explicit routing", () => {
  const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const bundle = {
    "index.html": { type: "asset", source: source("index.html") },
    "resources/index.html": { type: "asset", source: source("resources/index.html") },
  };
  const emitted = new Map<string, string>();
  const hook = publicRouteHtml().generateBundle;
  if (!hook || typeof hook === "function") throw Error("Missing ordered HTML generation hook");
  Reflect.apply(hook.handler, { emitFile: (asset: {fileName: string; source: string}) => emitted.set(asset.fileName, asset.source) }, [{}, bundle, false]);
  const html = emitted.get("portfolio/sample/dental/index.html");
  assert.ok(html);
  assert.equal((html.match(/<meta name="description"/g) || []).length, 1);
  assert.ok(html.includes('<meta name="description" content="' + DENTAL_SAMPLE_SEO.description + '"'));
  assert.ok(html.includes('<title>' + DENTAL_SAMPLE_SEO.title + '</title>'));
  assert.ok(html.includes('<link rel="canonical" href="https://app.bennietay.com' + DENTAL_SAMPLE_SEO.path + '"'));
  const routes = JSON.parse(source("vercel.json")).routes;
  const route = routes.find((item: {src?: string}) => item.src && new RegExp(item.src).test(DENTAL_SAMPLE_SEO.path));
  assert.equal(route?.dest, "/portfolio/sample/dental/index.html");
  assert.ok(!emitted.get("app-shell.html")?.includes(DENTAL_SAMPLE_SEO.description));
});
