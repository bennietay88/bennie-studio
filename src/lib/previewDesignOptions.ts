import type { Website } from "../types";
import { DESIGN_PROFILES } from "../constants/designProfiles.js";
import { DESIGN_PACKS, DESIGN_PACK_LIST, type DesignPackId } from "./designPacks.js";

export const PREVIEW_DESIGN_DIRECTION_LIMIT = 3;

export const PREMIUM_HERO_COMPOSITIONS = [
  { id: "hero_arch_frame", label: "Arch Frame", description: "An editorial arch with a refined image frame." },
  { id: "hero_diagonal_cut", label: "Diagonal Cut", description: "A high-contrast split composition with a dramatic image crop." },
  { id: "hero_gradient_statement", label: "Gradient Statement", description: "An oversized statement hero with layered brand atmosphere." },
  { id: "hero_asymmetric_float", label: "Asymmetric Float", description: "A layered editorial image treatment with asymmetric balance." },
] as const;

export type PremiumHeroCompositionId = (typeof PREMIUM_HERO_COMPOSITIONS)[number]["id"];

type CapabilityOption = {
  id: string;
  label: string;
  description: string;
  patch: Partial<Website["theme"]>;
};

export type PremiumDesignCapabilityId = "typography" | "section-rhythm" | "image-treatment" | "motion";

type PremiumDesignCapability = {
  id: PremiumDesignCapabilityId;
  label: string;
  description: string;
  options: CapabilityOption[];
};

export const PREMIUM_DESIGN_CAPABILITIES: PremiumDesignCapability[] = [
  {
    id: "typography",
    label: "Typography pairing",
    description: "Choose a display and body-font pairing with clear hierarchy and comfortable reading.",
    options: [
      { id: "luxury_editorial", label: "Editorial serif", description: "Expressive editorial headlines with a calm sans-serif reading font.", patch: { typographyProfile: "luxury_editorial", displayFont: "Fraunces, serif", bodyFont: "Inter, sans-serif", fontFamily: "Inter, sans-serif" } },
      { id: "architectural", label: "Architectural", description: "Precise geometric headlines with a neutral, highly legible body font.", patch: { typographyProfile: "architectural", displayFont: "Space Grotesk, sans-serif", bodyFont: "Inter, sans-serif", fontFamily: "Inter, sans-serif" } },
      { id: "modern_professional", label: "Modern professional", description: "A consistent sans-serif system for clear, contemporary business communication.", patch: { typographyProfile: "modern_professional", displayFont: "Inter, sans-serif", bodyFont: "Inter, sans-serif", fontFamily: "Inter, sans-serif" } },
      { id: "friendly_humanist", label: "Warm humanist", description: "Warm expressive headings paired with an approachable, open reading face.", patch: { typographyProfile: "friendly_humanist", displayFont: "Fraunces, serif", bodyFont: "Plus Jakarta Sans, sans-serif", fontFamily: "Plus Jakarta Sans, sans-serif" } },
      { id: "bold_contemporary", label: "Bold contemporary", description: "Confident display typography with a clean body font for fast scanning.", patch: { typographyProfile: "bold_contemporary", displayFont: "Outfit, sans-serif", bodyFont: "Inter, sans-serif", fontFamily: "Inter, sans-serif" } },
      { id: "authority", label: "Trusted authority", description: "A measured serif headline and readable humanist sans-serif for professional services.", patch: { typographyProfile: "authority", displayFont: "'Source Serif 4', serif", bodyFont: "'Source Sans 3', sans-serif", fontFamily: "'Source Sans 3', sans-serif" } },
      { id: "premium_corporate", label: "Premium corporate", description: "Strong modern headlines and understated body typography for established brands.", patch: { typographyProfile: "premium_corporate", displayFont: "Space Grotesk, sans-serif", bodyFont: "Inter, sans-serif", fontFamily: "Inter, sans-serif" } },
    ],
  },
  {
    id: "section-rhythm",
    label: "Section rhythm",
    description: "Adjust page pacing, whitespace and the relationship between major content blocks.",
    options: [
      { id: "compact", label: "Compact", description: "Tighter pacing for focused, information-rich service pages.", patch: { spacingProfile: "compact", layoutDensity: "compact" } },
      { id: "balanced", label: "Balanced", description: "A measured balance of content density and breathing room.", patch: { spacingProfile: "balanced", layoutDensity: "balanced" } },
      { id: "editorial", label: "Editorial", description: "More deliberate section breaks and an article-like reading rhythm.", patch: { spacingProfile: "editorial", layoutDensity: "editorial" } },
      { id: "immersive", label: "Immersive", description: "Generous space and larger visual moments for a more premium feel.", patch: { spacingProfile: "immersive", layoutDensity: "immersive" } },
    ],
  },
  {
    id: "image-treatment",
    label: "Image treatment",
    description: "Set the visual character of photography and image-led sections.",
    options: [
      { id: "editorial", label: "Editorial", description: "Considered crops, softer grading and a magazine-like image presence.", patch: { imageProfile: "editorial" } },
      { id: "clean", label: "Clean", description: "Natural colour and clear, product-like presentation.", patch: { imageProfile: "clean" } },
      { id: "graphic", label: "Graphic", description: "More contrast and punch for bold brands and strong visual campaigns.", patch: { imageProfile: "graphic" } },
      { id: "documentary", label: "Documentary", description: "Understated, authentic imagery that puts people and real work first.", patch: { imageProfile: "documentary" } },
      { id: "organic", label: "Organic", description: "Warmer tones and a softer, human-scale visual feel.", patch: { imageProfile: "organic" } },
    ],
  },
  {
    id: "motion",
    label: "Motion",
    description: "Choose how much movement supports the experience without getting in the way.",
    options: [
      { id: "none", label: "Still", description: "No decorative motion; ideal for reduced-motion and content-first experiences.", patch: { motionProfile: "none" } },
      { id: "subtle", label: "Subtle", description: "Quiet transitions that keep the interface calm.", patch: { motionProfile: "subtle" } },
      { id: "refined", label: "Refined", description: "Restrained reveal and transition effects for a polished feel.", patch: { motionProfile: "refined" } },
      { id: "expressive", label: "Expressive", description: "More noticeable movement for confident, creative brands.", patch: { motionProfile: "expressive" } },
      { id: "cinematic", label: "Cinematic", description: "A more immersive motion language, still respecting reduced-motion settings.", patch: { motionProfile: "cinematic" } },
    ],
  },
];

export function getPreviewDesignPackIds(preferredPack?: unknown): DesignPackId[] {
  const preferred = typeof preferredPack === "string"
    && Object.prototype.hasOwnProperty.call(DESIGN_PACKS, preferredPack)
    && DESIGN_PACKS[preferredPack as DesignPackId].status === "approved"
    ? preferredPack as DesignPackId
    : undefined;
  const approved = DESIGN_PACK_LIST.filter((pack) => pack.status === "approved").map((pack) => pack.id);
  return [...new Set([...(preferred ? [preferred] : []), ...approved])].slice(0, PREVIEW_DESIGN_DIRECTION_LIMIT);
}

export function applyPremiumDesignCapability(
  website: Website,
  capabilityId: PremiumDesignCapabilityId,
  optionId: string,
): Website {
  const capability = PREMIUM_DESIGN_CAPABILITIES.find((item) => item.id === capabilityId);
  const option = capability?.options.find((item) => item.id === optionId);
  if (!option) return website;
  return {
    ...website,
    theme: {
      ...website.theme,
      ...option.patch,
    },
  };
}

export function getPremiumDesignCapabilityValue(
  website: Website,
  capabilityId: PremiumDesignCapabilityId,
): string {
  const theme = website.theme;
  const designProfile = theme.designProfile ? DESIGN_PROFILES[theme.designProfile] : undefined;
  switch (capabilityId) {
    case "typography":
      return String(theme.typographyProfile || designProfile?.typography || "modern_professional");
    case "section-rhythm":
      return String(theme.spacingProfile || theme.layoutDensity || designProfile?.spacing || "balanced");
    case "image-treatment":
      return String(theme.imageProfile || designProfile?.imageTreatment || "clean");
    case "motion":
      return String(theme.motionProfile || designProfile?.motion || "subtle");
  }
}

function isHomePage(page: Website["pages"][number]): boolean {
  return !page.slug || page.slug === "home" || page.title.trim().toLowerCase() === "home";
}

export function applyInteriorHeroComposition(
  website: Website,
  variant: PremiumHeroCompositionId,
): Website {
  const homeIndex = website.pages.findIndex(isHomePage);
  const protectedHomeIndex = homeIndex >= 0 ? homeIndex : 0;
  let changed = false;
  const pages = website.pages.map((page, index) => {
    if (index === protectedHomeIndex) return page;
    const sections = page.sections.map((section) => {
      if (section.type !== "hero") return section;
      changed = true;
      return { ...section, settings: { ...section.settings, variant } };
    });
    return sections.some((section, sectionIndex) => section !== page.sections[sectionIndex])
      ? { ...page, sections }
      : page;
  });
  return changed ? { ...website, pages } : website;
}

export function applyPremiumHeroComposition(
  website: Website,
  variant: PremiumHeroCompositionId,
): Website {
  let changed = false;
  const pages = website.pages.map((page) => {
    const sections = page.sections.map((section) => {
      if (section.type !== "hero") return section;
      changed = true;
      return { ...section, settings: { ...section.settings, variant } };
    });
    return sections.some((section, index) => section !== page.sections[index])
      ? { ...page, sections }
      : page;
  });
  return changed ? { ...website, pages } : website;
}

export function getPremiumHeroComposition(website: Website): PremiumHeroCompositionId | null {
  const homePage = website.pages.find(isHomePage) || website.pages[0];
  const variant = homePage?.sections.find((section) => section.type === "hero")?.settings?.variant;
  return PREMIUM_HERO_COMPOSITIONS.some((composition) => composition.id === variant)
    ? variant as PremiumHeroCompositionId
    : null;
}
