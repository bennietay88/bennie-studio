import { z } from "zod";
import type { Website } from "../types.js";
import {
  ProductionBriefSchema,
  ProductionPlanSchema,
  assessProduction,
  type ProductionBrief,
  type ProductionPlan,
} from "./customProductionPlan.js";
import {
  asDesignWebsite,
  assessBrandIdentity,
  premiumQuality,
} from "./premiumProductionDesign.js";
import { assessWebsiteDesign } from "./designQa.js";
import { evaluateWorldClassLaunchGate } from "../constants/deliveryStandards.js";
import { auditWebsiteButtons } from "./websiteButtons.js";

const capabilityState = z.enum([
  "not_assessed",
  "not_configured",
  "email_link_only",
  "configured",
]);

const sectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.string().min(1).max(64),
  layout: z.string().max(100).optional(),
  visible: z.boolean(),
  content: z.record(z.string(), z.unknown()),
}).strict();

const pageSchema = z.object({
  id: z.string().min(1).max(120),
  slug: z.string().max(100),
  title: z.string().min(1).max(160),
  description: z.string().max(300).optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(300).optional(),
  sections: z.array(sectionSchema).max(40),
}).strict();

/**
 * Versioned, platform-neutral description of the approved business website.
 * The existing managed renderer and WordPress compiler remain the output
 * adapters; this contract is the shared hand-off and quality-review boundary.
 */
export const WebsiteBlueprintSchema = z.object({
  schemaVersion: z.literal(1),
  deliveryTarget: z.enum(["managed", "wordpress"]),
  source: z.enum(["managed_website", "wordpress_production_plan"]),
  project: z.object({
    id: z.string().min(1).max(128),
    revision: z.number().int().min(1).max(1_000_000),
    businessId: z.string().max(128).optional(),
  }).strict(),
  business: z.object({
    name: z.string().min(1).max(120),
    industry: z.string().max(120).optional(),
    audience: z.string().max(240).optional(),
    goal: z.string().max(240).optional(),
    verifiedFacts: z.array(z.string().max(400)).max(40),
    email: z.string().email().max(254).optional(),
    phone: z.string().max(40).optional(),
  }).strict(),
  brand: z.object({
    primaryColor: z.string().max(40).optional(),
    secondaryColor: z.string().max(40).optional(),
    logoUrl: z.string().max(1000).optional(),
    visualStyle: z.string().max(80).optional(),
    designProfile: z.string().max(80).optional(),
    designPackId: z.string().max(80).optional(),
    designPackVersion: z.string().max(32).optional(),
    typographyProfile: z.string().max(80).optional(),
    spacingProfile: z.string().max(40).optional(),
    motionProfile: z.string().max(40).optional(),
  }).strict(),
  pages: z.array(pageSchema).max(60),
  capabilities: z.object({
    leadCapture: capabilityState,
    forms: capabilityState,
    ecommerce: capabilityState,
    booking: capabilityState,
    analytics: capabilityState,
  }).strict(),
}).strict().superRefine((blueprint, context) => {
  const expectedSource = blueprint.deliveryTarget === "managed"
    ? "managed_website"
    : "wordpress_production_plan";
  if (blueprint.source !== expectedSource) {
    context.addIssue({
      code: "custom",
      path: ["source"],
      message: "Blueprint source must match its delivery target.",
    });
  }
  const slugs = blueprint.pages.map((page) => page.slug);
  if (new Set(slugs).size !== slugs.length) {
    context.addIssue({
      code: "custom",
      path: ["pages"],
      message: "Page slugs must be unique within a website blueprint.",
    });
  }
  const pageIds = blueprint.pages.map((page) => page.id);
  if (new Set(pageIds).size !== pageIds.length) {
    context.addIssue({
      code: "custom",
      path: ["pages"],
      message: "Page IDs must be unique within a website blueprint.",
    });
  }
});

export type WebsiteBlueprint = z.infer<typeof WebsiteBlueprintSchema>;
export type WebsiteDeliveryTarget = WebsiteBlueprint["deliveryTarget"];

export type FulfillmentGateStatus =
  | "passed"
  | "blocked"
  | "review_required"
  | "not_required";

export const FulfillmentDecisionSchema = z.object({
  gateId: z.string().min(1).max(80),
  status: z.enum(["passed", "blocked", "review_required", "not_required"]),
  decidedBy: z.enum(["system", "operator"]),
  reasonCode: z.string().min(1).max(100),
  evidence: z.array(z.string().max(300)).max(12),
  recordedAt: z.string().datetime(),
}).strict();

export type FulfillmentDecision = z.infer<typeof FulfillmentDecisionSchema>;

export type BlueprintContext = {
  projectId: string;
  revision?: number;
  businessId?: string;
  businessName?: string;
};

const recordContent = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};

export function createManagedWebsiteBlueprint(
  website: Website,
  context: BlueprintContext = { projectId: website.id },
): WebsiteBlueprint {
  const pages = (website.pages || []).map((page, pageIndex) => ({
    id: page.id || page.slug || "page-" + pageIndex,
    slug: page.slug || "",
    title: page.title || "Untitled page",
    ...(page.seo?.description ? { description: page.seo.description } : {}),
    ...(page.seo?.title ? { seoTitle: page.seo.title } : {}),
    sections: (page.sections || []).map((section, sectionIndex) => ({
      id: section.id || pageIndex + "-" + sectionIndex,
      kind: section.type,
      ...(section.settings?.variant ? { layout: section.settings.variant } : {}),
      visible: section.isVisible !== false,
      content: recordContent(section.content),
    })),
  }));

  return WebsiteBlueprintSchema.parse({
    schemaVersion: 1,
    deliveryTarget: "managed",
    source: "managed_website",
    project: {
      id: context.projectId,
      revision: context.revision ?? 1,
      ...(context.businessId || website.businessId
        ? { businessId: context.businessId || website.businessId }
        : {}),
    },
    business: {
      name: context.businessName || website.seo?.title?.split("|")[0]?.trim() || "Business website",
      verifiedFacts: [],
    },
    brand: {
      ...(website.theme?.primaryColor ? { primaryColor: website.theme.primaryColor } : {}),
      ...(website.theme?.secondaryColor ? { secondaryColor: website.theme.secondaryColor } : {}),
      ...(website.theme?.logoUrl ? { logoUrl: website.theme.logoUrl } : {}),
      ...(website.theme?.style ? { visualStyle: website.theme.style } : {}),
      ...(website.theme?.designProfile ? { designProfile: website.theme.designProfile } : {}),
      ...(website.theme?.designPackId ? { designPackId: website.theme.designPackId } : {}),
      ...(website.theme?.designPackVersion ? { designPackVersion: website.theme.designPackVersion } : {}),
      ...(website.theme?.typographyProfile ? { typographyProfile: website.theme.typographyProfile } : {}),
      ...(website.theme?.spacingProfile ? { spacingProfile: website.theme.spacingProfile } : {}),
      ...(website.theme?.motionProfile ? { motionProfile: website.theme.motionProfile } : {}),
    },
    pages,
    capabilities: {
      leadCapture: "not_assessed",
      forms: "not_assessed",
      ecommerce: "not_assessed",
      booking: "not_assessed",
      analytics: "not_assessed",
    },
  });
}

function productionSectionContent(section: ProductionPlan["pages"][number]["sections"][number]) {
  const { kind: _kind, layout: _layout, ...content } = section;
  return recordContent(content);
}

export function createWordPressWebsiteBlueprint(input: {
  projectId: string;
  revision?: number;
  brief?: ProductionBrief;
  plan: ProductionPlan;
}): WebsiteBlueprint {
  const plan = ProductionPlanSchema.parse(input.plan);
  const brief = input.brief
    ? ProductionBriefSchema.parse(input.brief)
    : undefined;

  return WebsiteBlueprintSchema.parse({
    schemaVersion: 1,
    deliveryTarget: "wordpress",
    source: "wordpress_production_plan",
    project: {
      id: input.projectId,
      revision: input.revision ?? 1,
    },
    business: {
      name: brief?.brand || plan.brand,
      ...(brief?.industry ? { industry: brief.industry } : {}),
      ...(brief?.audience ? { audience: brief.audience } : {}),
      ...(brief?.goal ? { goal: brief.goal } : {}),
      verifiedFacts: [...(brief?.facts || []), ...(brief?.identityFacts || [])],
      email: plan.email,
      ...(plan.phone ? { phone: plan.phone } : {}),
    },
    brand: {
      primaryColor: plan.primary,
      secondaryColor: plan.accent,
      ...(plan.logo ? { logoUrl: plan.logo } : {}),
      visualStyle: plan.style,
      ...(plan.art ? {
        designProfile: plan.art.direction.designProfile,
        designPackId: plan.art.packId,
        designPackVersion: plan.art.packVersion,
        typographyProfile: plan.art.direction.typographyProfile,
        spacingProfile: plan.art.direction.spacingProfile,
        motionProfile: plan.art.direction.motionProfile,
      } : {}),
    },
    pages: plan.pages.map((page, pageIndex) => ({
      id: page.slug || "page-" + pageIndex,
      slug: page.slug,
      title: page.title,
      description: page.description,
      seoTitle: page.title,
      seoDescription: page.description,
      sections: page.sections.map((section, sectionIndex) => ({
        id: page.slug + "-" + sectionIndex,
        kind: section.kind,
        ...(section.layout ? { layout: section.layout } : {}),
        visible: true,
        content: productionSectionContent(section),
      })),
    })),
    capabilities: {
      leadCapture: plan.contactMode === "growth_core_form" ? "not_configured" : plan.email ? "email_link_only" : "not_configured",
      forms: "not_configured",
      ecommerce: "not_configured",
      booking: "not_configured",
      analytics: "not_configured",
    },
  });
}

function decision(
  gateId: string,
  status: FulfillmentGateStatus,
  decidedBy: "system" | "operator",
  reasonCode: string,
  evidence: string[],
  recordedAt: string,
): FulfillmentDecision {
  return FulfillmentDecisionSchema.parse({
    gateId,
    status,
    decidedBy,
    reasonCode,
    evidence,
    recordedAt,
  });
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

export function evaluateManagedWebsiteBlueprint(
  website: Website,
  context: BlueprintContext & {
    internalReviewApproved?: boolean;
    responsiveReviewApproved?: boolean;
    customerApproved?: boolean;
    evaluatedAt?: string;
  },
) {
  const blueprint = createManagedWebsiteBlueprint(website, context);
  const design = assessWebsiteDesign(website);
  const recordedAt = context.evaluatedAt || new Date().toISOString();
  // Reuse the platform's existing launch policy rather than creating a second
  // set of rules. Approval switches are true here so technical readiness is
  // reported separately from the three explicit human approvals below.
  const launch = evaluateWorldClassLaunchGate({
    website,
    buttonIssues: auditWebsiteButtons(website),
    designProductionReady: design.productionReady,
    internalCreativeReviewApproved: true,
    responsiveQaApproved: true,
    customerApprovalRecorded: true,
  });
  const decisionLog = [
    decision("blueprint_integrity", "passed", "system", "BLUEPRINT_VALID", [
      blueprint.pages.length + " pages",
      blueprint.pages.reduce((sum, page) => sum + page.sections.length, 0) + " sections",
    ], recordedAt),
    decision(
      "shared_design_quality",
      design.productionReady ? "passed" : "blocked",
      "system",
      design.productionReady ? "DESIGN_QA_PASSED" : "DESIGN_QA_BLOCKED",
      design.checks.filter((check) => !check.pass).map((check) => check.key + ": " + check.note).slice(0, 12),
      recordedAt,
    ),
    decision(
      "managed_launch_readiness",
      launch.ready ? "passed" : "blocked",
      "system",
      launch.ready ? "MANAGED_LAUNCH_TECHNICAL_GATES_PASSED" : "MANAGED_LAUNCH_TECHNICAL_GATES_BLOCKED",
      launch.blockers.slice(0, 12),
      recordedAt,
    ),
    decision(
      "internal_creative_and_responsive_review",
      context.internalReviewApproved && context.responsiveReviewApproved ? "passed" : "review_required",
      context.internalReviewApproved && context.responsiveReviewApproved ? "operator" : "system",
      context.internalReviewApproved && context.responsiveReviewApproved
        ? "INTERNAL_CREATIVE_AND_RESPONSIVE_REVIEW_RECORDED"
        : "INTERNAL_CREATIVE_AND_RESPONSIVE_REVIEW_PENDING",
      context.internalReviewApproved && context.responsiveReviewApproved
        ? ["The existing internal approval records creative and responsive QA for this exact website revision."]
        : ["An authorised reviewer must inspect creative direction and actual desktop, tablet and mobile renders for this revision."],
      recordedAt,
    ),
    decision(
      "customer_acceptance",
      context.customerApproved ? "passed" : "review_required",
      context.customerApproved ? "operator" : "system",
      context.customerApproved ? "CUSTOMER_APPROVAL_RECORDED" : "CUSTOMER_APPROVAL_PENDING",
      context.customerApproved
        ? ["Customer approval is recorded for the current revision."]
        : ["Customer approval must reference the exact reviewed revision."],
      recordedAt,
    ),
  ];

  const blockers = launch.blockers;
  return {
    blueprint,
    design,
    launch,
    blockers,
    warnings: launch.warnings,
    decisionLog,
    status: blockers.length || !design.productionReady
      ? "blocked" as const
      : context.customerApproved && context.internalReviewApproved && context.responsiveReviewApproved
        ? "reviewed" as const
        : "awaiting_review" as const,
  };
}

export function evaluateWordPressWebsiteBlueprint(input: {
  projectId: string;
  revision?: number;
  brief?: ProductionBrief;
  plan: ProductionPlan;
  operatorReviewed?: boolean;
  evaluatedAt?: string;
}) {
  const blueprint = createWordPressWebsiteBlueprint(input);
  const plan = ProductionPlanSchema.parse(input.plan);
  const production = assessProduction(plan);
  const design = assessWebsiteDesign(asDesignWebsite(plan));
  const premium = premiumQuality(plan);
  const identity = input.brief
    ? assessBrandIdentity(ProductionBriefSchema.parse(input.brief), plan)
    : null;
  const recordedAt = input.evaluatedAt || new Date().toISOString();

  const designBlockers = [
    ...premium.blockers,
    ...design.checks
      .filter((check) => check.severity === "high" && !check.pass)
      .map((check) => check.note),
    ...(!design.productionReady
      ? ["The shared Design Engine production-readiness threshold has not been met."]
      : []),
  ];
  const blockers = unique([
    ...production.blockers,
    ...designBlockers,
    ...(identity?.blockers || []),
  ]);
  const warnings = unique([
    ...production.warnings,
    ...premium.warnings,
    plan.contactMode === "growth_core_form"
      ? "The WordPress contact page includes the Bennie Growth Core shortcode; install and activate the independent plugin, submit a test enquiry and verify database storage and email notification before marking lead capture configured."
      : "The current WordPress contact page uses email-link actions only. Select the Growth Core form option and install the independent plugin for native form submission and lead storage.",
    "WooCommerce, booking, analytics and third-party integrations must be configured and tested when included in the agreed project scope.",
    "Structural QA is not visual certification; inspect actual WordPress renders before customer acceptance or launch.",
  ]);

  const decisionLog = [
    decision("blueprint_integrity", "passed", "system", "BLUEPRINT_VALID", [
      blueprint.pages.length + " pages",
      blueprint.pages.reduce((sum, page) => sum + page.sections.length, 0) + " sections",
    ], recordedAt),
    decision(
      "shared_design_quality",
      blockers.some((item) => designBlockers.includes(item)) ? "blocked" : "passed",
      "system",
      designBlockers.length ? "DESIGN_QA_BLOCKED" : "DESIGN_QA_PASSED",
      design.checks.filter((check) => !check.pass).map((check) => check.key + ": " + check.note).slice(0, 12),
      recordedAt,
    ),
    decision(
      "content_integrity",
      production.blockers.length ? "blocked" : "passed",
      "system",
      production.blockers.length ? "CONTENT_QA_BLOCKED" : "CONTENT_QA_PASSED",
      production.blockers.length ? production.blockers.slice(0, 12) : ["No automated placeholder or unsupported-claim blocker detected."],
      recordedAt,
    ),
    decision(
      "source_identity",
      identity?.blockers.length ? "blocked" : input.brief?.sourceUrl ? "passed" : "not_required",
      "system",
      identity?.blockers.length ? "SOURCE_IDENTITY_BLOCKED" : input.brief?.sourceUrl ? "SOURCE_IDENTITY_RETAINED" : "NO_SOURCE_IDENTITY_REQUIRED",
      identity?.blockers.length
        ? identity.blockers.slice(0, 12)
        : input.brief?.sourceUrl
          ? [identity?.retainedFacts + " of " + identity?.requiredFacts + " required identity facts retained."]
          : ["No source-site redesign identity inventory was supplied."],
      recordedAt,
    ),
    decision(
      "wordpress_capability_readiness",
      "review_required",
      "system",
      "WORDPRESS_CAPABILITY_VERIFICATION_REQUIRED",
      [
        plan.contactMode === "growth_core_form"
          ? "The Contact page contains the Bennie Growth Core shortcode; the standalone plugin still needs to be installed and activated."
          : "Lead capture is email-link only in the current generated archive.",
        "Verify a real enquiry, database record, notification and every scoped commerce, booking, analytics or external integration on the installed WordPress site.",
      ],
      recordedAt,
    ),
    decision(
      "operator_visual_review",
      input.operatorReviewed ? "passed" : "review_required",
      input.operatorReviewed ? "operator" : "system",
      input.operatorReviewed ? "OPERATOR_REVIEW_ATTESTED" : "OPERATOR_REVIEW_PENDING",
      input.operatorReviewed
        ? ["Operator confirmed review of the exact draft; automated checks do not certify visual quality."]
        : ["Inspect preview screenshots and verify content, layout, facts and asset rights."],
      recordedAt,
    ),
    decision(
      "customer_acceptance",
      "review_required",
      "system",
      "CUSTOMER_APPROVAL_PENDING",
      ["Customer approval must reference the immutable build revision and artifact digest."],
      recordedAt,
    ),
  ];

  return {
    blueprint,
    blueprintSummary: {
      schemaVersion: blueprint.schemaVersion,
      deliveryTarget: blueprint.deliveryTarget,
      projectId: blueprint.project.id,
      revision: blueprint.project.revision,
      pageCount: blueprint.pages.length,
      sectionCount: blueprint.pages.reduce((sum, page) => sum + page.sections.length, 0),
      designPackId: blueprint.brand.designPackId || null,
      capabilities: blueprint.capabilities,
    },
    production,
    design,
    premium,
    identity,
    blockers,
    warnings,
    decisionLog,
    status: blockers.length
      ? "blocked" as const
      : input.operatorReviewed
        ? "awaiting_platform_and_customer_acceptance" as const
        : "awaiting_operator_review" as const,
  };
}
