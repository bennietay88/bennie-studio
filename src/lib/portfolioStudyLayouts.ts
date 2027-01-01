export const PORTFOLIO_STUDY_LAYOUTS = {
  "the-willow-house": "stay-editorial",
  "forge-industrial-solutions": "industrial",
  "bloom-and-root-florist": "botanical",
  "peak-performance-studio": "movement",
  "vaultcloud-saas": "saas",
  "copperline-automotive": "automotive",
  "little-makers-lab": "playful",
  "terra-landscape-works": "landscape",
} as const;

export type PortfolioStudyLayout = (typeof PORTFOLIO_STUDY_LAYOUTS)[keyof typeof PORTFOLIO_STUDY_LAYOUTS] | "editorial-default";

export function portfolioStudyLayout(id:string):PortfolioStudyLayout {
  return PORTFOLIO_STUDY_LAYOUTS[id as keyof typeof PORTFOLIO_STUDY_LAYOUTS] || "editorial-default";
}
