import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withPublicFirstPaint } from "../scripts/public-route-html";
import { PERSONAL_PROFILE_SEO_DESCRIPTION, PUBLIC_SEO_DESCRIPTIONS, preferPublicSeoDescription } from "../src/lib/publicSeoTitles";

const countH1 = (html: string) => (html.match(/<h1\b[^>]*>/gi) || []).length;

test("public HTML keeps one native H1 and an accessible startup title", () => {
  const home = readFileSync("index.html", "utf8");
  assert.equal(countH1(home), 1);
  assert.match(home, /class="bt-start-title" role="heading" aria-level="1"/);
  for (const path of ["pricing", "generate-preview", "services", "case-studies", "website-audit", "resources"]) {
    const source = readFileSync(path + "/index.html", "utf8");
    const html = withPublicFirstPaint(source, "/" + path);
    assert.equal(countH1(html), 1, path);
    assert.match(html, /class="bt-start-title" role="heading" aria-level="1"/, path);
    const fallback = html.match(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/i)?.[0] || "";
    const summary = html.match(/<section\b[^>]*\bid="server-page-summary"[^>]*>[\s\S]*?<\/section>/i)?.[0] || "";
    assert.equal(countH1(fallback) + countH1(summary), 1, path + ": native fallback H1");
  }
  assert.match(readFileSync("src/App.tsx", "utf8"), /document\.getElementById\("server-page-summary"\)\?\.remove\(\)/);
  assert.match(readFileSync("public/public-start.css", "utf8"), /#bt-public-start \.bt-start-title\{/);
});

test("personal profile description fits the editorial snippet budget", () => {
  assert.ok(PERSONAL_PROFILE_SEO_DESCRIPTION.length <= 155);
});

test("audited public descriptions stay within editorial budgets and match static documents", () => {
  for (const [key, description] of Object.entries(PUBLIC_SEO_DESCRIPTIONS)) {
    assert.ok(description.length >= 120 && description.length <= 155, key);
    const route = ["renovation-contractor", "dental-clinic", "professional-advisory"].includes(key) ? "case-studies/showcase/" + key : key === "cookie" ? "cookie-policy" : key;
    const html = readFileSync(route + "/index.html", "utf8");
    assert.ok(html.includes('name="description" content="' + description + '"'), route);
  }
  assert.equal(preferPublicSeoDescription("Too short", PUBLIC_SEO_DESCRIPTIONS.contact), PUBLIC_SEO_DESCRIPTIONS.contact);
  assert.equal(preferPublicSeoDescription("x".repeat(160), PUBLIC_SEO_DESCRIPTIONS.contact), PUBLIC_SEO_DESCRIPTIONS.contact);
});
