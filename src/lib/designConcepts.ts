import type { Website, WebsiteSection } from "../types";
import { buildPagesFromBlueprint, getBlueprintTheme, getBlueprintSeo, type BlueprintBusinessInput } from "../constants/pageBlueprints";
import { DESIGN_PACKS, applyDesignPack, type DesignPackId } from "./designPacks";
import { assessWebsiteDesign } from "./designQa";

/** Ordered compositions, not colour swaps. Unlisted blocks retain their relative order. */
const rhythms: Partial<Record<DesignPackId, readonly string[]>> = {
  conversion_local: ["proof","services","contact","features","benefits","about","testimonials","faq"],
  editorial_authority: ["about","proof","services","team","benefits","testimonials","faq"],
  organic_human: ["about","services","features","team","testimonials","faq"],
  luxury_editorial: ["about","features","services","proof","testimonials","faq"],
  swiss_minimal: ["services","about","features","proof","faq"],
  enterprise_corporate: ["features","services","proof","about","team","blog_list","faq"],
  technology_product: ["features","benefits","services","proof","about","faq"],
  bold_creative: ["features","services","benefits","testimonials","about","faq"],
  clinical_authority: ["services","team","proof","about","testimonials","faq","appointment"],
  creative_portfolio: ["features","about","services","testimonials","faq"],
  hospitality_editorial: ["services","features","about","testimonials","faq","appointment"],
  product_showcase: ["services","features","benefits","about","testimonials","faq"],
};
export function getDesignPackId(value: unknown): DesignPackId | undefined {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DESIGN_PACKS, value)
    ? value as DesignPackId : undefined;
}
export function composeDesignConcept(website: Website, packId: DesignPackId, preserveBrand = false): Website {
  const packed = applyDesignPack(website, packId);
  const rank = rhythms[packId] || [];
  const rankSection = (section: WebsiteSection) => {
    if (section.type === "hero") return -2;
    if (section.type === "cta") return 100;
    const order = rank.indexOf(section.type);
    return order === -1 ? 80 : order;
  };
  return {
    ...packed,
    theme: website.theme.sourceDriven ? { ...website.theme, designPackId:packId, designPackVersion:packed.theme.designPackVersion } : preserveBrand ? { ...packed.theme, primaryColor: website.theme.primaryColor, secondaryColor: website.theme.secondaryColor } : packed.theme,
    // Source-driven layouts have identity/evidence constraints; preserve their sequence.
    pages: packed.pages.map((page, index) => index === 0 && !website.theme.sourceDriven
      ? { ...page, sections: [...page.sections].sort((a,b) => rankSection(a)-rankSection(b)) }
      : page),
  };
}
export function designFingerprint(website: Website): string {
  return (website.pages[0]?.sections || []).filter(s => s.isVisible !== false)
    .map(s => s.type + ":" + (s.settings?.variant || "default")).join("|");
}
/** Select only materially different, eligible candidates. Never pad with duplicates. */
export function selectDistinctConcepts<T extends {website:Website;rank:number}>(candidates:T[], eligible:(candidate:T)=>boolean, limit=3):T[] {
  const result:T[]=[];
  const seen=new Set<string>();
  for(const candidate of [...candidates].sort((a,b)=>b.rank-a.rank)){
    if(!eligible(candidate)) continue;
    const fingerprint=designFingerprint(candidate.website);
    if(seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    result.push(candidate);
    if(result.length>=limit)break;
  }
  return result;
}
export function compareDesigns(websites: Website[]) {
  const fingerprints = websites.map(designFingerprint);
  return { count: websites.length, uniqueCompositions: new Set(fingerprints).size,
    duplicateGroups: [...new Set(fingerprints)].map(f => fingerprints.map((v,i)=>v===f?i:-1).filter(i=>i>=0)).filter(g=>g.length>1),
    results: websites.map((website,index)=>({ index, fingerprint:fingerprints[index], quality:assessWebsiteDesign(website) })) };
}

type DemoBrief = { id: string; label: string; template: string; service: string; goal: string; packs: [DesignPackId, DesignPackId, DesignPackId] };
export const DESIGN_DEMO_BRIEFS: DemoBrief[] = [
  {id:"renovation",label:"Renovation contractor",template:"renovation-contractor-v1",service:"Home renovation and interior improvements",goal:"Get Quote",packs:["conversion_local","luxury_editorial","bold_creative"]},
  {id:"dental",label:"Dental clinic",template:"dental-clinic-v1",service:"Family dental care",goal:"Book Appointment",packs:["clinical_authority","editorial_authority","swiss_minimal"]},
  {id:"accounting",label:"Accounting firm",template:"accounting-firm-v1",service:"Accounting and tax advisory",goal:"Request Consultation",packs:["editorial_authority","swiss_minimal","enterprise_corporate"]},
  {id:"restaurant",label:"Restaurant",template:"restaurant-v1",service:"Seasonal dining",goal:"Reserve Table",packs:["hospitality_editorial","organic_human","luxury_editorial"]},
  {id:"software",label:"Software company",template:"saas-landing-v1",service:"Business workflow software",goal:"Book Call",packs:["technology_product","enterprise_corporate","swiss_minimal"]},
  {id:"wellness",label:"Wellness studio",template:"wellness-v1",service:"Wellness treatments",goal:"Book Appointment",packs:["organic_human","luxury_editorial","clinical_authority"]},
  {id:"photography",label:"Photographer",template:"photographer-v1",service:"Brand and portrait photography",goal:"Get Quote",packs:["creative_portfolio","bold_creative","luxury_editorial"]},
  {id:"retail",label:"Boutique retailer",template:"boutique-v1",service:"Curated lifestyle products",goal:"WhatsApp",packs:["product_showcase","luxury_editorial","organic_human"]},
  {id:"education",label:"Tuition centre",template:"tuition-centre-v1",service:"Small group tuition",goal:"Request Consultation",packs:["organic_human","bold_creative","editorial_authority"]},
  {id:"it",label:"IT services company",template:"it-support-company-v1",service:"Managed IT support",goal:"Book Call",packs:["enterprise_corporate","technology_product","conversion_local"]},
];
export function createDemoConcept(brief: DemoBrief, index: number): Website {
  const pack = brief.packs[index];
  if (!pack) throw new Error("Unknown demo concept");
  const images: Record<string,string> = {renovation:"/template-assets/flagship-renovation.jpg",dental:"/template-assets/flagship-clinic.jpg",accounting:"/template-assets/flagship-professional.jpg",wellness:"/template-assets/flagship-beauty.jpg",education:"/template-assets/flagship-education.jpg"};
  const photo = images[brief.id];
  const input: BlueprintBusinessInput = {
    businessName: brief.label + " design study", nicheId: brief.template, nicheName: brief.label,
    plan:"business", maxPages: 3, mainService:brief.service, services:[brief.service],
    location:"Service area to be confirmed", targetCustomer:"customers", ctaPreference:brief.goal,
    generationMode:"brand_led", assetReadiness:photo?"professional":"pending", compositionSeed:index,
    heroImageUrl:photo,
  };
  const website: Website = {
    id:"preview", businessId:"preview", status:"draft", updatedAt:0,
    theme:{...getBlueprintTheme(brief.template,"brand_led",{assetReadiness:photo?"professional":"pending"}),previewPurpose:"generated_preview"},
    seo:getBlueprintSeo(input), pages:buildPagesFromBlueprint(input)
  };
  return composeDesignConcept(website,pack);
}
export function createDemoMatrix() {
  return DESIGN_DEMO_BRIEFS.flatMap(brief => brief.packs.map((pack,index)=>({id:brief.id+"-"+index,brief,pack,index,website:createDemoConcept(brief,index)})));
}
