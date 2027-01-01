import type { WorkSample } from "../../lib/unifiedPortfolioStudies";

export const FLAGSHIP_IDS = ["renovation-consultation-funnel","professional-service-consultation-funnel","clinic-booking-funnel","citrine-neighbourhood-cafe","northstar-learning-academy","bloom-and-root-florist"] as const;
export type WebsiteType = "Service & enquiry" | "Booking & reservation" | "Online shop" | "Portfolio & listings" | "Software & agency";
export const WEBSITE_TYPES: WebsiteType[] = ["Service & enquiry","Booking & reservation","Online shop","Portfolio & listings","Software & agency"];
export function websiteType(sample: WorkSample): WebsiteType {
 if (sample.id === "bloom-and-root-florist") return "Online shop";
 if (sample.category === "Healthcare" || sample.category === "Hospitality" || sample.category === "Education" || sample.id === "peak-performance-studio") return "Booking & reservation";
 if (sample.category === "Interiors" || sample.id === "kinfolk-property-group") return "Portfolio & listings";
 if (sample.category === "Technology") return "Software & agency";
 return "Service & enquiry";
}
export function flagshipRank(sample: WorkSample): number { const i = FLAGSHIP_IDS.findIndex(id => id === sample.id); return i === -1 ? 99 : i; }

/** Live demos are deliberately curated; archived designs retain their case study URLs. */
export const ACTIVE_DEMO_IDS = [...FLAGSHIP_IDS, "ledgerline-advisory", "aurelia-skin-studio", "harbor-law-partners", "kinfolk-property-group", "form-and-field-architecture", "solace-physiotherapy", "arcana-creative-agency", "the-willow-house", "forge-industrial-solutions", "peak-performance-studio", "vaultcloud-saas", "copperline-automotive", "little-makers-lab", "terra-landscape-works"] as const;
export const DEMO_PAGES: Record<string, readonly string[]> = {
  "ledgerline-advisory": ["home","services","process","contact"],
  "aurelia-skin-studio": ["home","services","care","contact"],
  "harbor-law-partners": ["home","expertise","process","contact"],
  "renovation-consultation-funnel": ["home", "services", "gallery", "contact"],
  "professional-service-consultation-funnel": ["home", "services", "approach", "contact"],
  "clinic-booking-funnel": ["home", "services", "first-visit", "contact"],
  "citrine-neighbourhood-cafe": ["home", "menu", "visit"],
  "northstar-learning-academy": ["home", "programmes", "trial"],
  "bloom-and-root-florist": ["home", "shop", "bag"],
  "kinfolk-property-group": ["home", "listings", "property", "viewing"],
  "form-and-field-architecture":["home","projects","approach","studio","contact"],
  "solace-physiotherapy":["home","care","first-visit","practitioners","contact"],
  "arcana-creative-agency":["home","work","capabilities","studio","contact"],
  "the-willow-house":["home","rooms","stay","contact"],
  "forge-industrial-solutions":["home","capabilities","projects","contact"],
  "peak-performance-studio":["home","programmes","approach","contact"],
  "vaultcloud-saas":["home","platform","use-cases","contact"],
  "copperline-automotive":["home","services","workshop","contact"],
  "little-makers-lab":["home","workshops","parent-guide","contact"],
  "terra-landscape-works":["home","projects","services","contact"]
};
export function isActiveDemo(id:string) { return ACTIVE_DEMO_IDS.some(value=>value===id); }
export const ARCHIVED_DEMO_IDS: readonly string[] = [];
export type DemoStatus = "draft"|"published"|"archived";
export function demoStatus(id:string): DemoStatus { return isActiveDemo(id) ? "published" : ARCHIVED_DEMO_IDS.some(value=>value===id) ? "archived" : "draft"; }
export type DemoControls=Record<string,{visible:boolean;displayOrder:number;featured:boolean}>;
export function activeStudies(samples:WorkSample[],controls?:DemoControls){
 return samples.filter(item=>isActiveDemo(item.id)&&controls?.[item.id]?.visible!==false).sort((a,b)=>Number(controls?.[b.id]?.featured===true)-Number(controls?.[a.id]?.featured===true)||(controls?.[a.id]?.displayOrder??flagshipRank(a)*10)-(controls?.[b.id]?.displayOrder??flagshipRank(b)*10)||flagshipRank(a)-flagshipRank(b));
}
