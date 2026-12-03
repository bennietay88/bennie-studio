// Public marketing title budget is an editorial target, not a Google limit.
export const STUDIO_TITLE_MAX = 60;
export const HOME_SEO_TITLE = "Managed Business Websites | Bennie Studio";
export const PERSONAL_PROFILE_SEO_TITLE = "Personal Profile Website Design | Bennie Studio";
const PORTFOLIO_TITLE_PREFIXES: Record<string, string> = {
  "dental-clinic": "Dental Clinic Website Design",
  "renovation-contractor": "Renovation Contractor Website Design",
  "professional-advisory": "Advisory Firm Website Design",
  "tuition-centre": "Tuition Centre Website Design",
  "beauty-wellness": "Beauty & Wellness Website Design",
  "accounting-firm": "Accounting Firm Website Design",
  "physiotherapy-clinic": "Physiotherapy Clinic Website Design",
  "real-estate-agency": "Real Estate Agency Website Design",
  "cleaning-service": "Cleaning Service Website Design",
  "hvac-specialist": "HVAC Website Design",
  "landscape-design": "Landscape Design Website Example",
  "business-consulting": "Business Consulting Website Design",
  "interior-design": "Interior Design Website Example",
  "auto-detailing": "Auto Detailing Website Design",
  "fitness-coaching": "Fitness Coaching Website Design",
  "photography-studio": "Photography Studio Website Design",
  "pet-wellness": "Pet Wellness Website Design",
  "event-planning": "Event Planning Website Design"
};
const brand = " | Bennie Studio";
export function preferShortStudioTitle(candidate: string | undefined, fallback: string): string {
  const clean = candidate?.replace(/\s+/g, " ").trim() || "";
  return clean && Array.from(clean).length <= STUDIO_TITLE_MAX ? clean : fallback;
}
export function portfolioSeoTitle(slug: string, title: string): string {
  const curated = PORTFOLIO_TITLE_PREFIXES[slug];
  const prefix = curated || title.trim().replace(/\s+/g, " ") + " Website Design";
  if (Array.from(prefix + brand).length <= STUDIO_TITLE_MAX) return prefix + brand;
  // Dynamic CMS entries may have lengthy names; retain complete words and a
  // branded title, without changing the visible portfolio heading.
  const words = title.trim().split(/\s+/).filter(Boolean);
  const kept: string[] = [];
  for (const word of words) {
    if (Array.from([...kept, word].join(" ") + " Website" + brand).length > STUDIO_TITLE_MAX) break;
    kept.push(word);
  }
  return (kept.length ? kept.join(" ") + " Website" : "Website Design Portfolio") + brand;
}
export const PERSONAL_PROFILE_SEO_DESCRIPTION = "Get a professional personal website for consultants, creatives and independent professionals, with managed design, hosting and ongoing care.";

// Keep static and rendered public metadata consistent for audited routes.
export const PUBLIC_SEO_DESCRIPTIONS: Record<string,string> = {
  "case-studies": "Explore Bennie Studio website design concepts for service businesses, with illustrated case studies, design decisions and optional interactive demos.",
  "generate-preview": "Request a free website design preview from Bennie Studio using your existing website URL or business brief. Explore a tailored direction before committing.",
  "book-demo": "Book a focused website review with Bennie Studio to discuss your business offer, customer enquiry journey and the right managed website direction.",
  "contact": "Contact Bennie Studio to discuss website design, hosting and ongoing care. Start with a free website preview or book a focused review for your business.",
  "privacy": "Read the Bennie Studio Privacy Policy to understand how personal information is collected, used and protected when you visit or use our website services.",
  "terms": "Read Bennie Studio's Terms of Service covering managed website plans, customer responsibilities, payments, service scope and the terms of ongoing support.",
  "cookie": "Read the Bennie Studio Cookie Policy to learn how cookies and similar technologies support website functionality, analytics and your privacy preferences.",
  "renovation-contractor": "Explore a renovation contractor website design concept by Bennie Studio, with project galleries, service areas, a clear process and quote enquiries.",
  "dental-clinic": "Explore a dental clinic website design concept by Bennie Studio, with treatment information, practitioner profiles, patient FAQs and appointment enquiries.",
  "professional-advisory": "Explore an advisory firm website design concept by Bennie Studio, showing professional expertise, service offerings, client fit and consultation enquiries."
};
export function portfolioSeoDescription(slug: string, fallback: string): string {
  return PUBLIC_SEO_DESCRIPTIONS[slug] || fallback;
}
export function preferPublicSeoDescription(candidate: string | undefined, fallback: string): string {
  const clean = candidate?.trim() || "";
  return Array.from(clean).length >= 120 && Array.from(clean).length <= 155 ? clean : fallback;
}
