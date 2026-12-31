import type { Website } from "../types";
import { DESIGN_PACKS, DESIGN_PACK_LIST, type DesignPackId } from "./designPacks.js";

export const PREMIUM_HERO_COMPOSITIONS = [
  { id: "hero_arch_frame", label: "Arch Frame", description: "An editorial arch with a refined image frame." },
  { id: "hero_diagonal_cut", label: "Diagonal Cut", description: "A high-contrast split composition with a dramatic image crop." },
  { id: "hero_gradient_statement", label: "Gradient Statement", description: "An oversized statement hero with layered brand atmosphere." },
  { id: "hero_asymmetric_float", label: "Asymmetric Float", description: "A layered editorial image treatment with asymmetric balance." },
] as const;

export type PremiumHeroCompositionId = (typeof PREMIUM_HERO_COMPOSITIONS)[number]["id"];

export function getPreviewDesignPackIds(preferredPack?: unknown): DesignPackId[] {
  const preferred = typeof preferredPack === "string" && Object.prototype.hasOwnProperty.call(DESIGN_PACKS, preferredPack)
    ? preferredPack as DesignPackId
    : undefined;
  const approved = DESIGN_PACK_LIST.filter((pack) => pack.status === "approved").map((pack) => pack.id);
  return [...new Set([...(preferred ? [preferred] : []), ...approved])];
}

function isHomePage(page: Website["pages"][number]): boolean {
  return !page.slug || page.slug === "home" || page.title.trim().toLowerCase() === "home";
}

export function applyPremiumHeroComposition(
  website: Website,
  variant: PremiumHeroCompositionId,
): Website {
  const homeIndex = website.pages.findIndex(isHomePage);
  const targetIndex = homeIndex >= 0 ? homeIndex : 0;
  const targetPage = website.pages[targetIndex];
  if (!targetPage || !targetPage.sections.some((section) => section.type === "hero")) return website;

  return {
    ...website,
    pages: website.pages.map((page, index) => index !== targetIndex ? page : {
      ...page,
      sections: page.sections.map((section) => section.type === "hero"
        ? { ...section, settings: { ...section.settings, variant } }
        : section),
    }),
  };
}

export function getPremiumHeroComposition(website: Website): PremiumHeroCompositionId | null {
  const homePage = website.pages.find(isHomePage) || website.pages[0];
  const variant = homePage?.sections.find((section) => section.type === "hero")?.settings?.variant;
  return PREMIUM_HERO_COMPOSITIONS.some((composition) => composition.id === variant)
    ? variant as PremiumHeroCompositionId
    : null;
}
