import assert from "node:assert/strict";
import test from "node:test";
import { buildPageSpeedFindings, fetchPageSpeedInsights } from "../server/seo/pageSpeedInsights.js";

test("PageSpeed findings flag poor mobile LCP, CLS and blocking time", () => {
  const findings = buildPageSpeedFindings({
    status: "complete", strategy: "mobile", performanceScore: 42, seoScore: 100,
    accessibilityScore: 90, bestPracticesScore: 88, lcpMs: 4300, cls: 0.31,
    tbtMs: 750, speedIndexMs: 5000, firstContentfulPaintMs: 1800,
    serverResponseTimeMs: 900, opportunities: [],
  });
  assert.deepEqual(findings.map((item) => item.issueKey), [
    "pagespeed:mobile-performance",
    "pagespeed:largest-contentful-paint",
    "pagespeed:cumulative-layout-shift",
    "pagespeed:total-blocking-time",
  ]);
  assert.equal(findings[0].severity, "high");
});

test("PageSpeed fetch rejects invalid targets without making a request", async () => {
  const result = await fetchPageSpeedInsights("file:///etc/passwd");
  assert.equal(result.status, "unavailable");
  assert.equal(result.errorCode, "INVALID_URL");
});

test("Unavailable PageSpeed data does not create audit findings", () => {
  const result = { status: "unavailable" as const, strategy: "mobile" as const, performanceScore: null, seoScore: null, accessibilityScore: null, bestPracticesScore: null, lcpMs: null, cls: null, tbtMs: null, speedIndexMs: null, firstContentfulPaintMs: null, serverResponseTimeMs: null, opportunities: [], errorCode: "HTTP_429" };
  assert.deepEqual(buildPageSpeedFindings(result), []);
});
