import type { LegacyProspectEmailTemplateKey, ProspectEmailTemplate } from "./prospectOutreachTemplates.js";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES } from "./conciseProspectEmailTemplates.js";

/** New copy is staged until a sales administrator explicitly applies the pack. */
export const PREVIEW_LED_POLICY = "preview_led_v1";
export const PREVIEW_LED_OFFSETS = [4, 10] as const;
export const PREVIEW_LED_GAPS = [4, 6] as const;
export const LEGACY_GAPS = [3, 2, 3] as const;
export const REVIEW_FIRST_POLICY = "review_first_v2";
export const REVIEW_FIRST_OFFSETS = [2,5,7] as const;
export function validReviewFirstOffsets(value:unknown): value is [number,number,number] {
  return Array.isArray(value)&&value.length===3&&value.every((n)=>Number.isInteger(n)&&n>=1&&n<=30)&&value[0]<value[1]&&value[1]<value[2];
}
export function outreachOffsets(policy:unknown, offsets?:unknown):readonly number[] {
  // An explicit persisted schedule override applies without changing the historical template family.
  if(validReviewFirstOffsets(offsets))return offsets;
  if(policy===REVIEW_FIRST_POLICY)return REVIEW_FIRST_OFFSETS;
  return policy===PREVIEW_LED_POLICY?PREVIEW_LED_OFFSETS:[3,5,8];
}
export const outreachGaps = (policy:unknown,offsets?:unknown):readonly number[] => {
  const days=outreachOffsets(policy,offsets);
  return days.map((day,i)=>day-(i?days[i-1]:0));
};

const sign = "Bennie\nBennie Studio\nhttps://app.bennietay.com";
const optOut = "If this isn't relevant, reply and I'll stop following up.";
const msg = (subject:string, ...paragraphs:string[]):ProspectEmailTemplate => ({
  subject, body:["Hi {{first_name}},",...paragraphs,sign,optOut].join("\n\n")
});
export const LEGACY_PREVIEW_LED_TEMPLATES: Record<LegacyProspectEmailTemplateKey,ProspectEmailTemplate> = {
  intro: msg("A website idea for {{business_name}}","I'm Bennie from Bennie Studio. I build and manage websites for businesses.","{{specific_observation}}","{{industry_angle}}","I'd like to prepare a free interactive website concept for {{business_name}}. You can see the design before deciding whether to build it.","Would you be open to seeing a concept?"),
  verified_no_site_intro: msg("A website concept for {{business_name}}","I'm Bennie from Bennie Studio.","{{specific_observation}}","{{industry_angle}}","I'd be happy to prepare a free interactive concept without replacing your existing contact channels. Would you like to see one?"),
  verified_existing_site_intro: msg("An idea for {{business_name}}'s website","I'm Bennie from Bennie Studio.","{{specific_observation}}","Rather than just suggesting changes, I can prepare a free interactive concept showing an alternative approach. Would you like to see it?"),
  social_first_intro: msg("A website alongside your social channels","I'm Bennie from Bennie Studio.","{{specific_observation}}","A website can give people one place to explore services and enquire while you continue using your existing social channels.","Would you like a free interactive concept for {{business_name}}?"),
  recent_launch_intro: msg("An online starting point for {{business_name}}","I'm Bennie from Bennie Studio.","{{specific_observation}}","I can prepare a free interactive website concept around your services and customer enquiries. Would you like to see a possible direction?"),
  booking_friction_intro: msg("A simpler enquiry journey for {{business_name}}","I'm Bennie from Bennie Studio.","{{specific_observation}}","I can prepare a free interactive concept showing a clearer enquiry or booking journey. Would you like to see the approach?"),
  day3_design: msg("Your website concept for {{business_name}}","I've prepared an initial interactive design concept for your business. It is a discussion preview, not your published website.","{{asset_url}}","Does this direction fit what you have in mind?"),
  day3_audit: msg("A practical website improvement","One finding from the checked review:","{{specific_observation}}","Here are the review details and suggested next steps: {{asset_url}}","Would a free concept showing an alternative approach be useful?"),
  day3_portfolio_existing: msg("An example for {{business_name}}","Here is an illustrative website design example you can explore: {{portfolio_url}}","{{industry_angle}}","Would you like to see a concept tailored to your business?"),
  day3_portfolio_no_site: msg("An example of a business website","Here's an illustrative website example: {{portfolio_url}}","{{industry_angle}}","Would a free concept for your business be useful?"),
  day3_neutral: msg("A website example for {{business_name}}","Here is an illustrative website design example: {{portfolio_url}}","{{industry_angle}}","Would you like to see a concept tailored to your business?"),
  day8_existing: msg("Website plans for {{business_name}}","If a website improvement is on your list, I can prepare a free concept and explain the setup and ongoing costs separately.","Would that be useful?"),
  day8_no_site: msg("A possible starting point","If a new website becomes useful, I can prepare a free concept and a simple scope, including the ongoing management costs.","Would that help you decide?"),
  day8_neutral: msg("A quick check on website plans","If a new or refreshed website is relevant, I'd be happy to prepare a free concept for {{business_name}}.","No need to reply if the timing isn't right."),
  day15_existing: msg("Closing my website enquiry","I'll leave this here rather than keep following up. If improving your website becomes a priority, you're welcome to get in touch."),
  day15_no_site: msg("Closing my website enquiry","I'll leave this here rather than keep following up. If a website becomes useful in future, you're welcome to get in touch."),
  day15_neutral: msg("Closing my website enquiry","I'll leave this here rather than keep following up. If you'd like a website concept in future, you're welcome to get in touch."),
};

/** Retain the exact old shipped copy to distinguish it from operator edits. */
export const PREVIEW_LED_TEMPLATES = CONCISE_PROSPECT_EMAIL_TEMPLATES;

const profiles = [
  [/landscap|garden design|grounds maintenance/i,"landscape-design","For landscaping businesses, project galleries and structured quote enquiries can help customers understand the work before making contact."],
  [/shopfit|commercial interior|fit.?out|cabinet|furniture|joiner|carpent|renovat|construction|builder/i,"renovation-contractor","Project photos, service scope and a structured quotation form can help customers decide whether to enquire."],
  [/interior design|architect/i,"interior-design","An organised project portfolio and consultation enquiry can make a design practice easier to evaluate."],
  [/dental|dentist/i,"dental-clinic","Clear treatment information and appointment enquiry options can help prospective patients take the next step."],
  [/physio|rehab/i,"physiotherapy-clinic","Treatment information and an assessment enquiry can make the next step clearer."],
  [/account|tax|bookkeep/i,"accounting-firm","Clear service information and a consultation request can help prospective clients evaluate fit."],
  [/tuition|education|tutor|school/i,"tuition-centre","Programme details and enrolment enquiries can help parents evaluate their options."],
  [/beauty|salon|spa|wellness/i,"beauty-wellness","Treatment details and appointment enquiries can make the customer journey clearer."],
  [/cleaning|cleaner/i,"cleaning-service","Service packages and a simple quotation request can make it easier to compare options."],
  [/hvac|air.condition|heating|plumb|electric/i,"hvac-specialist","Clear service coverage and installation or maintenance enquiries can help customers find the right service."],
  [/photograph/i,"photography-studio","A portfolio and a straightforward booking enquiry can help people explore your style."],
  [/real estate|property agency/i,"real-estate-agency","Property showcases and clear buyer or seller enquiries can support a useful website journey."],
  [/consult|advisory/i,"business-consulting","A clear explanation of expertise and a consultation request can help prospects assess fit."],
  [/event|wedding/i,"event-planning","An event portfolio and structured enquiry can help customers explain what they need."],
] as const;
export function previewLedProfile(industry:unknown) {
  const label=String(industry||"").slice(0,250);
  if (/training|vocational|apprenticeship|professional development|course provider/i.test(label)) return {
    angle: "Clear course information and simple enrolment or employer enquiry options can help learners and employers find the right training programme.",
    portfolioUrl: "https://app.bennietay.com/portfolio", demoSlug: null,
  };
  const match=profiles.find(([pattern])=>pattern.test(label));
  return { angle:match?.[2] || "A clear website can help customers understand your services and find the right way to enquire.",
    portfolioUrl:match ? "https://app.bennietay.com/case-studies/showcase/"+match[1]+"/preview" : "https://app.bennietay.com/portfolio",
    demoSlug:match?.[1] || null };
}
export function safeContactGreeting(value:unknown,business:unknown):string {
  const raw=String(value||"").trim();
  const first=raw.split(/\s+/)[0];
  if (!first || /[@<>{}\[\]\r\n]/.test(raw) || /^(?:info|admin|sales|contact|enquiries|support|unknown|owner|team|n\/a)$/i.test(first)) {
    return String(business||"").trim() ? String(business).trim()+" team" : "there";
  }
  return first.slice(0,80);
}
/** RFC headers may be object maps (case insensitive) or a list of name/value pairs. */
export function inboundThreadReferences(data:Record<string,any>):string[] {
  const headers=data.headers;
  const headerValues=Array.isArray(headers) ? headers.filter(h=>/^(in-reply-to|references)$/i.test(String(h?.name||h?.key||""))).map(h=>h.value)
    : headers && typeof headers==="object" ? Object.entries(headers).filter(([k])=>/^(in-reply-to|references)$/i.test(k)).map(([,v])=>v) : [];
  const raw=[data.in_reply_to,data.inReplyTo,data.references,...headerValues];
  return [...new Set(raw.flat(3).flatMap(v=>String(v||"").match(/[^\s<>]+/g)||[]).map(v=>v.replace(/[<>]/g,"").trim()).filter(Boolean))].slice(0,50);
}
export function previewPreparationPath(prospect:{id:string;name?:string;industry?:string;location?:string}) {
  return "/generate-preview?"+new URLSearchParams({sales:"1",prospectId:prospect.id,mode:"business",business:prospect.name||"",service:prospect.industry||"",location:prospect.location||""}).toString();
}

const LEGACY_PREVIEW_LED_EXPERIMENTS = {
  A: { subject: "A website idea for {{business_name}}", body: "Hi {{first_name}},\n\nI'm Bennie from Bennie Studio. I can prepare a free interactive website concept for {{business_name}} so you can see what a new or refreshed site could look like before committing.\n\nWould you like to see a concept?\n\nBennie\nBennie Studio\nhttps://app.bennietay.com\n\nIf this isn't relevant, reply and I'll stop following up." },
  B: { subject: "A clearer enquiry journey for {{business_name}}", body: "Hi {{first_name}},\n\nI'm Bennie from Bennie Studio. {{industry_angle}}\n\nI'd like to prepare a free interactive website concept for {{business_name}}. Would you like to see an example?\n\nBennie\nBennie Studio\nhttps://app.bennietay.com\n\nIf this isn't relevant, reply and I'll stop following up." }
} as const;
const PRIOR_PREVIEW_LED_EXPERIMENTS = {
  A: { subject: "A quick idea for {{business_name}}", body: "Hi {{first_name}},\n\nCould customers see what you offer and enquire from one clear page? I can prepare a free interactive website concept for {{business_name}}.\n\nWould you like to see it?\n\nBennie\nBennie Studio" },
  B: { subject: "Make it easier to enquire", body: "Hi {{first_name}},\n\n{{industry_angle}}\n\nWould you like a free interactive website concept showing how this could work for {{business_name}}?\n\nBennie\nBennie Studio" },
} as const;
export const PREVIEW_LED_EXPERIMENTS = {
  "A": {
    "subject": "Could I sketch this for {{business_name}}?",
    "body": "Hi {{first_name}},\n\nI can put your services, work and contact options on one clickable homepage mock-up. It's free to explore.\n\nWant me to make one?\n\nBennie\nBennie Studio"
  },
  "B": {
    "subject": "Before a customer calls",
    "body": "Hi {{first_name}},\n\n{{industry_angle}}\n\nWant me to sketch a free clickable homepage showing how that could work for {{business_name}}?\n\nBennie\nBennie Studio"
  }
} as const;
export function isNeutralExperimentPreset(template: {subject:string;body:string}) {
 return [...Object.values(PREVIEW_LED_EXPERIMENTS),...Object.values(LEGACY_PREVIEW_LED_EXPERIMENTS),...Object.values(PRIOR_PREVIEW_LED_EXPERIMENTS)].some(t=>t.subject===template.subject&&t.body===template.body);
}
