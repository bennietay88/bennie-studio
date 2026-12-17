import type {ProspectEmailTemplate,ProspectEmailTemplateKey} from "./prospectOutreachTemplates.js";

export const EVIDENCE_PACK_VERSION="evidence-reply-v1";
const mail=(subject:string,...paragraphs:string[]):ProspectEmailTemplate=>({subject,body:["Hi {{first_name}},",...paragraphs,"Bennie\nBennie Studio","If this isn't relevant or you prefer not to hear from me again, just reply and I will stop."].join("\n\n")});

/** All catalog entries. Evidence-dependent entries retain the existing
 * required tokens. No implied audit, completed asset, guaranteed results or
 * fabricated personalisation in the neutral variants.
 */
export const EVIDENCE_REPLY_TEMPLATES:Record<ProspectEmailTemplateKey,ProspectEmailTemplate>={
 fallback_intro:{subject:"A practical website idea for {{business_name}}",body:"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.\n\nIf improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}.\n\nBennie\nBennie Studio"},
 intro:{subject:"A website preview for {{business_name}}",body:"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\n{{recommended_improvement}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
 verified_no_site_intro:mail("A link for {{business_name}}'s customers","{{verified_observation}}","A dedicated page could give referrals one place to see your services and contact details.","Would a free concept be useful?"),
 verified_existing_site_intro:mail("One possible change to {{business_name}}'s site","{{verified_observation}}","Would it be helpful if I showed a possible alternative in a free clickable concept?"),
 social_first_intro:mail("A home for enquiries beyond social media","{{verified_observation}}","A website could complement your existing social channels rather than replace them.","Would you like to see a free example for your business?"),
 recent_launch_intro:mail("A simple starting point for {{business_name}}","{{verified_observation}}","A clear online home could help customers learn about the business as it grows.","May I prepare a free homepage concept?"),
 booking_friction_intro:mail("A clearer enquiry path","{{verified_observation}}","I would explore a shorter route from discovering a service to getting in touch.","Would you like to see that as a free concept?"),
 preview_existing_intro:{subject:"A website preview for {{business_name}}",body:"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\n{{recommended_improvement}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
 preview_no_site_intro:{subject:"A website preview for {{business_name}}",body:"Hi {{first_name}},\n\nI’ve built a website preview for {{business_name}}. You can take a look here: {{asset_url}}\n\n{{recommended_improvement}}\n\nThe preview is free to view. If you’re interested, just reply and let me know.\n\nBennie\nBennie Studio"},
 day3_design:mail("Your homepage concept","Here's the homepage concept I prepared for {{business_name}}: {{asset_url}}","It's a preview, not a live website. What would you change?"),
 day3_audit:mail("A finding and a possible next step","{{verified_observation}}","The review is here: {{asset_url}}","Would you like to see a concept addressing the finding?"),
 day3_portfolio_existing:mail("An example of a clearer enquiry journey","Here is an illustrative example of my work, not your website: {{portfolio_url}}","Would you like a free concept tailored to your business?"),
 day3_portfolio_no_site:mail("What a starter business website could include","A service overview, examples and an enquiry option could give customers a clear place to start. Here is an illustrative example: {{portfolio_url}}","Would a simple site be useful for {{business_name}}?"),
 day3_neutral:mail("A quick website example","{{industry_angle}}","A site could include services, examples of work and an enquiry option. Here is an illustrative example, not a review of your site: {{portfolio_url}}","Would a free concept for {{business_name}} be useful?"),
 day8_existing:mail("Website project scope","We could start with a small first phase rather than a full redesign. I can outline hosting, maintenance and agreed updates, plus setup and ongoing costs.","Would you like a breakdown? I'll leave it with you."),
 day8_no_site:mail("A managed website starting point","If a website makes sense for {{business_name}}, I can prepare an initial scope and explain the setup and ongoing maintenance costs before you decide.","Is that something you would like to explore?"),
 day8_neutral:mail("Closing the loop with {{business_name}}","I’ll leave it here rather than keep following up. If a website project becomes relevant, feel free to get in touch."),
 day15_existing:mail("Closing the loop on your website","I'll leave it here rather than send further follow-ups. If a website improvement becomes a priority, feel free to get in touch."),
 day15_no_site:mail("Closing my website enquiry","I'll leave it here rather than send further follow-ups. If you decide to explore a website later, you're welcome to reply."),
 day15_neutral:mail("Closing the loop","I'll stop following up for now. If a website concept becomes useful, I'm happy to help."),
 preview_existing_design:mail("A concept for {{business_name}}","Here's the concept I prepared: {{asset_url}}","It is a discussion preview, not a live site. Would you like to review the direction and see the setup and ongoing costs?"),
 preview_no_site_design:mail("Your website concept","Here's a clickable concept for {{business_name}}: {{asset_url}}","It is not a live site. Would you like to discuss the scope and costs?"),
 preview_existing_close:mail("Closing the loop for {{business_name}}","I'll leave it here rather than keep following up. If the preview is useful, here is the link: {{asset_url}}","If a managed website becomes a priority, just reply."),
 preview_no_site_close:mail("Last note about your website idea","I'll stop following up. Your concept is here: {{asset_url}}","If you decide to explore a website later, you're welcome to get in touch."),
 preview_review_first_report:mail("Your website review","I've prepared this review for {{business_name}}: {{asset_url}}","Would you like to see one of the findings addressed in a concept?"),
 preview_review_first_design:mail("A concept based on your review","Here's the clickable concept for {{business_name}}: {{asset_url}}","It is a preview, not a live site. Would you like to review the direction together?"),
 preview_review_first_offer:mail("Next steps for your website","If the concept we discussed suits your needs, Bennie Studio can build and manage the site, including hosting, maintenance and agreed updates.","Would you like a written scope with setup and monthly costs?")
};
