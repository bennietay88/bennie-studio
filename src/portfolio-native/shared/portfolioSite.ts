import { z } from "zod";
export const LIVE_DEMOS=["renovation-consultation-funnel","professional-service-consultation-funnel","clinic-booking-funnel","citrine-neighbourhood-cafe","northstar-learning-academy","bloom-and-root-florist","kinfolk-property-group"] as const;
export const CORE_PAGES=["/","/portfolio/client-work","/about","/examples","/locations"] as const;
export const BLOCK_TYPES=["hero","text","split","image","cards","faq","cta","demos","projects","testimonials","services","enquiry"] as const;
export type BlockType=typeof BLOCK_TYPES[number];
export const safeLink=(value:string)=>{
 if(value.startsWith("/")&&!value.startsWith("//")&&!/[\\\s<>]/.test(value))return true;
 if(/^mailto:[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/i.test(value))return true;
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false;}
};
const short=(max:number)=>z.string().max(max);
const link=short(600).refine(v=>v===""||safeLink(v),"Use a local path, mailto or HTTPS URL");
const image=short(1000).refine(v=>v===""||(/^\/(?!\/)[a-zA-Z0-9/_%.-]+$/.test(v))||(/^https:\/\//.test(v)&&safeLink(v)),"Use a local asset or HTTPS image URL");
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const navLink=z.object({label:short(60).min(1),path:link.refine(v=>!!v)}).strict();
export const pagePath=z.string().max(100).refine(v=>(CORE_PAGES as readonly string[]).includes(v)||/^\/pages\/[a-z0-9][a-z0-9-]{1,70}$/.test(v),"Use a core page or /pages/your-slug");
const item=z.object({title:short(140),body:short(1500),image,alt:short(200),label:short(80),href:link}).strict();
export const blockSchema=z.object({id:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),type:z.enum(BLOCK_TYPES),eyebrow:short(80),title:short(180),body:short(4000),image,alt:short(200),label:short(80),href:link,secondaryLabel:short(80),secondaryHref:link,theme:z.enum(["paper","white","dark"]),layout:z.enum(["left","right","center"]),items:z.array(item).max(12)}).strict();
export const pageSchema=z.object({path:pagePath,label:short(80).min(1),mode:z.enum(["original","builder"]),headline:short(180),intro:short(1000),seoTitle:short(160),seoDescription:short(320),ogImage:image,noindex:z.boolean(),blocks:z.array(blockSchema).max(18)}).strict();
const demoSchema=z.object({id:z.enum(LIVE_DEMOS),visible:z.boolean(),featured:z.boolean(),displayOrder:z.number().int().min(0).max(999),brand:short(100),industry:short(100),outcome:short(500),features:z.array(short(100)).max(8),cover:image,mobileImage:image,headline:short(180),intro:short(1000),heroImage:image,cta:short(80)}).strict();
export const siteSchema=z.object({
 version:z.literal(1),
 brand:z.object({name:short(80).min(1),tagline:short(100),logo:image,footerText:short(600),accent:color,paper:color,ink:color,dark:color,font:z.enum(["sans","serif","humanist"]),radius:z.enum(["square","soft","rounded"]),contactEmail:z.string().email().max(150),whatsapp:short(16).refine(v=>v===""||/^\+?[0-9]{7,15}$/.test(v))}).strict(),
 navigation:z.array(navLink).min(1).max(6),
 footer:z.array(z.object({title:short(60),links:z.array(navLink).max(8)}).strict()).max(4),
 headerCta:z.object({label:short(80).min(1),href:link.refine(v=>v.startsWith("https://")||v.startsWith("/"))}).strict(),
 services:z.object({managedTitle:short(120),managedDescription:short(800),managedLabel:short(80),managedPreview:link.refine(v=>v.startsWith("https://")),managedConsultation:link.refine(v=>v.startsWith("https://")),wordpressTitle:short(120),wordpressDescription:short(800),wordpressLabel:short(80),wordpressUrl:link.refine(v=>v.startsWith("https://"))}).strict(),
 pages:z.array(pageSchema).max(20),
 demos:z.array(demoSchema).max(7),
}).strict().superRefine((s,ctx)=>{
 const paths=new Set<string>();for(const p of s.pages){if(paths.has(p.path))ctx.addIssue({code:"custom",message:"Duplicate page path: "+p.path,path:["pages"]});paths.add(p.path);if(p.path.startsWith("/pages/")&&p.mode!=="builder")ctx.addIssue({code:"custom",message:"New pages require builder mode",path:["pages"]});if(p.mode==="builder"&&(!p.blocks.length||!p.blocks[0].title.trim()))ctx.addIssue({code:"custom",message:"Builder pages need at least one section with a heading",path:["pages"]});if(new Set(p.blocks.map(b=>b.id)).size!==p.blocks.length)ctx.addIssue({code:"custom",message:"Duplicate section identifier",path:["pages"]});}
 if(new Set(s.demos.map(d=>d.id)).size!==s.demos.length)ctx.addIssue({code:"custom",message:"Duplicate demo",path:["demos"]});
 const contrast=(a:string,b:string)=>{const lum=(c:string)=>{const x=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4));return .2126*x[0]+.7152*x[1]+.0722*x[2]};const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 if(contrast(s.brand.accent,"#ffffff")<4.5||contrast(s.brand.accent,s.brand.paper)<4.5||contrast(s.brand.ink,s.brand.paper)<4.5||contrast("#ffffff",s.brand.dark)<4.5)ctx.addIssue({code:"custom",message:"Brand colours need readable text contrast (at least 4.5:1).",path:["brand"]});
 const customLinks=[...s.navigation,...s.footer.flatMap(g=>g.links)].map(x=>x.path).concat(s.headerCta.href,s.pages.flatMap(p=>p.blocks.flatMap(b=>[b.href,b.secondaryHref,...b.items.map(i=>i.href)])));
 for(const url of customLinks){if(url.startsWith("/pages/")&&!paths.has(url.split(/[?#]/)[0]))ctx.addIssue({code:"custom",message:"Link refers to a missing custom page: "+url,path:["pages"]});}
});
export type SiteLayout=z.infer<typeof siteSchema>;
export type SitePage=z.infer<typeof pageSchema>;
export type SiteBlock=z.infer<typeof blockSchema>;
export type DemoEditor=z.infer<typeof demoSchema>;
export const newItem=()=>({title:"",body:"",image:"",alt:"",label:"",href:""});
export function newBlock(type:BlockType,id:string):SiteBlock{return {id,type,eyebrow:"",title:type==="hero"?"Your next website":type==="demos"?"Explore live websites":type==="projects"?"Approved case studies":type==="testimonials"?"What clients say":type==="services"?"Choose your website service":type==="enquiry"?"Discuss your project":"New section",body:"",image:"",alt:"",label:"",href:"",secondaryLabel:"",secondaryHref:"",theme:type==="cta"||type==="services"?"dark":"paper",layout:"left",items:[]};}
const demoDefaults=[
 ["Habitat Atelier","Architecture & interiors","Spaces to make your own.","Residential interiors shaped around your life, your rituals, and the things that matter.","Discuss your space","Help prospective clients explore your work and discuss a renovation.",["Project gallery","Service pages","Consultation preview"]],
 ["North Advisory","Professional services","Clarity changes everything.","Considered advice for the decisions that define your next chapter.","Arrange a conversation","Explain specialist services and guide prospects towards a conversation.",["Service discovery","Engagement process","Consultation preview"]],
 ["Kin Dental","Healthcare","A healthier smile starts here.","A calmer kind of dental visit, centered on understanding your needs and feeling at ease.","Explore appointments","Give patients clear information before requesting an appointment.",["Treatment information","First-visit guide","Appointment preview"]],
 ["Citrine Café","Food & hospitality","A little better with coffee.","","Discover the menu","Help diners discover your menu and plan a visit.",["Menu categories","Visit information","Reservation preview"]],
 ["Northstar Academy","Education","Learning that lights the way.","Build strong foundations in English, mathematics and science with a clear path for every learner.","Find a programme","Help parents identify a suitable programme and request a trial.",["Programme discovery","Age and subject filters","Trial request preview"]],
 ["Bloom & Root","Ecommerce","Send a little loveliness.","Thoughtful seasonal flowers for the moments that deserve a little more.","Discover the collection","Let shoppers find products, compare options and preview an order.",["Product filters","Shopping bag","Order preview"]],
 ["Kinfolk Property","Real estate","Find where life feels right.","Explore thoughtfully selected, illustrative homes and the details that make a place feel like yours.","Explore listings","Help property seekers compare listings and request a viewing.",["Listing and budget filters","Property detail","Viewing preview"]]
] as const;
export function defaultPage(path:string,label:string):SitePage{return {path,label,mode:path.startsWith("/pages/")?"builder":"original",headline:"",intro:"",seoTitle:"",seoDescription:"",ogImage:"",noindex:false,blocks:path.startsWith("/pages/")?[newBlock("hero","hero")]:[]};}
export const DEFAULT_SITE:SiteLayout={
 version:1,
 brand:{name:"Bennie Tay",tagline:"Website showcase",logo:"",footerText:"The website showcase for Bennie Tay, Bennie Studio and SiteFoundry. Explore working examples and choose the right website service.",accent:"#1741ed",paper:"#f8f8f5",ink:"#141821",dark:"#0b1020",font:"sans",radius:"soft",contactEmail:"hello@bennietay.com",whatsapp:""},
 navigation:[{label:"Websites",path:"/portfolio/client-work"},{label:"Services",path:"/#services"},{label:"About",path:"/about"}],
 footer:[{title:"Explore",links:[{label:"Websites",path:"/portfolio/client-work"},{label:"Locations",path:"/locations"},{label:"About",path:"/about"},{label:"Services",path:"/#services"}]},{title:"Website services",links:[{label:"Bennie Studio — free website preview",path:"https://app.bennietay.com/generate-preview"},{label:"SiteFoundry — fixed-scope packages",path:"https://web.bennietay.com/essentials"},{label:"Agency partnerships",path:"https://web.bennietay.com/agency-partners"},{label:"General enquiries",path:"/#enquire"},{label:"BennieTay.com",path:"https://bennietay.com"},{label:"Email",path:"mailto:hello@bennietay.com"}]},{title:"Legal",links:[{label:"Privacy",path:"/privacy-policy"},{label:"Terms",path:"/terms-of-service"}]}],
 headerCta:{label:"Get a free website preview",href:"https://app.bennietay.com/generate-preview"},
 services:{managedTitle:"Managed website service",managedDescription:"Strategy, design, hosting and ongoing improvements under a clearly scoped managed website plan.",managedLabel:"Get a free website preview",managedPreview:"https://app.bennietay.com/generate-preview",managedConsultation:"https://app.bennietay.com/book-demo",wordpressTitle:"Customer-owned WordPress website",wordpressDescription:"Customer-owned websites, from fixed-scope WordPress setups to custom development and white-label agency delivery.",wordpressLabel:"See website projects and pricing",wordpressUrl:"https://web.bennietay.com/pricing"},
 pages:CORE_PAGES.map((path,i)=>defaultPage(path,["Homepage","Website portfolio","About","Examples","Locations"][i])),
 demos:LIVE_DEMOS.map((id,i)=>{const d=demoDefaults[i];return {id,visible:true,featured:i===0,displayOrder:i*10,brand:d[0],industry:d[1],headline:d[2],intro:d[3],cta:d[4],outcome:d[5],features:[...d[6]],cover:"",mobileImage:"",heroImage:""};})
};
export type SiteEnvelope={draft:SiteLayout;published:SiteLayout|null;publishedAt:string|null};
export function readSiteEnvelope(raw:unknown):SiteEnvelope{
 const r=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 const draft=siteSchema.safeParse(r.draft),published=siteSchema.safeParse(r.published);
 return {draft:draft.success?draft.data:published.success?published.data:DEFAULT_SITE,published:published.success?published.data:null,publishedAt:typeof r.publishedAt==="string"?r.publishedAt:null};
}
export function pageFor(site:SiteLayout|null|undefined,path:string){return site?.pages.find(p=>p.path===(path.replace(/\/+$/,"")||"/"));}
export const demoFor=(site:SiteLayout|null|undefined,id:string)=>site?.demos.find(d=>d.id===id);
