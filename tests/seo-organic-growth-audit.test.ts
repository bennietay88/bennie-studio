import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeGeoReadiness, analyzeOrganicSite, extractSitemapUrls, validateCrawlTarget } from "../server/seo/organicGrowthAudit.js";

test("crawl target rejects local, private, credentialed and cross-domain URLs", () => {
  assert.equal(validateCrawlTarget("http://localhost/admin").ok, false);
  assert.equal(validateCrawlTarget("http://192.168.1.2").ok, false);
  assert.equal(validateCrawlTarget("https://user:pass@example.com").ok, false);
  assert.equal(validateCrawlTarget("https://other.example/path", "example.com").ok, false);
  assert.equal(validateCrawlTarget("https://example.com/path", "example.com").ok, true);
});

test("sitemap extraction keeps unique same-host URLs only", () => {
  const urls = extractSitemapUrls("<urlset><url><loc>https://example.com/a</loc></url><url><loc>https://evil.test/x</loc></url><url><loc>https://example.com/a</loc></url></urlset>", "https://example.com");
  assert.deepEqual(urls, ["https://example.com/a"]);
});

test("site audit detects missing alt, duplicate metadata, noindex and invalid schema", () => {
  const html = '<html><head><title>Same title</title><meta name="description" content="Same description"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width"><script type="application/ld+json">{bad}</script></head><body><h1>A</h1><h1>B</h1><img src="/x.png"></body></html>';
  const result = analyzeOrganicSite([
    { url: "https://example.com/a", statusCode: 200, responseTimeMs: 10, html },
    { url: "https://example.com/b", statusCode: 200, responseTimeMs: 10, html },
  ]);
  assert.equal(result.metrics.imagesWithoutAlt, 2);
  assert.equal(result.metrics.pagesWithDuplicateTitle, 2);
  assert.equal(result.metrics.pagesWithNoindex, 2);
  assert.equal(result.metrics.pagesWithInvalidJsonLd, 2);
  assert.ok(result.findings.length >= 5);
});

test("GEO readiness distinguishes visible evidence from schema and profile claims", () => {
  const html = '<html><body><h1>Acme Web Design</h1><p>Acme Web Design helps small businesses create clear websites and service pages.</p><p>Contact +60123456789</p><script type="application/ld+json">{"@type":"Organization","name":"Acme Web Design","sameAs":["https://example.com/profile"]}</script></body></html>';
  const result = analyzeGeoReadiness({ html, businessName: "Acme Web Design", description: "Acme Web Design provides website services for small businesses with measurable enquiry outcomes.", services: ["web design"], phone: "+60123456789", sameAs: ["https://example.com/profile"] });
  assert.equal(result.checks.businessIdentity, true);
  assert.equal(result.checks.entitySchema, true);
  assert.equal(result.checks.externalEntityReferences, true);
  assert.ok(result.score > 0);
});


test("SEO audit persists AI discovery findings and metrics", () => {
  const source = readFileSync(new URL("../server/auditJobService.ts", import.meta.url), "utf8");
  assert.match(source, /\.\.\.aiDiscoveryFindings/);
  assert.match(source, /aiDiscoveryChecks: aiDiscoveryResult\.checks/);
  assert.match(source, /blockedAiCrawlers: aiDiscoveryResult\.blockedAgents/);
});
