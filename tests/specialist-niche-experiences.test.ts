import test from "node:test";
import assert from "node:assert/strict";
import { buildPagesFromBlueprint } from "../src/constants/pageBlueprints.js";
import { createSpecialistNicheExperience, normaliseSpecialistNicheExperience } from "../src/components/specialist/model.js";

const cases = [
  ["Dental Clinic", "clinic", "Treatments and services"],
  ["Renovation Contractor", "contractor", "Services"],
  ["Tuition Centre", "education", "Programmes"],
  ["Restaurant", "restaurant", "Menu highlights"],
  ["Law Firm", "law", "Practice areas"],
] as const;

test("specialist niche blueprints build editable, industry-specific homepage data", () => {
  for (const [nicheName, kind, primaryTitle] of cases) {
    const pages = buildPagesFromBlueprint({
      businessName: "Example Business",
      nicheName,
      plan: "business",
      services: ["Consultation", "Core service"],
      serviceDetails: [{ title: "Core service", description: "Business-supplied service detail." }],
    });
    const home = pages[0];
    const hero = home.sections.find((section) => section.type === "hero");
    const experience = hero?.content.specialistNicheExperience;
    assert.equal(experience?.kind, kind);
    assert.equal(experience?.primaryTitle, primaryTitle);
    assert.equal(experience?.primaryItems.length, 2);
    assert.equal(experience?.primaryItems[1].description, "Business-supplied service detail.");
    assert.deepEqual(experience?.secondaryItems, []);
    assert.deepEqual(experience?.people, []);
  }
});

test("specialist niche content never invents team members, project outcomes or reviews", () => {
  const value = createSpecialistNicheExperience("contractor", "Example Contractor");
  assert.deepEqual(value.primaryItems, []);
  assert.deepEqual(value.secondaryItems, []);
  assert.deepEqual(value.people, []);
  assert.equal(value.primaryTitle, "Services");
});

test("specialist niche normalisation rejects unknown kinds and bounds editable content", () => {
  assert.equal(normaliseSpecialistNicheExperience({ kind: "real_estate" }), null);
  const safe = normaliseSpecialistNicheExperience({
    kind: "restaurant",
    primaryItems: [{ title: "Dish", description: "x".repeat(900), meta: "x".repeat(150) }, { title: "", description: "Hidden" }],
    people: [{ name: "Chef", role: "Owner" }],
  });
  assert.ok(safe);
  assert.equal(safe.primaryItems.length, 1);
  assert.equal(safe.primaryItems[0].description.length, 500);
  assert.equal(safe.primaryItems[0].meta?.length, 100);
  assert.equal(safe.people.length, 1);
});
