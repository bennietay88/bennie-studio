/** Shared editorial descriptions for the December public crawl. */
export const PUBLIC_AUDIT_DESCRIPTIONS: Record<string, string> = {
  "/terms": "Read Bennie Studio’s website service terms covering delivery scope, billing, subscription commitments, cancellation, ownership and website handover.",
  "/privacy": "Learn how Bennie Studio collects, uses and protects personal data when you request website previews, submit enquiries, manage accounts or use our services.",
  "/cookie-policy": "Understand how Bennie Studio uses essential, analytics and marketing cookies, manages consent and lets website visitors control their cookie preferences.",
  "/resources": "Explore practical website growth guides on planning, conversion-focused copy, mobile usability, trust signals and measuring customer enquiries.",
  "/design-lab": "Compare illustrative website design concepts across ten industries, explore three design directions per business brief and preview responsive layouts.",
  "/resources/plan-a-website-that-gets-results": "Plan a business website around customer decisions, clear messaging, relevant proof and measurable enquiry goals before investing in design and development.",
  "/resources/website-elements-that-build-trust": "Discover practical ways to build trust on a business website through clear offers, credible evidence, visible processes and reassuring contact options.",
  "/resources/website-copy-that-converts": "Learn to write website copy using customer language, clear section goals and calls to action that match a visitor’s stage of the buying journey.",
  "/resources/measure-website-success": "Measure website success using qualified enquiries, bookings, customer journeys and conversion quality rather than relying on visitor counts alone.",
  "/resources/mobile-first-website-design": "Understand mobile-first website design, including how to prioritise content, improve touch interactions and make enquiries easier on smaller screens.",
  "/resources/what-a-redesign-should-improve": "Explore what a business website redesign should improve, from offer clarity and customer trust to usable navigation, contact paths and measurable outcomes.",
  "/resources/website-launch-checklist": "Use a practical website launch checklist to review content, mobile usability, enquiry forms, tracking and search foundations before publishing your site.",
  "/resources/turn-more-visitors-into-customers": "Learn how to turn more website visitors into customer enquiries by improving offer clarity, trust, calls to action and the path from interest to contact.",
  "/resources/when-to-redesign-your-website": "Learn when a business website redesign makes sense by assessing customer needs, outdated content, mobile usability and barriers to useful enquiries.",
  "/case-studies/showcase/landscape-design": "Explore an illustrative landscape design website concept that presents outdoor projects, clarifies services and helps prospective clients request a consultation.",
  "/case-studies/showcase/real-estate-agency": "Explore an illustrative real estate agency website concept designed to present property services, establish credibility and guide visitors towards enquiries.",
  "/case-studies/showcase/beauty-wellness": "Explore an illustrative beauty and wellness website concept with atmospheric imagery, clear treatment menus and an easy path to treatment booking.",
  "/case-studies/showcase/pet-wellness": "Explore an illustrative pet wellness website concept that helps pet owners understand care options, build confidence and find a clear enquiry path.",
  "/case-studies/showcase/event-planning": "Explore an illustrative event planning website concept that showcases event services, communicates the planning approach and encourages project enquiries.",
  "/case-studies/showcase/physiotherapy-clinic": "Explore an illustrative physiotherapy clinic website concept designed to explain treatment services, build patient confidence and encourage appointment enquiries.",
  "/case-studies/showcase/renovation-contractor": "Explore an illustrative renovation contractor website concept with project imagery, clear service scope and an organised path to requesting a quote.",
  "/case-studies/showcase/hvac-specialist": "Explore an illustrative HVAC specialist website concept designed to clarify heating and cooling services and make service enquiries easier for customers.",
  "/case-studies/showcase/photography-studio": "Explore an illustrative photography studio website concept that presents visual work, explains photography services and guides prospective clients to enquire.",
  "/case-studies/showcase/cleaning-service": "Explore an illustrative cleaning service website concept designed to present service options, explain the process and make quote requests easier.",
  "/case-studies/showcase/fitness-coaching": "Explore an illustrative fitness coaching website concept that presents coaching services, builds confidence and creates a clear path to programme enquiries.",
  "/case-studies/showcase/dental-clinic": "Explore an illustrative dental clinic website concept focused on treatment clarity, practitioner information and a straightforward appointment enquiry path.",
  "/case-studies/showcase/auto-detailing": "Explore an illustrative auto detailing website concept that presents vehicle care services, communicates quality and guides customers toward booking enquiries.",
  "/case-studies/showcase/business-consulting": "Explore an illustrative business consulting website concept designed to communicate expertise, clarify service offerings and encourage consultation enquiries.",
  "/case-studies/showcase/professional-advisory": "Explore an illustrative professional advisory website concept that positions expertise, presents service offerings and supports confident consultation enquiries.",
  "/case-studies/showcase/interior-design": "Explore an illustrative interior design website concept that showcases design work, explains the project approach and encourages potential client enquiries.",
  "/case-studies/showcase/accounting-firm": "Explore an illustrative accounting firm website concept designed to explain professional services, establish credibility and encourage consultation enquiries."
};
export function publicAuditDescription(path: string, fallback: string): string {
  return PUBLIC_AUDIT_DESCRIPTIONS[path] || fallback;
}
