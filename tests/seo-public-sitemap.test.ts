import assert from "node:assert/strict";
import test from "node:test";
import { buildCustomerRobotsTxt, buildCustomerSitemapXml } from "../server/seo/publicSitemap.js";

test("customer sitemap contains home and valid published page slugs only", () => {
  const xml = buildCustomerSitemapXml("example.com", [
    { slug: "" }, { slug: "home" }, { slug: "services/web-design" }, { slug: "../private" },
  ], "2026-12-26T00:00:00.000Z");
  assert.match(xml, /https:\/\/example.com\//);
  assert.match(xml, /https:\/\/example.com\/services\/web-design/);
  assert.doesNotMatch(xml, /private/);
  assert.match(xml, /<lastmod>2026-12-26T00:00:00.000Z<\/lastmod>/);
});

test("customer robots file points to the matching HTTPS sitemap", () => {
  assert.equal(buildCustomerRobotsTxt("example.com"), "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n");
});

test("customer sitemap rejects malformed hostnames", () => {
  assert.throws(() => buildCustomerSitemapXml("example.com/path", []));
});
