import type { ProspectEmailTemplate, ProspectEmailTemplateKey } from "./prospectOutreachTemplates.js";

/** Copy-only preset. It deliberately does not change policy, consent or cadence. */
const msg=(subject:string,...body:string[]):ProspectEmailTemplate=>({
  subject,body:["Hi {{first_name}},",...body,"Bennie\nBennie Studio"].join("\n\n"),
});
export const CONCISE_PROSPECT_EMAIL_TEMPLATES:Record<ProspectEmailTemplateKey,ProspectEmailTemplate>={
  intro:msg("A website idea for {{business_name}}","{{specific_observation}}","I build and manage websites. Would you like to see a free interactive concept for your business?"),
  verified_no_site_intro:msg("A website for {{business_name}}","{{specific_observation}}","Would you like a free website concept showing your services and contact options?"),
  verified_existing_site_intro:msg("An idea for your website","{{specific_observation}}","Would you like a free design concept showing how this could be improved?"),
  social_first_intro:msg("A website alongside your social channels","{{specific_observation}}","Would you like a free website concept to complement your existing channels?"),
  recent_launch_intro:msg("A website for your new business","{{specific_observation}}","Would you like a free website concept for your services?"),
  booking_friction_intro:msg("A simpler booking journey","{{specific_observation}}","Would you like a free design concept with a clearer enquiry or booking flow?"),
  day3_design:msg("Your website concept is ready","Here's your interactive design preview, not a live website: {{asset_url}}","Does this direction suit your business?"),
  day3_audit:msg("Your website review","{{specific_observation}}","View the review: {{asset_url}}","Would you like a design concept showing an alternative?"),
  day3_portfolio_existing:msg("A website design example","Here's an illustrative website example: {{portfolio_url}}","Would you like a concept tailored to your business?"),
  day3_portfolio_no_site:msg("A website design example","Here's an illustrative website example: {{portfolio_url}}","Would you like a free concept for your business?"),
  day3_neutral:msg("A website design example","Here's an illustrative website example: {{portfolio_url}}","Would you like a free concept for your business?"),
  day8_existing:msg("Website plans for {{business_name}}","I can prepare a free design concept and explain the setup and ongoing costs. Would that help?"),
  day8_no_site:msg("A website for your business","I can prepare a free website concept and share the setup and ongoing costs. Would that help?"),
  day8_neutral:msg("A quick website check-in","Would a free website concept help you decide on your next steps?"),
  day15_existing:msg("Closing my website enquiry","I'll leave it here. If website improvements become a priority, you're welcome to get in touch."),
  day15_no_site:msg("Closing my website enquiry","I'll leave it here. If you need a website in future, you're welcome to get in touch."),
  day15_neutral:msg("Closing my website enquiry","I'll leave it here. If you'd like a website concept in future, you're welcome to get in touch."),
};
