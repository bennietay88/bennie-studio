import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { normalizePortfolioLead } from "../src/lib/portfolioLead.ts";

const apiSource = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const routeSource = readFileSync(new URL("../server/publicPortfolioLeadRoutes.ts", import.meta.url), "utf8");

const validLead = {
  name: "  Aisha Tan  ",
  email: " Aisha@example.com ",
  industry: "Clinic",
  message: "I would like to discuss a new website for our clinic.",
  source: "portfolio",
  sourcePage: "/examples/clinic",
  consent: true,
  consentGiven: true,
  consentTimestamp: "2026-08-24T10:00:00+08:00",
  privacyPolicyVersion: "v1.0",
  utmSource: "portfolio",
  utmMedium: "referral",
  utmCampaign: "clinic",
  utmContent: "hero",
  utmTerm: "managed website",
  honeypot: "",
};

test("normalizes a valid portfolio lead", () => {
  const lead = normalizePortfolioLead(validLead);
  assert.equal(lead.name, "Aisha Tan");
  assert.equal(lead.email, "aisha@example.com");
  assert.equal(lead.source, "portfolio");
});

test("rejects invalid consent, source, unknown fields and short messages", () => {
  assert.throws(() => normalizePortfolioLead({ ...validLead, consent: false }));
  assert.throws(() => normalizePortfolioLead({ ...validLead, source: "website" }));
  assert.throws(() => normalizePortfolioLead({ ...validLead, extra: "unexpected" }));
  assert.throws(() => normalizePortfolioLead({ ...validLead, message: "too short" }));
});

test("preserves a normalized honeypot for the endpoint to reject", () => {
  const lead = normalizePortfolioLead({ ...validLead, honeypot: "bot" });
  assert.equal(lead.honeypot, "bot");
});

test("registers the portfolio enquiry route with bounded input, origin checks, and escaped notification fields", () => {
  assert.match(apiSource, /registerPublicPortfolioLeadRoutes\(\{/);
  assert.match(routeSource, /app\.options\("\/api\/portfolio-leads"/);
  assert.match(routeSource, /app\.post\([\s\S]*?"\/api\/portfolio-leads"/);
  assert.match(routeSource, /app\.all\("\/api\/portfolio-leads"/);
  assert.match(routeSource, /origin === PORTFOLIO_LEAD_ORIGIN/);
  assert.match(routeSource, /return res\.status\(403\)\.json\(\{ error: "Origin not allowed" \}\)/);
  assert.match(routeSource, /keyPrefix: "portfolio-leads"/);
  assert.match(routeSource, /declaredLength > PORTFOLIO_LEAD_MAX_BODY_BYTES \|\| rawBodyLength > PORTFOLIO_LEAD_MAX_BODY_BYTES/);
  assert.match(routeSource, /if \(leadBody\.honeypot\)/);
  assert.match(routeSource, /escapePortfolioHtml\(leadBody\.message\)/);
  assert.match(routeSource, /metadata: \{ leadId: lead\.id/);
});
