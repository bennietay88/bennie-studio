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
