import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGeoContentPrompt,
  buildPageContentPrompt,
  buildSectionContentPrompt,
  resolveAiGenerationScope,
} from "../src/lib/aiGenerationPrompts.ts";

test("page generation prompt includes the supplied page and business context", () => {
  const prompt = buildPageContentPrompt({
    pageTitle: "Emergency repairs",
    businessName: "Northside Plumbing",
    industry: "Plumbing",
    location: "Petaling Jaya",
    tone: "Direct and reassuring",
    businessNature: "Residential repairs, with same-day availability confirmed by the owner",
  });

  assert.match(prompt, /Emergency repairs/);
  assert.match(prompt, /Petaling Jaya/);
  assert.match(prompt, /same-day availability confirmed by the owner/);
  assert.match(prompt, /Do not invent claims/);
});

test("section and GEO prompts retain context instead of silently dropping it", () => {
  const section = buildSectionContentPrompt({
    sectionType: "Services",
    businessName: "Northside Plumbing",
    industry: "Plumbing",
    location: "Petaling Jaya",
    tone: "Direct",
    businessNature: "Residential repairs",
    customPrompt: "Lead with emergency callouts",
  });
  const geo = buildGeoContentPrompt({
    businessName: "Northside Plumbing",
    industry: "Plumbing",
    location: "Petaling Jaya",
    businessNature: "Residential repairs",
  });

  assert.match(section, /Lead with emergency callouts/);
  assert.match(section, /Residential repairs/);
  assert.match(geo, /Petaling Jaya/);
  assert.match(geo, /Do not invent service areas/);
});

test("marketing AI scope preserves both business and selected website IDs", () => {
  assert.deepEqual(
    resolveAiGenerationScope({ id: "business-1", websiteId: "website-2" }),
    { businessId: "business-1", websiteId: "website-2" },
  );
  assert.deepEqual(
    resolveAiGenerationScope({ businessId: "business-3" }),
    { businessId: "business-3", websiteId: undefined },
  );
});
