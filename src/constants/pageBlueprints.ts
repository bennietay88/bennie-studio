import { SECTION_TEMPLATES } from "./sectionTemplates.js";
import { NICHE_TEMPLATES } from "./nicheTemplates.js";
import { PLANS } from "./plans.js";
import { generateId } from "../lib/utils.js";
import type { AssetReadiness, BrandPersonality, BusinessMaturity, Website, WebsiteGenerationMode, WebsitePage, WebsiteSection } from "../types.js";
import { getVariantForMode, resolveDesignProfileForMode } from "./designProfiles.js";
import { createSpecialistNicheExperience, type SpecialistNicheKind } from "../components/specialist/model.js";

export type BlueprintPlanId = "starter" | "business" | "growth";
export type WebsitePlanId = string;

export type SectionBlockType =
  | "hero"
  | "problem"
  | "solution"
  | "trust"
  | "services"
  | "service_detail"
  | "about"
  | "process"
  | "benefits"
  | "testimonials"
  | "portfolio"
  | "faq"
  | "pricing"
  | "contact_form"
  | "whatsapp_cta"
  | "booking_cta"
  | "location"
  | "team"
  | "highlights"
  | "values"
  | "brand_story"
  | "insights"
  | "final_cta";

export interface BlueprintPage {
  name: string;
  slug: string;
  purpose: string;
  sections: SectionBlockType[];
  ctaType: string;
  seoTitle: string;
  metaDescription: string;
  navLabel: string;
}

type BlueprintPageSeed = Omit<BlueprintPage, "seoTitle" | "metaDescription">;

export interface PageBlueprint {
  niche: string;
  plan: WebsitePlanId;
  positioning: string;
  upgradeMessage?: string;
  pages: BlueprintPage[];
}

export interface BlueprintBusinessInput {
  businessName: string;
  nicheId?: string;
  nicheName?: string;
  plan: WebsitePlanId;
  maxPages?: number;
  mainService?: string;
  targetCustomer?: string;
  location?: string;
  country?: string;
  state?: string;
  nearbyAreas?: string[];
  localProof?: string;
  proofLogos?: Array<string | { name?: string; label?: string; url?: string; imageUrl?: string; detail?: string; description?: string; relationship?: string }>;
  ctaPreference?: string;
  tone?: string;
  services?: string[];
  serviceDetails?: Array<{ title: string; description: string }>;
  serviceImageUrls?: string[];
  description?: string;
  aboutText?: string;
  serviceSectionTitle?: string;
  serviceSectionDescription?: string;
  highlightTitle?: string;
  highlightDescription?: string;
  highlightItems?: Array<{ title: string; description: string }>;
  benefitTitle?: string;
  benefitItems?: Array<{ title: string; description: string }>;
  processTitle?: string;
  processDescription?: string;
  processItems?: Array<{ title: string; description: string }>;
  sourceDriven?: boolean;
  contactEmail?: string;
  contactPhone?: string;
  whatsappNumber?: string;
  faqs?: string[];
  faqItems?: Array<{ question: string; answer: string }>;
  testimonials?: string[];
  generationMode?: WebsiteGenerationMode;
  brandPersonality?: BrandPersonality;
  businessMaturity?: BusinessMaturity;
  assetReadiness?: AssetReadiness;
  heroImageUrl?: string;
  heroImageAlt?: string;
  heroFallbackImageUrl?: string;
  heroImageIllustrative?: boolean;
  illustrativeAssets?: boolean;
  storyImageUrl?: string;
  storyImageIllustrative?: boolean;
  storyImageAlt?: string;
  storyFallbackImageUrl?: string;
  heroHeadline?: string;
  heroSubheadline?: string;
  heroTrustItems?: string[];
  preferredHeroVariant?: string;
  compactSubpageHeroes?: boolean;
  teamMembers?: Array<{ name: string; role?: string; bio?: string; imageUrl?: string }>;
  historyItems?: string[];
  pressItems?: string[];
  businessDNA?: {
    humanLed?: boolean;
    heritageRich?: boolean;
    proofRich?: boolean;
    imageRich?: boolean;
    identityScore?: number;
    typographyStyle?: "heritage" | "humanist" | "modern";
  };
  compositionSeed?: number;
}

export const PLAN_POSITIONING: Record<BlueprintPlanId, string> = {
  starter: "Start with a focused managed website built around your primary enquiry path.",
  business: "Build a complete Managed Website with the essential pages customers expect.",
  growth: "Add Website Growth support for stronger SEO structure, landing pages, and ongoing improvements.",
};

export const UPGRADE_MESSAGES: Record<BlueprintPlanId, string> = {
  starter: "Upgrade to Managed Website for dedicated service and contact pages, stronger trust sections, and ongoing support.",
  business: "Upgrade to Website Growth for landing-page support, local SEO expansion, and priority improvements.",
  growth: "You are already on the ongoing Website Growth structure for this website.",
};

const startCase = (value: string) =>
  value
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

export const getPlanPageLimit = (plan?: string, configuredMaxPages?: number) => {
  if (Number.isFinite(configuredMaxPages) && configuredMaxPages && configuredMaxPages > 0) {
    return Math.floor(configuredMaxPages);
  }

  return PLANS.find((planConfig) => planConfig.id === plan)?.maxPages || 1;
};

export const resolveBlueprintPlan = (plan?: string, configuredMaxPages?: number): BlueprintPlanId => {
  const pageLimit = getPlanPageLimit(plan, configuredMaxPages);

  if (pageLimit <= 1) return "starter";
  if (pageLimit <= 5) return "business";
  return "growth";
};

export const inferBlueprintNiche = (value?: string) => {
  const raw = (value || "").toLowerCase();
  if (/restaurant|cafe|bistro|dining|food|menu|hotel|hospitality|catering/.test(raw)) return "restaurant";
  if (/clinic|dental|dentist|doctor|medical|health|wellness|spa|physio|therapy/.test(raw)) return "clinic";
  if (/contractor|renovation|repair|cleaning|pest|builder|construction|home service|local service|handyman|plumb|electric|roof|hvac|air[ -]?con|air condition|locksmith|landscap|garden|moving|removal|appliance|garage|painting|flooring|waterproof|carpentr/.test(raw)) return "contractor";
  if (/web agency|website agency|marketing agency|digital agency|web design|website design|web development|lead generation|seo agency|managed website/.test(raw)) return "agency";
  if (/tuition|childcare|preschool|school|education|learning cent(re|er)/.test(raw)) return "education";
  if (/saas|software|it support|it services|technology company/.test(raw)) return "technology";
  if (/coach|consult|consultant|advisor|professional|speaker|trainer|corporate/.test(raw)) return "consultant";
  if (/real estate|property|realtor|agent|listing/.test(raw)) return "real_estate";
  if (/law|legal|attorney|solicitor/.test(raw)) return "law";
  if (/boutique|retail|shop|fashion|jewelry|commerce/.test(raw)) return "boutique";
  if (/portfolio|designer|creative|photograph|architect/.test(raw)) return "portfolio";
  return "consultant";
};

const page = (
  name: string,
  slug: string,
  purpose: string,
  sections: SectionBlockType[],
  ctaType: string,
  navLabel = name,
): BlueprintPageSeed => ({
  name,
  slug,
  purpose,
  sections,
  ctaType,
  navLabel,
});


export const WEBSITE_GENERATION_RULES = {
  minPreviewPages: 5,
  maxPreviewPages: 8,
  heroMaxWords: 7,
  heroMaxChars: 58,
  sectionTitleMaxWords: 9,
  sectionTitleMaxChars: 72,
  serviceTitleMaxWords: 8,
  serviceTitleMaxChars: 64,
  bodyMaxWords: 34,
  bodyMaxChars: 220,
} as const;

const cleanGeneratedText = (value: string) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();

const clampGeneratedText = (
  value: string,
  maxWords: number,
  maxChars: number,
) => {
  const cleaned = cleanGeneratedText(value);
  if (!cleaned) return "";
  const words = cleaned.split(" ").filter(Boolean);
  let result = words.slice(0, maxWords).join(" ");
  while (result.length > maxChars && result.includes(" ")) {
    result = result.slice(0, result.lastIndexOf(" "));
  }
  if (!result) result = cleaned.slice(0, maxChars).trim();
  return result.replace(/[,:;\-–—]+$/g, "").trim();
};

const generatedHeadline = (value: string) =>
  clampGeneratedText(
    value,
    WEBSITE_GENERATION_RULES.sectionTitleMaxWords,
    WEBSITE_GENERATION_RULES.sectionTitleMaxChars,
  );

const generatedBody = (value: string) =>
  clampGeneratedText(
    value,
    WEBSITE_GENERATION_RULES.bodyMaxWords,
    WEBSITE_GENERATION_RULES.bodyMaxChars,
  );

const generatedServiceTitle = (value: string) =>
  clampGeneratedText(
    value,
    WEBSITE_GENERATION_RULES.serviceTitleMaxWords,
    WEBSITE_GENERATION_RULES.serviceTitleMaxChars,
  );

const buildGeneratedHeroHeadline = (service: string, target: string, businessName: string) => {
  const serviceLead = cleanGeneratedText(service).replace(/[,.!?;:]+$/g, "");
  const targetLead = cleanGeneratedText(target).replace(/[,.!?;:]+$/g, "");
  const specificAudience = targetLead && !/^(?:(?:your|our|local|potential|prospective|new)\s+)?(?:customers?|clients?|people|businesses?|audience|visitors?)$/i.test(targetLead);
  const title = serviceLead.charAt(0).toUpperCase() + serviceLead.slice(1);
  const combined = specificAudience ? `${title} for ${targetLead}` : title;
  const combinedWords = combined.split(/\s+/).filter(Boolean).length;

  if (
    combinedWords <= WEBSITE_GENERATION_RULES.heroMaxWords
    && combined.length <= WEBSITE_GENERATION_RULES.heroMaxChars
  ) {
    return combined;
  }

  const serviceOnly = clampGeneratedText(
    title,
    WEBSITE_GENERATION_RULES.heroMaxWords,
    WEBSITE_GENERATION_RULES.heroMaxChars,
  );
  if (serviceOnly) return serviceOnly;

  return clampGeneratedText(
    businessName || "Professional service",
    WEBSITE_GENERATION_RULES.heroMaxWords,
    WEBSITE_GENERATION_RULES.heroMaxChars,
  );
};

const SUPPLEMENTAL_BLUEPRINT_PAGES: Record<string, BlueprintPageSeed[]> = {
  restaurant: [
    page("About", "about", "Tell the venue, team and hospitality story.", ["hero", "about", "trust", "final_cta"], "Reserve Table"),
    page("FAQ", "faq", "Answer practical questions before a reservation.", ["hero", "faq", "location", "final_cta"], "Reserve Table"),
    page("Private Events", "private-events", "Explain group dining and event enquiry options.", ["hero", "services", "portfolio", "contact_form", "final_cta"], "Enquire"),
    page("Visit", "visit", "Make location, hours and arrival details easy to find.", ["hero", "location", "faq", "final_cta"], "Reserve Table"),
  ],
  clinic: [
    page("Process", "process", "Explain what patients can expect before booking.", ["hero", "process", "benefits", "faq", "final_cta"], "Book Appointment"),
    page("FAQ", "faq", "Answer common patient questions and reduce booking friction.", ["hero", "faq", "trust", "final_cta"], "Book Appointment"),
    page("Insights", "insights", "Create room for useful patient education and updates.", ["hero", "insights", "final_cta"], "Book Appointment"),
  ],
  contractor: [
    page("Process", "process", "Show how enquiries, scoping and delivery work.", ["hero", "process", "benefits", "final_cta"], "Get Quote"),
    page("FAQ", "faq", "Answer common project and service questions.", ["hero", "faq", "final_cta"], "Get Quote"),
    page("Insights", "insights", "Create room for useful project guides and updates.", ["hero", "insights", "final_cta"], "Get Quote"),
  ],
  consultant: [
    page("Process", "process", "Explain how the engagement works from first call to delivery.", ["hero", "process", "benefits", "final_cta"], "Book Call"),
    page("FAQ", "faq", "Answer common fit, scope and engagement questions.", ["hero", "faq", "final_cta"], "Book Call"),
    page("Insights", "insights", "Show useful thinking, guides and point of view.", ["hero", "insights", "final_cta"], "Book Call"),
  ],
  agency: [
    page("Process", "process", "Explain how strategy, build, launch and ongoing improvement work.", ["hero", "process", "benefits", "faq", "final_cta"], "Book a Consultation"),
    page("Insights", "insights", "Create room for practical website and lead-generation guidance.", ["hero", "insights", "final_cta"], "Book a Consultation"),
    page("FAQ", "faq", "Answer common scope, support, timeline and website questions.", ["hero", "faq", "final_cta"], "Book a Consultation"),
  ],
  real_estate: [
    page("Process", "process", "Explain the buyer and seller journey.", ["hero", "process", "benefits", "final_cta"], "Contact Agent"),
    page("FAQ", "faq", "Answer common buyer and seller questions.", ["hero", "faq", "final_cta"], "Contact Agent"),
    page("Insights", "insights", "Create room for local market guides and updates.", ["hero", "insights", "final_cta"], "Contact Agent"),
  ],
  law: [
    page("Process", "process", "Explain consultation, next steps and client expectations.", ["hero", "process", "benefits", "final_cta"], "Request Consultation"),
    page("FAQ", "faq", "Answer common consultation and service questions.", ["hero", "faq", "final_cta"], "Request Consultation"),
    page("Insights", "insights", "Create room for practical legal updates and guidance.", ["hero", "insights", "final_cta"], "Request Consultation"),
  ],
  boutique: [
    page("About", "about", "Tell the brand, curation and quality story.", ["hero", "about", "benefits", "final_cta"], "WhatsApp"),
    page("FAQ", "faq", "Answer common product and purchase questions.", ["hero", "faq", "final_cta"], "WhatsApp"),
    page("Journal", "journal", "Create room for launches, styling and brand stories.", ["hero", "insights", "final_cta"], "WhatsApp"),
    page("Buying Guide", "buying-guide", "Help customers choose the right option before enquiry.", ["hero", "benefits", "faq", "final_cta"], "WhatsApp"),
  ],
  portfolio: [
    page("Process", "process", "Explain how projects move from brief to delivery.", ["hero", "process", "benefits", "final_cta"], "Book Call"),
    page("FAQ", "faq", "Answer common project and collaboration questions.", ["hero", "faq", "final_cta"], "Book Call"),
    page("Insights", "insights", "Create room for project notes and useful thinking.", ["hero", "insights", "final_cta"], "Book Call"),
  ],
};

const expandBlueprintPages = (
  niche: string,
  pages: BlueprintPageSeed[],
  pageLimit: number,
) => {
  if (pages.length >= pageLimit) return pages.slice(0, pageLimit);

  const expanded = [...pages];
  const terminalSlugs = new Set(["contact", "book-call", "appointment", "quote", "reservation", "consultation"]);
  const terminalPage = expanded.length && terminalSlugs.has(expanded[expanded.length - 1].slug)
    ? expanded.pop()
    : undefined;
  const usedSlugs = new Set(expanded.map((item) => item.slug));
  if (terminalPage) usedSlugs.add(terminalPage.slug);

  const candidates = SUPPLEMENTAL_BLUEPRINT_PAGES[niche] || SUPPLEMENTAL_BLUEPRINT_PAGES.consultant;
  const targetBeforeTerminal = pageLimit - (terminalPage ? 1 : 0);

  for (const candidate of candidates) {
    if (expanded.length >= targetBeforeTerminal) break;
    if (usedSlugs.has(candidate.slug)) continue;
    expanded.push(candidate);
    usedSlugs.add(candidate.slug);
  }

  if (terminalPage && expanded.length < pageLimit) expanded.push(terminalPage);
  return expanded.slice(0, pageLimit);
};

const BLUEPRINTS: Record<string, Record<BlueprintPlanId, { pages: BlueprintPageSeed[] }>> = {
  education: {
    starter: {pages:[page("Home","","Introduce the programmes and invite an admissions enquiry.",["hero","services","about","faq","contact_form","final_cta"],"Request Consultation")]},
    business: {pages:[page("Home","","Introduce the centre and its approach to learning.",["hero","services","about","faq","final_cta"],"Request Consultation"),page("Programmes","programmes","Present actual learning programmes and suitable students.",["hero","services","faq","final_cta"],"Request Consultation"),page("Admissions","contact","Invite parents to ask about enrolment and visits.",["hero","contact_form","faq","final_cta"],"Request Consultation")]},
    growth: {pages:[page("Home","","Introduce the centre and its approach to learning.",["hero","services","about","faq","final_cta"],"Request Consultation"),page("Programmes","programmes","Present actual learning programmes.",["hero","services","faq","final_cta"],"Request Consultation"),page("About","about","Introduce the centre using approved information.",["hero","about","team","final_cta"],"Request Consultation"),page("Parent questions","faq","Answer practical questions about enrolment.",["hero","faq","final_cta"],"Request Consultation"),page("Admissions","contact","Invite enquiries about enrolment and visits.",["hero","contact_form","faq","final_cta"],"Request Consultation")]},
  },
  technology: {
    starter: {pages:[page("Home","","Explain the product or IT service and invite a demo enquiry.",["hero","services","benefits","faq","contact_form","final_cta"],"Book Call")]},
    business: {pages:[page("Home","","Explain the offer and route interested businesses to a demo.",["hero","services","benefits","faq","final_cta"],"Book Call"),page("Solutions","solutions","Explain actual capabilities and use cases.",["hero","services","benefits","faq","final_cta"],"Book Call"),page("Request a demo","book-call","Collect business requirements for a conversation.",["hero","contact_form","faq","final_cta"],"Book Call")]},
    growth: {pages:[page("Home","","Explain the offer and route interested businesses to a demo.",["hero","services","benefits","faq","final_cta"],"Book Call"),page("Solutions","solutions","Explain actual capabilities and use cases.",["hero","services","benefits","faq","final_cta"],"Book Call"),page("About","about","Introduce the company using supplied business facts.",["hero","about","team","final_cta"],"Book Call"),page("FAQ","faq","Answer scope and integration questions.",["hero","faq","final_cta"],"Book Call"),page("Request a demo","book-call","Collect business requirements for a conversation.",["hero","contact_form","faq","final_cta"],"Book Call")]},
  },
  restaurant: {
    starter: {
      pages: [
        page("Home", "", "Convert visitors into reservations from one complete page.", ["hero", "services", "portfolio", "testimonials", "location", "contact_form", "final_cta"], "Reserve Table"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Introduce the dining experience and drive reservations.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Reserve Table"),
        page("Menu", "menu", "Show signature dishes, offers, and dining options.", ["hero", "services", "portfolio", "pricing", "final_cta"], "View Menu"),
        page("Reservation", "reservation", "Make it easy to reserve a table or enquire about events.", ["hero", "contact_form", "location", "faq", "booking_cta"], "Reserve Table", "Reserve"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Create a premium first impression and route visitors to menu or booking.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Reserve Table"),
        page("Menu", "menu", "Show core menu categories and dining packages.", ["hero", "services", "pricing", "final_cta"], "View Menu"),
        page("About", "about", "Tell the chef, origin, and hospitality story.", ["hero", "about", "process", "trust", "final_cta"], "Reserve Table"),
        page("Gallery", "gallery", "Show ambience, dishes, promotions, and private dining.", ["hero", "portfolio", "testimonials", "final_cta"], "Reserve Table", "Gallery"),
        page("Reservation", "reservation", "Capture bookings, private events, and location intent.", ["hero", "contact_form", "location", "faq", "booking_cta"], "Reserve Table", "Reserve"),
      ],
    },
  },
  clinic: {
    starter: {
      pages: [
        page("Home", "", "Build trust and drive appointments from one focused page.", ["hero", "services", "trust", "testimonials", "faq", "booking_cta", "final_cta"], "Book Appointment"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Introduce the clinic and create immediate appointment intent.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Book Appointment"),
        page("Treatments", "treatments", "Explain treatments and patient outcomes.", ["hero", "services", "service_detail", "faq", "final_cta"], "Book Appointment"),
        page("Appointment", "appointment", "Capture patient enquiries and appointment requests.", ["hero", "contact_form", "location", "booking_cta"], "Book Appointment", "Book"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Position the clinic as trustworthy and easy to book.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Book Appointment"),
        page("Practitioners", "practitioners", "Introduce the team and clinical credibility.", ["hero", "about", "trust", "testimonials", "final_cta"], "Book Appointment", "About"),
        page("Treatments", "treatments", "Present treatments with clear benefits and patient fit.", ["hero", "services", "service_detail", "pricing", "final_cta"], "Book Appointment"),
        page("Patient Info", "patient-info", "Answer common patient questions and reduce booking friction.", ["hero", "faq", "process", "benefits", "final_cta"], "Book Appointment", "FAQ"),
        page("Appointment", "appointment", "Make booking and clinic location clear.", ["hero", "contact_form", "location", "booking_cta"], "Book Appointment", "Book"),
      ],
    },
  },
  contractor: {
    starter: {
      pages: [
        page("Home", "", "Capture quote requests with services, proof, and project highlights.", ["hero", "services", "portfolio", "benefits", "testimonials", "contact_form", "final_cta"], "Get Quote"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Build local trust and direct visitors to services or quote request.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Get Quote"),
        page("Services", "services", "Explain core services and work process.", ["hero", "services", "process", "faq", "final_cta"], "Get Quote"),
        page("Quote Request", "quote", "Collect project details and contact information.", ["hero", "contact_form", "location", "final_cta"], "Get Quote", "Quote"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Show credibility and route visitors to quote request.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "Get Quote"),
        page("About", "about", "Explain the team, standards, and guarantee.", ["hero", "about", "benefits", "trust", "final_cta"], "Get Quote"),
        page("Services", "services", "Break down services and ideal project types.", ["hero", "services", "service_detail", "process", "final_cta"], "Get Quote"),
        page("Projects", "projects", "Show proof through completed jobs and before/after work.", ["hero", "portfolio", "testimonials", "final_cta"], "Get Quote"),
        page("Quote Request", "quote", "Capture qualified quote enquiries.", ["hero", "contact_form", "location", "faq", "final_cta"], "Get Quote", "Quote"),
      ],
    },
  },
  consultant: {
    starter: {
      pages: [
        page("Home", "", "Explain the problem, solution, services, proof, and booking CTA.", ["hero", "problem", "solution", "services", "trust", "faq", "booking_cta", "final_cta"], "Book Call"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Build authority and direct visitors to programs or call booking.", ["hero", "problem", "solution", "trust", "final_cta"], "Book Call"),
        page("Programs", "programs", "Explain services, programs, and outcomes.", ["hero", "services", "service_detail", "pricing", "faq", "final_cta"], "Book Call", "Services"),
        page("Book a Call", "book-call", "Capture consultation requests.", ["hero", "contact_form", "booking_cta", "faq"], "Book Call", "Contact"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Position authority and route visitors to programs or proof.", ["hero", "problem", "solution", "trust", "final_cta"], "Book Call"),
        page("About", "about", "Tell the founder story and credibility.", ["hero", "about", "trust", "testimonials", "final_cta"], "Book Call"),
        page("Programs", "programs", "Explain services and program fit.", ["hero", "services", "service_detail", "pricing", "final_cta"], "Book Call", "Services"),
        page("Results", "results", "Show case studies, testimonials, and measurable outcomes.", ["hero", "portfolio", "testimonials", "trust", "final_cta"], "Book Call"),
        page("Book a Call", "book-call", "Convert qualified prospects into booked conversations.", ["hero", "contact_form", "booking_cta", "faq"], "Book Call", "Contact"),
      ],
    },
  },
  agency: {
    starter: {
      pages: [
        page("Home", "", "Explain the managed website offer, proof and enquiry path.", ["hero", "services", "highlights", "process", "final_cta"], "Book a Consultation"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Position the managed website offer around enquiries and ongoing support.", ["hero", "highlights", "services", "process", "final_cta"], "Book a Consultation"),
        page("Services", "services", "Explain managed website, lead-generation and ongoing improvement services.", ["hero", "services", "service_detail", "faq", "final_cta"], "Book a Consultation"),
        page("Contact", "contact", "Capture consultation and website preview enquiries.", ["hero", "contact_form", "faq", "final_cta"], "Book a Consultation"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Lead with the managed website proposition, proof, work and conversion path.", ["hero", "highlights", "services", "portfolio", "process", "final_cta"], "Book a Consultation"),
        page("Services", "services", "Explain managed websites, lead generation, support and ongoing improvement.", ["hero", "services", "service_detail", "process", "faq", "final_cta"], "Book a Consultation"),
        page("Work", "work", "Show selected websites, case studies and project outcomes.", ["hero", "portfolio", "testimonials", "final_cta"], "View Work"),
        page("About", "about", "Explain the studio, approach and managed-service model.", ["hero", "about", "benefits", "trust", "final_cta"], "Book a Consultation"),
        page("Contact", "contact", "Capture qualified consultations and website enquiries.", ["hero", "contact_form", "faq", "final_cta"], "Book a Consultation"),
      ],
    },
  },
  real_estate: {
    starter: {
      pages: [
        page("Home", "", "Show featured properties and capture buyer/seller enquiries.", ["hero", "portfolio", "services", "testimonials", "contact_form", "final_cta"], "View Properties"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Position the agent and route visitors to listings or contact.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "View Properties"),
        page("Listings", "listings", "Show listings and buyer/seller services.", ["hero", "portfolio", "services", "faq", "final_cta"], "View Properties"),
        page("Contact", "contact", "Capture buyer, seller, and valuation enquiries.", ["hero", "contact_form", "location", "final_cta"], "Contact Agent"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Create confidence and route visitors to listings or guides.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "View Properties"),
        page("About", "about", "Build agent credibility and local market trust.", ["hero", "about", "trust", "testimonials", "final_cta"], "Contact Agent"),
        page("Listings", "listings", "Show property listings and service options.", ["hero", "portfolio", "services", "final_cta"], "View Properties"),
        page("Buyer / Seller Guide", "buyer-seller-guide", "Educate buyers and sellers before enquiry.", ["hero", "process", "faq", "benefits", "final_cta"], "Get Guide", "Guide"),
        page("Contact", "contact", "Capture enquiries and valuation requests.", ["hero", "contact_form", "location", "final_cta"], "Contact Agent"),
      ],
    },
  },
  law: {
    starter: {
      pages: [
        page("Home", "", "Build legal trust and capture consultation requests.", ["hero", "trust", "services", "testimonials", "faq", "contact_form", "final_cta"], "Request Consultation"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Establish legal authority and route visitors to practice areas.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Request Consultation"),
        page("Practice Areas", "practice-areas", "Explain legal services and client fit.", ["hero", "services", "service_detail", "faq", "final_cta"], "Request Consultation", "Services"),
        page("Consultation", "consultation", "Capture confidential consultation requests.", ["hero", "contact_form", "booking_cta", "faq"], "Request Consultation", "Contact"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Build authority and route visitors to practice areas or consultation.", ["hero", "trust", "benefits", "testimonials", "final_cta"], "Request Consultation"),
        page("About", "about", "Show credentials, approach, and firm principles.", ["hero", "about", "trust", "team", "final_cta"], "Request Consultation"),
        page("Practice Areas", "practice-areas", "Explain services and legal outcomes.", ["hero", "services", "service_detail", "faq", "final_cta"], "Request Consultation", "Services"),
        page("Case Results", "case-results", "Show proof, results, and testimonials without overpromising.", ["hero", "portfolio", "testimonials", "trust", "final_cta"], "Request Consultation", "Results"),
        page("Consultation", "consultation", "Capture qualified legal enquiries.", ["hero", "contact_form", "booking_cta", "faq"], "Request Consultation", "Contact"),
      ],
    },
  },
  boutique: {
    starter: {
      pages: [
        page("Home", "", "Show the collection, trust proof, and route shoppers to enquiry.", ["hero", "portfolio", "services", "testimonials", "whatsapp_cta", "final_cta"], "WhatsApp"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Create a premium retail first impression.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "WhatsApp"),
        page("Collection", "collection", "Show products, categories, and styling services.", ["hero", "portfolio", "services", "pricing", "final_cta"], "WhatsApp"),
        page("Contact", "contact", "Capture enquiries and store visit intent.", ["hero", "contact_form", "location", "whatsapp_cta"], "WhatsApp"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Build a premium brand impression and route visitors to collection.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "WhatsApp"),
        page("About", "about", "Tell the brand, curation, and quality story.", ["hero", "about", "benefits", "trust", "final_cta"], "WhatsApp"),
        page("Collection", "collection", "Show products, categories, and offers.", ["hero", "portfolio", "services", "pricing", "final_cta"], "WhatsApp"),
        page("Lookbook", "lookbook", "Show visual proof and seasonal campaigns.", ["hero", "portfolio", "testimonials", "final_cta"], "WhatsApp"),
        page("Contact", "contact", "Capture store visits and WhatsApp enquiries.", ["hero", "contact_form", "location", "whatsapp_cta"], "WhatsApp"),
      ],
    },
  },
  portfolio: {
    starter: {
      pages: [
        page("Home", "", "Show best work, credibility, and project enquiry CTA.", ["hero", "portfolio", "benefits", "testimonials", "contact_form", "final_cta"], "Book Call"),
      ],
    },
    business: {
      pages: [
        page("Home", "", "Position the creative offer and route visitors to work or contact.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "Book Call"),
        page("Work", "work", "Show selected projects and creative capabilities.", ["hero", "portfolio", "services", "process", "final_cta"], "View Work"),
        page("Contact", "contact", "Capture project enquiries.", ["hero", "contact_form", "faq", "final_cta"], "Book Call"),
      ],
    },
    growth: {
      pages: [
        page("Home", "", "Create a premium first impression and route visitors to work.", ["hero", "trust", "portfolio", "testimonials", "final_cta"], "Book Call"),
        page("About", "about", "Tell the studio story and creative standards.", ["hero", "about", "process", "trust", "final_cta"], "Book Call"),
        page("Services", "services", "Explain creative services and project fit.", ["hero", "services", "service_detail", "pricing", "final_cta"], "Book Call"),
        page("Work", "work", "Show portfolio and case studies.", ["hero", "portfolio", "testimonials", "final_cta"], "View Work"),
        page("Contact", "contact", "Capture qualified project enquiries.", ["hero", "contact_form", "faq", "final_cta"], "Book Call"),
      ],
    },
  },
};

const PREMIUM_HOME_COMPOSITIONS: Record<string, SectionBlockType[]> = {
  education:["hero","services","brand_story","team","testimonials","faq","final_cta"],
  technology:["hero","highlights","services","benefits","process","trust","faq","final_cta"],
  restaurant: ["hero", "highlights", "services", "brand_story", "portfolio", "testimonials", "faq", "final_cta"],
  clinic: ["hero", "highlights", "services", "brand_story", "trust", "testimonials", "faq", "booking_cta", "final_cta"],
  contractor: ["hero", "trust", "services", "brand_story", "portfolio", "process", "testimonials", "faq", "final_cta"],
  consultant: ["hero", "highlights", "brand_story", "services", "values", "trust", "insights", "faq", "final_cta"],
  agency: ["hero", "highlights", "services", "portfolio", "process", "brand_story", "values", "faq", "final_cta"],
  real_estate: ["hero", "highlights", "portfolio", "brand_story", "services", "testimonials", "faq", "final_cta"],
  law: ["hero", "highlights", "services", "brand_story", "values", "trust", "insights", "faq", "final_cta"],
  boutique: ["hero", "highlights", "portfolio", "brand_story", "services", "testimonials", "final_cta"],
  portfolio: ["hero", "highlights", "portfolio", "brand_story", "services", "insights", "final_cta"],
};

const BRAND_LED_HOME_COMPOSITIONS: Record<string, SectionBlockType[]> = {
  education:["hero","brand_story","services","team","values","testimonials","faq","final_cta"],
  technology:["hero","highlights","services","values","process","trust","brand_story","faq","final_cta"],
  restaurant: ["hero", "highlights", "brand_story", "services", "portfolio", "values", "testimonials", "insights", "faq", "final_cta"],
  clinic: ["hero", "highlights", "brand_story", "services", "values", "trust", "team", "insights", "faq", "booking_cta", "final_cta"],
  contractor: ["hero", "highlights", "brand_story", "services", "values", "portfolio", "process", "testimonials", "insights", "faq", "final_cta"],
  consultant: ["hero", "highlights", "brand_story", "services", "values", "trust", "team", "insights", "faq", "final_cta"],
  agency: ["hero", "highlights", "services", "portfolio", "process", "brand_story", "values", "insights", "faq", "final_cta"],
  real_estate: ["hero", "highlights", "brand_story", "portfolio", "services", "values", "team", "insights", "faq", "final_cta"],
  law: ["hero", "highlights", "services", "brand_story", "values", "trust", "team", "insights", "faq", "final_cta"],
  boutique: ["hero", "highlights", "brand_story", "portfolio", "services", "values", "insights", "final_cta"],
  portfolio: ["hero", "highlights", "brand_story", "portfolio", "services", "values", "insights", "final_cta"],
};

const createAlternateComposition = (base: SectionBlockType[]): SectionBlockType[] => {
  if (base.length < 5) return base;
  const first = base[0];
  const last = base[base.length - 1];
  const middle = [...base.slice(1, -1)];

  const storyIndex = middle.indexOf("brand_story");
  const servicesIndex = middle.indexOf("services");
  if (storyIndex >= 0 && servicesIndex >= 0 && storyIndex < servicesIndex) {
    [middle[storyIndex], middle[servicesIndex]] = [middle[servicesIndex], middle[storyIndex]];
  }

  const valuesIndex = middle.indexOf("values");
  const highlightsIndex = middle.indexOf("highlights");
  if (valuesIndex >= 0 && highlightsIndex >= 0 && valuesIndex > highlightsIndex + 1) {
    const [values] = middle.splice(valuesIndex, 1);
    middle.splice(highlightsIndex + 1, 0, values);
  }

  return [first, ...middle, last];
};

const reorderComposition = (
  base: SectionBlockType[],
  priority: readonly SectionBlockType[],
): SectionBlockType[] => {
  if (base.length < 5) return base;
  const first = base[0];
  const last = base[base.length - 1];
  const middle = base.slice(1, -1);
  const rank = new Map(priority.map((block, index) => [block, index]));
  return [
    first,
    ...middle.sort((a, b) =>
      (rank.get(a) ?? priority.length) - (rank.get(b) ?? priority.length)
    ),
    last,
  ];
};

const createSeededComposition = (base: SectionBlockType[], seed = 0): SectionBlockType[] => {
  const direction = ((Math.floor(seed) % 4) + 4) % 4;
  if (direction === 0) return base;
  if (direction === 1) return createAlternateComposition(base);
  if (direction === 2) {
    // Proof-led: move the strongest available trust/work evidence near the hero.
    return reorderComposition(base, [
      "trust", "testimonials", "team", "portfolio", "highlights",
      "services", "brand_story", "about", "values", "benefits",
      "process", "insights", "faq", "final_cta",
    ]);
  }
  // Story-led: establish people, origin or point of view before the service detail.
  return reorderComposition(base, [
    "brand_story", "about", "team", "portfolio", "services", "highlights",
    "values", "trust", "testimonials", "process", "benefits",
    "insights", "faq", "final_cta",
  ]);
};

const resolveHomeComposition = (
  niche: string,
  mode: WebsiteGenerationMode,
  fallback: SectionBlockType[],
  seed = 0,
  maturity?: BusinessMaturity,
): SectionBlockType[] => {
  if (mode === "fast") return fallback;
  let base = mode === "brand_led"
    ? [...(BRAND_LED_HOME_COMPOSITIONS[niche] || BRAND_LED_HOME_COMPOSITIONS.consultant)]
    : [...(PREMIUM_HOME_COMPOSITIONS[niche] || PREMIUM_HOME_COMPOSITIONS.consultant)];

  if (maturity === "new") {
    base = base.filter((block) => !["team", "insights"].includes(block));
  }

  if (maturity === "multi_location" && !base.includes("location")) {
    const finalIndex = Math.max(1, base.length - 1);
    base.splice(finalIndex, 0, "location");
  }

  return createSeededComposition(base, seed);
};

const sectionTypeMap: Record<SectionBlockType, string> = {
  hero: "hero",
  problem: "benefits",
  solution: "features",
  trust: "proof",
  services: "services",
  service_detail: "features",
  about: "about",
  process: "features",
  benefits: "benefits",
  testimonials: "testimonials",
  portfolio: "features",
  faq: "faq",
  pricing: "pricing",
  contact_form: "contact",
  whatsapp_cta: "cta",
  booking_cta: "appointment",
  location: "contact",
  team: "team",
  highlights: "features",
  values: "benefits",
  brand_story: "about",
  insights: "blog_list",
  final_cta: "cta",
};

const cloneSection = (type: string) =>
  JSON.parse(
    JSON.stringify({
      ...SECTION_TEMPLATES[type],
      id: generateId(),
      isVisible: true,
    }),
  ) as WebsiteSection;

export const getNicheTemplateById = (nicheId?: string) =>
  Object.values(NICHE_TEMPLATES).find((template) => template.id === nicheId);


const SIGNATURE_BLUEPRINTS:Record<string,Record<BlueprintPlanId,{pages:BlueprintPageSeed[]}>>={
 "kinfolk-property-v1":{
  starter:{pages:[page("Home","","Introduce the property brand, featured homes and enquiry path.",["hero","highlights","portfolio","services","contact_form","final_cta"],"View Properties")]},
  business:{pages:[page("Home","","Lead with an editorial property proposition and selected listings.",["hero","highlights","portfolio","services","final_cta"],"View Properties"),page("Listings","listings","Help buyers browse the available property collection.",["hero","portfolio","services","faq","final_cta"],"View Properties"),page("Contact","contact","Capture buyer, seller and viewing enquiries.",["hero","contact_form","location","faq","final_cta"],"Contact Agent")]},
  growth:{pages:[page("Home","","Lead with an editorial property proposition and selected listings.",["hero","highlights","portfolio","services","final_cta"],"View Properties"),page("Listings","listings","Help buyers browse the available property collection.",["hero","portfolio","services","faq","final_cta"],"View Properties"),page("Neighbourhoods","neighbourhoods","Explain neighbourhoods, amenities and local context.",["hero","location","highlights","faq","final_cta"],"Explore Areas"),page("Buyer & Seller Guide","guide","Explain the buying and selling journey.",["hero","process","benefits","faq","final_cta"],"Get Guidance"),page("Contact","contact","Capture buyer, seller and viewing enquiries.",["hero","contact_form","location","faq","final_cta"],"Contact Agent")]}
 },
 "form-field-architecture-v1":{
  starter:{pages:[page("Home","","Introduce the architecture practice through a visual point of view and selected projects.",["hero","brand_story","portfolio","services","contact_form","final_cta"],"Request Consultation")]},
  business:{pages:[page("Home","","Introduce the practice and its selected work.",["hero","brand_story","portfolio","services","final_cta"],"Request Consultation"),page("Projects","projects","Present permissioned architecture and interiors projects.",["hero","portfolio","highlights","final_cta"],"View Projects"),page("Contact","contact","Capture project briefs and consultation enquiries.",["hero","contact_form","faq","final_cta"],"Discuss a Project")]},
  growth:{pages:[page("Home","","Introduce the practice and its selected work.",["hero","brand_story","portfolio","services","final_cta"],"Request Consultation"),page("Projects","projects","Present permissioned architecture and interiors projects.",["hero","portfolio","highlights","final_cta"],"View Projects"),page("Approach","approach","Explain the practice's approach from discovery to delivery.",["hero","process","values","faq","final_cta"],"Our Approach"),page("Studio","studio","Introduce the people and professional background.",["hero","about","team","final_cta"],"Meet the Studio"),page("Contact","contact","Capture project briefs and consultation enquiries.",["hero","contact_form","faq","final_cta"],"Discuss a Project")]}
 },
 "solace-physiotherapy-v1":{
  starter:{pages:[page("Home","","Explain the clinic's care approach, treatments and appointment enquiry path.",["hero","services","benefits","faq","contact_form","final_cta"],"Book Appointment")]},
  business:{pages:[page("Home","","Introduce the clinic and its care approach.",["hero","trust","services","benefits","final_cta"],"Book Appointment"),page("Treatments","treatments","Explain treatments and patient fit using approved clinical copy.",["hero","services","faq","final_cta"],"Explore Care"),page("Appointment","appointment","Capture appointment enquiries for clinic confirmation.",["hero","contact_form","location","faq","final_cta"],"Request Appointment")]},
  growth:{pages:[page("Home","","Introduce the clinic and its care approach.",["hero","trust","services","benefits","final_cta"],"Book Appointment"),page("Treatments","treatments","Explain treatments and patient fit using approved clinical copy.",["hero","services","faq","final_cta"],"Explore Care"),page("First Visit","first-visit","Explain what a patient can expect at the first visit.",["hero","process","faq","benefits","final_cta"],"First Visit"),page("Practitioners","practitioners","Introduce verified practitioners and qualifications.",["hero","team","about","trust","final_cta"],"Meet the Team"),page("Appointment","appointment","Capture appointment enquiries for clinic confirmation.",["hero","contact_form","location","faq","final_cta"],"Request Appointment")]}
 },
 "arcana-creative-v1":{
  starter:{pages:[page("Home","","Position the studio, show selected work and invite project enquiries.",["hero","highlights","portfolio","services","contact_form","final_cta"],"Book Call")]},
  business:{pages:[page("Home","","Position the studio, show selected work and invite project enquiries.",["hero","highlights","portfolio","services","final_cta"],"Book Call"),page("Work","work","Show permissioned projects with clear creative rationale.",["hero","portfolio","testimonials","final_cta"],"View Work"),page("Contact","contact","Capture project briefs and consultation enquiries.",["hero","contact_form","faq","final_cta"],"Start a Project")]},
  growth:{pages:[page("Home","","Position the studio, show selected work and invite project enquiries.",["hero","highlights","portfolio","services","final_cta"],"Book Call"),page("Work","work","Show permissioned projects with clear creative rationale.",["hero","portfolio","testimonials","final_cta"],"View Work"),page("Capabilities","capabilities","Explain brand strategy, digital identity and campaign work.",["hero","services","process","values","final_cta"],"Capabilities"),page("Studio","studio","Introduce the studio, its approach and team.",["hero","brand_story","about","team","final_cta"],"About the Studio"),page("Contact","contact","Capture project briefs and consultation enquiries.",["hero","contact_form","faq","final_cta"],"Start a Project")]}
 }
};

export const getBlueprint = (nicheValue: string | undefined, plan: WebsitePlanId, maxPages?: number, nicheId?:string): PageBlueprint => {
  const niche = inferBlueprintNiche(nicheValue);
  const blueprintPlan = resolveBlueprintPlan(plan, maxPages);
  const signatureBlueprint= nicheId ? SIGNATURE_BLUEPRINTS[nicheId] : undefined;
  const blueprint = BLUEPRINTS[niche] || BLUEPRINTS.consultant;
  const pageLimit = getPlanPageLimit(plan, maxPages);
  // A five-page allowance should produce a real five-page website. Previously
  // the "business" blueprint stopped at three pages even when the plan allowed
  // five, which made generated previews look incomplete.
  const structurePlan: BlueprintPlanId =
    blueprintPlan === "business" && pageLimit >= 5 ? "growth" : blueprintPlan;
  const structure = signatureBlueprint
    ? { pages: signatureBlueprint[structurePlan].pages }
    : blueprint[structurePlan];
  const expandedPages = signatureBlueprint
    ? structure.pages.slice(0,pageLimit)
    : expandBlueprintPages(niche, structure.pages, pageLimit);

  return {
    niche,
    plan: blueprintPlan,
    positioning: PLAN_POSITIONING[blueprintPlan],
    upgradeMessage: UPGRADE_MESSAGES[blueprintPlan],
    ...structure,
    pages: expandedPages.map((blueprintPage) => ({
      ...blueprintPage,
      seoTitle: `${blueprintPage.name} | {businessName}`,
      metaDescription: `${blueprintPage.purpose} Serving {targetCustomer} in {location}.`,
    })),
  };
};

const getServiceItems = (input: BlueprintBusinessInput) => {
  const fallbackService = input.mainService || "Professional Service";
  const raw = (input.services || []).filter(Boolean);
  const services = raw.length > 0
    ? raw
    : input.sourceDriven
      ? [fallbackService]
      : [fallbackService, "Consultation", "Ongoing Support"];
  const details = (input.serviceDetails || []).filter((item) => item?.title && item?.description);

  return services.slice(0, input.sourceDriven ? 5 : 6).map((service, serviceIndex) => {
    const title = generatedServiceTitle(service);
    const sourceDetail = details.find((item) => {
      const itemTitle = String(item.title || "").trim().toLowerCase();
      const serviceTitle = String(service || "").trim().toLowerCase();
      return itemTitle === serviceTitle
        || itemTitle.includes(serviceTitle)
        || serviceTitle.includes(itemTitle);
    });
    return {
      title,
      description: String(sourceDetail?.description || "").trim()
        || (input.sourceDriven
          ? generatedBody(`Learn more about ${title} from ${input.businessName} and contact the team to confirm scope, availability and the right next step for your needs.`)
          : generatedBody(`${title} designed for ${input.targetCustomer || "your customers"} in ${input.location || "your area"}.`)),
      imageUrl: input.serviceImageUrls?.[serviceIndex] || undefined,
    };
  });
};

const getFaqItems = (input: BlueprintBusinessInput) => {
  const verifiedFaqItems = (input.faqItems || [])
    .filter((item) => item?.question && item?.answer)
    .slice(0, 6)
    .map((item) => ({
      question: item.question.includes("?") ? item.question : `${item.question}?`,
      answer: item.answer,
      contentSource: "source",
    }));
  if (verifiedFaqItems.length > 0) return verifiedFaqItems;

  const customFaqs = (input.faqs || []).filter(Boolean);
  if (customFaqs.length > 0) {
    return customFaqs.slice(0, 6).map((question) => ({
      question: question.includes("?") ? question : `${question}?`,
      answer: `Contact ${input.businessName} for the most accurate answer based on your requirements.`,
      contentSource: input.sourceDriven ? "inferred" : "generated",
    }));
  }

  const businessName = input.businessName || "the business";
  const service = generatedServiceTitle(input.mainService || "the service");
  const location = input.location || "your area";
  const niche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);

  const common = [
    {
      question: `How do I get started with ${service}?`,
      answer: `Use the enquiry options on this page to tell ${businessName} what you need. The business can then confirm the appropriate next step.`,
    },
    {
      question: `Do you serve ${location}?`,
      answer: `The website identifies ${location} as the relevant location or service area. Contact ${businessName} to confirm coverage for your exact address or requirement.`,
    },
    {
      question: "Can I ask questions before I commit?",
      answer: `Yes — the preview is designed to make it easy to contact ${businessName} and clarify scope, timing, availability or suitability before proceeding.`,
    },
  ];

  const nicheSpecific =
    niche === "clinic"
      ? [
          {
            question: `Is ${service} suitable for me?`,
            answer: `Suitability depends on individual circumstances. Contact ${businessName} for the appropriate professional guidance before booking or proceeding.`,
          },
          {
            question: "How do I arrange an appointment?",
            answer: `Use the contact or appointment action shown on this website. ${businessName} can confirm availability and any information needed before your visit.`,
          },
        ]
      : niche === "contractor"
        ? [
            {
              question: "Can I request a quote before work starts?",
              answer: `Use the enquiry form or contact details to describe the job. ${businessName} can confirm what information is needed before providing any quotation.`,
            },
            {
              question: "What details should I include in my enquiry?",
              answer: "Include the type of work, location, preferred timing and any useful photos or measurements. The business can then advise what else is required.",
            },
          ]
        : niche === "restaurant"
          ? [
              {
                question: "How can I confirm availability or make a reservation?",
                answer: `Use the contact or reservation details shown on the website. ${businessName} can confirm current availability and any booking requirements.`,
              },
              {
                question: "Can I ask about dietary or special requirements?",
                answer: `Contact ${businessName} directly so the team can confirm what can be accommodated for your visit.`,
              },
            ]
          : [
              {
                question: `What should I prepare before enquiring about ${service}?`,
                answer: "Share your main objective, relevant background and any timing constraints. The business can then explain the most appropriate next step.",
              },
              {
                question: "How will I know which service is right for me?",
                answer: `Review the service information first, then contact ${businessName} to confirm fit, scope and any details that are not covered on the website.`,
              },
            ];

  return [...common, ...nicheSpecific].slice(0, 5).map((item) => ({
    ...item,
    contentSource: input.sourceDriven ? "inferred" : "generated",
  }));
};

const getTestimonials = (input: BlueprintBusinessInput) => {
  const custom = (input.testimonials || []).map((text) => text.trim()).filter(Boolean);
  return custom.slice(0, 3).map((text) => ({
    name: "Customer review",
    role: input.sourceDriven ? "Review found on the public website" : "Review supplied by the business",
    text,
    verified: true,
    sourceLabel: input.sourceDriven ? "Public website review" : "Business-supplied review",
  }));
};

const getGeneratedSubpageIntro = (pageBlueprint: BlueprintPage, input: BlueprintBusinessInput) => {
  const businessName = input.businessName || "the business";
  const service = generatedServiceTitle(input.mainService || "the service");
  const target = input.targetCustomer || "customers";
  const location = input.location || "your area";
  const niche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);
  const slug = pageBlueprint.slug.toLowerCase();

  if (/^(treatments?|services?|menu|programmes?|programs?|projects?|solutions|practice-areas?|collection|listings|work)$/.test(slug)) {
    const focus = niche === "clinic" ? "care options and treatment information"
      : niche === "contractor" ? "project types, service scope and the information needed for a quote"
      : niche === "restaurant" ? "menu options, dining occasions and practical visit details"
      : niche === "education" ? "programmes, learning levels and the right starting point"
      : niche === "boutique" ? "collections, product options and purchase guidance"
      : "the services, scope and options available";
    return `Explore ${focus} from ${businessName}. Compare the options, understand what may be involved and contact the team to confirm the details that matter to you.`;
  }
  if (/^(about|practitioners?|team|our-team)$/.test(slug)) {
    return `Get to know ${businessName}, the work behind ${service.toLowerCase()} and the approach the business takes with ${target}. Use this page to understand the business context before starting a conversation.`;
  }
  if (/^(faq|patient-info|info|process)$/.test(slug)) {
    return `Find practical answers about ${service.toLowerCase()}, what to prepare and how to take the next step with ${businessName}. If a detail depends on your situation, contact the team to confirm it.`;
  }
  if (/^(appointment|contact|quote|book-call|consultation|reservation)$/.test(slug)) {
    const action = /quote/i.test(pageBlueprint.ctaType) ? "request a quote"
      : /appointment|reserve|booking/i.test(pageBlueprint.ctaType) ? "arrange the next step"
      : /call|consult/i.test(pageBlueprint.ctaType) ? "arrange a conversation"
      : "make an enquiry";
    return `Tell ${businessName} what you need and where in ${location} you are based. Share the details that will help the team understand your request and ${action}.`;
  }
  return `Learn how ${businessName} approaches ${service.toLowerCase()} for ${target} in ${location}, then explore the information and next steps relevant to your needs.`;
};

const buildSectionContent = (
  section: WebsiteSection,
  block: SectionBlockType,
  pageBlueprint: BlueprintPage,
  input: BlueprintBusinessInput,
) => {
  const businessName = input.businessName || "Your Business";
  const service = input.mainService || "professional service";
  const target = input.targetCustomer || "local customers";
  const location = input.location || "your area";
  const cta = input.ctaPreference || pageBlueprint.ctaType || "Get Started";
  const tone = input.tone || "Professional";
  const premiumHeroHeadline = buildGeneratedHeroHeadline(service, target, businessName);
  const suppliedHeroHeadline = clampGeneratedText(input.heroHeadline || "", 10, 82);
  const suppliedHeroSubheadline = generatedBody(input.heroSubheadline || "");

  if (section.type === "hero") {
    section.content = {
      ...section.content,
      headline:
        pageBlueprint.slug === ""
          ? suppliedHeroHeadline
            || (input.generationMode === "fast"
              ? buildGeneratedHeroHeadline(businessName, target, businessName)
              : premiumHeroHeadline)
          : input.generationMode === "fast"
            ? generatedHeadline(`${pageBlueprint.name} Built Around ${generatedServiceTitle(service)}`)
            : generatedHeadline(pageBlueprint.name),
      subheadline: generatedBody(
        pageBlueprint.slug === ""
          ? suppliedHeroSubheadline
            || input.description
            || (input.sourceDriven
              ? `Explore ${generatedServiceTitle(service)} from ${businessName} in ${location}, with a clearer path to the information and next step customers need.`
              : `Explore ${generatedServiceTitle(service).toLowerCase()}${/to be confirmed|your area|service area/i.test(location) ? "" : ` in ${location}`}. Contact ${businessName} to discuss your needs.`)
          : input.sourceDriven
            ? ""
            : input.generationMode === "brand_led"
              ? getGeneratedSubpageIntro(pageBlueprint, input)
              : input.description
                || `${tone} ${generatedServiceTitle(service)} in ${location}, designed to help ${target} take the next step with confidence.`,
      ),
      ctaText: cta,
      trustItems: pageBlueprint.slug === "" ? (input.heroTrustItems || []).filter(Boolean).slice(0, 3) : [],
      imageUrl: pageBlueprint.slug === "" ? input.heroImageUrl || undefined : undefined,
      fallbackImageUrl: pageBlueprint.slug === "" ? input.heroFallbackImageUrl || undefined : undefined,
      imageAlt: pageBlueprint.slug === "" && input.heroImageUrl
        ? input.heroImageAlt || `${businessName} - ${service}`
        : undefined,
      assetSlots: pageBlueprint.slug === "" ? {
        heroImage: {
          source: (input.heroImageIllustrative ?? input.illustrativeAssets) ? "fallback" : "customer",
          status: input.heroImageUrl ? "provided" : "needed",
          guidance: (input.heroImageIllustrative ?? input.illustrativeAssets)
            ? "Illustrative preview imagery. Replace with approved business photography or product imagery before launch."
            : "Customer-supplied hero photography, product screenshot, project image or brand artwork.",
        },
      } : undefined,
    };
  }

  if (section.type === "services") {
    section.content = {
      ...section.content,
      title: input.serviceSectionTitle
        || (block === "pricing"
          ? "Services & Options"
          : pageBlueprint.name.includes("Menu")
            ? "Menu Highlights"
            : pageBlueprint.name.includes("Practice")
              ? "Practice Areas"
              : pageBlueprint.name.includes("Treatment")
                ? "Treatments & Services"
                : input.sourceDriven && inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`) === "clinic"
                  ? "How We Can Help"
                  : input.sourceDriven
                    ? "Services"
                    : "Services Built Around Your Needs"),
      eyebrow: input.sourceDriven
        ? (inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`) === "clinic"
          ? /dental|dentist|teeth|tooth|whitening|implant|veneer|orthodont|braces|crown|filling|scaling|polish/i.test(`${input.nicheName || ""} ${input.mainService || ""}`)
            ? "Dental care"
            : /podiatr/i.test(`${input.nicheName || ""} ${input.mainService || ""}`)
              ? "Podiatry care"
              : "Patient care"
          : "Services")
        : undefined,
      description: input.sourceDriven
        ? undefined
        : input.serviceSectionDescription || `Explore ${service} in ${location}. Get in touch to discuss your requirements.`,
      items: getServiceItems(input),
      assetSlots: input.generationMode === "fast" ? undefined : {
        serviceImages: {
          source: "customer",
          status: "needed",
          guidance: "Optional customer-supplied service, project or product imagery. Layout remains complete without fabricated photography.",
        },
      },
    };
  }

  if (section.type === "proof") {
    const sourceNiche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);
    const suppliedProof = (input.localProof || "").trim();
    const suppliedLogos = Array.isArray(input.proofLogos) ? input.proofLogos.filter(Boolean) : [];
    const historyItems = (input.historyItems || []).filter(Boolean);
    const pressItems = (input.pressItems || []).filter(Boolean);
    const hasBusinessProof = Boolean(suppliedProof || suppliedLogos.length || historyItems.length || pressItems.length);
    const proofItems = [
      ...historyItems.map((description) => ({ title: "A part of our story", description })),
      ...pressItems.map((description) => ({ title: "From the archive", description })),
    ].slice(0, 6);
    if (!proofItems.length && suppliedProof) {
      proofItems.push({ title: "Established trust", description: suppliedProof });
    }
    section.content = {
      ...section.content,
      eyebrow: input.sourceDriven
        ? (historyItems.length || pressItems.length ? "Our history" : "Trust")
        : undefined,
      title: historyItems.length || pressItems.length
        ? (sourceNiche === "clinic" ? "A Practice With a Story" : "Our Story So Far")
        : suppliedLogos.length
          ? "Trusted Connections"
          : suppliedProof
            ? "Why Customers Trust Us"
            : "Proof",
      description: historyItems.length || pressItems.length ? undefined : suppliedProof || undefined,
      stats: [],
      logos: suppliedLogos,
      items: proofItems,
      providedByBusiness: hasBusinessProof,
      sourceLabel: hasBusinessProof ? "Source website" : undefined,
    };
    section.isVisible = hasBusinessProof;
  }

  if (section.type === "about") {
    const sourceAboutText = String(input.aboutText || input.description || "").trim();
    const inferredAboutText = `${businessName} provides ${service} for ${target} in ${location}. This preview reorganises the available business information so visitors can understand the service, where it is offered and how to make an enquiry more easily.\n\nFor details that are not available on the current website, customers are directed to contact ${businessName} rather than relying on unsupported claims.`;
    section.content = {
      ...section.content,
      eyebrow: input.sourceDriven ? "About" : undefined,
      title: `About ${businessName}`,
      text: input.sourceDriven
        ? sourceAboutText || inferredAboutText
        : input.aboutText || `${businessName} helps ${target} in ${location} with ${service}. Contact the team to discuss your requirements, learn more about the service and confirm the details before making a decision.`,
      contentSource: input.sourceDriven ? (sourceAboutText ? "source" : "inferred") : "generated",
      imageUrl: input.storyImageUrl || input.storyFallbackImageUrl || undefined,
      imageAlt: input.storyImageAlt || ((input.storyImageIllustrative ?? input.illustrativeAssets) ? "Illustrative business setting for this website concept." : businessName),
      fallbackImageUrl: input.storyFallbackImageUrl || undefined,
      assetSlots: {
        storyImage: {
          source: (input.storyImageIllustrative ?? input.illustrativeAssets) ? "fallback" : input.storyImageUrl ? "customer" : "fallback",
          status: input.storyImageUrl || input.storyFallbackImageUrl ? "provided" : "needed",
          guidance: (input.storyImageIllustrative ?? input.illustrativeAssets)
            ? "Illustrative preview imagery. Replace with approved business photography before launch."
            : input.storyImageUrl
              ? "Customer-supplied founder, team, office, service, project or environment photography."
              : "Preview-only contextual image. Replace with real business photography before publishing.",
        },
      },
    };
  }

  if (section.type === "features") {
    const sourceNiche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);
    const sourceDriven = Boolean(input.sourceDriven);
    const localServiceSource = sourceDriven && sourceNiche === "contractor";
    const clinicSource = sourceDriven && sourceNiche === "clinic";
    const restaurantSource = sourceDriven && sourceNiche === "restaurant";
    const professionalSource = sourceDriven && ["consultant", "law", "agency"].includes(sourceNiche);

    const sourceHighlights =
      localServiceSource
        ? [
            { title: "Service clarity", description: `${service} and related services are easy to scan before a customer gets in touch.` },
            { title: "Local relevance", description: `The service area around ${location} stays visible where it helps customers decide.` },
            { title: "Direct contact", description: input.contactPhone || input.contactEmail ? "Real contact details stay easy to find throughout the journey." : "The enquiry path stays visible without inventing contact details." },
            { title: "Mobile-ready journey", description: "Key information and the next action remain clear on smaller screens." },
          ]
        : clinicSource
          ? [
              { title: "Clear services", description: `${service} and related care options are organised so visitors can understand the available next step.` },
              { title: "Patient confidence", description: "Real clinic information, FAQs and supplied credentials are brought forward without adding unsupported claims." },
              { title: "Easy enquiry", description: `Visitors can move naturally toward ${cta.toLowerCase()} once they have enough information.` },
              { title: "Local access", description: `${location} remains clear for people deciding whether the clinic is convenient for them.` },
            ]
          : restaurantSource
            ? [
                { title: "What to expect", description: `${service} is presented clearly so visitors can understand the offer quickly.` },
                { title: "Easy decision path", description: "Useful details are prioritised before the booking or contact step." },
                { title: "Local visibility", description: `${location} stays visible for customers planning a visit.` },
                { title: "Direct next step", description: `The page keeps ${cta.toLowerCase()} easy to find without overwhelming the experience.` },
              ]
            : professionalSource
              ? [
                  { title: "Clear scope", description: `${service} is explained around the questions prospective clients need answered first.` },
                  { title: "Client fit", description: `The page helps ${target} understand whether the service is relevant before they enquire.` },
                  { title: "Credible detail", description: "Real business information, credentials and supplied proof are prioritised over generic claims." },
                  { title: "Simple consultation path", description: `Visitors can move naturally toward ${cta.toLowerCase()} when they are ready.` },
                ]
              : [
                  { title: "Clear offer", description: `${service} is easy to understand without making visitors hunt for the important details.` },
                  { title: "Useful context", description: `The page keeps the customer, service and ${location} context clear throughout the journey.` },
                  { title: "Real business details", description: "Contact information and supplied proof stay visible without inventing claims." },
                  { title: "Easy next step", description: `The route toward ${cta.toLowerCase()} stays simple on desktop and mobile.` },
                ];

    const sourceProcess =
      clinicSource
        ? [
            { title: "Choose the right service", description: "Review the relevant treatment or service information first." },
            { title: "Ask what you need to know", description: "Use the enquiry path to clarify suitability, availability or practical questions." },
            { title: "Confirm the next step", description: `Move forward with ${cta.toLowerCase()} once the essentials are clear.` },
          ]
        : restaurantSource
          ? [
              { title: "Explore the offer", description: "See the main services or menu direction without unnecessary clutter." },
              { title: "Check the essentials", description: "Review the useful details before deciding to contact or book." },
              { title: "Make your enquiry", description: `Use the clearest route to ${cta.toLowerCase()}.` },
            ]
          : professionalSource
            ? [
                { title: "Choose the relevant service", description: "Start with the service or expertise that matches the situation." },
                { title: "Share the requirement", description: "Provide enough context for the business to understand what help is needed." },
                { title: "Confirm the conversation", description: `Move forward with ${cta.toLowerCase()} when there is a good fit.` },
              ]
            : [
                { title: "Tell us what you need", description: `Start with the ${service.toLowerCase()} you need and the practical details that matter.` },
                { title: "Confirm the details", description: "Use the contact or enquiry path to clarify scope, timing and next steps." },
                { title: "Move forward", description: `Continue with ${cta.toLowerCase()} once the essentials are clear.` },
              ];

    section.content = {
      ...section.content,
      eyebrow: sourceDriven
        ? (clinicSource ? "Patient information" : restaurantSource ? "Planning your visit" : professionalSource ? "What to expect" : "At a glance")
        : undefined,
      title:
        sourceDriven && block === "highlights"
          ? clinicSource
            ? "Care That Feels Clear and Personal"
            : localServiceSource
              ? "What Makes This Service Easy to Choose"
              : professionalSource
                ? "What Clients Need to Know"
                : "What Matters Most"
          : sourceDriven && block === "process"
            ? clinicSource
              ? "What to Expect"
              : restaurantSource
                ? "Plan Your Visit"
                : "How to Get Started"
            : block === "portfolio"
              ? (pageBlueprint.slug === "" ? "Selected Work" : pageBlueprint.name)
              : block === "process"
                ? input.processTitle || "How It Works"
                : block === "service_detail"
                  ? "A Closer Look at " + pageBlueprint.name
                  : block === "solution"
                    ? "A Better Way Forward"
                    : block === "highlights"
                      ? input.highlightTitle || "What Matters Before You Decide"
                      : input.highlightTitle || "What Makes This Different",
      description:
        sourceDriven && block === "highlights"
          ? `The essentials around ${service}, the business and the next step are brought forward.`
          : sourceDriven && block === "process"
            ? "A straightforward path from first visit to a useful conversation."
            : block === "highlights" && input.highlightDescription
              ? input.highlightDescription
              : block === "process" && input.processDescription
                ? input.processDescription
                : `A simple path from first visit to ${cta.toLowerCase()}.`,
      items:
        sourceDriven && block === "process"
          ? sourceProcess
          : sourceDriven && block === "highlights"
            ? sourceHighlights
            : block === "process" && input.processItems?.length
              ? input.processItems
              : block === "highlights" && input.highlightItems?.length
                ? input.highlightItems
                : block === "process"
                  ? ["Understand your needs", "Recommend the right option", "Confirm the next step", "Follow up clearly"]
              : block === "portfolio"
                ? []
                : block === "highlights"
                  ? [
                      { title: "Explore our services", description: `Learn more about ${service} and discuss what you need.` },
                      { title: "Ask about your requirements", description: `Contact ${businessName} to confirm scope, options and availability.` },
                      { title: "Plan your next step", description: `Find out how to ${cta.toLowerCase()} and what information to prepare.` },
                    ]
                  : getServiceItems(input).map(({title,description})=>({title,description})),
      ...(!sourceDriven && block === "process" ? { interaction: "process_timeline" } : {}),
      assetSlots: block === "portfolio" ? {
        projectImages: {
          source: "customer",
          status: "needed",
          guidance: "Customer-supplied projects, case-study images or portfolio media.",
        },
      } : undefined,
    };
    if (block === "location") {
      const isRestaurant = inferBlueprintNiche(input.nicheName || "") === "restaurant";
      section.content = {
        ...section.content,
        eyebrow: isRestaurant ? "Visit information" : "Service coverage",
        title: isRestaurant ? "Plan Your Visit" : "Where We Work",
        description: isRestaurant
          ? `Find the practical details for visiting ${businessName} in ${location}. Confirm opening hours, directions and availability with the team before travelling.`
          : `Learn whether ${businessName} can help in ${location}. Contact the team to confirm coverage for your address and requirements.`,
        items: [
          {
            title: location,
            description: isRestaurant
              ? "Check the current visit details and directions before setting out."
              : "Confirm that the requested service is available for your exact address.",
          },
          {
            title: "Ask the team",
            description: input.contactPhone || input.contactEmail
              ? "Use the published contact details to confirm the practical details."
              : "Contact the business to confirm coverage, access and the best next step.",
          },
          {
            title: "Plan ahead",
            description: "Share any timing, access or other requirements when making an enquiry.",
          },
        ],
      };
    }
    // A portfolio is evidence, not filler. It becomes visible when real items are supplied in the editor.
    if (block === "portfolio") section.isVisible = false;
  }

  if (section.type === "benefits") {
    section.content = {
      ...section.content,
      title: input.benefitTitle || (block === "values" ? "Our Approach" : "Designed for " + target),
      items: input.benefitItems?.length
        ? input.benefitItems
        : block === "values"
        ? [
            { title: "Discuss your needs", description: `Tell ${businessName} what you are looking for.` },
            { title: "Understand the options", description: `Ask about the scope and practical details of ${service}.` },
            { title: "Confirm the next step", description: `Get in touch to ${cta.toLowerCase()} when you are ready.` },
          ]
        : [
            { title: "Service information", description: `Explore ${service} and ask about the options that suit your needs.` },
            { title: "Practical questions", description: `Contact ${businessName} to confirm requirements and availability.` },
          ],
    };
  }

  if (section.type === "team") {
    const members = (input.teamMembers || []).filter((member) => member?.name);
    const sourceNiche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);
    section.content = {
      ...section.content,
      eyebrow: input.sourceDriven ? (sourceNiche === "clinic" ? "Your practitioner" : "People") : undefined,
      title: input.sourceDriven
        ? (sourceNiche === "clinic"
          ? (members.length === 1 ? "Meet Your Podiatrist" : "Meet the Clinical Team")
          : members.length === 1 ? "Meet the Person Behind the Business" : "Meet the Team")
        : "People Behind the Business",
      description: input.sourceDriven
        ? (sourceNiche === "clinic"
          ? "Get to know the practitioner behind your care."
          : "The people customers work with directly.")
        : "Customer-supplied leadership and team profiles.",
      members,
      assetSlots: {
        teamImages: {
          source: "customer",
          status: members.length ? "provided" : "needed",
          guidance: "Add real staff names, roles, biographies and portraits before publishing this section.",
        },
      },
    };
    section.isVisible = members.length > 0;
  }

  if (section.type === "blog_list") {
    section.content = {
      ...section.content,
      title: "Insights & Updates",
      description: `Useful thinking from ${businessName} for ${target}.`,
      showExcerpts: true,
      postsPerPage: input.generationMode === "brand_led" ? 5 : 3,
    };
  }

  if (section.type === "testimonials") {
    const items = getTestimonials(input);
    const sourceNiche = inferBlueprintNiche(`${input.nicheName || ""} ${input.mainService || ""}`);
    section.content = {
      ...section.content,
      eyebrow: input.sourceDriven ? (sourceNiche === "clinic" ? "Patient stories" : "Customer stories") : undefined,
      title: input.sourceDriven
        ? (sourceNiche === "clinic" ? "What Patients Say" : "What Customers Say")
        : "Customer Feedback",
      items,
    };
    section.isVisible = items.length > 0;
  }

  if (section.type === "faq") {
    const items = getFaqItems(input);
    section.content = {
      ...section.content,
      title: /^(treatments?|services?|menu|programmes?|programs?|solutions|practice-areas?)$/i.test(pageBlueprint.slug)
        ? "Questions About " + pageBlueprint.name
        : /^(about|practitioners?|team|our-team)$/i.test(pageBlueprint.slug)
          ? "A Few Things to Know"
          : /^(appointment|contact|quote|book-call|consultation|reservation)$/i.test(pageBlueprint.slug)
            ? "Before You Get in Touch"
            : "Common Questions",
      items,
    };
    section.isVisible = items.length > 0;
  }

  if (section.type === "pricing") {
    section.content = {
      ...section.content,
      title: "Services & Options",
      description: `Pricing depends on the scope of ${service}. Contact ${businessName} for the options that fit your needs.`,
      plans: [],
      items: getServiceItems(input).map(({ title, description }) => ({ title, description })),
      ctaText: cta,
    };
    section.isVisible = false;
  }

  if (section.type === "contact") {
    section.content = {
      ...section.content,
      title: pageBlueprint.ctaType.includes("Reserve")
        ? "Reserve Your Table"
        : pageBlueprint.ctaType.includes("Quote")
          ? "Request a Quote"
          : pageBlueprint.ctaType.includes("Appointment")
            ? "Book an Appointment"
            : "Contact Us",
      description: input.sourceDriven
        ? `Send your details and ${businessName} will follow up.`
        : `Send your details and ${businessName} will follow up about ${service}.`,
      email: input.contactEmail,
      phone: input.contactPhone,
      whatsapp: input.whatsappNumber,
      enquiryPrompt: ({education:"Tell us the programme, student age or year level, and preferred start date.",technology:"Describe the service or software you need, your current setup, and the outcome you want.",restaurant:"Share your preferred date, group size and any special requirements.",clinic:"Tell us which service you are enquiring about and how to contact you. Please do not include sensitive medical information.",contractor:"Describe the project, service location and preferred timing.",boutique:"Tell us which product or collection interests you.",portfolio:"Tell us about your project, preferred date and scope."} as Record<string,string>)[inferBlueprintNiche(input.nicheName||"")] || "Tell us what you need and how to contact you.",
    };
  }

  if (section.type === "appointment") {
    section.content = {
      ...section.content,
      title: pageBlueprint.ctaType,
      description: `Request a preferred date and time with ${businessName} about ${service}. The business will confirm availability.`,
      buttonText: pageBlueprint.ctaType,
      calendarTitle: "Preferred date",
      workingHours: "",
      services: (input.services?.filter(Boolean).length ? input.services : [service]),
      location,
    };
    if (input.sourceDriven) section.isVisible = false;
  }

  if (section.type === "cta") {
    const sourceCtaTitle = /appointment/i.test(cta)
      ? "Ready to book an appointment?"
      : /quote/i.test(cta)
        ? "Ready to request a quote?"
        : /whatsapp/i.test(cta)
          ? "Prefer to chat on WhatsApp?"
          : /call/i.test(cta)
            ? "Ready to speak with the team?"
            : "Ready to get in touch?";
    section.content = {
      ...section.content,
      title:
        block === "whatsapp_cta"
          ? "Prefer WhatsApp?"
          : input.sourceDriven
            ? sourceCtaTitle
            : generatedHeadline(`Ready to talk about ${generatedServiceTitle(service)}?`),
      description: input.sourceDriven
        ? generatedBody(`Contact ${businessName} when you are ready to take the next step.`)
        : generatedBody(`Take the next step with ${businessName} in ${location}.`),
      buttonText: cta,
    };
  }

  return section;
};

const makeSourceBlueprintPage = (
  name: string,
  slug: string,
  purpose: string,
  ctaType: string,
  navLabel = name,
): BlueprintPage => ({
  name,
  slug,
  purpose,
  sections: ["hero"],
  ctaType,
  navLabel,
  seoTitle: `${name} | {businessName}`,
  metaDescription: `${purpose} Serving {targetCustomer} in {location}.`,
});

const resolveSourceDrivenBlueprintPages = (
  blueprint: PageBlueprint,
  input: BlueprintBusinessInput,
  limit: number,
): BlueprintPage[] => {
  const hasTestimonials = (input.testimonials || []).filter(Boolean).length > 0;
  const ctaType = input.ctaPreference || blueprint.pages[blueprint.pages.length - 1]?.ctaType || "Contact Us";

  const home = makeSourceBlueprintPage(
    "Home",
    "",
    "Present the clearest business proposition, services, useful context and next step.",
    ctaType,
  );
  const serviceName =
    blueprint.niche === "clinic"
      ? "Treatments"
      : blueprint.niche === "restaurant"
        ? "Menu"
        : "Services";
  const servicePage = makeSourceBlueprintPage(
    serviceName,
    blueprint.niche === "clinic" ? "treatments" : blueprint.niche === "restaurant" ? "menu" : "services",
    "Present the identified services and add useful explanatory structure where the source website is incomplete.",
    ctaType,
  );
  const about = makeSourceBlueprintPage(
    "About",
    "about",
    "Explain the business and approach using source facts first, then safe contextual copy where details are missing.",
    ctaType,
  );
  const faq = makeSourceBlueprintPage(
    blueprint.niche === "clinic" ? "Patient Info" : "FAQ",
    blueprint.niche === "clinic" ? "patient-info" : "faq",
    "Answer common customer questions using source facts where available and clearly non-fabricated guidance otherwise.",
    ctaType,
    blueprint.niche === "clinic" ? "Patient Info" : "FAQ",
  );
  const reviews = makeSourceBlueprintPage(
    "Reviews",
    "reviews",
    "Show only genuine customer feedback already published by the business.",
    ctaType,
  );

  const contactName =
    blueprint.niche === "clinic"
      ? "Appointment"
      : blueprint.niche === "contractor"
        ? "Request a Quote"
        : blueprint.niche === "restaurant"
          ? "Contact"
          : "Contact";
  const contactSlug =
    blueprint.niche === "clinic"
      ? "appointment"
      : blueprint.niche === "contractor"
        ? "quote"
        : "contact";
  const contactNav =
    blueprint.niche === "clinic"
      ? "Book"
      : blueprint.niche === "contractor"
        ? "Quote"
        : "Contact";
  const contact = makeSourceBlueprintPage(
    contactName,
    contactSlug,
    "Give visitors a direct, credible way to contact the business.",
    ctaType,
    contactNav,
  );

  const corePages: BlueprintPage[] = [home, servicePage, about, faq, contact];

  // Reviews remain evidence-only. If the source contains real reviews and the
  // page budget allows it, place them before Contact; never fabricate reviews
  // simply to make the preview look fuller.
  if (hasTestimonials && limit > corePages.length) {
    corePages.splice(corePages.length - 1, 0, reviews);
  }

  return corePages.slice(0, Math.max(1, limit));
};

const resolveSourceDrivenBlockPlan = (
  page: BlueprintPage,
  input: BlueprintBusinessInput,
): SectionBlockType[] => {
  const hasTestimonials = (input.testimonials || []).filter(Boolean).length > 0;
  const hasPeople = (input.teamMembers || []).filter((member) => member?.name).length > 0;
  const hasHistory = (input.historyItems || []).filter(Boolean).length > 0 || (input.pressItems || []).filter(Boolean).length > 0;
  const hasTrust = Boolean(
    String(input.localProof || "").trim()
    || (input.proofLogos || []).filter(Boolean).length
    || hasHistory,
  );

  if (page.slug === "") {
    const seed = Math.abs(Number(input.compositionSeed || 0)) % 4;
    const identityBlocks: SectionBlockType[] = [];
    if (seed === 1 && hasTestimonials) identityBlocks.push("testimonials");
    if (seed === 2 && hasPeople) identityBlocks.push("team");
    if (seed === 3 && hasTrust) identityBlocks.push("trust");
    identityBlocks.push("services");
    if (hasPeople && !identityBlocks.includes("team")) identityBlocks.push("team");
    if (hasTestimonials && !identityBlocks.includes("testimonials")) identityBlocks.push("testimonials");
    if (hasTrust && !identityBlocks.includes("trust")) identityBlocks.push("trust");
    identityBlocks.push("about");
    if (!hasPeople && !hasTestimonials && !hasTrust) identityBlocks.push("highlights");

    return ["hero", ...identityBlocks, "faq", "final_cta"];
  }

  if (/^(treatments?|services?|menu|programmes?|programs?|solutions|practice-areas?)$/.test(page.slug)) {
    // A real service page needs more than a list of services: add useful
    // selection guidance, a clear process, benefits and questions before CTA.
    return ["hero", "services", "highlights", "process", "benefits", "faq", "final_cta"];
  }

  if (/^(about|practitioners?|team|our-team)$/.test(page.slug)) {
    // Only show people, reviews and trust claims when they came from the source.
    // The remaining blocks provide useful context without fabricating evidence.
    return [
      "hero",
      "about",
      "values",
      "process",
      ...(hasPeople ? ["team" as SectionBlockType] : []),
      ...(hasTrust ? ["trust" as SectionBlockType] : []),
      ...(hasTestimonials ? ["testimonials" as SectionBlockType] : []),
      "faq",
      "final_cta",
    ];
  }

  if (/^(reviews|results|testimonials)$/.test(page.slug)) {
    return hasTestimonials
      ? ["hero", "testimonials", "services", "faq", "final_cta"]
      : ["hero", "services", "process", "faq", "final_cta"];
  }

  if (/^(faq|patient-info|info|process)$/.test(page.slug)) {
    return ["hero", "faq", "process", "benefits", "services", "final_cta"];
  }

  if (/^(appointment|contact|quote|book-call|consultation|reservation)$/.test(page.slug)) {
    // Keep conversion pages focused on the form, useful FAQs and CTA.
    return ["hero", "contact_form", "faq", "final_cta"];
  }

  return ["hero", "services", "highlights", "process", "benefits", "faq", "final_cta"];
};

const enrichBrandLedSubpageBlockPlan = (
  base: SectionBlockType[],
  page: BlueprintPage,
): SectionBlockType[] => {
  if (!page.slug) return base;

  const blocks = [...base];
  const addBeforeFinalCta = (
    block: SectionBlockType,
    aliases: SectionBlockType[] = [block],
  ) => {
    if (aliases.some((alias) => blocks.includes(alias))) return;
    const finalIndex = blocks.indexOf("final_cta");
    blocks.splice(finalIndex >= 0 ? finalIndex : blocks.length, 0, block);
  };
  const ensureFeatureSection = () => {
    // Portfolio is intentionally excluded here: it remains hidden until real
    // project material is supplied. Other feature blocks contain useful copy.
    if (!blocks.some((block) => ["highlights", "process", "solution", "service_detail"].includes(block))) {
      addBeforeFinalCta("process");
    }
  };
  const ensureBenefitsSection = () =>
    addBeforeFinalCta("benefits", ["benefits", "values", "problem"]);
  const slug = page.slug.toLowerCase();

  if (/^(treatments?|services?|menu|programmes?|programs?|projects?|solutions|practice-areas?|collection|listings|work)$/.test(slug)) {
    addBeforeFinalCta("services");
    ensureFeatureSection();
    ensureBenefitsSection();
    addBeforeFinalCta("faq");
  } else if (/^(about|practitioners?|team|our-team)$/.test(slug)) {
    addBeforeFinalCta("about", ["about", "brand_story"]);
    addBeforeFinalCta("values", ["values", "benefits", "problem"]);
    ensureFeatureSection();
    addBeforeFinalCta("faq");
  } else if (/^(faq|patient-info|info|process)$/.test(slug)) {
    addBeforeFinalCta("faq");
    ensureFeatureSection();
    ensureBenefitsSection();
    addBeforeFinalCta("services");
  } else if (/^(appointment|contact|quote|book-call|consultation|reservation|admissions?)$/.test(slug)) {
    ensureFeatureSection();
    ensureBenefitsSection();
    addBeforeFinalCta("faq");
    addBeforeFinalCta("contact_form");
  } else if (/^(results|testimonials|gallery|projects?)$/.test(slug)) {
    addBeforeFinalCta("services");
    addBeforeFinalCta("process");
    ensureBenefitsSection();
    addBeforeFinalCta("faq");
  } else {
    addBeforeFinalCta("services");
    ensureFeatureSection();
    ensureBenefitsSection();
    addBeforeFinalCta("faq");
  }

  if (!blocks.some((block) => ["final_cta", "whatsapp_cta"].includes(block))) {
    blocks.push("final_cta");
  }
  return blocks;
};

export const buildPagesFromBlueprint = (input: BlueprintBusinessInput): WebsitePage[] => {
  const template = getNicheTemplateById(input.nicheId);
  const nicheName = input.nicheName || template?.industry || template?.category || template?.name || input.nicheId;
  const blueprint = getBlueprint(nicheName, input.plan, input.maxPages, input.nicheId);
  const limit = getPlanPageLimit(input.plan, input.maxPages);
  const generationMode = input.generationMode || "fast";
  const profile = resolveDesignProfileForMode(generationMode, template?.category || template?.name, undefined, {
    brandPersonality: input.brandPersonality,
    businessMaturity: input.businessMaturity,
    assetReadiness: input.assetReadiness,
  });

  const effectivePages = input.sourceDriven
    ? resolveSourceDrivenBlueprintPages(blueprint, input, limit)
    : blueprint.pages.slice(0, limit);

  return effectivePages.map((blueprintPage) => {
    const baseBlockPlan = input.sourceDriven
      ? resolveSourceDrivenBlockPlan(blueprintPage, input)
      : blueprintPage.slug === ""
        ? resolveHomeComposition(blueprint.niche, generationMode, blueprintPage.sections, input.compositionSeed || 0, input.businessMaturity)
        : blueprintPage.sections;
    const blockPlan = !input.sourceDriven && generationMode === "brand_led"
      ? (() => {
          const blocks = [...baseBlockPlan];
          const insertBeforeTerminal = (block: SectionBlockType) => {
            if (blocks.includes(block)) return;
            const terminalIndex = blocks.indexOf("final_cta");
            blocks.splice(terminalIndex >= 0 ? terminalIndex : blocks.length, 0, block);
          };
          const insertAfterHero = (block: SectionBlockType) => {
            if (blocks.includes(block)) return;
            const heroIndex = blocks.indexOf("hero");
            blocks.splice(heroIndex >= 0 ? heroIndex + 1 : 0, 0, block);
          };
          const slug = blueprintPage.slug.toLowerCase();

          if (!slug) {
            if (input.aboutText && !blocks.includes("about") && !blocks.includes("brand_story")) {
              blocks.splice(Math.min(2, blocks.length), 0, "brand_story");
            }
            if (input.highlightItems?.length && !blocks.includes("highlights")) insertAfterHero("highlights");
            if (input.benefitItems?.length && !blocks.includes("benefits") && !blocks.includes("values")) insertBeforeTerminal("benefits");
            if (input.processItems?.length) insertBeforeTerminal("process");
          } else if (/^(treatments?|services?|menu|programmes?|programs?|projects?|solutions|practice-areas?|collection|listings|work)$/.test(slug)) {
            if (input.highlightItems?.length) insertBeforeTerminal("highlights");
            if (input.processItems?.length) insertBeforeTerminal("process");
            insertBeforeTerminal("faq");
          } else if (/^(about|practitioners?|team|our-team)$/.test(slug)) {
            if (!blocks.includes("about") && !blocks.includes("brand_story")) insertAfterHero("about");
            if (input.benefitItems?.length) insertBeforeTerminal("benefits");
            if (input.processItems?.length) insertBeforeTerminal("process");
          } else if (/^(faq|patient-info|info|process)$/.test(slug)) {
            insertAfterHero("benefits");
            if (input.processItems?.length) insertBeforeTerminal("process");
            insertBeforeTerminal("faq");
          } else if (/^(appointment|contact|quote|book-call|consultation|reservation)$/.test(slug)) {
            insertAfterHero("benefits");
            insertBeforeTerminal("contact_form");
            insertBeforeTerminal("faq");
          } else {
            if (input.highlightItems?.length) insertBeforeTerminal("highlights");
            if (input.processItems?.length) insertBeforeTerminal("process");
            insertBeforeTerminal("faq");
          }
          return blocks;
        })()
      : baseBlockPlan;
    const finalBlockPlan = !input.sourceDriven && generationMode === "brand_led"
      ? enrichBrandLedSubpageBlockPlan(blockPlan, blueprintPage)
      : blockPlan;
    const sections = finalBlockPlan.map((block, blockIndex) => {
      const renderLocationAsContent =
        block === "location" &&
        generationMode === "brand_led" &&
        !input.sourceDriven &&
        Boolean(blueprintPage.slug);
      // Render location details as their own editorial section instead of
      // a second contact form or another generic feature-section anchor.
      const sectionType = renderLocationAsContent ? "text_content" : sectionTypeMap[block];
      const section = cloneSection(sectionType);
      const configured = buildSectionContent(section, block, blueprintPage, input);
      if (renderLocationAsContent) {
        const isRestaurant = inferBlueprintNiche(input.nicheName || "") === "restaurant";
        configured.content = {
          ...configured.content,
          title: isRestaurant ? "Plan Your Visit" : "Where We Work",
          body: isRestaurant
            ? `Before visiting ${input.businessName || "the business"} in ${input.location || "your area"}, check the current opening hours, directions and reservation availability with the team. Share any dietary, access or group requirements when enquiring so the venue can confirm what is possible.`
            : `${input.businessName || "the business"} serves customers in and around ${input.location || "your area"}. Contact the team with your exact address and a short description of the work so they can confirm coverage, access requirements and a suitable next step.\n\nAvailability can vary by location and project scope, so confirm these details directly before making plans.`
        };
      }
      if (sectionType === "hero" && !blueprintPage.slug && (blueprint.niche === "real_estate" || input.nicheId === "real-estate-v1")) {
        configured.content = {...configured.content, propertyShowcase:{layout:"residence",video:"",units:[]}};
      }
      if (sectionType === "hero" && !blueprintPage.slug && ["clinic", "contractor", "education", "restaurant", "law"].includes(blueprint.niche)) {
        const kind = blueprint.niche as SpecialistNicheKind;
        const suppliedItems = (input.services || []).filter((item) => String(item || "").trim()).slice(0, 8).map((service) => {
          const detail = (input.serviceDetails || []).find((entry) => entry.title.trim().toLowerCase() === service.trim().toLowerCase());
          return { title: generatedServiceTitle(service), description: String(detail?.description || "").trim() };
        });
        configured.content = {
          ...configured.content,
          specialistNicheExperience: createSpecialistNicheExperience(kind, input.businessName, suppliedItems),
        };
      }
      const sourceVariant = input.sourceDriven
        ? sectionType === "hero"
          ? (blueprintPage.slug === "" ? (input.preferredHeroVariant || "source_brand_hero") : "page_masthead")
          : sectionType === "services"
            ? "source_services"
            : sectionType === "about"
              ? "source_about"
              : sectionType === "testimonials"
                ? "source_testimonials"
                : sectionType === "team"
                  ? ((input.teamMembers || []).length === 1 ? "founder_story" : "editorial_people")
                : sectionType === "proof"
                  ? "trust_strip"
                : sectionType === "faq"
                  ? "source_faq"
                  : sectionType === "contact"
                    ? "source_contact"
                    : sectionType === "cta"
                      ? "brand_band"
                      : undefined
        : undefined;
      const variant =
        sourceVariant
        || (sectionType === "proof" && (input.proofLogos?.length || 0) > 0
          ? "logo_marquee"
          : sectionType === "hero" && blueprintPage.slug === "" && input.preferredHeroVariant
            ? input.preferredHeroVariant
            : sectionType === "hero" && blueprintPage.slug !== "" && input.compactSubpageHeroes
              ? "page_masthead"
              : getVariantForMode(sectionType, profile.id, generationMode, blockIndex + (input.compositionSeed || 0), {
                  brandPersonality: input.brandPersonality,
                  businessMaturity: input.businessMaturity,
                  assetReadiness: input.assetReadiness,
                }));
      return variant
        ? {
            ...configured,
            settings: {
              ...(configured.settings || {}),
              variant,
              designProfile: profile.id,
              motionProfile: profile.motion,
              textAlign: generationMode === "fast" ? configured.settings?.textAlign : "left",
              ...(input.sourceDriven ? { sourceDriven: true } : {}),
            },
          }
        : configured;
    });

    return {
      id: generateId(),
      title: blueprintPage.name,
      slug: blueprintPage.slug,
      sections,
      seo: {
        title: blueprintPage.seoTitle.replace("{businessName}", input.businessName),
        description: blueprintPage.metaDescription
          .replace("{targetCustomer}", input.targetCustomer || "local customers")
          .replace("{location}", input.location || "your area"),
        keywords: [input.businessName, input.mainService, input.location, nicheName].filter(Boolean) as string[],
      },
    };
  });
};

export const buildNavigationPreview = (input: Pick<BlueprintBusinessInput, "nicheId" | "nicheName" | "plan" | "maxPages">) => {
  const template = getNicheTemplateById(input.nicheId);
  const nicheName = input.nicheName || template?.industry || template?.category || template?.name || input.nicheId;
  return getBlueprint(nicheName, input.plan, input.maxPages, input.nicheId).pages.slice(0, getPlanPageLimit(input.plan, input.maxPages));
};

const APPROVED_WEBSITE_STYLES = new Set<NonNullable<Website["theme"]["style"]>>([
  "modern",
  "neumorphic",
  "glassmorphic",
  "brutalist",
  "editorial",
  "action",
  "immersive",
  "authority",
  "corporate",
  "prestige",
  "luxury_dark",
]);

const normalizeBlueprintWebsiteStyle = (style?: string): NonNullable<Website["theme"]["style"]> => {
  const candidate = String(style || "").trim() as NonNullable<Website["theme"]["style"]>;
  return APPROVED_WEBSITE_STYLES.has(candidate) ? candidate : "modern";
};

export const getBlueprintTheme = (
  nicheId?: string,
  generationMode: WebsiteGenerationMode = "fast",
  intent?: {
    brandPersonality?: BrandPersonality;
    businessMaturity?: BusinessMaturity;
    assetReadiness?: AssetReadiness;
  },
): Website["theme"] => {
  const template = getNicheTemplateById(nicheId);
  const baseTheme = template?.theme || {
    primaryColor: "#4f46e5",
    secondaryColor: "#ffffff",
    fontFamily: "'Inter', sans-serif",
    style: "modern",
  };
  const profile = resolveDesignProfileForMode(generationMode, template?.category || template?.name, undefined, intent);
  const baseStyle = normalizeBlueprintWebsiteStyle(baseTheme.style);
  return {
    ...baseTheme,
    style: generationMode === "fast" ? baseStyle : profile.defaultStyle,
    fontFamily: generationMode === "fast" ? baseTheme.fontFamily : profile.bodyFont,
    displayFont: profile.displayFont,
    bodyFont: profile.bodyFont,
    designProfile: profile.id,
    typographyProfile: profile.typography,
    spacingProfile: profile.spacing,
    layoutDensity: profile.spacing,
    motionProfile: profile.motion,
    imageProfile: profile.imageTreatment,
    generationMode,
    brandPersonality: intent?.brandPersonality,
    businessMaturity: intent?.businessMaturity,
    assetReadiness: intent?.assetReadiness,
  };
};

export const getBlueprintSeo = (input: BlueprintBusinessInput) => {
  const template = getNicheTemplateById(input.nicheId);
  const nicheName = input.nicheName || template?.category || template?.name || "Business";
  const service = input.mainService || nicheName;
  const location = input.location || "Local Area";

  return {
    title: `${input.businessName} | ${service} in ${location}`,
    description:
      input.description ||
      `${input.businessName} helps ${input.targetCustomer || "customers"} with ${service} in ${location}.`,
    keywords: [input.businessName, service, location, nicheName].filter(Boolean),
    businessType: inferBlueprintNiche(nicheName) === "restaurant" ? "Restaurant" : "LocalBusiness",
    region: location,
    placename: location,
    brandVoice: input.tone || "Professional",
  };
};

export const createPlanLimitUpgradeMessage = (plan: WebsitePlanId) =>
  "You've reached your page limit. Upgrade to unlock more pages and grow your website.";

export const getPlanUpgradeValue = (plan: WebsitePlanId, maxPages?: number) => {
  const blueprintPlan = resolveBlueprintPlan(plan, maxPages);
  return UPGRADE_MESSAGES[blueprintPlan];
};

export const getReadablePlanName = (plan: WebsitePlanId) =>
  plan === "starter" ? "Managed Website" : plan === "business" ? "Website Growth" : "Growth Partner";

export const getSectionBlockLabel = (block: SectionBlockType) => startCase(block);
