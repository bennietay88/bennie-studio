import type { ProspectEmailTemplate, ProspectEmailTemplateKey } from "./prospectOutreachTemplates.js";

/** Epiphany Bridge-inspired, plain-text B2B copy. No sending or cadence changes. */
const msg=(subject:string,...body:string[]):ProspectEmailTemplate=>({
  subject,body:["Hi {{first_name}},",...body,"Bennie\nBennie Studio"].join("\n\n"),
});
const offer="Bennie Studio handles design, hosting, maintenance and agreed updates. If a website is on your list, I can share a simple scope and price. I'll leave it with you.";
export const CONCISE_PROSPECT_EMAIL_TEMPLATES:Record<ProspectEmailTemplateKey,ProspectEmailTemplate>={
  intro:msg("A quick idea for {{business_name}}","{{specific_observation}}","{{industry_angle}}","Would you like a free interactive website concept showing a simpler customer journey?"),
  verified_no_site_intro:msg("One page for your customers","{{specific_observation}}","Imagine customers finding your services, work and contact details in one place. Would you like to see a free interactive website concept?"),
  verified_existing_site_intro:msg("One idea for your website","{{specific_observation}}","Could a visitor understand your services and request a quote in a few seconds? I can show a possible improvement in a free interactive concept. Interested?"),
  social_first_intro:msg("Beyond social media","{{specific_observation}}","Social media helps people discover you. A website could put your services and enquiries in one place. Would you like a free interactive concept?"),
  recent_launch_intro:msg("An online home for {{business_name}}","{{specific_observation}}","Give customers one place to understand your services and get in touch. Would you like to see a free interactive website concept?"),
  booking_friction_intro:msg("A simpler way to book","{{specific_observation}}","Imagine customers exploring services and requesting an appointment without searching through pages or messages. Would you like to see a free interactive concept?"),
  day3_design:msg("What your website could look like","A website should help customers understand your services and enquire. Here's your interactive concept (a discussion preview, not a live site):","{{asset_url}}","What do you think from a customer's perspective?"),
  day3_audit:msg("One practical website improvement","{{specific_observation}}","Here's the review and recommended next steps: {{asset_url}}","Would you like a free concept showing a possible improvement?"),
  day3_portfolio_existing:msg("From browsing to enquiring","{{industry_angle}}","Here's an illustrative example, not your website: {{portfolio_url}}","Would you like a concept tailored to your business?"),
  day3_portfolio_no_site:msg("What a website could do","{{industry_angle}}","Here's an illustrative example: {{portfolio_url}}","Would you like a free concept for your business?"),
  day3_neutral:msg("What a website could do","{{industry_angle}}","Here's an illustrative example: {{portfolio_url}}","Would you like a concept tailored to your business?"),
  day8_existing:msg("A website without the extra workload",offer),
  day8_no_site:msg("A website without the extra workload",offer),
  day8_neutral:msg("A website without the extra workload",offer),
  day15_existing:msg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If improving your website becomes a priority, you're welcome to get in touch."),
  day15_no_site:msg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If a website becomes useful, you're welcome to get in touch."),
  day15_neutral:msg("Closing my website enquiry","I'll leave this here rather than send further follow-ups. If you'd like a website concept, you're welcome to get in touch."),
};
