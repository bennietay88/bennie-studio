// Public marketing title budget is an editorial target, not a Google limit.
export const STUDIO_TITLE_MAX = 60;
export const HOME_SEO_TITLE = "Website Design That Makes Enquiries Easier | Bennie Studio";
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

export const DENTAL_SAMPLE_SEO = {
  path: "/portfolio/sample/dental",
  title: "SmileHaus Dental Clinic | Website Sample",
  description: "Dental clinic website demo for Kuala Lumpur with treatment pages, WhatsApp booking, patient FAQs, dentist trust sections, and local SEO-ready content.",
} as const;
