/**
 * Bennie Studio's editable sales email catalog.
 * Safe substitution: plain-text values only; marketing consent, cadence, reply stop,
 * and verified review-asset selection are enforced by the delivery engine.
 */
import { previewLedProfile, LEGACY_PREVIEW_LED_TEMPLATES, safeContactGreeting } from "./previewLedOutreach.js";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES, PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES, SEGMENTED_PROSPECT_EMAIL_TEMPLATES, PRE_SET_AB_NEUTRAL_INTRO, PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES } from "./conciseProspectEmailTemplates.js";

import { EVIDENCE_REPLY_TEMPLATES } from "./evidenceReplyTemplates.js";
import { hasWebsiteProof } from "./outreachSegmentation.js";
import { REVIEW_FIRST_STAGE_TEMPLATES, type ReviewFirstTemplateKey } from "./reviewFirstStageTemplates.js";

export const PORTFOLIO_URL = "https://app.bennietay.com/portfolio";

export type ProspectEmailTemplateKey =
  | "intro"
  | "fallback_intro"
  | "verified_no_site_intro"
  | "verified_existing_site_intro"
  | "social_first_intro"
  | "recent_launch_intro"
  | "booking_friction_intro"
  | "day3_design"
  | "day3_audit"
  | "day3_portfolio_existing"
  | "day3_portfolio_no_site"
  | "day3_neutral"
  | "day8_existing"
  | "day8_no_site"
  | "day8_neutral"
  | "day15_existing"
  | "day15_no_site"
  | "day15_neutral"
  | "preview_existing_intro"
  | "preview_no_site_intro"
  | "preview_existing_design"
  | "preview_no_site_design"
  | "preview_existing_close"
  | "preview_no_site_close"
  | ReviewFirstTemplateKey;

export type SegmentedProspectEmailTemplateKey = "preview_existing_intro" | "preview_no_site_intro" | "preview_existing_design" | "preview_no_site_design" | "preview_existing_close" | "preview_no_site_close";
export type LegacyProspectEmailTemplateKey = Exclude<ProspectEmailTemplateKey, "fallback_intro" | SegmentedProspectEmailTemplateKey | ReviewFirstTemplateKey>;

export type ProspectEmailTemplate = { subject: string; body: string };
export type ProspectEmailOverrides = Partial<Record<ProspectEmailTemplateKey, ProspectEmailTemplate>>;
export type ProspectEmailContext = {
  first_name: string;
  business_name: string;
  asset_url?: string;
  portfolio_url?: string;
  specific_observation?: string;
  recommended_improvement?: string;
  industry?: string | null;
  source_url?: string | null;
};

type TemplateDefinition = {
  id: ProspectEmailTemplateKey;
  label: string;
  stage: string;
  description: string;
  requiredTokens?: readonly ("asset_url" | "portfolio_url" | "specific_observation" | "source_name" | "recommended_improvement")[];
  defaultTemplate: ProspectEmailTemplate;
};

const body = (...paragraphs: string[]) => paragraphs.join("\n\n");

const LEGACY_TEMPLATE_DEFINITIONS: readonly TemplateDefinition[] = [
  {
    id: "fallback_intro", stage: "Day 1", label: "No preview or site finding · conversion-first introduction",
    description: "Use when no prospect-specific preview or verified website recommendation is available. Offers a small, useful next step without claiming research was completed.",
    defaultTemplate: {
      subject: "A practical website idea for {{business_name}}",
      body: body("Hi {{first_name}},",
        "I’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.",
        "If improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}.",
        "Bennie\\nBennie Studio"),
    },
  },
  { id:"preview_review_first_report",stage:"Day 2",label:"Review-first · share report",description:"Requires a saved, completed prospect-specific review.",requiredTokens:["asset_url"],defaultTemplate:REVIEW_FIRST_STAGE_TEMPLATES.preview_review_first_report },
  { id:"preview_review_first_design",stage:"Day 5",label:"Review-first · share design",description:"Requires a current, saved, seven-day prospect preview.",requiredTokens:["asset_url"],defaultTemplate:REVIEW_FIRST_STAGE_TEMPLATES.preview_review_first_design },
  { id:"preview_review_first_offer",stage:"Day 7",label:"Review-first · managed website offer",description:"After the review and design stages have been sent.",defaultTemplate:REVIEW_FIRST_STAGE_TEMPLATES.preview_review_first_offer },
  { id: "preview_existing_intro", stage: "Day 1", label: "Set A · existing website · introduction", description: "Shares a preview and any specific, supported improvement available.", requiredTokens: [], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_existing_intro },
  { id: "preview_no_site_intro", stage: "Day 1", label: "Set B · no website · introduction", description: "Shares a preview and any specific, clearly framed improvement available.", requiredTokens: [], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_no_site_intro },
  { id: "preview_existing_design", stage: "Day 4", label: "Set A · existing website · share sketch", description: "Only use a real, prospect-specific design preview; verify described elements before sending.", requiredTokens: ["asset_url"], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_existing_design },
  { id: "preview_no_site_design", stage: "Day 4", label: "Set B · no website · share sketch", description: "Only use a real, prospect-specific one-page design preview; verify described elements before sending.", requiredTokens: ["asset_url"], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_no_site_design },
  { id: "preview_existing_close", stage: "Day 10", label: "Set A · existing website · close the loop", description: "Include a sketch link only when a verified design preview exists; otherwise close without a link.", requiredTokens: ["asset_url"], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_existing_close },
  { id: "preview_no_site_close", stage: "Day 10", label: "Set B · no website · close the loop", description: "Include a sketch link only when a verified design preview exists; otherwise close without a link.", requiredTokens: ["asset_url"], defaultTemplate: SEGMENTED_PROSPECT_EMAIL_TEMPLATES.preview_no_site_close },
  {
    id: "intro", stage: "Day 1", label: "Neutral introduction · website unverified",
    description: "Shares whichever prospect-specific preview or useful improvement information is available.",
    defaultTemplate: CONCISE_PROSPECT_EMAIL_TEMPLATES.intro,
  },
  {
    id: "verified_no_site_intro", stage: "Day 0", label: "Verified no website · new website",
    description: "A researched website absence, with date and a verifiable source, is required before this email can be sent.",
    requiredTokens: ["specific_observation"],
    defaultTemplate: {
      subject: "A simple website for {{business_name}}",
      body: body("Hi {{first_name}},",
        "{{specific_observation}}",
        "A one-page website could put your services, coverage area and contact details in one place, without replacing your existing channels.",
        "Would that be useful for your business at the moment?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "verified_existing_site_intro", stage: "Day 0", label: "Verified existing website · specific improvement",
    description: "Requires a dated, source-backed finding about an existing site. Do not claim missed revenue.",
    requiredTokens: ["specific_observation"],
    defaultTemplate: {
      subject: "A suggestion for your website enquiry journey",
      body: body("Hi {{first_name}},",
        "{{specific_observation}}",
        "I would start by making the main enquiry action visible beside the relevant service information, so visitors have a clear next step.",
        "Is improving that part of the website on your list?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "social_first_intro", stage: "Day 0", label: "Verified social-first business",
    description: "Requires evidence the business currently relies on a social profile as its primary enquiry destination.",
    requiredTokens: ["specific_observation"],
    defaultTemplate: {
      subject: "A home for your services outside social media",
      body: body("Hi {{first_name}},",
        "{{specific_observation}}",
        "A compact services page could complement your social profiles with permanent business details and a direct enquiry option.",
        "Would a page like that fit how you currently work?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "recent_launch_intro", stage: "Day 0", label: "Verified recently launched business",
    description: "Requires independently dated launch evidence; do not infer the launch date from social activity.",
    requiredTokens: ["specific_observation"],
    defaultTemplate: {
      subject: "A clear online starting point for {{business_name}}",
      body: body("Hi {{first_name}},",
        "{{specific_observation}}",
        "A simple launch website could start with three essentials: what you offer, who you serve and how to enquire.",
        "Is a website part of your launch plans?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "booking_friction_intro", stage: "Day 0", label: "Verified enquiry or booking friction",
    description: "Requires a reproducible enquiry or booking-flow finding. Never invent lost bookings.",
    requiredTokens: ["specific_observation"],
    defaultTemplate: {
      subject: "Making customer bookings easier",
      body: body("Hi {{first_name}},",
        "{{specific_observation}}",
        "I would put a clear booking action beside the service description, with the next steps explained before visitors submit their details.",
        "Is that a change you are considering?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day3_design", stage: "Day 3", label: "Personalized design preview",
    description: "Only selected when a checked, prospect-specific redesign has been saved.",
    requiredTokens: ["asset_url"],
    defaultTemplate: {
      subject: "A homepage concept for {{business_name}}",
      body: body("Hi {{first_name}},",
        "I prepared a first-pass homepage concept for your business. It is a discussion draft, not a live website.",
        "{{asset_url}}",
        "Would this direction fit your services?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day3_audit", stage: "Day 3", label: "Verified website review",
    description: "Only selected when a verified, access-controlled review URL exists.",
    requiredTokens: ["asset_url", "specific_observation"],
    defaultTemplate: {
      subject: "Your website review: a practical next step",
      body: body("Hi {{first_name}},",
        "The main finding from my review: {{specific_observation}}",
        "The review and recommended changes are here:",
        "{{asset_url}}",
        "Which of these changes would be most useful to your business?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day3_portfolio_existing", stage: "Day 3", label: "Existing site · portfolio fallback",
    description: "Used when a website exists but there is no verified redesign or review.",
    requiredTokens: ["portfolio_url"],
    defaultTemplate: {
      subject: "An example of a simpler enquiry journey",
      body: body("Hi {{first_name}},",
        "One approach worth considering is keeping service details and the enquiry action together, rather than making visitors search for contact information.",
        "Examples of our work: {{portfolio_url}}",
        "Is that relevant to your website plans?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day3_portfolio_no_site", stage: "Day 3", label: "No website · portfolio follow-up",
    description: "No audit claims; references the introduction and invites a conversation.",
    requiredTokens: ["portfolio_url"],
    defaultTemplate: {
      subject: "What a starter business website could include",
      body: body("Hi {{first_name}},",
        "A starter site can be as simple as a service overview, examples of work and a direct contact option. It does not need a large build.",
        "Examples of our work: {{portfolio_url}}",
        "Would a simple site be useful now?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day8_existing", stage: "Day 5", label: "Existing site · managed improvement",
    description: "Explain improving and maintaining an existing business website.",
    defaultTemplate: {
      subject: "Is improving your enquiry page a priority?",
      body: body("Hi {{first_name}},",
        "If website improvements are on your list, I can scope a small first phase rather than a full redesign.",
        "Would a short scope and cost estimate be useful?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day3_neutral", stage: "Day 3", label: "Research stage · neutral follow-up",
    description: "Does not make claims about whether the business has a website.",
    requiredTokens: ["portfolio_url"], defaultTemplate: {
      subject: "A practical website example",
      body: body("Hi {{first_name}},",
        "A simple way to organise a business website is to put services, examples of work and an enquiry option on the same page.",
        "Examples of our work: {{portfolio_url}}",
        "Is this something you are considering?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day8_no_site", stage: "Day 5", label: "No website · new website opportunity",
    description: "Talk about a new website and managed setup without assuming an existing website.",
    defaultTemplate: {
      subject: "Is a starter website on your list?",
      body: body("Hi {{first_name}},",
        "If you are considering a website, I can outline a small initial scope and the ongoing maintenance costs separately.",
        "Would that help you decide?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day15_existing", stage: "Day 8", label: "Existing site · final check-in",
    description: "Final message after the prior unanswered follow-ups.",
    defaultTemplate: {
      subject: "Closing my website enquiry",
      body: body("Hi {{first_name}},",
        "I'll leave this here rather than send further follow-ups. If website improvements become a priority, you're welcome to get in touch.",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day8_neutral", stage: "Day 5", label: "Research stage · neutral check-in",
    description: "A neutral check-in while website status remains unknown.", defaultTemplate: {
      subject: "Website plans for {{business_name}}",
      body: body("Hi {{first_name}},",
        "If a website project is relevant, I can outline the scope and ongoing costs without a meeting.",
        "Is that useful at this point?",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day15_no_site", stage: "Day 8", label: "No website · final check-in",
    description: "Final message without suggesting a website audit took place.",
    defaultTemplate: {
      subject: "Closing my website enquiry",
      body: body("Hi {{first_name}},",
        "I'll leave this here rather than send further follow-ups. If a website becomes useful in future, you're welcome to get in touch.",
        "Bennie\nBennie Studio"),
    },
  },
  {
    id: "day15_neutral", stage: "Day 8", label: "Research stage · final check-in",
    description: "Closes the sequence without claiming a website is absent or present.", defaultTemplate: {
      subject: "Closing my website enquiry",
      body: body("Hi {{first_name}},",
        "I'll leave this here and won't send further follow-ups. If you decide to explore a website project, you're welcome to get in touch.",
        "Bennie\nBennie Studio"),
    },
  },
];

export const PROSPECT_EMAIL_TEMPLATE_DEFINITIONS: readonly TemplateDefinition[] = LEGACY_TEMPLATE_DEFINITIONS.map(definition=>({...definition,defaultTemplate:EVIDENCE_REPLY_TEMPLATES[definition.id]}));

export const PROSPECT_TEMPLATE_KEYS = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.map((row) => row.id);
const PLACEHOLDERS = new Set(["first_name", "business_name", "asset_url", "portfolio_url", "specific_observation", "industry_angle", "industry_name", "source_name", "industry", "verified_observation", "recommended_improvement"]);

export function validateProspectEmailTemplate(key: ProspectEmailTemplateKey, template: ProspectEmailTemplate): string | null {
  const definition = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.id === key);
  if (!definition) return "Unknown template";
  if (!template?.subject?.trim() || template.subject.length > 160) return "Subject must contain 1–160 characters.";
  if (!template?.body?.trim() || template.body.length > 8000) return "Message must contain 1–8,000 characters.";
  if (/\r/.test(template.subject) || /[\n]/.test(template.subject)) return "Subject must be a single line.";
  for (const text of [template.subject, template.body]) {
    for (const match of text.matchAll(/\{\{([^{}]+)\}\}/g)) {
      if (!PLACEHOLDERS.has(match[1].trim())) return "Unsupported variable: " + match[1].trim();
    }
    if (/{{|}}/.test(text.replace(/\{\{(?:first_name|business_name|asset_url|portfolio_url|specific_observation|industry_angle|industry_name|source_name|industry|verified_observation|recommended_improvement)\}\}/g, ""))) {
      return "Check incomplete or malformed template variables.";
    }
  }
  for (const token of definition.requiredTokens || []) {
    if (!template.body.includes("{{" + token + "}}") && !(token==="specific_observation" && template.body.includes("{{verified_observation}}"))) return "This template must include {{" + token + "}}.";
  }
  return null;
}

/** Upgrade exact shipped preview-led presets, but never replace custom operator copy. */
function effectiveProspectTemplate(key: ProspectEmailTemplateKey, template: ProspectEmailTemplate | undefined, fallback: ProspectEmailTemplate) {
  if (!template || validateProspectEmailTemplate(key,template)) return fallback;
  const legacy=(LEGACY_PREVIEW_LED_TEMPLATES as ProspectEmailOverrides)[key];
  const prior=(PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES as ProspectEmailOverrides)[key];
  return [legacy,prior,(PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES as ProspectEmailOverrides)[key],key === "intro" ? PRE_SET_AB_NEUTRAL_INTRO : undefined].some(t=>t && template.subject===t.subject&&template.body===t.body) ? CONCISE_PROSPECT_EMAIL_TEMPLATES[key] : template;
}
/** Only a source actually recorded in the verified research may be named. */
export function prospectSourceName(value: unknown): string {
  try {
    const url = new URL(String(value || ""));
    if (!["https:", "http:"].includes(url.protocol)) return "";
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "maps.app.goo.gl" || host === "maps.google.com" || (/^google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps"))) return "Google Maps";
    if (host === "facebook.com" || host.endsWith(".facebook.com")) return "Facebook";
    return host;
  } catch { return ""; }
}
/** A saved neutral introduction is editable, but cannot override a verified segment. */
export function chooseProspectIntroTemplate(prospect: {website_status?: unknown; website_evidence_source_url?: unknown; website_finding?: unknown}, verified: boolean, _overrides: ProspectEmailOverrides = {}): ProspectEmailTemplateKey {
  if (!verified || !String(prospect.website_finding || "").trim()) return "intro";
  const status = String(prospect.website_status || "").trim().toLowerCase();
  if (status === "no_website" && prospectSourceName(prospect.website_evidence_source_url)) return "preview_no_site_intro";
  if (["weak", "average", "strong"].includes(status)) return "preview_existing_intro";
  return "intro";
}

/** Return a short, one-line detail suitable for the first outreach note. */
function cleanIntroDetail(value: unknown): string {
  return String(value || "").replace(/[\r\n\t{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
}
function firstOutreachImprovement(prospect: Record<string, any>, verified: boolean, hasPreview: boolean): string {
  const status = String(prospect.website_status || "").trim().toLowerCase();
  const finding = cleanIntroDetail(prospect.website_finding);
  if (verified && ["weak", "average", "strong"].includes(status) && finding.length >= 15) {
    return (hasPreview ? "One improvement I focused on in the preview: " : "One change I noticed on your site: ") + finding;
  }
  const summary = prospect.raw_fields?.salesPreviewSummary;
  const saved = cleanIntroDetail(summary && typeof summary === "object" ? summary.opportunitySummary : "");
  if (saved.length >= 15) return (hasPreview ? "One improvement this preview explores: " : "One improvement idea to consider: ") + saved;
  return "";
}

/** Shared first-contact composition for individual, bulk and server-side previews. */
export function renderProspectIntroduction(prospect: Record<string, any>, overrides: ProspectEmailOverrides = {}, now = new Date()) {
  const name = String(prospect.name || prospect.business_name || "your business").trim();
  const verified = hasWebsiteProof(prospect, now);
  const finding = verified ? cleanIntroDetail(prospect.website_finding) : "";
  let templateId = chooseProspectIntroTemplate(prospect, verified, overrides);
  const rawPreviewUrl = typeof prospect.design_preview_url === "string" ? prospect.design_preview_url.trim() : "";
  const previewUrl = /^https:\/\//i.test(rawPreviewUrl) ? rawPreviewUrl : "";
  const recommendation = firstOutreachImprovement(prospect, verified, Boolean(previewUrl));
  if (!previewUrl && !recommendation) templateId = "fallback_intro";
  const rendered = renderProspectEmailTemplate(templateId, {
    first_name: safeContactGreeting(prospect.contact_first_name || prospect.contact_name, name),
    business_name: name, industry: prospect.industry, source_url: prospect.website_evidence_source_url,
    portfolio_url: PORTFOLIO_URL, specific_observation: finding, asset_url: previewUrl,
    recommended_improvement: recommendation,
  }, overrides);
  const paragraphs = rendered.body_text.split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter((paragraph) => {
    if (!previewUrl && (/^I['’]ve built a website preview/i.test(paragraph) || /^The preview is free to view/i.test(paragraph))) return false;
    return true;
  });
  if (previewUrl && !paragraphs.some((paragraph) => paragraph.includes(previewUrl))) {
    const signature = paragraphs.findIndex((paragraph) => paragraph.startsWith("Bennie"));
    paragraphs.splice(signature < 0 ? paragraphs.length : signature, 0, "Website preview: " + previewUrl);
  }
  if (recommendation && !paragraphs.includes(recommendation)) {
    const signature = paragraphs.findIndex((paragraph) => paragraph.startsWith("Bennie"));
    paragraphs.splice(signature < 0 ? paragraphs.length : signature, 0, recommendation);
  }
  const bodyText = paragraphs.join("\n\n");
  return {
    ...rendered,
    subject: previewUrl ? rendered.subject : "A website improvement idea for " + name.slice(0, 110),
    body_text: bodyText,
    templateId,
    observation: recommendation,
  };
}
export function renderProspectEmailTemplate(
  key: ProspectEmailTemplateKey,
  context: ProspectEmailContext,
  overrides: ProspectEmailOverrides = {},
): { subject: string; body_text: string } {
  // Never render an audit or design claim with missing supporting context.
  // First-contact preview variants must never render without the saved, prospect-specific preview URL.
  if (["intro", "preview_existing_intro", "preview_no_site_intro"].includes(key) && !context.asset_url?.trim() && !context.recommended_improvement?.trim()) return { subject: "Draft blocked — preview or improvement unavailable", body_text: "Add the prospect’s preview link or a specific, useful website improvement before drafting this first email." };
  if ((key === "preview_review_first_report" || key === "preview_review_first_design") && !context.asset_url?.trim()) return { subject: "Draft blocked — required asset missing", body_text: "Prepare the prospect-specific asset before approving this follow-up." };

  if ((key === "preview_existing_design" || key === "preview_no_site_design") && !context.asset_url?.trim()) return renderProspectEmailTemplate(key === "preview_existing_design" ? "day3_portfolio_existing" : "day3_portfolio_no_site", context, overrides);
  if ((key === "day3_audit" && (!context.asset_url?.trim() || !context.specific_observation?.trim()))
    || (key === "day3_design" && !context.asset_url?.trim())) {
    return renderProspectEmailTemplate("day3_neutral", context, overrides);
  }
  const definition = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.id === key);
  if (!definition) throw new Error("UNKNOWN_PROSPECT_TEMPLATE");
  const proposed = overrides?.[key];
  let template = effectiveProspectTemplate(key,proposed,definition.defaultTemplate);
  // The close-out stays truthful even when a concept was never produced. Never substitute an audit URL for a sketch.
  if (!context.asset_url?.trim() && (key === "preview_existing_close" || key === "preview_no_site_close")) {
    template = { ...EVIDENCE_REPLY_TEMPLATES[key === "preview_existing_close" ? "day15_existing" : "day15_no_site"], subject:"Closing the loop" };
  }
  const profile = previewLedProfile(context.industry);
  const relevantPortfolio = template.body.includes("{{industry_angle}}") ? profile.portfolioUrl : (context.portfolio_url || PORTFOLIO_URL);
  const values: Record<string, string> = {
    first_name: context.first_name,
    business_name: context.business_name,
    asset_url: context.asset_url || "",
    portfolio_url: relevantPortfolio,
    industry_angle: profile.angle,
    industry_name: String(context.industry || "service").trim().replace(/[\r\n{}]/g, " ").slice(0, 100) || "service",
    source_name: prospectSourceName(context.source_url),
    industry: String(context.industry || "service").trim().replace(/[\r\n{}]/g, " ").slice(0,100) || "service",
    verified_observation: context.specific_observation?.trim() || "{{verified_observation}}",
    recommended_improvement: context.recommended_improvement?.trim() || "",
    specific_observation: context.specific_observation || (key === "intro" && !template.body.includes("{{industry_angle}}") ? "I’m writing from Bennie Studio, which provides managed website services." : ""),
  };
  const substitute = (text: string) => text.replace(/\{\{\s*(first_name|business_name|asset_url|portfolio_url|specific_observation|industry_angle|industry_name|source_name|industry|verified_observation|recommended_improvement)\s*\}\}/g,
    (_match, token: string) => values[token] || "").split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter(Boolean).join("\n\n");
  return { subject: substitute(template.subject), body_text: substitute(template.body) };
}

export function getEditableProspectTemplate(key: ProspectEmailTemplateKey, overrides: ProspectEmailOverrides = {}) {
  const definition = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.id === key);
  if (!definition) throw new Error("UNKNOWN_PROSPECT_TEMPLATE");
  const edited = overrides?.[key];
  return effectiveProspectTemplate(key,edited,definition.defaultTemplate);
}
