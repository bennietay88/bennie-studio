import type { WorkSample } from "../../lib/unifiedPortfolioStudies";

// Shared between static HTML and the interactive concept; no crawler-only copy.
export const TERMS_DESCRIPTION = "Read Bennie Studio's website design, development and hosting terms, including customer responsibilities, payment commitments, revisions, ownership and support.";
export const LOCATIONS_DESCRIPTION = "Explore website design and local SEO for service businesses in Malaysia, major UK cities and Singapore, with regional guides and consultation options.";
const context: Record<string, string> = {
  "northstar-learning-academy": "Parents comparing learning centres need to understand which programmes suit their children before arranging a trial. The service navigation groups primary programmes, enrichment and trial classes rather than presenting them as one long catalogue.",
  "the-willow-house": "Guests often compare accommodation on a phone while deciding where to stay. The concept prioritises the atmosphere of the property, then gives the visitor a route into accommodation information and an enquiry rather than claiming live room availability.",
  "ledgerline-advisory": "Business owners may arrive with a tax question, an accounting task or a broader advisory need. The service navigation helps them distinguish those starting points before deciding whether to request a conversation.",
  "vaultcloud-saas": "Software buyers need to understand the product's purpose before evaluating its features. The design illustrates how a clear product introduction, grouped capabilities and a next-step action can guide exploration without promising specific performance or integrations.",
  "form-and-field-architecture": "Architecture clients want to understand both visual style and the scope of a studio's work. This concept uses a restrained visual hierarchy, then routes visitors toward residential architecture, spatial planning or concept design.",
  "terra-landscape-works": "A garden project often begins with an idea rather than a detailed brief. The visual direction and service navigation help visitors explore landscaping possibilities before discussing the site, their priorities and the scope of work.",
  "citrine-neighbourhood-cafe": "A café website needs to help visitors decide what to eat and whether to visit. The design uses food and atmosphere as a starting point, with clear routes to coffee, kitchen and visiting information.",
  "aurelia-skin-studio": "Wellness visitors benefit from clear treatment categories before considering a consultation. This concept uses a calm visual direction and distinct service options to help people explore skincare without implying guaranteed treatment outcomes.",
  "bloom-and-root-florist": "People choosing flowers may be shopping for an occasion, a gift or a personal arrangement. The design illustrates how an approachable visual introduction and organised service choices can support a conversation about the order.",
  "little-makers-lab": "Families looking for creative activities need to understand what children might do and how to take the next step. This concept balances playful imagery with structured navigation so parents can explore the activity offering without losing their place.",
  "harbor-law-partners": "A prospective legal client needs to identify a relevant practice area without mistaking introductory copy for legal advice. The design groups service options and provides a discreet route toward an initial conversation.",
  "copperline-automotive": "Drivers may arrive with a maintenance question or a more urgent vehicle concern. The concept presents a clear route into service information, allowing visitors to explore the type of assistance they need before contacting a workshop.",
  "forge-industrial-solutions": "Industrial buyers often need to establish whether a supplier's capabilities match a technical requirement. The design demonstrates how service categories and a direct enquiry path can support that early assessment without inventing technical specifications or certifications.",
  "kinfolk-property-group": "Property seekers want an organised starting point for evaluating homes and locations. The concept separates property discovery, neighbourhood context and buyer guidance, so visitors can explore before taking a further step.",
  "peak-performance-studio": "People considering fitness training may have different goals, experience and preferences. The layout gives visitors a way to explore the studio's service categories before deciding whether to start a conversation about training.",
  "solace-physiotherapy": "Someone exploring physiotherapy may be uncertain about which service fits their situation. This concept makes assessment, sports recovery and mobility care easier to discover, while leaving individual treatment decisions to qualified professionals.",
  "arcana-creative-agency": "Potential creative clients need to understand what an agency offers as well as its visual point of view. The concept pairs expressive typography with a structured route into brand strategy, identity and campaign work."
};
export function getConceptDemoNotes(sample: WorkSample) {
  if (!sample.profile || !context[sample.id]) return null;
  return {
    heading: "About this " + sample.title + " website concept",
    context: context[sample.id],
    overview: sample.description,
    services: sample.services || [],
    instructions: "Use the Services navigation to explore the example categories, then choose an enquiry action to preview the contact journey. The demo does not collect personal details, submit bookings or represent a commissioned client website.",
    studyLabel: "Explore the design study and its rationale",
    studyPath: "/portfolio/studies/" + encodeURIComponent(sample.id)
  };
}
