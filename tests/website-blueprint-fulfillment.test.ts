import test from "node:test";
import assert from "node:assert/strict";
import {
  WebsiteBlueprintSchema,
  createManagedWebsiteBlueprint,
  createWordPressWebsiteBlueprint,
  evaluateManagedWebsiteBlueprint,
  evaluateWordPressWebsiteBlueprint,
} from "../src/lib/websiteBlueprint.js";
import { ProductionBriefSchema, createFoundation } from "../src/lib/customProductionPlan.js";
import { applyProductionArt, asDesignWebsite } from "../src/lib/premiumProductionDesign.js";

const brief = ProductionBriefSchema.parse({
  brand: "Orchid Advisory",
  industry: "Professional services",
  audience: "Business owners",
  goal: "Discuss business requirements",
  services: [{ title: "Consultation", body: "Discuss the project and agree its scope." }],
  facts: ["Consultations are available by appointment."],
  tone: "Clear and professional",
  email: "hello@example.com",
  primary: "#213b55",
  accent: "#ffcb77",
  style: "editorial",
});

const plan = applyProductionArt(createFoundation(brief), "editorial_authority");

test("WordPress output creates a versioned platform-neutral blueprint", () => {
  const blueprint = createWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000001",
    revision: 3,
    brief,
    plan,
  });

  assert.equal(blueprint.schemaVersion, 1);
  assert.equal(blueprint.deliveryTarget, "wordpress");
  assert.equal(blueprint.project.revision, 3);
  assert.equal(blueprint.business.name, brief.brand);
  assert.equal(blueprint.pages.length, plan.pages.length);
  assert.equal(blueprint.pages[0].sections[0].kind, "hero");
  assert.equal(blueprint.pages[0].sections[0].layout, plan.pages[0].sections[0].layout);
  assert.equal(blueprint.capabilities.leadCapture, "email_link_only");
  assert.equal(blueprint.capabilities.forms, "not_configured");
  assert.equal(blueprint.capabilities.ecommerce, "not_configured");
  assert.equal(WebsiteBlueprintSchema.safeParse(blueprint).success, true);
});

test("WordPress fulfillment decisions reuse design, content, identity and customer review gates", () => {
  const result = evaluateWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000002",
    revision: 2,
    brief,
    plan,
    operatorReviewed: true,
    evaluatedAt: "2026-12-29T00:00:00.000Z",
  });

  const ids = result.decisionLog.map((entry) => entry.gateId);
  assert.ok(ids.includes("blueprint_integrity"));
  assert.ok(ids.includes("shared_design_quality"));
  assert.ok(ids.includes("content_integrity"));
  assert.ok(ids.includes("source_identity"));
  assert.ok(ids.includes("wordpress_capability_readiness"));
  assert.ok(ids.includes("operator_visual_review"));
  assert.ok(ids.includes("customer_acceptance"));
  assert.equal(result.decisionLog.find((entry) => entry.gateId === "operator_visual_review")?.status, "passed");
  assert.equal(result.decisionLog.find((entry) => entry.gateId === "customer_acceptance")?.status, "review_required");
  assert.equal(result.decisionLog.find((entry) => entry.gateId === "wordpress_capability_readiness")?.status, "review_required");
  assert.ok(["blocked", "awaiting_platform_and_customer_acceptance"].includes(result.status));
});

test("managed output uses the same blueprint contract and existing launch policy", () => {
  const website = asDesignWebsite(plan);
  const blueprint = createManagedWebsiteBlueprint(website, {
    projectId: website.id,
    revision: 4,
    businessId: website.businessId,
    businessName: brief.brand,
  });

  assert.equal(blueprint.deliveryTarget, "managed");
  assert.equal(blueprint.source, "managed_website");
  assert.equal(blueprint.project.revision, 4);
  assert.equal(blueprint.business.name, brief.brand);
  assert.equal(blueprint.pages.length, website.pages.length);

  const result = evaluateManagedWebsiteBlueprint(website, {
    projectId: website.id,
    revision: 4,
    internalReviewApproved: false,
    responsiveReviewApproved: false,
    customerApproved: false,
    evaluatedAt: "2026-12-29T00:00:00.000Z",
  });
  assert.ok(result.decisionLog.some((entry) => entry.gateId === "managed_launch_readiness"));
  assert.equal(result.decisionLog.find((entry) => entry.gateId === "customer_acceptance")?.status, "review_required");
  assert.equal(result.decisionLog.find((entry) => entry.gateId === "internal_creative_and_responsive_review")?.status, "review_required");
});

test("blueprint schema rejects unsupported delivery targets and malformed page records", () => {
  const blueprint = createWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000003",
    brief,
    plan,
  });
  assert.equal(WebsiteBlueprintSchema.safeParse({ ...blueprint, deliveryTarget: "astro" }).success, false);
  assert.equal(WebsiteBlueprintSchema.safeParse({
    ...blueprint,
    pages: [{ ...blueprint.pages[0], title: "" }],
  }).success, false);
});

test("WordPress source redesign retains a required identity gate", () => {
  const sourceBrief = ProductionBriefSchema.parse({
    ...brief,
    sourceUrl: "https://orchid.example.com",
    identityFacts: ["Established in 2012."],
  });
  const sourcePlan = applyProductionArt(createFoundation(sourceBrief), "editorial_authority");
  const result = evaluateWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000004",
    brief: sourceBrief,
    plan: sourcePlan,
  });
  assert.ok(result.blockers.some((item) => item.includes("source identity and typography review")));
});
test("blueprint schema enforces source-target pairing and unique page slugs", () => {
  const blueprint = createWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000005",
    brief,
    plan,
  });
  assert.equal(WebsiteBlueprintSchema.safeParse({
    ...blueprint,
    source: "managed_website",
  }).success, false);
  assert.equal(WebsiteBlueprintSchema.safeParse({
    ...blueprint,
    pages: [blueprint.pages[0], { ...blueprint.pages[1], slug: blueprint.pages[0].slug }],
  }).success, false);
});
test("Growth Core form intent remains pending until destination plugin installation is verified", () => {
  const corePlan = { ...plan, contactMode: "growth_core_form" as const };
  const blueprint = createWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000006",
    brief,
    plan: corePlan,
  });
  assert.equal(blueprint.capabilities.leadCapture, "not_configured");
  assert.equal(blueprint.capabilities.forms, "not_configured");
  const result = evaluateWordPressWebsiteBlueprint({
    projectId: "00000000-0000-4000-8000-000000000006",
    brief,
    plan: corePlan,
  });
  assert.ok(result.warnings.some((item) => item.includes("install and activate the independent plugin")));
  assert.equal(
    result.decisionLog.find((entry) => entry.gateId === "wordpress_capability_readiness")?.status,
    "review_required",
  );
  assert.ok(result.decisionLog.find((entry) => entry.gateId === "wordpress_capability_readiness")?.evidence.some((item) => item.includes("shortcode")));
});
