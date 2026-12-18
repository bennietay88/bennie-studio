import type {ProspectEmailTemplate,ProspectEmailTemplateKey} from "./prospectOutreachTemplates.js";

export const EVIDENCE_PACK_VERSION="evidence-reply-v1";
const mail=(subject:string,...paragraphs:string[]):ProspectEmailTemplate=>({subject,body:["Hi {{first_name}},",...paragraphs,"Bennie\nBennie Studio","If this isn't relevant or you prefer not to hear from me again, just reply and I will stop."].join("\n\n")});

/** All catalog entries. Evidence-dependent entries retain the existing
 * required tokens. No implied audit, completed asset, guaranteed results or
 * fabricated personalisation in the neutral variants.
 */
export const PREVIOUS_EVIDENCE_REPLY_TEMPLATES:Record<ProspectEmailTemplateKey,ProspectEmailTemplate>={
 fallback_intro:mail("A practical website idea for {{business_name}}","I’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.","If improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}."),
 intro:mail("Quick question about {{business_name}}","I’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?","If it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out."),
 verified_no_site_intro:mail("A link for {{business_name}}'s customers","{{verified_observation}}","A dedicated page could give referrals one place to see your services and contact details.","Would a free concept be useful?"),
 verified_existing_site_intro:mail("One possible change to {{business_name}}'s site","{{verified_observation}}","Would it be helpful if I showed a possible alternative in a free clickable concept?"),
 social_first_intro:mail("A home for enquiries beyond social media","{{verified_observation}}","A website could complement your existing social channels rather than replace them.","Would you like to see a free example for your business?"),
 recent_launch_intro:mail("A simple starting point for {{business_name}}","{{verified_observation}}","A clear online home could help customers learn about the business as it grows.","May I prepare a free homepage concept?"),
 booking_friction_intro:mail("A clearer enquiry path","{{verified_observation}}","I would explore a shorter route from discovering a service to getting in touch.","Would you like to see that as a free concept?"),
 preview_existing_intro:mail("Quick question about {{business_name}}","I’m Bennie from Bennie Studio. Are you considering any changes to your website at the moment?","If it’s relevant, reply and I’ll send a preview idea tailored to your business."),
 preview_no_site_intro:mail("Quick question about {{business_name}}","I’m Bennie from Bennie Studio. Are you currently considering a website for your business?","If it’s relevant, reply and I’ll send a preview idea tailored to your industry."),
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

/** Conversion-first copy. Keep the evidence-policy identifier stable so existing
 * approval and pinned-message checks continue to work. No new sending permission.
 * The same values are stored in the production CRM template overrides.
 */
export const CONVERSION_COPY_REVISION="conversion-2026-12-16";
export const EVIDENCE_REPLY_TEMPLATES:Record<ProspectEmailTemplateKey,ProspectEmailTemplate>={
 ...PREVIOUS_EVIDENCE_REPLY_TEMPLATES,
 fallback_intro:{subject:"A practical website idea for {{business_name}}",body:"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. I help small businesses make their websites clearer and easier for customers to enquire through.\n\nIf improving your website is on your list, reply “ideas” and I’ll send a short, no-obligation outline of a few practical options for {{business_name}}.\n\nBennie\nBennie Studio"},
 intro:{subject:"Quick question about {{business_name}}",body:"Hi {{first_name}},\n\nI’m Bennie from Bennie Studio. Are you currently considering a new website or improvements to your existing one?\n\nIf it’s relevant, reply and I’ll send a preview idea tailored to your business. If it’s not a priority, just let me know and I’ll close this out.\n\nBennie\nBennie Studio"},
 verified_no_site_intro:mail("A website for {{business_name}}","{{specific_observation}}","I'd start with one page that shows your services, real examples of your work and a clear way to enquire.","I run Bennie Studio and handle the build and ongoing updates. Would a homepage concept and indicative price be useful?"),
 verified_existing_site_intro:mail("A small change to {{business_name}}'s site","{{specific_observation}}","I'd start with the affected page rather than a full redesign, making the next customer action clearer.","I run Bennie Studio. Would a suggested layout and an indicative cost for that change be useful?"),
 social_first_intro:mail("Website support for {{business_name}}","{{specific_observation}}","I'd keep your existing social channels and add one page with service details and a direct enquiry option.","Would a sample layout and indicative cost be useful?"),
 recent_launch_intro:mail("Your new website — {{business_name}}","{{specific_observation}}","Are you already working with someone on your website? If you are still exploring options, Bennie Studio can handle the design, hosting and ongoing updates.","I can prepare a homepage concept and an indicative price so you can compare options."),
 booking_friction_intro:mail("A question about your booking page","{{specific_observation}}","I'd put a clear booking or enquiry action beside the relevant service, rather than rebuild the whole site.","Would a suggested layout and indicative cost for that change be useful?"),
 preview_existing_intro:mail("Quick question about {{business_name}}","I’m Bennie from Bennie Studio. Are you considering any changes to your website at the moment?","If it’s relevant, reply and I’ll send a preview idea tailored to your business."),
 preview_no_site_intro:mail("Quick question about {{business_name}}","I’m Bennie from Bennie Studio. Are you currently considering a website for your business?","If it’s relevant, reply and I’ll send a preview idea tailored to your industry."),
 day3_design:mail("Your website concept","Here's the homepage concept I prepared for {{business_name}}: {{asset_url}}","It's a preview, not a live site. Would you like a written scope and cost for the changes you find useful?"),
 day3_audit:mail("Where I'd start with your website","{{specific_observation}}","The review is here: {{asset_url}}","You may not need a complete rebuild. Would you like a scope and estimate for the first useful change?"),
 day3_portfolio_existing:mail("A smaller website update","One additional thought: you may not need a full redesign. A focused update to a key service or enquiry page could be a practical starting point.","An illustrative example of our work: {{portfolio_url}}","Would a scope and indicative cost by email be useful?"),
 day3_portfolio_no_site:mail("A simpler website starting point","A first phase could be one page covering services, proof of your work and an enquiry option, with more pages added only as needed.","An illustrative example: {{portfolio_url}}","Would a scope and indicative cost by email be useful?"),
 day3_neutral:mail("A smaller website project","One option is to start with a single useful page rather than a full rebuild, then add pages only when needed.","An illustrative example of our work: {{portfolio_url}}","Would a scope and indicative cost by email be useful?"),
 day8_existing:mail("Closing the loop","I'll leave this with you for now. If website improvements or ongoing website support become a priority, feel free to get in touch. I can outline the options and costs by email."),
 day8_no_site:mail("Closing the loop","I'll leave this with you for now. If a website becomes a priority, feel free to get in touch. I can outline the setup and ongoing costs by email."),
 day8_neutral:mail("Closing the loop","I'll leave this with you for now. If website improvements or ongoing website management become a priority, feel free to get in touch. I can outline the options and costs by email."),
 preview_existing_design:mail("Your website concept","Here's the concept I prepared for {{business_name}}: {{asset_url}}","It's a preview, not a live site. Would you like a written scope and cost for the changes you find useful?"),
 preview_no_site_design:mail("Your website concept","Here's the concept I prepared for {{business_name}}: {{asset_url}}","It's a preview, not a live site. Would you like a written scope and cost for the setup and ongoing management?"),
 preview_existing_close:mail("Closing the loop","I'll leave this with you for now. Your concept is available here: {{asset_url}}","If website improvements or ongoing support become a priority, feel free to get in touch. I can outline the options and costs by email."),
 preview_no_site_close:mail("Closing the loop","I'll leave this with you for now. Your concept is available here: {{asset_url}}","If a website becomes a priority, feel free to get in touch. I can outline the setup and ongoing costs by email."),
};
