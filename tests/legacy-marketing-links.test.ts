import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLegacyMarketingUrl } from "../src/lib/legacyMarketingUrl.ts";

const origin = "https://app.bennietay.com";
const brand = "&utm_source=bennietay.com&utm_medium=website&utm_campaign=";
const portfolio = "&utm_source=portfolio.bennietay.com&utm_medium=referral&utm_campaign=website_preview&utm_content=";
const fixtures = [
  "/website-audit?source=bennietay"+brand+"website-review",
  "/pricing?source=bennietay"+brand+"managed-website",
  "/book-demo?service=custom-website&source=bennietay"+brand+"custom-website",
  "/book-demo?source=bennietay&utm_campaign=consultation&utm_medium=website&utm_source=bennietay.com",
  "/generate-preview?industry=dental&service=managed-website&source=bennietay"+brand+"dental",
  "/book-demo?service=custom-website&source=bennietay"+brand+"custom-website&landing_page=website-design-malaysia-price",
  "/pricing?source=bennietay"+brand+"website-growth",
  "/generate-preview?source=bennietay"+brand+"managed-website",
  "/book-demo?source=bennietay"+brand+"consultation",
  "/website-audit?source=bennietay&utm_campaign=website-review&utm_medium=website&utm_source=bennietay.com",
  "/website-audit?industry=dental&service=managed-website&source=bennietay"+brand+"dental",
  "/pricing?source=bennietay&utm_campaign=managed-website&utm_medium=website&utm_source=bennietay.com",
  "/?source=bennietay.com&utm_source=bennietay.com&utm_medium=referral&utm_campaign=solution&utm_content=managed",
  ...["portfolio_header_cta","portfolio_footer"].map(source => "/generate-preview?source="+source+portfolio+source),
  ...[["clinics-wellness","clinic-booking-funnel"],["professional-services","professional-service-consultation-funnel"],["renovation-interiors","renovation-consultation-funnel"]].map(([industry,template]) => {
    const source = "portfolio_commercial_demo_"+template;
    return "/generate-preview?source="+source+"&industry="+industry+"&template="+template+portfolio+source;
  }),
];

test("all 18 reported app URLs normalize to at most three parameters without losing functional inputs", () => {
  assert.equal(fixtures.length,18);
  for (const fixture of fixtures) {
    const input = new URL(fixture,origin);
    const target = normalizeLegacyMarketingUrl(input);
    assert.ok(target,fixture);
    assert.equal(target.origin,input.origin);
    assert.equal(target.pathname,input.pathname);
    assert.ok(Array.from(target.searchParams).length <= 3);
    for (const key of ["source","industry","service","template","landing_page"]) assert.equal(target.searchParams.get(key),input.searchParams.get(key));
    assert.equal(normalizeLegacyMarketingUrl(target),null);
  }
});

test("unrelated routes, customer domains, external campaigns and extra inputs are untouched", () => {
  const query = "?source=bennietay"+brand+"managed-website";
  for (const url of [
    origin+"/checkout"+query,
    origin+"/login"+query,
    "https://customer.example/pricing"+query,
    origin+"/pricing"+query+"&gclid=example",
    origin+"/pricing"+query+"&source=other",
    origin+"/pricing?utm_source=google&utm_medium=cpc&utm_campaign=managed-website&utm_content=ad",
    origin+"/generate-preview?source=portfolio_header_cta",
  ]) assert.equal(normalizeLegacyMarketingUrl(new URL(url)),null,url);
});
