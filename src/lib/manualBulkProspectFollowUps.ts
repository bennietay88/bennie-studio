import { hasWebsiteProof } from "./outreachSegmentation.js";
import { PREVIEW_LED_POLICY, safeContactGreeting } from "./previewLedOutreach.js";
import { chooseProspectFollowUp, chooseProspectFollowUpTemplate, requiredFollowUpAssetKind } from "./prospectFollowUpComposer";
import { describeSalesEmailPermissionBlockReason, getOutreachObservation, salesEmailPermissionBlockReason } from "./salesAutomation";
import type { ProspectSentMessage } from "./prospectFollowUpComposer";
import { PORTFOLIO_URL, renderProspectEmailTemplate } from "./prospectOutreachTemplates";
import type { ProspectEmailOverrides, ProspectEmailTemplateKey } from "./prospectOutreachTemplates";

export const MAX_MANUAL_BULK_FOLLOW_UP = 25;

export type ManualBulkFollowUpPreview = {
  prospectId: string;
  name: string;
  email: string;
  kind: "ready" | "skip";
  stage?: 1 | 2 | 3;
  websiteStatus?: boolean | "unknown";
  templateId?: ProspectEmailTemplateKey;
  subject?: string;
  bodyText?: string;
  designUrl?: string;
  reason?: string;
  firstName?: string;
  industry?: string | null;
};

type Prospect = NonNullable<Parameters<typeof salesEmailPermissionBlockReason>[0]> & {
  id: string;
  name?: string | null;
  industry?: string | null;
  contact_email?: string | null;
  contact_first_name?: string | null;
  contact_name?: string | null;
  notes?: string | null;
  domain?: string | null;
  website_status?: string | null;
  website_evidence_source_url?: string | null;
  website_verified_at?: string | null;
  website_verification_method?: string | null;
  website_finding?: string | null;
  website_verified_by?: string | null;
  design_preview_url?: string | null;
  audit_report_url?: string | null;
  preview_url?: string | null;
  outreach_status?: string | null;
  status?: string | null;
  outreach_exhausted_at?: string | null;
  converted_business_id?: string | null;
};

const APP_ORIGIN = "https://app.bennietay.com";

export function safeProspectFollowUpAsset(prospect: Prospect, preferred?: "audit"|"design"): { kind: "design" | "audit"; url: string } | null {
  for (const [kind, value] of [
    ["design", prospect.design_preview_url],
    ["audit", prospect.audit_report_url],
    ["audit", prospect.preview_url],
  ] as const) {
    if (!value || (preferred && preferred!==kind)) continue;
    try {
      const url = new URL(value, APP_ORIGIN);
      if (url.origin !== APP_ORIGIN || url.hash || url.username || url.password || (kind === "design" && url.search)) continue;
      if (kind === "design" && (/^\/preview\/prospect\/[A-Za-z0-9_-]{8,160}$/.test(url.pathname)
        || /^\/p\/s_[A-Za-z0-9_-]{20}$/.test(url.pathname))) {
        return { kind, url: url.href };
      }
      if (kind === "audit" && (/^\/review\/[A-Za-z0-9_-]{22}$/.test(url.pathname)
        || (url.pathname === "/website-audit" && url.searchParams.has("report") && url.searchParams.has("key")))) {
        return { kind, url: url.href };
      }
    } catch { /* Unverified or third-party URLs cannot be used as prospect-specific proof. */ }
  }
  return null;
}

/** Read-only preview. Never infer permission or send based on a CRM badge alone. */
export function prepareManualBulkFollowUp(
  prospect: Prospect,
  messages: ProspectSentMessage[],
  overrides: ProspectEmailOverrides = {},
  now = new Date(),
  options: { draftOnly?: boolean } = {},
): ManualBulkFollowUpPreview {
  const name = String(prospect.name || "Unknown prospect");
  const email = String(prospect.contact_email || "").trim();
  const firstName = safeContactGreeting(prospect.contact_first_name || prospect.contact_name, name);
  const base = { prospectId: prospect.id, name, email, firstName, industry: prospect.industry || null };
  const skip = (reason: string): ManualBulkFollowUpPreview => ({ ...base, kind: "skip", reason });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return skip("No valid email address.");
  if (prospect.converted_business_id) return skip("Converted customer; handle communication personally.");
  const next = chooseProspectFollowUp(prospect, messages, now);
  if (next.kind === "intro") return skip("No confirmed opening email. This action sends follow-ups only.");
  if (next.kind === "wait") return skip("Not due until " + new Date(String(next.dueAt)).toLocaleString() + ".");
  if (next.kind === "stop" || !next.stage) return skip(next.reason || "Follow-up not available.");
  // Draft-only previews are not authorization to dispatch. The send endpoint independently verifies recipient eligibility.
  const permissionReason = options.draftOnly ? null : salesEmailPermissionBlockReason(prospect, now);
  if (permissionReason) return skip(describeSalesEmailPermissionBlockReason(permissionReason));
  const verifiedWebsite = Boolean(prospect.website_evidence_source_url && prospect.website_verified_at
    && prospect.website_verification_method && prospect.website_finding && prospect.website_verified_by);
  const status = String(prospect.website_status || "").toLowerCase().trim();
  const websiteStatus = !verifiedWebsite ? "unknown" as const
    : status === "no_website" ? false : ["weak", "average", "strong"].includes(status) ? true : "unknown" as const;
  const required=requiredFollowUpAssetKind(next.policy,next.stage);
  const asset = required ? safeProspectFollowUpAsset(prospect,required) : null;
  // The dialog holds designs for inspection and offers a portfolio draft without a link to a prospect site.
  const observation = hasWebsiteProof(prospect,now) ? String(prospect.website_finding||"").trim() : "";
  const templateId = chooseProspectFollowUpTemplate(next.stage, websiteStatus, asset?.kind === "audit" && !observation ? null : asset?.kind, next.policy) as ProspectEmailTemplateKey;
  const contact = firstName;
  const rendered = renderProspectEmailTemplate(templateId, {
    first_name: contact,
    business_name: name,
    industry: prospect.industry,
    asset_url: asset && (!["preview_existing_close", "preview_no_site_close"].includes(templateId) || asset.kind === "design") ? asset.url : "",
    portfolio_url: PORTFOLIO_URL,
    specific_observation: observation,
  }, overrides);
  if (!rendered.subject.trim() || !rendered.body_text.trim()
    || /\{\{[^}]+\}\}|\[[^\]\n]{3,}\]/.test(rendered.subject + "\n" + rendered.body_text)) {
    return skip("Email template contains missing information. Fix the saved template before sending.");
  }
  return { ...base, kind: "ready", stage: next.stage, websiteStatus, designUrl: asset?.kind === "design" ? asset.url : undefined, templateId, subject: rendered.subject, bodyText: rendered.body_text };
}


/** Re-render a stage-one follow-up with the chosen preview or portfolio asset. */
export function withManualBulkFollowUpAsset(
  preview: ManualBulkFollowUpPreview,
  mode: "design" | "portfolio",
  assetUrl: string | undefined,
  overrides: ProspectEmailOverrides = {},
): ManualBulkFollowUpPreview {
  if (!preview.stage || preview.stage !== 1 || !preview.email) return preview;
  if (mode === "design" && !assetUrl) return { ...preview, kind: "skip", reason: "The generated preview link is unavailable." };
  const templateId = chooseProspectFollowUpTemplate(
    preview.stage,
    preview.websiteStatus || "unknown",
    mode === "design" ? "design" : null,
    PREVIEW_LED_POLICY,
  ) as ProspectEmailTemplateKey;
  const rendered = renderProspectEmailTemplate(templateId, {
    first_name: preview.firstName || safeContactGreeting("", preview.name),
    business_name: preview.name,
    industry: preview.industry || "",
    asset_url: mode === "design" ? assetUrl || "" : "",
    portfolio_url: PORTFOLIO_URL,
    specific_observation: "",
  }, overrides);
  if (!rendered.subject.trim() || !rendered.body_text.trim()
    || /\{\{[^}]+\}\}|\[[^\]\n]{3,}\]/.test(rendered.subject + "\n" + rendered.body_text)) {
    return { ...preview, kind: "skip", reason: "Email template contains missing information. Fix the saved template before sending." };
  }
  return {
    ...preview,
    kind: "ready",
    templateId,
    subject: rendered.subject,
    bodyText: rendered.body_text,
    designUrl: mode === "design" ? assetUrl : undefined,
    reason: undefined,
  };
}
