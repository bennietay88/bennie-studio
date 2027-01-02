import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { demoNavigation, type DemoPage } from "../src/lib/demoDesignProfiles.ts";
import { INTERACTIVE_DEMOS } from "../src/lib/studioInteractiveDemos.ts";
import { STUDIO_SHOWCASES } from "../src/lib/studioShowcaseDefaults.ts";

const pages: DemoPage[] = ["home", "services", "work", "process", "about", "faq", "contact"];
const showcaseSlugs = [
  ...Object.keys(INTERACTIVE_DEMOS),
  ...STUDIO_SHOWCASES.map((study) => study.slug),
];

test("all interactive showcase concepts have seven distinct, named navigation destinations", () => {
  assert.equal(new Set(showcaseSlugs).size, showcaseSlugs.length);
  for (const slug of showcaseSlugs) {
    const labels = pages.map((page) => demoNavigation(slug, page));
    assert.equal(labels.length, 7, slug);
    assert.equal(labels[0], "Home", slug);
    assert.equal(labels.every((label) => typeof label === "string" && label.trim().length > 0), true, slug);
    assert.equal(new Set(labels).size, 7, slug);
  }
});

test("both showcase preview renderers accept the seven public demo pages", () => {
  const expanded = readFileSync(new URL("../src/components/StudioExpandedLivePreview.tsx", import.meta.url), "utf8");
  const legacy = readFileSync(new URL("../src/components/StudioShowcaseLivePreview.tsx", import.meta.url), "utf8");
  const routeList = '"home", "services", "work", "process", "about", "faq", "contact"';
  assert.ok(expanded.includes('const pages: DemoPage[] = [' + routeList + ']'));
  assert.ok(legacy.includes('const pages = [' + routeList + '] as const'));
  for (const page of ["work", "process", "faq"]) {
    assert.match(expanded, new RegExp('currentPage\\s*===\\s*"'+page+'"'), "expanded preview missing " + page);
    assert.match(legacy, new RegExp('currentPage\\s*===\\s*"'+page+'"'), "legacy preview missing " + page);
  }
});
