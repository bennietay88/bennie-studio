import {z} from "zod";
import {DESIGN_PACKS,DESIGN_PACK_LIST,recommendDesignPack,type DesignPackId} from "./designPacks.js";
import {DESIGN_PROFILES,APPROVED_VARIANTS} from "../constants/designProfiles.js";
import {DesignDirectionSchema,parseDesignDirection,type DesignDirection} from "./designDirector.js";
import {composeDesignConcept,designFingerprint,selectDistinctConcepts} from "./designConcepts.js";
import {assessWebsiteDesign} from "./designQa.js";
import type {Website,WebsiteSection} from "../types.js";
import type {ProductionPlan,ProductionBrief} from "./customProductionPlan.js";

const packIds=DESIGN_PACK_LIST.map(x=>x.id) as [DesignPackId,...DesignPackId[]];
export const PremiumArtSchema=z.object({packId:z.enum(packIds),packVersion:z.string().regex(/^\d+\.\d+\.\d+$/),direction:DesignDirectionSchema}).strict().superRefine((a,c)=>{
 try{parseDesignDirection(a.direction);}catch{c.addIssue({code:"custom",message:"Unapproved creative direction"});}
 if(DESIGN_PACKS[a.packId].status!=="approved"||DESIGN_PACKS[a.packId].version!==a.packVersion)c.addIssue({code:"custom",message:"Design pack unavailable or changed"});
});
export type PremiumArt=z.infer<typeof PremiumArtSchema>;
type Section=ProductionPlan["pages"][number]["sections"][number];
const variants={
 hero:APPROVED_VARIANTS.hero.filter(x=>!["source_brand_hero","page_masthead"].includes(x)),
 cards:[...APPROVED_VARIANTS.services,...APPROVED_VARIANTS.features],
 text:APPROVED_VARIANTS.about,
 image:APPROVED_VARIANTS.about,
 faq:APPROVED_VARIANTS.faq,
 contact:APPROVED_VARIANTS.cta
};
export function productionVariants(kind:Section["kind"]):readonly string[]{return variants[kind];}
export function isProductionVariant(kind:Section["kind"],layout:string){return (variants[kind] as readonly string[]).includes(layout);}
export function packDirection(id:DesignPackId):PremiumArt{
 const p=DESIGN_PACKS[id],d=DESIGN_PROFILES[p.profile];
 return PremiumArtSchema.parse({packId:id,packVersion:p.version,direction:{designProfile:p.profile,typographyProfile:d.typography,spacingProfile:d.spacing,motionProfile:p.motion,heroVariant:p.sections.hero||"editorial_split",servicesVariant:p.sections.services||"editorial_list",testimonialVariant:p.sections.testimonials||"featured",ctaVariant:p.sections.cta||"consultation",imageTreatment:p.imageTreatment,contentDensity:d.spacing,rationale:[p.description],reviewNotes:p.notes.slice(0,12)}});
}
const sectionType=(s:Section):WebsiteSection["type"]=>s.kind==="hero"?"hero":s.kind==="cards"?"services":s.kind==="text"||s.kind==="image"?"about":s.kind==="faq"?"faq":"cta";
export function asDesignWebsite(p:ProductionPlan):Website{
 const art=p.art;
 return {id:"production",businessId:"production",status:"draft",updatedAt:0,theme:{primaryColor:p.primary,secondaryColor:p.accent,fontFamily:art?DESIGN_PROFILES[art.direction.designProfile].bodyFont:"system-ui",designPackId:art?.packId,designPackVersion:art?.packVersion,designProfile:art?.direction.designProfile,typographyProfile:art?.direction.typographyProfile,motionProfile:art?.direction.motionProfile,spacingProfile:art?.direction.spacingProfile,logoUrl:p.logo,generationMode:"premium"},seo:{title:p.pages[0].title,description:p.pages[0].description,keywords:[]},pages:p.pages.map((page,pi)=>({id:"p"+pi,title:page.title,slug:page.slug,sections:page.sections.map((s,si)=>({id:pi+"-"+si,type:sectionType(s),isVisible:true,settings:{variant:s.layout},content:{title:s.title,...(s.kind==="hero"?{headline:s.title,subheadline:s.body,ctaText:s.cta}:{}),...("body" in s?{text:s.body}:{}),...("items" in s?{items:s.items}:{}),...("image" in s&&s.image?{imageUrl:s.image,images:[{url:s.image,alt:s.alt}]}:{})}}))}))} as Website;
}
// Use the original composition engine, not colour-only themes. Keep every
// content block, brand colour, verified asset and contact detail intact.
export function applyProductionArt(plan:ProductionPlan,id:DesignPackId,creative?:DesignDirection,preserveOrder=false):ProductionPlan{
 const art=packDirection(id);
 if(creative)art.direction=parseDesignDirection(creative);
 const p=DESIGN_PACKS[id],d=art.direction;
 const source=asDesignWebsite(plan);
 const composed=composeDesignConcept(source,id,true);
 const pages=plan.pages.map((page,pi)=>{
  const original=page.sections;
  const ordered=preserveOrder?original:composed.pages[pi].sections.map(s=>original[Number(s.id.split("-")[1])]).filter(Boolean);
  const sections=ordered.map((s,si)=>{
   let v=s.kind==="hero"?d.heroVariant:s.kind==="cards"?(si%2===0&&p.sections.features?p.sections.features:d.servicesVariant):s.kind==="text"||s.kind==="image"?p.sections.about||"editorial_story":s.kind==="faq"?p.sections.faq||"accordion":d.ctaVariant;
   if(!isProductionVariant(s.kind,v))v=variants[s.kind][0];
   return {...s,layout:v};
  });
  return {...page,sections};
 });
 return {...plan,art,pages};
}
export function recommendProductionPacks(brief:ProductionBrief){
 const main=recommendDesignPack({industry:brief.industry,goal:brief.goal,personality:brief.tone}).pack.id;
 const signal=(brief.industry+" "+brief.goal+" "+brief.tone).toLowerCase();
 const fit:DesignPackId[]=/dental|clinic|medical|health/.test(signal)?["clinical_authority","editorial_authority","swiss_minimal"]:/software|saas|technology|it support/.test(signal)?["technology_product","enterprise_corporate","swiss_minimal"]:/renovation|contractor|trade|construction/.test(signal)?["conversion_local","luxury_editorial","bold_creative"]:/retail|boutique|shop|florist/.test(signal)?["product_showcase","luxury_editorial","organic_human"]:/restaurant|hotel|hospitality|cafe/.test(signal)?["hospitality_editorial","organic_human","luxury_editorial"]:/photograph|portfolio|creative/.test(signal)?["creative_portfolio","bold_creative","luxury_editorial"]:/account|consult|law|professional|corporate|industrial/.test(signal)?["editorial_authority","enterprise_corporate","swiss_minimal"]:/wellness|education|beauty|school/.test(signal)?["organic_human","editorial_authority","bold_creative"]:[main,"swiss_minimal","bold_creative"];
 return [...new Set([...fit,main,...DESIGN_PACK_LIST.map(x=>x.id)])];
}
export function premiumFingerprint(plan:ProductionPlan){return designFingerprint(asDesignWebsite(plan));}
export function premiumQuality(plan:ProductionPlan){
 const q=assessWebsiteDesign(asDesignWebsite(plan));
 const visible=plan.pages.flatMap(p=>p.sections);
 const copy=visible.flatMap(s=>[s.title,...("body" in s?[s.body]:[]),...("items" in s?s.items.flatMap(i=>[i.title,i.body]):[]),...("cta" in s?[s.cta]:[])]).join(" ");
 const clichés=/\b(elevate your|unlock the power|trusted partner|tailored solutions|transform your business|take your business to the next level|next-level|capability system|business-supplied evidence)\b/i.test(copy);
 const home=plan.pages[0].sections;
 const cardWall=home.filter(s=>s.kind==="cards"&&["cards","image_grid","media_cards","bento"].includes(s.layout||"cards")).length/home.length>.45;
 const requiredChecks=q.checks.filter(c=>["headline_length","proof_integrity","placeholders","seo","navigation"].includes(c.key)&&!c.pass);
 return {score:q.score,checks:q.checks.filter(c=>["headline_length","rhythm","anti_ai_copy","anti_card_wall","variant_direction","alignment_variety","proof_integrity","placeholders","seo","navigation"].includes(c.key)),metrics:q.metrics,fingerprint:premiumFingerprint(plan),blockers:[...requiredChecks.map(c=>c.note),...(clichés?["Rewrite generic AI or internal agency copy."]:[]),...(cardWall?["Too much of the homepage is repetitive card grids. Change the composition."]:[]),...(!plan.art?["Choose a reviewed premium design direction."]:[]),...(plan.art&&visible.some(s=>!s.layout)?["Assign an approved composition to each section before packaging."]:[])],warnings:q.checks.filter(c=>!c.pass&&c.severity!=="high").map(c=>c.note)};
}
export function premiumConcepts(brief:ProductionBrief,base:ProductionPlan,creative?:DesignDirection){
 const ids=recommendProductionPacks(brief);
 const candidates=ids.map((id,i)=>{const direction=i===0&&creative?creative:packDirection(id).direction;const plan=applyProductionArt(base,id,brief.typographyPreference?{...direction,typographyProfile:brief.typographyPreference}:direction);return {plan,website:asDesignWebsite(plan),rank:ids.length-i};});
 return selectDistinctConcepts(candidates,()=>true,3).map(c=>({plan:c.plan,label:DESIGN_PACKS[c.plan.art!.packId].label,quality:premiumQuality(c.plan)}));
}
// Order-sensitive similarity over structural tokens; deliberately excludes
// colours, brand names, images and text. It is not a visual similarity score.
export function structuralSimilarity(a:string,b:string){
 const x=a.split("|").filter(Boolean),y=b.split("|").filter(Boolean);if(!x.length||!y.length)return 0;
 let row=Array(y.length+1).fill(0);
 for(const token of x){const next=[0];for(let j=0;j<y.length;j++)next.push(token===y[j]?row[j]+1:Math.max(row[j+1],next[j]));row=next;}
 return Math.round(200*row[y.length]/(x.length+y.length));
}
export function makeProductionPreset(plan:ProductionPlan){
 if(!plan.art)throw Error("Premium direction required");
 const {rationale,reviewNotes,...direction}=plan.art.direction;
 return {version:1 as const,packId:plan.art.packId,packVersion:plan.art.packVersion,direction,sections:plan.pages[0].sections.map(s=>({kind:s.kind,layout:s.layout||""}))};
}
export const ProductionPresetSchema=z.object({version:z.literal(1),packId:z.enum(packIds),packVersion:z.string(),direction:DesignDirectionSchema.omit({rationale:true,reviewNotes:true}).optional(),sections:z.array(z.object({kind:z.enum(["hero","cards","text","image","faq","contact"]),layout:z.string().max(80)}).strict()).min(1).max(12)}).strict();
export function applyProductionPreset(plan:ProductionPlan,value:unknown){
 const preset=ProductionPresetSchema.parse(value);
 if(DESIGN_PACKS[preset.packId].version!==preset.packVersion)throw Error("Preset requires review against updated pack");
 const next=applyProductionArt(plan,preset.packId,preset.direction?parseDesignDirection({...preset.direction,rationale:["Approved reusable composition"],reviewNotes:["Review against the new customer brief."]}):undefined,true);
 // Match each target occurrence to its own recipe slot, preserving target copy.
 const slots=new Map<Section["kind"],number[]>();
 preset.sections.forEach((s,i)=>{const indices=slots.get(s.kind)||[];indices.push(i);slots.set(s.kind,indices);});
 next.pages[0].sections=next.pages[0].sections.map((s,index)=>{
  const slot=slots.get(s.kind)?.shift();
  const v=slot===undefined?undefined:preset.sections[slot].layout;
  return {section:v&&isProductionVariant(s.kind,v)?{...s,layout:v}:s,rank:s.kind==="hero"?-1:slot??preset.sections.length+index,index};
 }).sort((a,b)=>a.rank-b.rank||a.index-b.index).map(x=>x.section);
 return next;
}

export function assessBrandIdentity(brief:ProductionBrief,plan:ProductionPlan){
 const normal=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
 const publicCopy=normal(plan.pages.flatMap(p=>p.sections.flatMap(s=>[s.title,...("body" in s?[s.body]:[]),...("items" in s?s.items.flatMap(i=>[i.title,i.body]):[])])).join(" "));
 const required=[...(brief.identityFacts||[])];
 const missing=required.filter(f=>!publicCopy.includes(normal(f)));
 const blockers:string[]=[];
 if(plan.logo!==brief.logo)blockers.push("Preserve the verified brand logo.");
 if(brief.typographyPreference&&plan.art?.direction.typographyProfile!==brief.typographyPreference)blockers.push("Preserve the selected verified typography direction.");
 if(brief.sourceUrl&&(brief.primary!==plan.primary||brief.accent!==plan.accent))blockers.push("Match the verified source brand colours; update the approved brief if rebranding.");
 if(brief.heroImage&&!plan.pages.some(p=>p.sections.some(s=>"image" in s&&s.image===brief.heroImage)))blockers.push("Preserve the approved hero asset.");
 if(missing.length)blockers.push("Retain the "+missing.length+" required source identity fact(s) in customer-facing content.");
 if(brief.sourceUrl&&!brief.brandNotes?.trim())blockers.push("Record the source identity and typography review before packaging.");
 return {blockers,requiredFacts:required.length,retainedFacts:required.length-missing.length,sourceReview:!!brief.sourceUrl};
}
