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
  launchReady: boolean;
  blockerCount: number;
  isLive: boolean;
  isInternalOperator: boolean;
  internalReviewApproved: boolean;
  responsiveQaApproved: boolean;
  customerApprovalRecorded: boolean;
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
      detail: contentReady
        ? "Check desktop, tablet and mobile"
        : "Build your first page to preview",
      status: contentReady ? "current" : "pending",
    },
    {
      id: "quality",
      title: "Quality",
      detail: input.launchReady
        ? "Launch checks passed"
        : input.blockerCount > 0
          ? `${input.blockerCount} launch blocker${input.blockerCount === 1 ? "" : "s"} to resolve`
          : "Run the launch-readiness checks",
      status: input.launchReady ? "complete" : "attention",
    },
    {
      id: "approval",
      title: "Review & launch",
      detail: input.isLive
        ? "Published and live"
        : approvalReady
          ? "Approvals recorded — ready to launch"
          : input.workflowStatus === "in_review"
          ? "Waiting for Bennie Studio to review this saved draft"
          : input.workflowStatus === "changes_requested"
            ? "Address the review notes, then save and resubmit"
            : input.workflowStatus === "ready_to_launch"
              ? "Approved — complete the final launch checks"
              : approvalReady
                ? "Approvals recorded — ready to launch"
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
