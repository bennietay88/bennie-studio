import { REVIEW_FIRST_STAGE_TEMPLATES } from "./reviewFirstStageTemplates.js";
import type { ProspectEmailTemplate, ProspectEmailTemplateKey } from "./prospectOutreachTemplates.js";

/** Optional copy-only pack. Applying it saves overrides through the existing API; never changes the sending policy. */
export const REPLY_FIRST_TEMPLATES: Record<ProspectEmailTemplateKey, ProspectEmailTemplate> = {
  ...REVIEW_FIRST_STAGE_TEMPLATES,
  "intro": {"subject":"A website preview for {{business_name}}","body":"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
  "preview_existing_intro": {"subject":"A website preview for {{business_name}}","body":"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
  "preview_no_site_intro": {"subject":"A website preview for {{business_name}}","body":"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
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
