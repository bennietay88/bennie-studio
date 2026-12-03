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
