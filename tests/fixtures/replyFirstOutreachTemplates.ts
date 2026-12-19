import { REVIEW_FIRST_STAGE_TEMPLATES } from "../../src/lib/reviewFirstStageTemplates.js";
import type { ProspectEmailTemplate, ProspectEmailTemplateKey } from "../../src/lib/prospectOutreachTemplates.js";

/** Optional copy-only pack. Applying it saves overrides through the existing API; never changes the sending policy. */
export const REPLY_FIRST_TEMPLATES: Record<ProspectEmailTemplateKey, ProspectEmailTemplate> = {
  "fallback_intro": {
    "subject": "A practical website idea for {{business_name}}",
    "body": "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.\n\nIf improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}.\n\nBennie\nBennie Studio"
  },
  ...REVIEW_FIRST_STAGE_TEMPLATES,
  "intro": {
    "subject": "Quick question about {{business_name}}",
    "body": "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio"
  },
  "preview_existing_intro": {
    "subject": "Quick question about {{business_name}}",
    "body": "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio"
  },
  "preview_no_site_intro": {
    "subject": "Quick question about {{business_name}}",
    "body": "Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio"
  },
  "verified_no_site_intro": {
    "subject": "A simple website idea for {{business_name}}",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\n{{industry_angle}}\n\nI build and manage websites through Bennie Studio.\n\nWould you like me to send a free clickable homepage concept for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "verified_existing_site_intro": {
    "subject": "One website improvement for {{business_name}}",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\n{{industry_angle}}\n\nI build and manage websites through Bennie Studio.\n\nWould you like me to send a free clickable homepage concept for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "social_first_intro": {
    "subject": "One link for {{business_name}}",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nA dedicated website could complement your social channels and give customers one place to enquire.\n\nI build and manage websites through Bennie Studio.\n\nWould you like me to send a free clickable homepage concept for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "recent_launch_intro": {
    "subject": "A website starting point for {{business_name}}",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\n{{industry_angle}}\n\nI build and manage websites through Bennie Studio.\n\nWould you like me to send a free clickable homepage concept for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "booking_friction_intro": {
    "subject": "A simpler enquiry journey",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\n{{industry_angle}}\n\nI build and manage websites through Bennie Studio.\n\nWould you like me to send a free clickable homepage concept for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "preview_existing_design": {
    "subject": "Homepage concept for {{business_name}}",
    "body": "Hi {{first_name}},\n\nHere's a clickable concept for {{business_name}}: {{asset_url}}\n\nIt's a design preview, not a live website. We can build and manage it if the direction works for you.\n\nWould you like a simple breakdown of setup and monthly costs?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "preview_no_site_design": {
    "subject": "Website concept for {{business_name}}",
    "body": "Hi {{first_name}},\n\nHere's a clickable concept for {{business_name}}: {{asset_url}}\n\nIt's a design preview, not a live website. We can build and manage it if the direction works for you.\n\nWould you like a simple breakdown of setup and monthly costs?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day3_design": {
    "subject": "A preview for {{business_name}}",
    "body": "Hi {{first_name}},\n\nHere's your design preview, not a live site: {{asset_url}}\n\nWould you like a breakdown of setup and monthly management costs?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day3_audit": {
    "subject": "One practical website change",
    "body": "Hi {{first_name}},\n\n{{specific_observation}}\n\nReview: {{asset_url}}\n\nWould you like a free mock-up showing how this change could look?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day3_portfolio_existing": {
    "subject": "An example to explore",
    "body": "Hi {{first_name}},\n\nHere's an illustrative example, not your website: {{portfolio_url}}\n\nWould a free concept for {{business_name}} be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day3_portfolio_no_site": {
    "subject": "A website example",
    "body": "Hi {{first_name}},\n\nHere's an illustrative example: {{portfolio_url}}\n\nWould a free concept for {{business_name}} be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day3_neutral": {
    "subject": "A quick example",
    "body": "Hi {{first_name}},\n\nHere's an illustrative example: {{portfolio_url}}\n\nWould a free concept for {{business_name}} be useful?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day8_existing": {
    "subject": "Website support without extra workload",
    "body": "Hi {{first_name}},\n\nBennie Studio can handle design, hosting, maintenance and agreed updates on a managed plan.\n\nWould you like a simple scope and monthly cost?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day8_no_site": {
    "subject": "A managed website starting point",
    "body": "Hi {{first_name}},\n\nBennie Studio can build, host and maintain a website for you on a managed plan.\n\nWould you like a simple scope and monthly cost?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day8_neutral": {
    "subject": "Monthly website support",
    "body": "Hi {{first_name}},\n\nBennie Studio handles design, hosting, maintenance and agreed updates on a managed plan.\n\nWould you like the setup and monthly costs?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "day15_existing": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll leave this here. If website improvements become a priority, you're welcome to get in touch.\n\nBennie\nBennie Studio"
  },
  "day15_no_site": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll leave this here. If a managed website becomes useful, you're welcome to get in touch.\n\nBennie\nBennie Studio"
  },
  "day15_neutral": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll leave this here. If a website concept becomes useful, you're welcome to get in touch.\n\nBennie\nBennie Studio"
  },
  "preview_existing_close": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll leave this here rather than keep following up.\n\nYour design preview is here: {{asset_url}}\n\nIf you'd like a managed monthly plan later, just reply.\n\nBennie\nBennie Studio"
  },
  "preview_no_site_close": {
    "subject": "Closing the loop",
    "body": "Hi {{first_name}},\n\nI'll leave this here rather than keep following up.\n\nYour design preview is here: {{asset_url}}\n\nIf you'd like a managed monthly plan later, just reply.\n\nBennie\nBennie Studio"
  }
};
