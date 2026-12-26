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
test("dental sample has crawler-visible metadata and explicit routing", async () => {
  const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const bundle = {
    "index.html": { type: "asset", source: source("index.html") },
    "resources/index.html": { type: "asset", source: source("resources/index.html") },
  };
  const emitted = new Map<string, string>();
  const hook = publicRouteHtml(async () => new Response(null, {status:503})).generateBundle;
  if (!hook || typeof hook === "function") throw Error("Missing ordered HTML generation hook");
  await Reflect.apply(hook.handler, { emitFile: (asset: {fileName: string; source: string}) => emitted.set(asset.fileName, asset.source) }, [{}, bundle, false]);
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

test("homepage and pricing HTML use verified checkout catalogue and fail closed on errors", async () => {
  const source = (path:string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const products = [
    {slug:"managed-website",monthly:59,setup:99,term:0},
    {slug:"website-growth",monthly:99,setup:149,term:0},
    {slug:"growth-partner",monthly:199,setup:249,term:3},
  ].map(p => ({slug:p.slug,price:{currency:"USD",recurringConfigStatus:"live",monthlyConfigured:true,monthlyPrice:p.monthly,setupFee:p.setup,minimumTermMonths:p.term}}));
  for (const ok of [true,false]) {
    const bundle = {
      "index.html":{type:"asset",source:source("index.html")},
      "pricing/index.html":{type:"asset",source:source("pricing/index.html")},
      "resources/index.html":{type:"asset",source:source("resources/index.html")},
      "case-studies/index.html":{type:"asset",source:source("case-studies/index.html")},
    };
    const emitted = new Map<string,string>();
    const hook = publicRouteHtml(async () => ok ? new Response(JSON.stringify({products}),{status:200}) : new Response(null,{status:503})).generateBundle;
    if (!hook || typeof hook === "function") throw Error("Missing HTML hook");
    await Reflect.apply(hook.handler,{emitFile:(asset:{fileName:string;source:string})=>emitted.set(asset.fileName,asset.source)},[{},bundle,false]);
    for (const key of ["index.html","pricing/index.html"] as const) {
      const pricing = bundle[key].source.match(/<section id="public-html-pricing"[^>]*>[\s\S]*?<\/section>/)?.[0];
      assert.ok(pricing);
      if(ok) {
        assert.match(pricing,/USD \$59\.00\/month/);
        assert.match(pricing,/USD \$99\.00 setup/);
        assert.match(pricing,/USD \$149\.00 setup/);
        assert.match(pricing,/USD \$249\.00 setup/);
        assert.match(pricing,/3-month initial term/);
        assert.match(pricing,/no minimum initial term/);
      } else {
        assert.match(pricing,/Current prices could not be verified/);
        assert.doesNotMatch(pricing,/USD \$\d/);
      }
    }
    assert.ok(!emitted.get("app-shell.html")?.includes('id="public-html-pricing"'));
    assert.match(emitted.get("examples/index.html") || "", /https:\/\/app\.bennietay\.com\/examples/);
  }
});

 test("homepage SEO, first paint and preview entry are industry neutral", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes("<title>" + HOME_SEO_TITLE + "</title>"));
  assert.match(html, /A business website built and managed around your customers\./);
  assert.match(html, /See my free website preview/);
  assert.match(html, /Compare managed plans/);
  assert.doesNotMatch(html, /Build it yourself or let Bennie Studio handle the work/);
  assert.match(html, /href="\/book-demo">Book a website consultation/);
  assert.doesNotMatch(html, /generate-preview\?industry=contractor|websites for renovation contractors/i);
  assert.match(html, /href="\/examples"/);
  assert.match(html, /data-bt-home-src/);
  assert.match(html, /Renovation contractor \/ Sample/);
  assert.doesNotMatch(html, /NOT A LIVE CLIENT WEBSITE|not a commissioned client result/i);
 });


test("custom WordPress public summary exposes MYR prices and scope to crawlers", async () => {
  const source = (path:string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const bundle = {
    "index.html": { type: "asset", source: source("index.html") },
    "resources/index.html": { type: "asset", source: source("resources/index.html") },
    "case-studies/index.html": { type: "asset", source: source("case-studies/index.html") },
  };
  const emitted = new Map<string,string>();
  const hook = publicRouteHtml(async () => new Response(null,{status:503})).generateBundle;
  if (!hook || typeof hook === "function") throw Error("Missing ordered HTML generation hook");
  await Reflect.apply(hook.handler,{emitFile:(asset:{fileName:string;source:string})=>emitted.set(asset.fileName,asset.source)},[{},bundle,false]);
  const page = emitted.get("custom-websites/index.html") || "";
  for (const price of ["RM 3,800","RM 5,800","RM 7,800","RM 800","RM 1,500","RM 3,000"]) {
    assert.ok(page.includes(price), "Missing MYR price " + price);
  }
  assert.match(page,/Custom project starting budgets/);
  assert.match(page,/Smaller WordPress starter projects/);
  assert.match(page,/written proposal defines pages, functionality, revisions/);
  assert.match(page,/Request a scoped quotation/);
  assert.doesNotMatch(page,/US\$(?:199|399|699|899|1,399|1,899)/);
});

test("ecommerce public summary explains the MYR starting budget and quotation scope", async () => {
  const source = (path:string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const bundle = {
    "index.html": { type: "asset", source: source("index.html") },
    "resources/index.html": { type: "asset", source: source("resources/index.html") },
    "case-studies/index.html": { type: "asset", source: source("case-studies/index.html") },
  };
  const emitted = new Map<string,string>();
  const hook = publicRouteHtml(async () => new Response(null,{status:503})).generateBundle;
  if (!hook || typeof hook === "function") throw Error("Missing ordered HTML generation hook");
  await Reflect.apply(hook.handler,{emitFile:(asset:{fileName:string;source:string})=>emitted.set(asset.fileName,asset.source)},[{},bundle,false]);
  const page = emitted.get("ecommerce/index.html") || "";
  assert.match(page,/RM 7,800/);
  assert.match(page,/payment provider, shipping regions, taxes, fulfilment/);
  assert.doesNotMatch(page,/US\$699/);
});
