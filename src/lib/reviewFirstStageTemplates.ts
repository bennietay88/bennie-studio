import type { ProspectEmailTemplate, ProspectEmailTemplateKey } from "./prospectOutreachTemplates.js";
export type ReviewFirstTemplateKey = "preview_review_first_report" | "preview_review_first_design" | "preview_review_first_offer";
export const REVIEW_FIRST_STAGE_TEMPLATES: Record<ReviewFirstTemplateKey, ProspectEmailTemplate> = {
  "preview_review_first_report": {
    "subject": "A complimentary review for {{business_name}}",
    "body": "Hi {{first_name}},\n\nFollowing my earlier email, I've prepared a complimentary review of your online presence and practical recommendations.\n\n{{asset_url}}\n\nWould you like to see how those recommendations could look in a website concept?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "preview_review_first_design": {
    "subject": "Here's what {{business_name}}'s website could look like",
    "body": "Hi {{first_name}},\n\nRather than just explaining the recommendations in my earlier review, I've put together a clickable website concept for {{business_name}}.\n\n{{asset_url}}\n\nIt's a design preview, so everything can still be tailored to your preferences. The link is valid for seven days from publication. After that, you can request a fresh link or a new preview.\n\nWould you be interested in having something like this built and managed for your business?\n\nBennie\nBennie Studio\n\nIf this isn't relevant, just let me know and I won't follow up."
  },
  "preview_review_first_offer": {
    "subject": "Getting your website live",
    "body": "Hi {{first_name}},\n\nIf the concept I shared is a direction you like, Bennie Studio can build and manage the website for you, including hosting, maintenance and agreed updates.\n\nWould you like a suitable monthly plan and one-time setup cost for {{business_name}}?\n\nBennie\nBennie Studio\n\nIf the timing isn't right, I'll leave it here."
  }
};
