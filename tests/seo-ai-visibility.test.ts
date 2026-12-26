import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAiVisibilityObservation } from "../server/seo/aiVisibility.js";

test("AI visibility observations normalize duplicate citations and competitor mentions", () => {
  const result = normalizeAiVisibilityObservation({
    provider: "chatgpt",
    query: "best website design agency in Kuala Lumpur",
    observationType: "observed",
    brandMentioned: true,
    citedUrls: ["https://example.com/a", " https://example.com/a ", "https://example.com/b"],
    competitorMentions: ["Competitor A", " Competitor A ", "Competitor B"],
    sourceUrl: "https://chatgpt.com/share/example",
    note: "Observed in a fresh browser session.",
  });
  assert.deepEqual(result.citedUrls, ["https://example.com/a", "https://example.com/b"]);
  assert.deepEqual(result.competitorMentions, ["Competitor A", "Competitor B"]);
  assert.equal(result.brandMentioned, true);
  assert.equal(result.evidence.sourceUrl, "https://chatgpt.com/share/example");
});

test("AI visibility observation query is trimmed", () => {
  const result = normalizeAiVisibilityObservation({
    provider: "perplexity",
    query: "  best local SEO consultant  ",
    observationType: "inferred",
  });
  assert.equal(result.query, "best local SEO consultant");
  assert.equal(result.brandMentioned, null);
});
