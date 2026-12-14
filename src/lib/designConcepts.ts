import type { Website, WebsiteSection } from "../types";
import { buildPagesFromBlueprint, getBlueprintTheme, getBlueprintSeo, type BlueprintBusinessInput } from "../constants/pageBlueprints.js";
import { DESIGN_PACKS, applyDesignPack, type DesignPackId } from "./designPacks.js";
import { assessWebsiteDesign } from "./designQa.js";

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
  const images: Record<string,string> = {renovation:"/template-assets/flagship-renovation.jpg",dental:"/template-assets/flagship-clinic.jpg",accounting:"/images/case-studies/photography/accounting-firm.jpg",wellness:"/template-assets/flagship-beauty.jpg",education:"/template-assets/flagship-education.jpg",restaurant:"/images/case-studies/photography/event-planning.jpg",photography:"/images/case-studies/photography/photography-studio.jpg",retail:"/template-assets/design-study-collection.svg",software:"/template-assets/design-study-software.svg",it:"/template-assets/design-study-software.svg"};
  const copy: Record<string,{name:string;headline:string;intro:string}> = {
    renovation:{name:"Renovation Studio",headline:"Make more of your home.",intro:"Explore renovation and interior improvement services, from a single room to a larger project. Tell us what you have in mind."},
    dental:{name:"Family Dental",headline:"Dental care for the whole family.",intro:"Explore family dental services and ask about your next visit. Contact the clinic to discuss treatment options."},
    accounting:{name:"Accounting & Tax",headline:"Clarity in your business finances.",intro:"Discuss accounting and tax advisory for your business. Start with a conversation about your requirements."},
    restaurant:{name:"Seasonal Table",headline:"A table for every occasion.",intro:"Explore a seasonal dining concept and enquire about your next visit or private gathering."},
    software:{name:"Workflow Studio",headline:"Bring your work into focus.",intro:"Explore business workflow software and discuss how it could fit your team's daily processes."},
    wellness:{name:"Wellness Studio",headline:"A moment to feel restored.",intro:"Discover wellness treatments and contact the studio to discuss your needs and preferred appointment."},
    photography:{name:"Portrait Studio",headline:"Capture the moments that matter.",intro:"Explore brand and portrait photography. Tell us about the story, setting and images you want to create."},
    retail:{name:"Everyday Collection",headline:"Objects for everyday living.",intro:"Discover a curated lifestyle collection. Get in touch to ask about products and options."},
    education:{name:"Learning Studio",headline:"Make space for better learning.",intro:"Explore small-group tuition and ask about programmes, student levels and enrolment."},
    it:{name:"Managed IT",headline:"Keep your business connected.",intro:"Discuss managed IT support, your existing setup and the practical needs of your team."},
  };
  const editorial=copy[brief.id];
  const photo = images[brief.id];
  const input: BlueprintBusinessInput = {
    businessName: editorial?.name || brief.label, nicheId: brief.template, nicheName: brief.label,
    plan:"business", maxPages: 3, mainService:brief.service, services:[brief.service],
    location:"Service area to be confirmed", targetCustomer:"customers", ctaPreference:brief.goal,
    generationMode:"brand_led", assetReadiness:photo?"professional":"pending", compositionSeed:index,
    heroImageUrl:photo, heroHeadline:editorial?.headline, heroSubheadline:editorial?.intro,
  };
  const website: Website = {
    id:"preview", businessId:"preview", status:"draft", updatedAt:0,
    theme:{...getBlueprintTheme(brief.template,"brand_led",{assetReadiness:photo?"professional":"pending"}),previewPurpose:"generated_preview"},
    seo:getBlueprintSeo(input), pages:buildPagesFromBlueprint(input)
  };
  const result=composeDesignConcept(website,pack);
  const hero=result.pages[0]?.sections.find(s=>s.type==="hero");
  if(hero && photo) hero.content={...hero.content,imageAlt:brief.id==="software"||brief.id==="it"?"Illustrative workflow interface, not a live product":brief.id==="retail"?"Illustrative lifestyle objects":"Illustrative "+brief.label+" setting",assetSlots:{...hero.content.assetSlots,heroImage:{source:"fallback",status:"provided",guidance:"Illustrative studio visual; replace with approved business imagery before launch."}}};
  return result;
}
export function createDemoMatrix() {
  return DESIGN_DEMO_BRIEFS.flatMap(brief => brief.packs.map((pack,index)=>({id:brief.id+"-"+index,brief,pack,index,website:createDemoConcept(brief,index)})));
}
