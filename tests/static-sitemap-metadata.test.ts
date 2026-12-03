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
