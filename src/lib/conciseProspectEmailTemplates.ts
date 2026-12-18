import { REVIEW_FIRST_STAGE_TEMPLATES, type ReviewFirstTemplateKey } from "./reviewFirstStageTemplates.js";
import type { ProspectEmailTemplate, ProspectEmailTemplateKey, LegacyProspectEmailTemplateKey, SegmentedProspectEmailTemplateKey } from "./prospectOutreachTemplates.js";

/** Epiphany Bridge-inspired, plain-text B2B copy. No sending or cadence changes. */
const previousMsg=(subject:string,...body:string[]):ProspectEmailTemplate=>({
  subject,body:["Hi {{first_name}},",...body,"Bennie\nBennie Studio"].join("\n\n"),
});
const previousOffer="Bennie Studio handles design, hosting, maintenance and agreed updates. If a website is on your list, I can share a simple scope and price. I'll leave it with you.";
export const PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES:Record<LegacyProspectEmailTemplateKey,ProspectEmailTemplate>={
  intro:previousMsg("A quick idea for {{business_name}}","{{specific_observation}}","{{industry_angle}}","Would you like a free interactive website concept showing a simpler customer journey?"),
  verified_no_site_intro:previousMsg("One page for your customers","{{specific_observation}}","Imagine customers finding your services, work and contact details in one place. Would you like to see a free interactive website concept?"),
  verified_existing_site_intro:previousMsg("One idea for your website","{{specific_observation}}","Could a visitor understand your services and request a quote in a few seconds? I can show a possible improvement in a free interactive concept. Interested?"),
  social_first_intro:previousMsg("Beyond social media","{{specific_observation}}","Social media helps people discover you. A website could put your services and enquiries in one place. Would you like a free interactive concept?"),
  recent_launch_intro:previousMsg("An online home for {{business_name}}","{{specific_observation}}","Give customers one place to understand your services and get in touch. Would you like to see a free interactive website concept?"),
  booking_friction_intro:previousMsg("A simpler way to book","{{specific_observation}}","Imagine customers exploring services and requesting an appointment without searching through pages or messages. Would you like to see a free interactive concept?"),
  day3_design:previousMsg("What your website could look like","A website should help customers understand your services and enquire. Here's your interactive concept (a discussion preview, not a live site):","{{asset_url}}","What do you think from a customer's perspective?"),
  day3_audit:previousMsg("One practical website improvement","{{specific_observation}}","Here's the review and recommended next steps: {{asset_url}}","Would you like a free concept showing a possible improvement?"),
  day3_portfolio_existing:previousMsg("From browsing to enquiring","{{industry_angle}}","Here's an illustrative example, not your website: {{portfolio_url}}","Would you like a concept tailored to your business?"),
  day3_portfolio_no_site:previousMsg("What a website could do","{{industry_angle}}","Here's an illustrative example: {{portfolio_url}}","Would you like a free concept for your business?"),
  day3_neutral:previousMsg("What a website could do","{{industry_angle}}","Here's an illustrative example: {{portfolio_url}}","Would you like a concept tailored to your business?"),
  day8_existing:previousMsg("A website without the extra workload",previousOffer),
  day8_no_site:previousMsg("A website without the extra workload",previousOffer),
  day8_neutral:previousMsg("A website without the extra workload",previousOffer),
  day15_existing:previousMsg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If improving your website becomes a priority, you're welcome to get in touch."),
  day15_no_site:previousMsg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If a website becomes useful, you're welcome to get in touch."),
  day15_neutral:previousMsg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If you'd like a website concept, you're welcome to get in touch."),
};

/** Operator-supplied, website-status-specific three-message copy. */
const PREVIOUS_SEGMENTED_PROSPECT_EMAIL_TEMPLATES: Record<SegmentedProspectEmailTemplateKey, ProspectEmailTemplate> = {
  "preview_existing_intro": {
    "subject": "Quick question about {{business_name}}'s homepage",
    "body": "Hi {{first_name}},\n\nI was looking at {{business_name}}'s website. {{specific_observation}}\n\nFor {{industry_name}} businesses, showing past work and a short quote form near the top usually means better-prepared enquiries.\n\nWould it be useful if I mocked up a clickable version of your homepage? I'd send it as a link, no cost, nothing to prepare.\n\nBennie\nBennie Studio | {{portfolio_url}}\n\nIf this isn't relevant, just tell me and I won't email again."
  },
  "preview_no_site_intro": {
    "subject": "Finding {{business_name}} online",
    "body": "Hi {{first_name}},\n\nI found {{business_name}} on {{source_name}}. {{specific_observation}} But I couldn't find a website to see your services and past work.\n\nMany customers check a website before they call, and without one, some of them move on to whoever they can find. A simple one-page site with your services, photos of your work and a way to contact you usually fixes that.\n\nWould it help if I sketched what a homepage for {{business_name}} could look like? I'd send a link, no cost, nothing to prepare.\n\nBennie\nBennie Studio | {{portfolio_url}}\n\nIf this isn't relevant, just tell me and I won't email again."
  },
  "preview_existing_design": {
    "subject": "Re: Quick question about {{business_name}}'s homepage",
    "body": "Hi {{first_name}},\n\nI put together a rough homepage idea for {{business_name}}: {{asset_url}}\n\nIt shows your best projects up top, a clear \"what we do and where\", and a short quote form. It's a sketch, so everything can change.\n\nIf it's useful, tell me what you'd change. If not, no worries, and you can keep the ideas.\n\nBennie"
  },
  "preview_no_site_design": {
    "subject": "Re: Finding {{business_name}} online",
    "body": "Hi {{first_name}},\n\nI made a rough one-page idea for {{business_name}}: {{asset_url}}\n\nIt has your name and what you do, a place for photos of your work, your area, and a button to call or WhatsApp you. I used placeholder text and images, so it's just to show what's possible.\n\nIf you like the direction, reply and I'll explain how it could go live. If not, no problem.\n\nBennie"
  },
  "preview_existing_close": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll stop here so I don't clutter your inbox. The sketch link is still live if you want it: {{asset_url}}\n\nIf you ever want a website that's managed and kept secure for you, I'm at Bennie Studio. Wishing {{business_name}} a good season.\n\nBennie"
  },
  "preview_no_site_close": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nLast note from me. The sketch is still available here: {{asset_url}}\n\nIf you decide a website makes sense later, Bennie Studio builds and manages it for you, including security and updates, so you don't have to think about it.\n\nWishing {{business_name}} a good season.\n\nBennie"
  }
};

/** Exact previously shipped generic copy, retained for automatic migration. */
export const PRE_SET_AB_NEUTRAL_INTRO: ProspectEmailTemplate = {
    "subject": "Before customers call {{business_name}}",
    "body": "Hi {{first_name}},\n\nTry this: could a stranger find your services, proof of your work and a way to contact you in 10 seconds?\n\n{{specific_observation}}\n\n{{industry_angle}}\n\nWant me to sketch a clickable homepage for you, free?\n\nBennie\nBennie Studio"
  };

/** Customer-first copy. One concrete benefit and a single reply CTA per message. */
export const PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES:Record<Exclude<ProspectEmailTemplateKey,ReviewFirstTemplateKey>,ProspectEmailTemplate>={
  ...PREVIOUS_SEGMENTED_PROSPECT_EMAIL_TEMPLATES,
  "fallback_intro": {"subject":"A practical website idea for {{business_name}}","body":"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.\n\nIf improving your website is on your list, reply ‘ideas’ and I’ll send a short, no-obligation outline for {{business_name}}.\n\nBennie\nBennie Studio"},
  "intro": {"subject":"Quick question about {{business_name}}","body":"Hi {{first_name}},\n\nWould it be useful if I mocked up a clickable homepage showing your services, past work and a simple way for customers to request a quote?\n\nI'd send it as a link, no cost, nothing to prepare.\n\nBennie\nBennie Studio | {{portfolio_url}}\n\nIf this isn't relevant, just tell me and I won't email again."},
  "verified_no_site_intro": {
    "subject": "Where should customers go next?",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nWhat if every referral had one link to see your work, services and contact details?\n\nI'll mock up that page for you, free. Want to see it?\n\nBennie\nBennie Studio"
  },
  "verified_existing_site_intro": {
    "subject": "A small change to {{business_name}}'s site",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nI'd start with one change, not a whole redesign.\n\nCan I show you a free before-and-after design?\n\nBennie\nBennie Studio"
  },
  "social_first_intro": {
    "subject": "One link for all your enquiries",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nInstead of answering the same questions in DMs, what if one link showed your services, work and contact options?\n\nWant me to mock up that page for you? Free.\n\nBennie\nBennie Studio"
  },
  "recent_launch_intro": {
    "subject": "A link worth sharing",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nFor a new business, a good first impression matters. Give referrals one link with your services, proof and contact details.\n\nCan I sketch that page for you, free?\n\nBennie\nBennie Studio"
  },
  "booking_friction_intro": {
    "subject": "One less step to book",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nPeople ready to book shouldn't have to hunt for the next step.\n\nWant a free mock-up showing a shorter route to an appointment enquiry?\n\nBennie\nBennie Studio"
  },
  "day3_design": {
    "subject": "I made a design for {{business_name}}",
    "body": "Hi {{first_name}},\n\nRather than explain the idea, I made something you can click through.\n\n{{asset_url}}\n\nIt's a design preview, not a live site. Would you keep this direction or change something?\n\nBennie\nBennie Studio"
  },
  "day3_audit": {
    "subject": "Start with this one fix",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nI've put the review and next steps here: {{asset_url}}\n\nWant me to show you how the recommended change could look?\n\nBennie\nBennie Studio"
  },
  "day3_portfolio_existing": {
    "subject": "See the difference for yourself",
    "body": "Hi {{first_name}},\n\n{{industry_angle}}\n\nHere's an illustrative example: {{portfolio_url}}\n\nTry the enquiry path. Want me to sketch a version for your own site?\n\nBennie\nBennie Studio"
  },
  "day3_portfolio_no_site": {
    "subject": "Picture your business on this page",
    "body": "Hi {{first_name}},\n\nHere's an illustrative example for a business like yours: {{portfolio_url}}\n\n{{industry_angle}}\n\nWant to see your own services and branding in a free mock-up?\n\nBennie\nBennie Studio"
  },
  "day3_neutral": {
    "subject": "A page you can actually try",
    "body": "Hi {{first_name}},\n\nHere's an illustrative example: {{portfolio_url}}\n\n{{industry_angle}}\n\nTry it as a customer. If it's useful, I can sketch one around your business. Interested?\n\nBennie\nBennie Studio"
  },
  "day8_existing": {
    "subject": "Keep your site, change what matters",
    "body": "Hi {{first_name}},\n\nYou don't need to start over. We can scope a targeted improvement, then handle hosting, maintenance and agreed updates if needed.\n\nWant a price for the part that matters most? I'll leave it with you.\n\nBennie\nBennie Studio"
  },
  "day8_no_site": {
    "subject": "Start with just one page",
    "body": "Hi {{first_name}},\n\nNo need for a big website project. Start with your services, proof and an enquiry button. We handle the build, hosting and agreed updates.\n\nWant a price for that starting point? I'll leave it with you.\n\nBennie\nBennie Studio"
  },
  "day8_neutral": {
    "subject": "One less thing on your to-do list",
    "body": "Hi {{first_name}},\n\nA website shouldn't become another job. We handle design, hosting, maintenance and agreed updates.\n\nWant a simple scope and price to consider? I'll leave it with you.\n\nBennie\nBennie Studio"
  },
  "day15_existing": {
    "subject": "Leave your website as it is?",
    "body": "Hi {{first_name}},\n\nI'll close the loop here. If improving a page becomes a priority later, just reply. No need to rebuild the whole site.\n\nBennie\nBennie Studio"
  },
  "day15_no_site": {
    "subject": "Keep this for when you're ready",
    "body": "Hi {{first_name}},\n\nI'll stop following up. If you'd like to give customers one link for your business later, just reply and I'll help you explore it.\n\nBennie\nBennie Studio"
  },
  "day15_neutral": {
    "subject": "Should I leave this here?",
    "body": "Hi {{first_name}},\n\nI'll leave it here for now. If a website or a fresh design becomes useful, you're welcome to reply whenever the timing is right.\n\nBennie\nBennie Studio"
  }
};

/** Managed-service outreach refresh. Previous shipped values remain available for exact-match migration. */
export const SEGMENTED_PROSPECT_EMAIL_TEMPLATES: Record<SegmentedProspectEmailTemplateKey, ProspectEmailTemplate> = {
  ...PREVIOUS_SEGMENTED_PROSPECT_EMAIL_TEMPLATES,
  preview_existing_intro: {"subject":"I made a website preview for {{business_name}}","body":"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\n{{recommended_improvement}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
  preview_no_site_intro: {"subject":"I made a website preview for {{business_name}}","body":"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\n{{recommended_improvement}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
  preview_existing_design: {"subject":"Re: Quick question about {{business_name}}'s homepage","body":"Hi {{first_name}},\n\nI put together a clickable homepage concept for {{business_name}}: {{asset_url}}\n\nIt's a design preview, not a live website. If the direction works for you, we can discuss building and managing it for you.\n\nWhat would you change?\n\nBennie"},
  preview_no_site_design: {"subject":"Re: Finding {{business_name}} online","body":"Hi {{first_name}},\n\nI put together a clickable homepage concept for {{business_name}}: {{asset_url}}\n\nIt's a design preview, not a live website. If the direction works for you, we can discuss building and managing it for you.\n\nWhat would you change?\n\nBennie"},
};

export const CONCISE_PROSPECT_EMAIL_TEMPLATES: Record<ProspectEmailTemplateKey, ProspectEmailTemplate> = {
  ...PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES,
  ...SEGMENTED_PROSPECT_EMAIL_TEMPLATES,
  ...REVIEW_FIRST_STAGE_TEMPLATES,
  fallback_intro: { subject: "A practical website idea for {{business_name}}", body: "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.\n\nIf improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}.\n\nBennie\nBennie Studio" },
  intro: {"subject":"Quick question about {{business_name}}","body":"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio"},
  preview_existing_intro: {"subject":"Quick question about {{business_name}}","body":"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you considering any changes to your website at the moment?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business.\n\nBennie\nBennie Studio"},
  preview_no_site_intro: {"subject":"Quick question about {{business_name}}","body":"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a website for your business?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your industry.\n\nBennie\nBennie Studio"},
};
