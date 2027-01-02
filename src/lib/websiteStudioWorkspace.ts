const EDITABLE_SEO_FIELDS = [
  "title",
  "description",
  "keywords",
  "favicon",
  "ogImage",
  "canonicalUrl",
  "region",
  "placename",
  "latitude",
  "longitude",
  "businessType",
  "address",
  "phone",
  "openingHours",
  "priceRange",
  "ratingValue",
  "reviewCount",
  "brandVoice",
  "targetAudience",
  "coreValueProposition",
  "knowledgeBaseSummary",
] as const;

export type WebsiteStudioMilestoneStatus = "complete" | "current" | "attention" | "pending";
export type WebsiteStudioMilestone = {
  id: "build" | "preview" | "quality" | "approval";
  title: string;
  detail: string;
  status: WebsiteStudioMilestoneStatus;
};

export function getWebsiteStudioContentSignature(website: {
  pages?: unknown;
  theme?: unknown;
  seo?: unknown;
} | null | undefined): string {
  if (!website) return "";
  const seo = website.seo && typeof website.seo === "object" ? website.seo as Record<string, unknown> : {};
  const editableSeo = Object.fromEntries(
    EDITABLE_SEO_FIELDS
      .filter((field) => seo[field] !== undefined)
      .map((field) => [field, seo[field]]),
  );
  return JSON.stringify({
    pages: Array.isArray(website.pages) ? website.pages : [],
    theme: website.theme && typeof website.theme === "object" ? website.theme : {},
    seo: editableSeo,
  });
}

export function hasUnsavedWebsiteStudioChanges(
  website: Parameters<typeof getWebsiteStudioContentSignature>[0],
  savedSignature: string,
): boolean {
  if (!website) return false;
  if (!savedSignature) return true;
  return getWebsiteStudioContentSignature(website) !== savedSignature;
}

export function buildWebsiteStudioMilestones(input: {
  pageCount: number;
  sectionCount: number;
  hasUnsavedChanges: boolean;
  isLive: boolean;
  isInternalOperator: boolean;
  internalReviewApproved: boolean;
  responsiveQaApproved: boolean;
  customerApprovalRecorded: boolean;
  qualityBlockerCount: number;
  workflowStatus?: string;
}): WebsiteStudioMilestone[] {
  const contentReady = input.pageCount > 0 && input.sectionCount > 0;
  const approvalReady =
    input.internalReviewApproved &&
    input.responsiveQaApproved &&
    input.customerApprovalRecorded;

  return [
    {
      id: "build",
      title: "Build",
      detail: input.hasUnsavedChanges
        ? "Unsaved changes — save your draft"
        : contentReady
          ? `${input.pageCount} pages · ${input.sectionCount} sections saved`
          : "Add your pages and sections",
      status: input.hasUnsavedChanges
        ? "attention"
        : contentReady
          ? "complete"
          : "current",
    },
    {
      id: "preview",
      title: "Preview",
      detail: input.responsiveQaApproved
        ? "Desktop and mobile review approved"
        : contentReady
          ? "Check desktop, tablet and mobile"
          : "Build your first page to preview",
      status: input.responsiveQaApproved ? "complete" : contentReady ? "current" : "pending",
    },
    {
      id: "quality",
      title: "Quality",
      detail: input.qualityBlockerCount === 0
        ? "Content, conversion and technical checks passed"
        : `${input.qualityBlockerCount} quality issue${input.qualityBlockerCount === 1 ? "" : "s"} to resolve`,
      status: input.qualityBlockerCount === 0 ? "complete" : "attention",
    },
    {
      id: "approval",
      title: "Review & launch",
      detail: input.isLive
        ? "Published and live"
        : input.workflowStatus === "in_review"
          ? "Waiting for Bennie Studio to review this saved draft"
          : input.workflowStatus === "changes_requested"
            ? "Address the review notes, then save and resubmit"
            : input.workflowStatus === "ready_to_launch"
              ? "Approved — complete the final launch checks"
              : approvalReady
                ? "Approvals recorded — ready to launch"
                : input.internalReviewApproved && input.responsiveQaApproved
                  ? "Waiting for customer approval"
                  : input.isInternalOperator
                    ? "Complete creative, responsive and customer approvals"
                    : "Submit the saved draft for Bennie Studio review",
      status: input.isLive
        ? "complete"
        : input.workflowStatus === "changes_requested"
          ? "attention"
          : approvalReady || input.workflowStatus === "ready_to_launch" || input.workflowStatus === "in_review"
            ? "current"
            : "pending",
    },
  ];
}

export type WebsiteStudioNextAction = {
  target: "save" | "complete" | WebsiteStudioMilestone["id"];
  eyebrow: string;
  title: string;
  description: string;
  buttonLabel: string;
};

/**
 * Selects the earliest unfinished step so the workspace always presents one
 * clear next action. Saving takes priority over every review or release step.
 */
export function getWebsiteStudioNextAction(
  milestones: WebsiteStudioMilestone[],
  hasUnsavedChanges: boolean,
  isLive: boolean,
): WebsiteStudioNextAction {
  if (hasUnsavedChanges) {
    return {
      target: "save",
      eyebrow: "Recommended next step",
      title: "Save your latest draft changes",
      description: "Save this version before previewing, requesting review or publishing.",
      buttonLabel: "Save draft",
    };
  }

  if (isLive) {
    return {
      target: "complete",
      eyebrow: "Release complete",
      title: "Your website is live",
      description: "The current release is published. Future changes can start from a new draft.",
      buttonLabel: "Published",
    };
  }

  const next = milestones.find((milestone) => milestone.status !== "complete");
  if (!next) {
    return {
      target: "complete",
      eyebrow: "All milestones complete",
      title: "Your website is ready",
      description: "There are no remaining workflow steps for this draft.",
      buttonLabel: "Complete",
    };
  }

  switch (next.id) {
    case "build":
      return {
        target: "build",
        eyebrow: "Recommended next step",
        title: "Build your website",
        description: next.detail,
        buttonLabel: "Open editor",
      };
    case "preview":
      return {
        target: "preview",
        eyebrow: "Recommended next step",
        title: "Review every screen size",
        description: "Check the draft on desktop, tablet and mobile before approving responsive QA.",
        buttonLabel: "Open preview",
      };
    case "quality":
      return {
        target: "quality",
        eyebrow: "Recommended next step",
        title: "Resolve quality checks",
        description: next.detail,
        buttonLabel: "Review quality",
      };
    case "approval":
      return {
        target: "approval",
        eyebrow: "Recommended next step",
        title: "Continue to review and launch",
        description: next.detail,
        buttonLabel: "Continue",
      };
  }
}

export type WebsiteStudioQualityTarget = {
  area: "section" | "page" | "seo" | "design" | "preview" | "launch";
  pageId?: string;
  sectionId?: string;
};

type WebsiteStudioQualityPage = {
  id: string;
  title?: string;
  slug?: string;
  sections?: Array<{
    id?: string;
    type?: string;
    content?: unknown;
    settings?: Record<string, unknown>;
    isVisible?: boolean;
  }>;
};

const getHomeQualityPage = (pages: WebsiteStudioQualityPage[]) =>
  pages.find((page) => page.slug === "" || page.slug === "home") || pages[0];

const sectionQualityTarget = (
  pages: WebsiteStudioQualityPage[],
  sectionTypes: string[],
): WebsiteStudioQualityTarget => {
  const home = getHomeQualityPage(pages);
  const orderedPages = home ? [home, ...pages.filter((page) => page.id !== home.id)] : pages;
  for (const page of orderedPages) {
    const section = (page.sections || []).find((candidate) =>
      sectionTypes.includes(String(candidate.type || "").toLowerCase()),
    );
    if (section?.id) return { area: "section", pageId: page.id, sectionId: section.id };
  }
  return home ? { area: "page", pageId: home.id } : { area: "launch" };
};

const textSectionQualityTarget = (
  pages: WebsiteStudioQualityPage[],
  pattern: RegExp,
): WebsiteStudioQualityTarget | null => {
  for (const page of pages) {
    for (const section of page.sections || []) {
      const searchable = String(JSON.stringify(section.content || {}) || "");
      if (pattern.test(searchable) && section.id) {
        return { area: "section", pageId: page.id, sectionId: section.id };
      }
    }
  }
  return null;
};

/** Maps a stable design-QA key to the closest editable control in Website Studio. */
export function resolveWebsiteStudioDesignFindingTarget(
  key: string,
  pages: WebsiteStudioQualityPage[],
): WebsiteStudioQualityTarget {
  const sectionTargets: Record<string, string[]> = {
    hero: ["hero"],
    hero_position: ["hero"],
    headline: ["hero"],
    headline_length: ["hero"],
    source_preview_language: ["hero", "text_content"],
    source_preview_availability: ["appointment", "booking", "contact", "hero"],
    source_preview_contact: ["contact"],
    source_preview_hero: ["hero"],
    source_identity_people: ["team"],
    source_identity_testimonials: ["testimonials"],
    source_identity_heritage: ["proof", "about"],
    source_identity_services: ["services"],
    source_identity_faq: ["faq"],
    cta: ["hero", "cta", "contact"],
    cta_label: ["hero", "cta", "contact"],
    proof: ["proof", "testimonials", "team"],
    proof_integrity: ["testimonials", "proof"],
    pricing_integrity: ["pricing"],
    imagery: ["hero", "gallery", "portfolio", "services"],
    alt: ["hero", "gallery", "portfolio", "services"],
    media_integrity: ["hero", "gallery", "portfolio"],
    customer_asset_plan: ["hero", "gallery", "portfolio"],
    placeholders: ["hero", "text_content", "about", "services", "testimonials"],
    anti_ai_copy: ["hero", "text_content", "about", "services"],
  };

  if (key === "seo") return { area: "seo" };
  if (key === "source_identity_logo" || key === "source_identity_typography"
    || key === "typography_direction" || key === "motion_direction"
    || key === "profile" || key === "variant_direction" || key === "rhythm"
    || key === "composition_depth" || key === "anti_card_wall"
    || key === "alignment_variety" || key === "source_redesign_advantage") {
    return { area: "design" };
  }
  if (key === "navigation") {
    const page = pages.find((candidate) =>
      !candidate.title?.trim() || !candidate.slug?.trim(),
    ) || getHomeQualityPage(pages);
    return page ? { area: "page", pageId: page.id } : { area: "launch" };
  }

  if (key === "placeholders" || key === "anti_ai_copy"
    || key === "source_preview_language" || key === "source_preview_availability") {
    const pattern = key === "anti_ai_copy"
      ? /(?:seamless|unlock your potential|elevate your|tailored solutions|in today's fast-paced)/i
      : key === "source_preview_availability"
        ? /available times|local business hours/i
        : /lorem ipsum|sample text|placeholder|your business|business name|coming soon|synthesis successful|capability system/i;
    const matched = textSectionQualityTarget(pages, pattern);
    if (matched) return matched;
  }

  const types = sectionTargets[key];
  if (types) return sectionQualityTarget(pages, types);
  return { area: "design" };
}

/** Routes launch blockers to the closest safe editor surface. */
export function resolveWebsiteStudioLaunchFindingTarget(
  message: string,
  pages: WebsiteStudioQualityPage[],
): WebsiteStudioQualityTarget {
  const normalized = message.toLowerCase();
  if (normalized.includes("seo title") || normalized.includes("meta description")) {
    return { area: "seo" };
  }
  if (normalized.includes("responsive qa")) return { area: "preview" };
  if (normalized.includes("design qa")) return { area: "design" };
  if (normalized.includes("customer contact") || normalized.includes("lead-capture")) {
    return sectionQualityTarget(pages, ["contact", "appointment", "booking"]);
  }
  if (normalized.includes("primary conversion action")) {
    return sectionQualityTarget(pages, ["hero", "cta", "contact"]);
  }
  if (normalized.includes("customer journey")) {
    return sectionQualityTarget(pages, ["hero"]);
  }
  if (normalized.includes("placeholder") || normalized.includes("sample content")) {
    return textSectionQualityTarget(
      pages,
      /lorem ipsum|sample text|placeholder|your business|business name|verified client|coming soon/i,
    ) || sectionQualityTarget(pages, ["hero", "text_content"]);
  }
  if (normalized.includes("internal creative review")
    || normalized.includes("customer approval")) {
    return { area: "launch" };
  }
  return { area: "launch" };
}
