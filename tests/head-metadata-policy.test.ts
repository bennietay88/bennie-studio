import assert from "node:assert/strict";
import test from "node:test";
import { mergeRobots, seoKey } from "../src/lib/headMetadataPolicy";

test("robots reconciliation never weakens restrictive directives", () => {
  assert.equal(mergeRobots(["index,follow", "noindex,nofollow"]), "noindex,nofollow");
  assert.equal(mergeRobots(["none", "index,follow"]), "noindex,nofollow");
  assert.equal(mergeRobots(["noindex,follow", "index,follow"]), "noindex,follow");
  assert.equal(mergeRobots(["index,follow", "nosnippet", "noindex"]), "follow,nosnippet,noindex");
});

test("only known singleton SEO metadata is managed", () => {
  assert.equal(seoKey("meta", { name: "Description" }), "description");
  assert.equal(seoKey("meta", { property: "og:title" }), "og:title");
  assert.equal(seoKey("meta", { name: "og:title" }), "og:title");
  assert.equal(seoKey("link", { rel: "canonical" }), "canonical");
  assert.equal(seoKey("link", { rel: "alternate", hreflang: "en" }), undefined);
  assert.equal(seoKey("meta", { name: "google-site-verification" }), undefined);
  assert.equal(seoKey("script", { type: "application/ld+json" }), undefined);
});
