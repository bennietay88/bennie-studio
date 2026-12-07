import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import routing from "../vercel.json";
import { seoKey } from "../src/lib/headMetadataPolicy";

test("sitemap entries serve their own canonical URL before hydration", () => {
  const sitemap = readFileSync("public/sitemap.xml", "utf8");
  const locations = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => new URL(match[1]));
  assert.ok(locations.length > 0);
  const rewrites = routing.routes.slice(0, routing.routes.findIndex(route => route.handle === "filesystem"));
  for (const location of locations) {
    const rule = rewrites.find(route => route.src && route.dest && new RegExp(route.src).test(location.pathname));
    const file = rule?.src && rule.dest ? location.pathname.replace(new RegExp(rule.src), rule.dest) : location.pathname;
    const entry = file === "/" ? "/index.html" : file.endsWith(".html") ? file : file + "/index.html";
    const html = readFileSync("dist" + entry, "utf8");
    assert.ok(html.includes(`rel="canonical" href="${location.href}"`), location.pathname);
    assert.equal((html.match(/<title(?:\s[^>]*)?>/gi) || []).length, 1, `${location.pathname} must have exactly one static title`);
    assert.match(html, /<title>[^<]+<\/title>/, `${location.pathname} must have a pre-hydration title`);
    const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || "";
    const keys = new Set<string>();
    for (const match of head.matchAll(/<(meta|link)\b[^>]*>/gi)) {
      const attrs = Object.fromEntries(Array.from(match[0].matchAll(/([\w:-]+)\s*=\s*["\x27]([^"\x27]*)["\x27]/g), item => [item[1], item[2]]));
      const key = seoKey(match[1].toLowerCase(), attrs);
      if (!key) continue;
      assert.ok(!keys.has(key), `${location.pathname}: duplicate static ${key}`);
      keys.add(key);
    }
    assert.match(html, /<meta name="description" content="[^"]+"\s*\/>/, `${location.pathname} must have a pre-hydration description`);
  }
});

import { DEFAULT_PORTFOLIO_ITEMS } from "../src/lib/portfolioCatalog";
import { HOME_SEO_TITLE, PERSONAL_PROFILE_SEO_TITLE, portfolioSeoTitle } from "../src/lib/publicSeoTitles";

test("all built-in showcase documents and personal profile have short unique static titles", () => {
  const pages = [
    { path: "/", title: HOME_SEO_TITLE },
    { path: "/personal-profile", title: PERSONAL_PROFILE_SEO_TITLE },
    ...DEFAULT_PORTFOLIO_ITEMS.filter(item => item.published).map(item => ({ path: "/case-studies/showcase/" + item.slug, title: portfolioSeoTitle(item.slug, item.title) })),
  ];
  const unique = new Set<string>();
  for (const page of pages) {
    const html = readFileSync("dist" + (page.path === "/" ? "" : page.path) + "/index.html", "utf8");
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1]?.replaceAll("&amp;", "&");
    assert.equal(title, page.title, page.path);
    assert.ok(title && Array.from(title).length <= 60, page.path);
    assert.ok(!unique.has(title), page.path);
    unique.add(title);
    assert.ok(html.includes('rel="canonical" href="https://app.bennietay.com' + page.path + '"'), page.path);
  }
});

test("generic app shell does not inherit homepage SEO metadata", () => {
  const html = readFileSync("dist/app-shell.html", "utf8");
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || "";
  assert.match(head, /<title>Bennie Studio<\/title>/);
  assert.doesNotMatch(head, /rel="canonical"|name="description"|property="og:|name="robots"|application\/ld\+json/);
  assert.ok(routing.routes.some(route => route.src === "^/$" && route.dest === "/index.html"));
  assert.equal(routing.routes.at(-1)?.dest, "/app-shell.html");
});


test("December crawl's 18 Bennie Studio canonical pages appear in the sitemap", () => {
  const xml=readFileSync("public/sitemap.xml","utf8");
  const locations=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
  assert.equal(new Set(locations).size,locations.length);
  for(const path of ["/","/generate-preview","/pricing","/services","/book-demo","/examples","/contact","/portfolio/sample/dental","/privacy","/terms","/how-it-works","/case-studies/showcase/renovation-contractor","/about","/case-studies/showcase/tuition-centre","/case-studies/showcase/dental-clinic","/case-studies/showcase/professional-advisory","/website-audit","/personal-profile"]) assert.ok(locations.includes("https://app.bennietay.com"+path),path);
  assert.ok(locations.every(url=>!new URL(url).search && !/^\/(p|preview\/prospect|review)(\/|$)/.test(new URL(url).pathname)));
});
