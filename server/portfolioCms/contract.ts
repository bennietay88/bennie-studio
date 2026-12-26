import { z } from "zod";
import { portfolioSchema,testimonialSchema,insightSchema,nicheSchema,examplePageSchema,locationSchema } from "./adminValidation.js";
import { serializePublicPortfolioItem } from "./publicPortfolio.js";
export const demoIds=["renovation-consultation-funnel","professional-service-consultation-funnel","clinic-booking-funnel","citrine-neighbourhood-cafe","northstar-learning-academy","bloom-and-root-florist","kinfolk-property-group"] as const;
export const kindSchema=z.enum(["settings","portfolio","testimonials","demo","insights","niches","example-pages","locations"]);
export type Kind=z.infer<typeof kindSchema>;
export const recordId=z.string().regex(/^[a-z0-9][a-z0-9_-]{0,119}$/);
const httpsUrl=z.string().max(1000).refine(v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password}catch{return false}});
export const settingsContract=z.object({
 websiteName:z.string().max(100).optional(),
 contactEmail:z.string().email().max(150).optional(),
 whatsappNumber:z.string().regex(/^\+?[0-9]{7,15}$/).nullable().optional(),
 mainWebsiteUrl:httpsUrl.optional(),waasPlatformUrl:httpsUrl.optional(),bookingUrl:httpsUrl.optional(),
 metaTitle:z.string().max(200).optional(),metaDescription:z.string().max(500).optional(),
 showBuiltInWork:z.boolean().optional().default(true),
}).strict();
export const demoContract=z.object({visible:z.boolean(),displayOrder:z.number().int().min(0).max(999),featured:z.boolean()}).strict();
const schemas={settings:settingsContract,portfolio:portfolioSchema,testimonials:testimonialSchema,demo:demoContract,insights:insightSchema,niches:nicheSchema,"example-pages":examplePageSchema,locations:locationSchema};
export type CmsRow={kind:Kind;record_id:string;data:Record<string,unknown>;revision:number;updated_at:string;updated_by?:string|null};
export function validateRecord(kind:Kind,id:string,input:unknown):Record<string,unknown>{
 recordId.parse(id);
 if(kind==="settings"&&id!=="global")throw new Error("Settings record must be global");
 if(kind==="demo"&&!demoIds.some(x=>x===id))throw new Error("Unknown live demonstration");
 const parsed=schemas[kind].parse(input) as Record<string,unknown>;
 if(kind==="portfolio"&&parsed.published===true){
  if(parsed.classification==="Client Project"&&(!String(parsed.client||"").trim()||!String(parsed.publicationEvidence||"").trim())){
   throw new Error("Publishing a Client Project requires a client label and an internal reference to written publication permission.");
  }
  if(parsed.approvedForPublication!==true||!String(parsed.challenge||"").trim()||!String(parsed.solution||"").trim()||!serializePublicPortfolioItem({...parsed,id}))throw new Error("Publishing requires approval, valid images, description, brief and solution");
 }
 if(kind==="testimonials"&&parsed.published===true&&(parsed.approvedForPublication!==true||!String(parsed.publicationEvidence||"").trim()))throw new Error("Publishing a testimonial requires approval and an internal reference to written client permission.");
 if(kind!=="settings"&&kind!=="demo")parsed.id=id;
 return parsed;
}
export function publicContent(kind:Kind,rows:CmsRow[]):unknown{
 if(kind==="settings"){
  const row=rows.find(r=>r.kind==="settings"&&r.record_id==="global");
  if(!row)throw new Error("Portfolio settings missing");
  const settings=settingsContract.parse(row.data);
  const demoControls=Object.fromEntries(rows.filter(r=>r.kind==="demo"&&demoIds.some(x=>x===r.record_id)).flatMap(r=>{const p=demoContract.safeParse(r.data);return p.success?[[r.record_id,p.data]]:[]}));
  return {...settings,demoControls};
 }
 if(kind==="demo")return [];
 const publicRows=rows.flatMap(r=>{if(r.data.editorVersion!==1)return [r];const published=r.data.published;return published&&typeof published==="object"&&!Array.isArray(published)?[{...r,data:published as Record<string,unknown>}]:[];});
 const published=publicRows.filter(r=>r.kind===kind&&r.data.approvedForPublication===true&&((kind!=="portfolio"&&kind!=="testimonials")||r.data.published===true));
 if(kind==="portfolio")return published.map(r=>serializePublicPortfolioItem({...r.data,id:r.record_id})).filter(Boolean);
 if(kind==="testimonials")return published.flatMap(r=>{const p=testimonialSchema.safeParse({...r.data,id:r.record_id});if(!p.success)return [];const {id,clientName,company,role,quote,imageUrl,projectId,displayOrder}=p.data;return [{id,clientName,company,role,quote,imageUrl,projectId,displayOrder}];});
 return published.flatMap(r=>{const p=schemas[kind].safeParse({...r.data,id:r.record_id});return p.success?[p.data]:[]});
}
export const eventNames=["portfolio_view","industry_selected","template_card_clicked","template_viewed","desktop_preview_viewed","mobile_preview_viewed","project_image_composition_changed","full_preview_opened","template_selected","plan_page_clicked","preview_form_opened","preview_requested","app_start_clicked","portfolio_cta_click","project_view","filter_change","preview_handoff","portfolio_lead_submit","portfolio_lead_success","portfolio_lead_error","demo_engagement"] as const;
const eventValue=z.string().max(120).regex(/^[\p{L}\p{N} _&.,:/–—-]+$/u);
export const eventContract=z.object({event:z.enum(eventNames),path:z.string().max(220).regex(/^\/[a-zA-Z0-9/_-]*$/),metadata:z.object({page:eventValue.optional(),industry:eventValue.optional(),project:eventValue.optional(),service:eventValue.optional(),placement:eventValue.optional(),category:eventValue.optional(),type:eventValue.optional(),template:eventValue.optional(),action:eventValue.optional()}).strict(),analyticsConsent:z.literal(true)}).strict();
