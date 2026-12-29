import {PremiumArtSchema,isProductionVariant,premiumQuality} from "./premiumProductionDesign.js";
import {z} from "zod";
const line=(n:number)=>z.string().trim().min(1).max(n);
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const slug=z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60);
const email=z.string().trim().email().max(254);
const asset=z.string().max(600).refine(s=>{try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)&&!/(?:^|\.)(localhost|local|internal|lan|test|invalid)$/i.test(u.hostname);}catch{return false;}});
const item=z.object({title:line(100),body:line(800)}).strict();
const section=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("hero"),title:line(120),body:line(800),cta:line(70),image:asset.optional(),alt:line(160).optional() ,layout:z.string().max(80).optional()}).strict(),
 z.object({kind:z.literal("text"),title:line(120),body:line(3000) ,layout:z.string().max(80).optional()}).strict(),
 z.object({kind:z.literal("cards"),title:line(120),items:z.array(item).min(1).max(8) ,layout:z.string().max(80).optional()}).strict(),
 z.object({kind:z.literal("faq"),title:line(120),items:z.array(item).min(1).max(8) ,layout:z.string().max(80).optional()}).strict(),
 z.object({kind:z.literal("contact"),title:line(120),body:line(800),cta:line(70) ,layout:z.string().max(80).optional()}).strict(),
 z.object({kind:z.literal("image"),title:line(120),body:line(800),image:asset,alt:line(160),layout:z.string().max(80).optional()}).strict()
]);
export const ProductionBriefSchema=z.object({
 brand:line(100),industry:line(120),audience:line(240),goal:line(240),
 services:z.array(item).min(1).max(12),facts:z.array(line(400)).max(20),
 tone:line(100),email,phone:z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/).optional(),
 primary:color,accent:color,style:z.enum(["editorial","modern","minimal"]),
 extraRequirements:z.string().trim().max(2000).default(""),logo:asset.optional(),sourceUrl:asset.optional(),brandNotes:z.string().trim().max(2000).optional(),typographyPreference:z.enum(["luxury_editorial","architectural","modern_professional","friendly_humanist","bold_contemporary","authority","premium_corporate"]).optional(),identityFacts:z.array(line(400)).max(20).optional(),heroImage:asset.optional(),heroAlt:line(160).optional()
}).strict().superRefine((b,c)=>{if(b.heroImage&&!b.heroAlt)c.addIssue({code:"custom",message:"Approved hero image requires alt text",path:["heroAlt"]});});
export const ProductionPlanSchema=z.object({
 version:z.literal(1),brand:line(100),primary:color,accent:color,style:z.enum(["editorial","modern","minimal"]),email,phone:z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/).optional(),builderMode:z.enum(["gutenberg","elementor_pro"]).default("gutenberg"),
 art:PremiumArtSchema.optional(),logo:asset.optional(),contactMode:z.enum(["email_link","growth_core_form"]).default("email_link"),pages:z.array(z.object({slug,title:line(100),description:line(160),sections:z.array(section).min(1).max(12)}).strict()).min(2).max(12),
 reviewNotes:z.array(line(400)).max(20)
}).strict().superRefine((v,c)=>{
 const keys=v.pages.map(p=>p.slug);
 if(keys[0]!=="home"||!keys.includes("contact")||new Set(keys).size!==keys.length)c.addIssue({code:"custom",message:"Home must be first; contact and unique page slugs are required",path:["pages"]});
 for(const [i,p] of v.pages.entries())for(const [j,s] of p.sections.entries()){if(s.kind==="hero"&&s.image&&!s.alt)c.addIssue({code:"custom",message:"Image alt text required",path:["pages",i,"sections",j]});if(s.layout&&!isProductionVariant(s.kind,s.layout))c.addIssue({code:"custom",message:"Unapproved section composition",path:["pages",i,"sections",j,"layout"]});}
});
export type ProductionBrief=z.infer<typeof ProductionBriefSchema>;
export type ProductionPlan=z.infer<typeof ProductionPlanSchema>;
export const STAGES=["brief","strategy","design","build","qa","revision","handover"] as const;
export const ProductionMinutesSchema=z.object(Object.fromEntries(STAGES.map(k=>[k,z.number().int().min(0).max(100000).nullable()])) as Record<typeof STAGES[number],z.ZodNullable<z.ZodNumber>>).strict();
export type ProductionMinutes=z.infer<typeof ProductionMinutesSchema>;
export const emptyProductionMinutes=():ProductionMinutes=>Object.fromEntries(STAGES.map(k=>[k,null])) as ProductionMinutes;
export function createFoundation(brief:ProductionBrief):ProductionPlan{
 const b=ProductionBriefSchema.parse(brief);
 const short=(s:string,n:number)=>s.slice(0,n);
 return ProductionPlanSchema.parse({version:1,brand:b.brand,primary:b.primary,accent:b.accent,style:b.style,email:b.email,builderMode:"gutenberg",contactMode:"email_link",...(b.logo?{logo:b.logo}:{}),...(b.phone?{phone:b.phone}:{}),pages:[
 {slug:"home",title:"Home",description:short(b.brand+" — "+b.industry+" | "+b.goal,160),sections:[
 {kind:"hero",title:short(b.brand+" · "+b.industry,120),body:b.goal,cta:"Discuss your requirements",...(b.heroImage&&b.heroAlt?{image:b.heroImage,alt:b.heroAlt}:{})},
 {kind:"cards",title:"Our services",items:b.services.slice(0,8)},
 ...(b.facts.length?[{kind:"text",title:"About our business",body:short(b.facts.join("\n"),3000)}]:[]),
 {kind:"contact",title:"Start a conversation",body:"Contact us to discuss your requirements.",cta:"Email us"}]},
 {slug:"services",title:"Services",description:short(b.brand+" services and solutions",160),sections:[{kind:"cards",title:"Explore our services",items:b.services.slice(0,8)},...(b.services.length>8?[{kind:"cards",title:"Additional services",items:b.services.slice(8)}]:[])]},
 {slug:"about",title:"About",description:short("About "+b.brand,160),sections:[{kind:"text",title:b.brand,body:b.facts.length?short(b.facts.join("\n"),3000):short(b.brand+" provides "+b.industry+" services.",3000)},...(b.identityFacts||[]).reduce<{kind:"text";title:string;body:string}[]>((all,fact,index)=>{if(index%6===0)all.push({kind:"text",title:index===0?"Our story":"More about our business",body:fact});else all[all.length-1].body+="\n"+fact;return all;},[])]},
 {slug:"contact",title:"Contact",description:short("Contact "+b.brand+" to discuss your requirements",160),sections:[{kind:"contact",title:"Get in touch",body:"Share your requirements with our team.",cta:"Send an email"}]}
 ],reviewNotes:["Confirm copy, scope, image licences and customer facts before approval.","Email contact links are included; forms, analytics, WooCommerce and advanced integrations require separate configuration and QA.",...(b.extraRequirements?[short("Scope review: "+b.extraRequirements,400)]:[])]});
}
export function validatePlanForBrief(brief:ProductionBrief,plan:ProductionPlan){
 return plan.brand===brief.brand&&plan.email===brief.email&&plan.phone===brief.phone&&plan.logo===brief.logo;
}
export function assessProduction(plan:ProductionPlan){
 const p=ProductionPlanSchema.parse(plan);
 const visible=p.pages.flatMap(page=>page.sections);
 const placeholder=/\b(lorem ipsum|placeholder|sample text|your business name|coming soon)\b/i;
 const unsupported=/\b(guaranteed results|guaranteed sales|guaranteed leads|number one|award[- ]winning)\b/i;
 const text=JSON.stringify(p.pages);
 const blockers:string[]=[];const warnings:string[]=[];
 if(p.pages[0].sections[0]?.kind!=="hero"||p.pages[0].sections.filter(s=>s.kind==="hero").length!==1)blockers.push("Homepage requires exactly one leading hero.");
 if(!p.pages.find(x=>x.slug==="contact")?.sections.some(s=>s.kind==="contact"))blockers.push("Contact page needs a contact action.");
 if(placeholder.test(text))blockers.push("Placeholder copy is present.");
 if(unsupported.test(text))blockers.push("Unsupported marketing claim requires revision.");
 if(!visible.some(s=>s.kind==="image"||s.kind==="hero"&&s.image))warnings.push("No approved imagery: consider customer-owned assets.");
 if(p.pages.some(page=>page.description.length<50))warnings.push("Review short page descriptions.");
 warnings.push("Manual responsive, accessibility, contact, integrations, asset rights and scope checks are required. Automated checks are not launch certification.");
 const premium=plan.art?premiumQuality(plan):undefined;
 if(premium){blockers.push(...premium.blockers);warnings.push(...premium.warnings);}
 return {blockers:[...new Set(blockers)],warnings:[...new Set(warnings)],premium};
}
export function totalRecordedMinutes(minutes:ProductionMinutes){
 const vals=STAGES.map(k=>minutes[k]);return {recordedStages:vals.filter(v=>v!==null).length,totalMinutes:vals.reduce<number>((s,v)=>s+(v??0),0),complete:vals.every(v=>v!==null)};
}
