import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("homepage restores two featured plans and two compact plans with transparent fees and terms", () => {
  const homepage = readFileSync("src/components/BrandLedLandingPage.tsx", "utf8");
  const from = homepage.indexOf('<section id="plans"');
  const to = homepage.indexOf('What you keep', from);
  assert.ok(from >= 0 && to > from);
  const section = homepage.slice(from, to);
  assert.match(homepage, /const priced = \[managed, growth\]/);
  assert.match(homepage, /const secondaryPlans = \[profilePlan, partner\]/);
  assert.match(section, /md:grid-cols-2/);
  assert.match(section, /formatCommercialMoney\(price.setupFee, price.currency\)/);
  assert.match(section, /planHighlights\[index\]/);
  assert.match(section, /formatCommercialMoney\(price\?\.monthlyPrice/);
  assert.match(section, /formatCommercialMoney\(price\?\.setupFee/);
  assert.match(section, /formatCommitmentLabel\(getMinimumTermMonths\(price\)\)/);
  assert.match(section, /!pricingLoading && !pricingError && Boolean\(price\)/);
  assert.match(section, /Compare full plan scope/);
  assert.match(section, /No leads, rankings or sales are guaranteed/);
  assert.doesNotMatch(section, /Standard initial term total|planComparisonRows/);
  assert.match(section, /personal-profile/);
  assert.match(section, /plan-growth-partner/);
});

test("Personal Profile is its own focused page with live-priced product instead of the full pricing catalogue", () => {
  const page = readFileSync("src/components/PersonalProfilePage.tsx", "utf8");
  assert.match(page, /usePublicCommercialPricing/);
  assert.match(page, /getCommercialPrice\(product, "INTL"\)/);
  assert.match(page, /PLAN_DELIVERY_STANDARDS\["personal-profile"\]/);
  assert.match(page, /product=personal-profile#plan-personal-profile/);
  assert.doesNotMatch(page, /<Pricing\b|\$99 setup|\$29\/month USD|Your Name|Consultant · Coach · Specialist/);
  assert.match(page, /PublicSiteHeader/);
  assert.match(page, /PublicSiteFooter/);
});

test("public preview states the same USD-only new-customer billing policy as pricing", () => {
  const preview = readFileSync("generate-preview/index.html", "utf8");
  const pricing = readFileSync("pricing/index.html", "utf8");
  assert.match(preview, /New-customer plans are currently billed in US dollars \\(USD\\), regardless of your country/);
  assert.match(pricing, /New-customer website plans are currently quoted and billed in USD, regardless of your country/);
  assert.doesNotMatch(preview, /selected country and currency/);
});

test("restored homepage retains accessible FAQs and ownership terms", () => {
  const home = readFileSync("src/components/BrandLedLandingPage.tsx", "utf8");
  assert.match(home, /c26-faq-section/);
  assert.match(home, /px-5 py-5 sm:px-8/);
  assert.match(home, /focus-visible:ring-2/);
  assert.match(home, /What you keep/);
  assert.match(home, /subject to third-party rights/);
  assert.match(home, /before your service ends/);
  assert.match(home, /Platform code and proprietary tools are not included/);
  assert.match(home, /<Link to="\/terms"/);
  assert.match(home, /<Link to="\/pricing"/);
  assert.match(home, /See my free website preview/);
});

test("Personal Profile Concept 2 uses real catalogue pricing, a focused offer and interactive examples", () => {
  const page = readFileSync("src/components/PersonalProfilePage.tsx", "utf8");
  const pricing = readFileSync("src/components/Pricing.tsx", "utf8");
  const stylesheet = readFileSync("src/styles/personalProfileSales.css", "utf8");
  assert.match(page, /A professional website for you/);
  assert.match(page, /Managed by us/);
  assert.match(page, /pp2-hero-price/);
  assert.match(page, /Illustrative concepts with sample names and stock photography/);
  assert.match(page, /aria-pressed=\{active === example.id\}/);
  assert.match(page, /product=personal-profile#plan-personal-profile/);
  assert.match(page, /delivery\.revisions/);
  assert.match(page, /getMinimumTermMonths\(price\)/);
  assert.match(page, /usePublicCommercialPricing/);
  assert.match(page, /priceReady/);
  assert.match(pricing, /requestedProduct !== "personal-profile"/);
  assert.match(pricing, /setPendingProduct\(item\)/);
  assert.match(pricing, /termsAccepted/);
  assert.match(stylesheet, /@media\(max-width:560px\)/);
  assert.match(stylesheet, /prefers-reduced-motion/);
  assert.match(stylesheet, /pp2-laptop/);
  assert.match(stylesheet, /pp2-phone/);
  assert.doesNotMatch(page, /<Pricing\b|\$29\/month USD|Your Name/);
});

test("Personal Profile animations respect reduced motion and retain working checkout", () => {
  const page = readFileSync("src/components/PersonalProfilePage.tsx", "utf8");
  assert.match(page, /useReducedMotion/);
  assert.match(page, /whileInView=/);
  assert.match(page, /viewport=\{\{ once: true/);
  assert.match(page, /AnimatePresence mode="wait"/);
  assert.match(page, /initial=\{reduce \? false/);
  assert.match(page, /OrderLink/);
  assert.match(page, /trackPublicEvent/);
  assert.match(page, /aria-label="Switch illustrative personal website example"/);
  assert.match(page, /aria-labelledby="pp2-faq-title"/);
  assert.match(page, /pp2-final/);
  assert.doesNotMatch(page, /\$149|\$249|\$499|Trusted by professionals/);
});
