import type { Website, WebsiteSection } from "../types";
import { APPROVED_VARIANTS, DESIGN_PROFILES, type DesignProfileId } from "../constants/designProfiles.js";
import { contrastRatio, pickReadableTextColor } from "./colorContrast.js";
import { applyDesignDirection, type DesignDirection } from "./designDirector.js";

/**
 * Design packs are stable, reviewable visual recipes layered onto the existing
 * renderer. Content, verified claims, contact details and publishing remain
 * owned by the website; switching a pack never generates fabricated evidence.
 */
export type DesignPackId = "conversion_local" | "editorial_authority" | "organic_human" | "luxury_editorial" | "swiss_minimal" | "enterprise_corporate" | "technology_product" | "bold_creative" | "clinical_authority" | "creative_portfolio" | "hospitality_editorial" | "product_showcase" | "kinfolk_property" | "form_field_architecture" | "solace_physiotherapy" | "arcana_creative";
export type DesignPackStatus = "approved" | "candidate" | "retired";
export type DesignPack = {
  id: DesignPackId;
  version: string;
  status: DesignPackStatus;
  label: string;
  description: string;
  bestFor: string[];
  profile: DesignProfileId;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  imageTreatment: "clean" | "editorial" | "organic";
  motion: "none" | "subtle" | "refined";
  sections: Partial<Record<keyof typeof APPROVED_VARIANTS, string>>;
  notes: string[];
  sources: string[];
};

export const DESIGN_PACKS: Record<DesignPackId, DesignPack> = {
  conversion_local: {
    id: "conversion_local", version: "1.1.0", status: "approved",
    label: "Conversion-First Local", description: "Mobile-first service clarity, obvious enquiry paths and credible local trust.",
    bestFor: ["Local Services", "Renovation", "Trades", "Home Services", "Electrician"],
    profile: "modern_minimal", primaryColor: "#175D70", secondaryColor: "#EDF5F6",
    fontFamily: "Inter, sans-serif", imageTreatment: "clean", motion: "subtle",
    sections: { hero: "service_conversion", services: "editorial_list", proof: "trust_strip",
      testimonials: "review_grid", cta: "consultation", faq: "accordion", features: "bento" },
    notes: ["Prioritise phone and enquiry CTAs", "Use approved reviews only", "Show real service areas"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  editorial_authority: {
    id: "editorial_authority", version: "1.1.0", status: "approved",
    label: "Editorial Authority", description: "Quiet typography-led credibility with measured spacing and founder or practitioner proof.",
    bestFor: ["Consultant", "Legal", "Corporate", "Professional Services", "Clinic / Healthcare"],
    profile: "trust_authority", primaryColor: "#243F53", secondaryColor: "#F1EFE9",
    fontFamily: "'Source Sans 3', sans-serif", imageTreatment: "editorial", motion: "subtle",
    sections: { hero: "editorial_split", services: "editorial_list", about: "founder_feature",
      proof: "certification_strip", testimonials: "editorial_quote", cta: "editorial", faq: "two_column" },
    notes: ["Preserve credentials and practice identity", "Do not invent qualifications", "Use real people when provided"],
    sources: ["https://www.w3.org/WAI/WCAG22/quickref/", "https://web.dev/vitals/"],
  },
  organic_human: {
    id: "organic_human", version: "1.1.0", status: "approved",
    label: "Organic Human", description: "Warm editorial rhythm, approachable presentation and authentic people or product imagery.",
    bestFor: ["Wellness", "Education", "Restaurant", "Hospitality", "Beauty", "Community"],
    profile: "craft_organic", primaryColor: "#41634E", secondaryColor: "#F4F1E6",
    fontFamily: "Plus Jakarta Sans, sans-serif", imageTreatment: "organic", motion: "refined",
    sections: { hero: "media_split", services: "alternating", about: "editorial_story",
      features: "media_cards", testimonials: "featured", cta: "minimal", gallery: "masonry" },
    notes: ["Use genuine customer photography", "Keep booking/enquiry path readable", "Avoid decorative animation"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  luxury_editorial: {
    id: "luxury_editorial", version: "1.1.0", status: "approved", label: "Luxury Editorial", description: "Luxury Editorial composition with distinct hero, service and proof treatments.",
    bestFor: ["Interior design","Luxury property","Boutique"], profile: "editorial_luxury", primaryColor: "#342D25", secondaryColor: "#F6F0E6", fontFamily: DESIGN_PROFILES.editorial_luxury.bodyFont,
    imageTreatment: "editorial", motion: "refined",
    sections: {"hero":"full_bleed_editorial","services":"alternating","about":"editorial_story","testimonials":"editorial_quote","cta":"full_bleed","gallery":"masonry","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  swiss_minimal: {
    id: "swiss_minimal", version: "1.1.0", status: "approved", label: "Swiss Minimalist", description: "Swiss Minimalist composition with distinct hero, service and proof treatments.",
    bestFor: ["Consulting","Architecture","Professional services"], profile: "modern_minimal", primaryColor: "#1D272B", secondaryColor: "#F4F5F2", fontFamily: DESIGN_PROFILES.modern_minimal.bodyFont,
    imageTreatment: "clean", motion: "none",
    sections: {"hero":"minimal_statement","services":"minimal","about":"split_media_left","testimonials":"featured","cta":"minimal","gallery":"horizontal","features":"capability_matrix","faq":"accordion","proof":"certification_strip"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  enterprise_corporate: {
    id: "enterprise_corporate", version: "1.1.0", status: "approved", label: "Enterprise Corporate", description: "Enterprise Corporate composition with distinct hero, service and proof treatments.",
    bestFor: ["Corporate","B2B","Industrial"], profile: "brand_corporate", primaryColor: "#163052", secondaryColor: "#EAF1F7", fontFamily: DESIGN_PROFILES.brand_corporate.bodyFont,
    imageTreatment: "editorial", motion: "subtle",
    sections: {"hero":"brand_media","services":"brand_families","about":"split_media_right","testimonials":"featured","cta":"brand_band","gallery":"case_study","features":"bento","faq":"media_accordion","proof":"trust_strip"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  technology_product: {
    id: "technology_product", version: "1.1.0", status: "approved", label: "Technology & SaaS", description: "Technology & SaaS composition with distinct hero, service and proof treatments.",
    bestFor: ["Software","SaaS","Technology"], profile: "brand_corporate", primaryColor: "#332C75", secondaryColor: "#F0EEFF", fontFamily: DESIGN_PROFILES.brand_corporate.bodyFont,
    imageTreatment: "clean", motion: "refined",
    sections: {"hero":"statement_media","services":"image_grid","about":"split_media_left","testimonials":"review_grid","cta":"consultation","gallery":"case_study","features":"media_cards","faq":"editorial","proof":"metrics"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  bold_creative: {
    id: "bold_creative", version: "1.1.0", status: "approved", label: "Bold Contemporary", description: "Bold Contemporary composition with distinct hero, service and proof treatments.",
    bestFor: ["Fitness","Creative agency","Events"], profile: "bold_contemporary", primaryColor: "#292314", secondaryColor: "#F6EAB4", fontFamily: DESIGN_PROFILES.bold_contemporary.bodyFont,
    imageTreatment: "clean", motion: "refined",
    sections: {"hero":"full_bleed","services":"alternating","about":"split_media_right","testimonials":"proof_wall","cta":"brand_band","gallery":"horizontal","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  clinical_authority: {
    id: "clinical_authority", version: "1.1.0", status: "approved", label: "Clinical Authority", description: "Clinical Authority composition with distinct hero, service and proof treatments.",
    bestFor: ["Dental","Medical","Healthcare"], profile: "trust_authority", primaryColor: "#20515A", secondaryColor: "#EDF7F6", fontFamily: DESIGN_PROFILES.trust_authority.bodyFont,
    imageTreatment: "clean", motion: "subtle",
    sections: {"hero":"editorial_split","services":"image_grid","about":"founder_feature","testimonials":"featured","cta":"consultation","gallery":"case_study","features":"capability_matrix","faq":"accordion","proof":"certification_strip"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  creative_portfolio: {
    id: "creative_portfolio", version: "1.1.0", status: "approved", label: "Creative Portfolio", description: "Creative Portfolio composition with distinct hero, service and proof treatments.",
    bestFor: ["Photography","Design","Personal brand"], profile: "editorial_luxury", primaryColor: "#392D39", secondaryColor: "#F6EDF4", fontFamily: DESIGN_PROFILES.editorial_luxury.bodyFont,
    imageTreatment: "editorial", motion: "refined",
    sections: {"hero":"statement_media","services":"editorial_list","about":"editorial_story","testimonials":"editorial_quote","cta":"editorial","gallery":"masonry","features":"bento","faq":"media_accordion","proof":"trust_strip"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  hospitality_editorial: {
    id: "hospitality_editorial", version: "1.1.0", status: "approved", label: "Premium Hospitality", description: "Premium Hospitality composition with distinct hero, service and proof treatments.",
    bestFor: ["Restaurant","Hotel","Catering"], profile: "craft_organic", primaryColor: "#4A392B", secondaryColor: "#F7EDE0", fontFamily: DESIGN_PROFILES.craft_organic.bodyFont,
    imageTreatment: "organic", motion: "refined",
    sections: {"hero":"full_bleed_editorial","services":"image_grid","about":"split_media_right","testimonials":"slider","cta":"full_bleed","gallery":"horizontal","features":"media_cards","faq":"editorial","proof":"metrics"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  product_showcase: {
    id: "product_showcase", version: "1.1.0", status: "approved", label: "Product Showcase", description: "Product Showcase composition with distinct hero, service and proof treatments.",
    bestFor: ["Boutique","Retail","Florist"], profile: "modern_minimal", primaryColor: "#3E312C", secondaryColor: "#F7F2EC", fontFamily: DESIGN_PROFILES.modern_minimal.bodyFont,
    imageTreatment: "clean", motion: "subtle",
    sections: {"hero":"media_split","services":"alternating","about":"split_media_left","testimonials":"review_grid","cta":"minimal","gallery":"masonry","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes: ["Use approved business facts and supplied imagery", "Review desktop and mobile before publishing"],
    sources: ["https://web.dev/vitals/", "https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  kinfolk_property: {
    id:"kinfolk_property",version:"1.0.0",status:"approved",
    label:"Kinfolk Property",description:"Boutique property storytelling with editorial photography, neighbourhood context and a considered listing journey.",
    bestFor:["Real Estate","Property","Estate Agency","Property Advisory"],profile:"editorial_luxury",
    primaryColor:"#233128",secondaryColor:"#F1F0E8",fontFamily:"'Lora', serif",imageTreatment:"editorial",motion:"refined",
    sections:{"hero":"full_bleed_editorial","services":"alternating","about":"editorial_story","testimonials":"editorial_quote","cta":"full_bleed","gallery":"masonry","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes:["Use only authorised listing information, accurate availability and approved property photography.","Label sample listing content clearly until connected to verified live inventory.","Review enquiry routing and local property advertising requirements before publication."],
    sources:["https://web.dev/vitals/","https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  form_field_architecture: {
    id:"form_field_architecture",version:"1.0.0",status:"approved",
    label:"Form & Field Architecture",description:"Quiet architectural editorial with deliberate whitespace, material-led imagery and project narratives.",
    bestFor:["Architecture","Interior Design","Interiors","Spatial Design"],profile:"editorial_luxury",
    primaryColor:"#302E29",secondaryColor:"#F3F0E8",fontFamily:"'Lora', serif",imageTreatment:"editorial",motion:"subtle",
    sections:{"hero":"full_bleed_editorial","services":"alternating","about":"editorial_story","testimonials":"editorial_quote","cta":"full_bleed","gallery":"masonry","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes:["Prioritise genuine, permissioned project photography and accurate project attribution.","Preserve project authorship and distinguish concept work from commissioned work.","Review responsive image crops, contrast and enquiry clarity before publication."],
    sources:["https://web.dev/vitals/","https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  solace_physiotherapy: {
    id:"solace_physiotherapy",version:"1.0.0",status:"approved",
    label:"Solace Physio",description:"Calm, accessible clinical presentation that makes care options, practitioner information and first-visit steps easy to understand.",
    bestFor:["Physiotherapy","Rehabilitation","Sports Recovery","Health & Wellness"],profile:"trust_authority",
    primaryColor:"#285D55",secondaryColor:"#EFF6F1",fontFamily:"'Source Sans 3', sans-serif",imageTreatment:"editorial",motion:"subtle",
    sections:{"hero":"editorial_split","services":"image_grid","about":"founder_feature","testimonials":"featured","cta":"consultation","gallery":"case_study","features":"capability_matrix","faq":"accordion","proof":"certification_strip"},
    notes:["Use only clinician-approved treatment descriptions and verified practitioner credentials.","Do not promise recovery outcomes or imply clinical efficacy without substantiation.","Ensure appointment and accessibility information is current before publication."],
    sources:["https://web.dev/vitals/","https://www.w3.org/WAI/WCAG22/quickref/"],
  },
  arcana_creative: {
    id:"arcana_creative",version:"1.0.0",status:"approved",
    label:"Arcana Creative",description:"Expressive, high-contrast creative studio direction with bold typography, work-led composition and a clear brief path.",
    bestFor:["Creative Agency","Brand Studio","Design Studio","Campaigns"],profile:"bold_contemporary",
    primaryColor:"#20162D",secondaryColor:"#F3EDFF",fontFamily:"Outfit, sans-serif",imageTreatment:"clean",motion:"refined",
    sections:{"hero":"full_bleed","services":"alternating","about":"split_media_right","testimonials":"proof_wall","cta":"brand_band","gallery":"horizontal","features":"editorial_strip","faq":"two_column","proof":"logo_wall"},
    notes:["Use permissioned work samples and accurately describe each project contribution.","Keep motion purposeful and ensure the enquiry path remains accessible.","Do not invent client names, awards, results or testimonials."],
    sources:["https://web.dev/vitals/","https://www.w3.org/WAI/WCAG22/quickref/"],
  },
};
export const DESIGN_PACK_LIST = Object.values(DESIGN_PACKS);
export const DESIGN_PACK_SELECTION_IDS = ["auto", ...DESIGN_PACK_LIST.map((pack) => pack.id)] as ["auto", ...DesignPackId[]];

const SECTION_ALIASES: Record<string, keyof typeof APPROVED_VARIANTS> = {
  service: "services", services: "services", testimonial: "testimonials", testimonials: "testimonials",
  feature: "features", features: "features", contact_cta: "cta", call_to_action: "cta",
};
export function sectionVariantForPack(section: WebsiteSection, pack: DesignPack): string | undefined {
  const type = String(section.type || "").toLowerCase();
  const key = (SECTION_ALIASES[type] || type) as keyof typeof APPROVED_VARIANTS;
  const suggested = pack.sections[key];
  const allowed = APPROVED_VARIANTS[key] as readonly string[] | undefined;
  return suggested && allowed?.includes(suggested) ? suggested : undefined;
}
export function recommendDesignPack(input: { industry?: string; goal?: string; personality?: string }): {
  pack: DesignPack; rationale: string[];
} {
  const signal = [input.industry, input.goal, input.personality].filter(Boolean).join(" ").toLowerCase();
  if (/real estate|property|estate agent|realtor/.test(signal)) return {pack:DESIGN_PACKS.kinfolk_property,rationale:["Use a listing-first editorial journey with neighbourhood context.","Keep availability and property details tied to verified inventory."]};
  if (/architecture|interior design|interiors|spatial design/.test(signal)) return {pack:DESIGN_PACKS.form_field_architecture,rationale:["Lead with project imagery and a restrained architectural rhythm.","Preserve real project authorship and approved photography."]};
  if (/physio|physiotherapy|rehabilitation|sports recovery/.test(signal)) return {pack:DESIGN_PACKS.solace_physiotherapy,rationale:["Prioritise accessible treatment information and practitioner trust.","Keep clinical claims and credentials evidence-led."]};
  if (/creative agency|brand studio|design studio|campaign design/.test(signal)) return {pack:DESIGN_PACKS.arcana_creative,rationale:["Use expressive typography and work-led project storytelling.","Keep motion purposeful and the brief path clear."]};
  if (/software|saas|it support|it services|technology/.test(signal)) return {pack: DESIGN_PACKS.technology_product,rationale:["Explain solutions and route customers to a demo."]};
  if (/restaurant|cafe|hospitality|catering|hotel/.test(signal)) return {pack: DESIGN_PACKS.hospitality_editorial,rationale:["Lead with the experience and a clear reservation or enquiry path."]};
  if (/photograph|portfolio|creative agency/.test(signal)) return {pack: DESIGN_PACKS.creative_portfolio,rationale:["Show actual work and invite a project enquiry."]};
  if (/boutique|retail|florist/.test(signal)) return {pack: DESIGN_PACKS.product_showcase,rationale:["Showcase products without inventing commerce availability."]};
  if (/interior design|luxury|architect/.test(signal)) return {pack: DESIGN_PACKS.luxury_editorial,rationale:["Use deliberate editorial photography and hierarchy."]};
  if (/dental|dentist|clinic|medical|healthcare/.test(signal)) {
    return { pack: DESIGN_PACKS.clinical_authority, rationale: ["Clinical trust, practitioner clarity and accessible treatment information take priority.", "Keep credentials, outcomes and patient proof strictly evidence-led."] };
  }
  if (/law|legal|consult|account|corporate|professional|authority|trust/.test(signal)) {
    return { pack: DESIGN_PACKS.editorial_authority, rationale: ["Professional credibility and clarity are primary.", "Editorial proof works better than decorative effects."] };
  }
  if (/wellness|beauty|spa|education|tuition|school|restaurant|cafe|hospitality|friendly|organic/.test(signal)) {
    return { pack: DESIGN_PACKS.organic_human, rationale: ["Human connection and imagery are important.", "A warm visual direction supports approachability."] };
  }
  return { pack: DESIGN_PACKS.conversion_local, rationale: ["Fast enquiry access matters most for a service business.", "A clean, mobile-first structure reduces friction."] };
}
const PACK_VARIANT_STUDIES: Partial<Record<keyof typeof APPROVED_VARIANTS, readonly string[]>> = {
  hero: ["editorial_split", "statement_media", "full_bleed_editorial", "brand_media", "media_split", "hero_arch_frame", "hero_asymmetric_float", "full_bleed", "minimal_statement", "service_conversion"],
  services: ["editorial_list", "alternating", "image_grid", "brand_families", "minimal", "cards"],
  about: ["editorial_story", "split_media_left", "split_media_right", "founder_feature"],
  features: ["editorial_strip", "media_cards", "bento", "capability_matrix"],
  benefits: ["editorial_values", "numbered_principles", "icon_grid"],
  proof: ["trust_strip", "certification_strip", "logo_wall", "metrics", "logo_marquee"],
  team: ["editorial_people", "founder_story", "leadership_grid"],
  testimonials: ["editorial_quote", "featured", "slider", "review_grid", "proof_wall"],
  cta: ["editorial", "brand_band", "consultation", "minimal", "full_bleed"],
  faq: ["two_column", "editorial", "media_accordion", "accordion"],
  gallery: ["masonry", "horizontal", "case_study", "before_after"],
};

export function designPackVariantChoices(section: WebsiteSection, pack: DesignPack): string[] {
  const preferred = sectionVariantForPack(section, pack);
  if (!preferred) return [];
  const type = String(section.type || "").toLowerCase();
  const key = (SECTION_ALIASES[type] || type) as keyof typeof APPROVED_VARIANTS;
  const allowed = APPROVED_VARIANTS[key] as readonly string[] | undefined;
  if (!allowed) return [preferred];
  const study = PACK_VARIANT_STUDIES[key] || allowed;
  return [preferred, ...study.filter((variant) => variant !== preferred && allowed.includes(variant))];
}

export function applyDesignPack(website: Website, packId: DesignPackId, variation = 0): Website {
  const pack = DESIGN_PACKS[packId];
  if (!pack || pack.status !== "approved") throw new Error("Design pack is not approved.");
  const profile = DESIGN_PROFILES[pack.profile];
  const variantIndex = Number.isFinite(variation) ? Math.abs(Math.floor(variation)) : 0;
  const pages = website.pages.map(page => ({
    ...page,
    sections: page.sections.map(section => {
      // Source-driven layouts use evidence-aware renderers. Never replace
      // their protected hero or specialist source variants with pack presets.
      if (website.theme?.sourceDriven && (section.type === "hero" || String(section.settings?.variant || "").startsWith("source_"))) return section;
      if (section.type === "hero" && page.slug && page.slug !== "home") return { ...section, settings: { ...section.settings, variant:"page_masthead" } };
      const choices = designPackVariantChoices(section, pack);
      const variant = choices.length ? choices[variantIndex % Math.min(4, choices.length)] : undefined;
      return variant ? { ...section, settings: { ...section.settings, variant } } : section;
    }),
  }));
  return {
    ...website,
    pages,
    theme: {
      ...website.theme,
      designPackId: pack.id,
      designPackVersion: pack.version,
      designProfile: pack.profile,
      typographyProfile: website.theme.sourceDriven ? website.theme.typographyProfile : profile.typography,
      spacingProfile: profile.spacing,
      layoutDensity: profile.spacing,
      motionProfile: pack.motion,
      imageProfile: pack.imageTreatment,
      style: profile.defaultStyle,
      primaryColor: website.theme.sourceDriven ? website.theme.primaryColor : pack.primaryColor,
      secondaryColor: website.theme.sourceDriven ? website.theme.secondaryColor : pack.secondaryColor,
      fontFamily: website.theme.sourceDriven ? website.theme.fontFamily : pack.fontFamily,
      displayFont: website.theme.sourceDriven ? website.theme.displayFont : profile.displayFont,
      bodyFont: website.theme.sourceDriven ? website.theme.bodyFont : profile.bodyFont,
    },
  };
}
export function assessDesignPackRelease(pack: DesignPack): string[] {
  const failures: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(pack.version)) failures.push("Use semantic versioning.");
  if (!DESIGN_PROFILES[pack.profile]) failures.push("Unknown design profile.");
  for (const [section, variant] of Object.entries(pack.sections)) {
    const allowed = APPROVED_VARIANTS[section as keyof typeof APPROVED_VARIANTS] as readonly string[] | undefined;
    if (!allowed?.includes(String(variant))) failures.push(`Unapproved ${section} variant: ${variant}`);
  }
  if (!pack.sources.length) failures.push("Document research and accessibility sources.");
  if (!pack.notes.length) failures.push("Document client asset and content constraints.");
  if (!/^#[0-9a-f]{6}$/i.test(pack.primaryColor) || !/^#[0-9a-f]{6}$/i.test(pack.secondaryColor)) failures.push("Colors must be valid six-digit hex codes.");
  else {
    if (contrastRatio(pack.primaryColor, pack.secondaryColor) < 4.5) failures.push("Foreground/background contrast must meet WCAG AA.");
    if (contrastRatio(pickReadableTextColor(pack.primaryColor), pack.primaryColor) < 4.5) failures.push("Primary button text contrast must meet WCAG AA.");
  }
  return failures;
}

/** Apply an AI-generated direction only after strict schema and allowlist validation. */
export function applyApprovedDesignDirection(website: Website, direction: DesignDirection): Website {
  const overrides: Partial<Record<string, string>> = {
    hero: direction.heroVariant,
    services: direction.servicesVariant,
    testimonials: direction.testimonialVariant,
    cta: direction.ctaVariant,
  };
  return {
    ...website,
    pages: website.pages.map(page => ({
      ...page,
      sections: page.sections.map(section => {
        if (website.theme?.sourceDriven && (section.type === "hero" || String(section.settings?.variant || "").startsWith("source_"))) return section;
        const variant = overrides[section.type];
        return variant ? { ...section, settings: { ...section.settings, variant } } : section;
      }),
    })),
    theme: {
      ...website.theme,
      ...applyDesignDirection(website.theme, direction),
      // AI customization is not the same as a pinned versioned design pack.
      designPackId: undefined,
      designPackVersion: undefined,
    },
  };
}
