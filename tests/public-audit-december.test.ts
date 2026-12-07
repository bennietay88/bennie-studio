import assert from "node:assert/strict";
import { test } from "node:test";
import { PUBLIC_AUDIT_DESCRIPTIONS } from "../src/lib/publicAuditDescriptions";
import { publicDocumentSummary } from "../scripts/public-route-html";
test("audited descriptions are unique and within an editorial snippet budget", () => {
  const values = Object.values(PUBLIC_AUDIT_DESCRIPTIONS);
  assert.equal(values.length, 31);
  assert.equal(new Set(values).size, values.length);
  for (const value of values) assert.ok(value.length >= 110 && value.length <= 165, value);
});
test("public article HTML exposes actual sections and a removable single heading", () => {
  const html = publicDocumentSummary('<html><body><noscript><h1>Old</h1></noscript></body></html>', "/resources/plan-a-website-that-gets-results");
  assert.match(html, /id="server-page-summary"/);
  assert.match(html, /Start with the buying decision/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.doesNotMatch(html, /<noscript>/);
});
