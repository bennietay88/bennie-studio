import type { SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import { auditReportPath, createAuditShareCode } from "./auditShareLinks.js";
import { createAsyncJob, type AsyncJobRecord } from "./jobQueue.js";
import { verifiedStageAsset, salesRecordId } from "./salesOperations.js";
import { PREVIEW_LED_POLICY, REVIEW_FIRST_POLICY } from "../src/lib/previewLedOutreach.js";
import { salesPreviewActive, SALES_PREVIEW_TTL_MS, SALES_PREVIEW_UNVIEWED_TTL_MS } from "../src/lib/prospectPreviewLifetime.js";
import { buildPagesFromBlueprint, getBlueprintTheme, getBlueprintSeo, inferBlueprintNiche, type BlueprintBusinessInput } from "../src/constants/pageBlueprints.js";
import type { Website } from "../src/types.js";
import type { PublicPreviewProfile } from "./publicPreview.js";
import { assessWebsiteDesign } from "../src/lib/designQa.js";

const pending = ["draft", "approved", "queued"];
const sent = ["sent", "delivered", "opened", "clicked"];
const stopped = ["won","lost","closed","converted","paid","meeting","call_booked","appointment_booked","replied","suppressed","unsubscribed","bounced"];
const eligible = (p: any) => p && !p.deleted_at && !p.converted_business_id && !p.outreach_exhausted_at && !stopped.includes(p.outreach_status);
const checked = <T extends {error: any}>(r: T): T => { if (r.error) throw r.error; return r; };
const trim = (x: unknown, n=160) => String(x || "").trim().slice(0,n);
const publicUrl = (domain: unknown) => {
  try {
    const value = trim(domain, 1000);
    if (!value) return "";
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    return ["https:","http:"].includes(url.protocol) && !url.username && !url.password ? url.toString() : "";
  } catch { return ""; }
};
const sameDomain = (a: unknown,b: unknown) => {
  try { return new URL(String(a)).hostname.toLowerCase().replace(/^www\./,"") === new URL(String(b)).hostname.toLowerCase().replace(/^www\./,""); }
  catch { return false; }
};
export function prospectAssetWindow(stage: number, scheduledAt: string, now: number): boolean {
  const due = Date.parse(scheduledAt);
  return Number.isFinite(due) && (stage === 1 ? due <= now + 72*3600000 : stage === 2 && due <= now + 30*3600000);
}
export function selectProspectAssetCandidates(messages: any[], now: number) {
  return messages.filter(m => pending.includes(m.status) && m.prospect_id && m.provider_payload?.outreachPolicy === REVIEW_FIRST_POLICY &&
    prospectAssetWindow(Number(m.provider_payload?.directStage),m.scheduled_at,now))
    .sort((a,b)=>Number(a.provider_payload.directStage)-Number(b.provider_payload.directStage)||Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
}
export async function queueProspectAssets(db: SupabaseClient, appUrl: string, now = new Date(), limit = 100) {
  const {data: messages} = checked(await db.from("sales_messages").select("id,prospect_id,status,scheduled_at,provider_payload")
    .eq("direction","outbound").eq("channel","email").in("status",pending)
    .contains("provider_payload",{outreachPolicy:REVIEW_FIRST_POLICY}).lte("scheduled_at",new Date(now.getTime()+72*3600000).toISOString())
    .order("scheduled_at",{ascending:true}).limit(Math.min(300,limit*3)));
  const candidates = selectProspectAssetCandidates(messages || [],now.getTime()).slice(0,limit);
  const ids = [...new Set(candidates.map(m=>m.prospect_id))];
  if (!ids.length) return {examined:0,reused:0,queued:0,blocked:0,errors:0};
  const {data: prospects} = checked(await db.from("prospects").select("id,name,domain,industry,location,outreach_status,outreach_exhausted_at,deleted_at,converted_business_id,preview_url,audit_report_url,design_preview_url").in("id",ids));
  const {data: jobs} = checked(await db.from("async_jobs").select("id,status,payload,result,completed_at,priority,idempotency_key")
    .eq("job_type","website_audit").in("payload->>prospectId",ids).order("created_at",{ascending:false}).limit(500));
  const {data: history} = checked(await db.from("sales_messages").select("prospect_id,status,sent_at,provider_payload")
    .eq("direction","outbound").eq("channel","email").in("prospect_id",ids).in("status",sent).limit(2000));
  const byId = new Map((prospects||[]).map(p=>[p.id,p]));
  const stats = {examined:candidates.length,reused:0,queued:0,blocked:0,errors:0};
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(8,candidates.length)},async()=>{
    while(cursor<candidates.length){
      const m=candidates[cursor++];const p=byId.get(m.prospect_id);const stage=Number(m.provider_payload.directStage);
      try {
        const url=publicUrl(p?.domain);
        if(!eligible(p)||!url){stats.blocked++;continue;}
        if(await verifiedStageAsset(db,p!,stage===1?"audit":"design",now.getTime())){stats.reused++;continue;}
        const related=(jobs||[]).filter(j=>j.payload?.prospectId===p!.id && sameDomain(j.payload?.url,url));
        if(stage===1){
          const complete=related.find(j=>j.status==="completed"&&j.result?.report&&j.payload?.reportAccessKey&&!j.payload?.leadId&&!j.payload?.leadEmail&&j.payload?.outreachAssetKind!=="design");
          if(complete){
            const link=appUrl+auditReportPath(complete);
            checked(await db.from("prospects").update({audit_report_url:link,preview_url:link,last_audit_at:complete.completed_at||now.toISOString()}).eq("id",p!.id).is("deleted_at",null).is("converted_business_id",null));
            stats.reused++;continue;
          }
          const existing=related.find(j=>["queued","processing"].includes(j.status)&&j.payload?.reportAccessKey&&!j.payload?.leadId&&!j.payload?.leadEmail&&j.payload?.outreachAssetKind!=="design");
          if(existing){
            if(existing.status==="queued"&&existing.priority>20)checked(await db.from("async_jobs").update({priority:20}).eq("id",existing.id).eq("status","queued"));
            stats.reused++;continue;
          }
        }else {
          const preceding=(history||[]).some(h=>h.prospect_id===p!.id&&h.sent_at&&h.provider_payload?.directCampaignId===m.provider_payload?.directCampaignId&&Number(h.provider_payload?.directStage)===1);
          if(!preceding){stats.blocked++;continue;}
        }
        const kind=stage===1?"report":"design";
        const key="outreach-asset:"+m.id+":"+kind;
        if(related.some(j=>j.idempotency_key===key)){stats.reused++;continue;}
        const {existing}=await createAsyncJob(db,{jobType:"website_audit",priority:20,maxAttempts:3,idempotencyKey:key,payload:{
          prospectId:p!.id,url,businessName:trim(p!.name),industry:trim(p!.industry),outreachAssetKind:kind,salesMessageId:m.id,
          ...(stage===1?{reportAccessKey:crypto.randomBytes(32).toString("hex"),shareCode:createAuditShareCode()}:{}),
        }});
        if(existing)stats.reused++;else stats.queued++;
      }catch(error:any){stats.errors++;console.warn("[ProspectAssets] preparation deferred",m.id,error?.message||"unknown");}
    }
  }));
  return stats;
}
const templates: Record<string,string>={clinic:"dental-clinic-v1",contractor:"renovation-contractor-v1",education:"tuition-centre-v1",restaurant:"restaurant-v1",law:"law-firm-v1",technology:"it-support-company-v1",boutique:"boutique-v1",portfolio:"photographer-v1",consultant:"consultant-v1",agency:"consultant-v1",real_estate:"consultant-v1"};
export function buildCreditFreeProspectConcept(p:any,profile:PublicPreviewProfile):Website {
  const name=trim(p.name)||trim(profile.businessName)||"Business";
  const industry=trim(p.industry)||"Professional services";
  const niche=templates[inferBlueprintNiche(industry)]||"consultant-v1";
  const services=[...new Set((profile.services||[]).map(s=>trim(s,120)).filter(Boolean))].slice(0,5);
  // Public source content is used for private illustrative previews, not claimed proof.
  // Do not import third-party photos, logos, personal contact details or testimonials automatically.
  const input:BlueprintBusinessInput={businessName:name,nicheId:niche,nicheName:industry,plan:"business",maxPages:5,
    mainService:services[0]||industry,services,serviceDetails:(profile.serviceDetails||[]).filter(s=>services.includes(trim(s.title,120))).map(s=>({title:trim(s.title,120),description:trim(s.description,500)})),
    description:trim(profile.description,600),aboutText:trim(profile.aboutText,1200),location:trim(profile.location||p.location),
    sourceDriven:true,generationMode:"brand_led",assetReadiness:"pending",ctaPreference:"Contact us",
    heroHeadline:trim(profile.heroHeadline,72)||name,heroSubheadline:trim(profile.heroSubheadline||profile.description,400),
    preferredHeroVariant:"source_brand_hero",compactSubpageHeroes:true,faqs:[],testimonials:[],teamMembers:[],
  };
  const theme:Website["theme"]={...getBlueprintTheme(niche,"brand_led",{assetReadiness:"pending"}),sourceDriven:true,previewPurpose:"sales_preview",
    ...(/^#[0-9a-f]{6}$/i.test(profile.brandColor||"")?{primaryColor:profile.brandColor}:{}),
    sourceIdentity:{serviceCount:services.length,peopleCount:0,historyCount:0,pressCount:0,testimonialCount:0,faqCount:0,realImageCount:0,hasLogo:false,identityScore:0,typographyStyle:"modern"}};
  const pages=buildPagesFromBlueprint(input).map(page=>({...page,sections:page.sections.filter(s=>!["testimonials","team","pricing","appointment","payment","proof"].includes(s.type))}));
  const website:Website={id:"preview",businessId:"preview",status:"draft",updatedAt:0,theme,pages,seo:getBlueprintSeo(input)};
  // Fail closed on structural/content issues; illustrative previews need not meet a final production asset brief.
  const qa=assessWebsiteDesign(website);
  if(!pages.length||!pages[0].sections.some(s=>s.type==="hero")||!pages.some(p=>p.sections.some(s=>s.type==="contact"||s.type==="cta"))||
    !qa.checks.every(c=>!["placeholder_proof","proof_integrity","source_identity_proof"].includes(c.key)||c.pass)||
    /lorem ipsum|example\.com|your business name|verified client|happy customer/i.test(JSON.stringify(pages)))throw new Error("PROSPECT_CONCEPT_QUALITY_BLOCKED");
  return website;
}
export async function generateProspectDesign(db:SupabaseClient,job:AsyncJobRecord,appUrl:string,loadProfile:(input:{websiteUrl:string;businessName?:string|null;location?:string|null})=>Promise<PublicPreviewProfile>){
  const prospectId=String(job.payload.prospectId||"");
  const {data:p}=checked(await db.from("prospects").select("*").eq("id",prospectId).maybeSingle());
  const explicit=job.payload.explicitPreviewInstruction===true&&job.user_id===job.payload.requestedBy&&/^[0-9a-f-]{36}$/i.test(String(job.payload.requestedBy||""))&&/^[0-9a-f-]{36}$/i.test(String(job.payload.instructionId||""));
  const {data:message}=explicit?{data:null}:checked(await db.from("sales_messages").select("id,prospect_id,status,scheduled_at,provider_payload").eq("id",job.payload.salesMessageId).maybeSingle());
  if(!eligible(p)||(!explicit&&(!message||message.prospect_id!==prospectId||!pending.includes(message.status)||message.provider_payload?.outreachPolicy!==PREVIEW_LED_POLICY||Number(message.provider_payload?.directStage)!==1)))return {success:true,skipped:"campaign_no_longer_eligible",aiCreditsUsed:0};
  const url=publicUrl(p.domain);
  if(!url||!sameDomain(url,job.payload.url))throw new Error("PROSPECT_SOURCE_CHANGED");
  if(await verifiedStageAsset(db,p,"design"))return {success:true,reused:true,aiCreditsUsed:0};
  const {data:cached}=checked(await db.from("async_jobs").select("payload,result,completed_at").eq("job_type","website_audit").eq("status","completed").contains("payload",{prospectId}).order("completed_at",{ascending:false}).limit(5));
  const reuse=(cached||[]).find(j=>sameDomain(j.payload?.url,url)&&j.result?.sourceProfile&&Date.parse(j.completed_at||"")>Date.now()-7*86400000);
  const profile:PublicPreviewProfile=reuse?.result?.sourceProfile||await loadProfile({websiteUrl:url,businessName:p.name,location:p.location});
  if(!profile.sourceUrl||!sameDomain(profile.sourceUrl,url))throw new Error("PROSPECT_SOURCE_REDIRECT_REVIEW_REQUIRED");
  const website=buildCreditFreeProspectConcept(p,profile);
  const id=String(job.id);
  const leadId=salesRecordId("automatic-preview-lead:"+id),businessId=salesRecordId("automatic-preview-business:"+id),websiteId=salesRecordId("automatic-preview-website:"+id);
  const previewId="sales-auto-"+id;
  const {data:existing}=checked(await db.from("leads").select("id,business_id,raw_fields,source,preview_id").eq("id",leadId).maybeSingle());
  if(existing){
    if(existing.source!=="sales_preview"||existing.preview_id!==previewId||existing.raw_fields?.prospectId!==prospectId)throw new Error("PROSPECT_PREVIEW_IDENTITY_MISMATCH");
    if(existing.raw_fields?.previewShareToken&&!salesPreviewActive(existing.raw_fields))return {success:true,skipped:"expired_requires_staff_renewal",aiCreditsUsed:0};
  }
  const name=trim(p.name)||trim(profile.businessName),industry=trim(p.industry)||"Professional services";
  checked(await db.from("businesses").upsert({id:businessId,name,owner_id:null,plan:"business",status:"pending",subscription_status:"incomplete",industry,location:trim(p.location)||null,business_nature:trim(profile.description||industry,500),business_type:"local_service",lifecycle_stage:"prospect",lifecycle_stage_changed_at:new Date().toISOString(),admin_notes:"Internal automatic sales preview "+previewId+". No domain attached."},{onConflict:"id",ignoreDuplicates:true}));
  const {data:business}=checked(await db.from("businesses").select("id,owner_id").eq("id",businessId).maybeSingle());
  if(!business||business.owner_id)throw new Error("PROSPECT_PREVIEW_BUSINESS_UNAVAILABLE");
  checked(await db.from("websites").upsert({id:websiteId,business_id:businessId,theme:website.theme,pages:website.pages,seo:website.seo,status:"draft",slug:"prospect-"+id,generation_status:"complete",preview_status:"ready",design_profile:website.theme.designProfile||"modern",design_profile_version:"1",template_version:"1",renderer_version:"1",content_schema_version:"1"},{onConflict:"id",ignoreDuplicates:true}));
  const {data:site}=checked(await db.from("websites").select("id,business_id,status,preview_status").eq("id",websiteId).maybeSingle());
  if(!site||site.business_id!==businessId||site.status!=="draft"||site.preview_status!=="ready")throw new Error("PROSPECT_PREVIEW_SITE_UNAVAILABLE");
  const {data:current}=message?checked(await db.from("sales_messages").select("status,prospect_id").eq("id",message.id).maybeSingle()):{data:null};
  const {data:latest}=checked(await db.from("prospects").select("id,outreach_status,outreach_exhausted_at,deleted_at,converted_business_id").eq("id",prospectId).maybeSingle());
  if(!eligible(latest)||(message&&(!current||!pending.includes(current.status)||current.prospect_id!==prospectId)))return {success:true,skipped:"campaign_no_longer_eligible",aiCreditsUsed:0};
  const raw=existing?.raw_fields||{};
  const issued=raw.previewShareIssuedAt||new Date().toISOString();
  const token=raw.previewShareToken||"s_"+crypto.randomBytes(15).toString("base64url");
  const expiresAt=new Date(Date.parse(issued)+(raw.previewShareViewedAt?SALES_PREVIEW_TTL_MS:SALES_PREVIEW_UNVIEWED_TTL_MS)).toISOString();
  const shareUrl=appUrl+"/p/"+token;
  const fields={prospectId,businessName:name,industry,previewProfile:{businessName:name,sourceUrl:profile.sourceUrl},internalSalesPreview:true,previewGenerationMethod:"deterministic",previewAiCostUsd:0,previewShareToken:token,previewShareIssuedAt:issued,previewShareExpiresAt:expiresAt,previewPublishedAt:issued,previewBusinessId:businessId,previewWebsiteId:websiteId,shareablePreviewUrl:shareUrl,
    salesPreviewSummary:{headline:trim(profile.heroHeadline||name,220),opportunitySummary:"A private illustrative redesign based on publicly accessible business information. Content and imagery require approval before launch.",proposedStructure:website.pages.map(page=>trim(page.title,120)).slice(0,5),proofSignals:[],primaryConversionPath:"Make it easier to understand services and enquire",recommendedProduct:{slug:"managed-website",label:"Managed Website",reason:"Review the scope and ongoing service before committing.",salesMotion:"self_serve"}}};
  checked(await db.from("leads").upsert({id:leadId,business_id:businessId,name,email:"sales-preview+"+id+"@bennietay.com",message:"Internal automatic website concept",source:"sales_preview",source_page:"/generate-preview?sales=1",form_name:"Internal sales preview",status:"new",preview_id:previewId,raw_fields:fields},{onConflict:"id",ignoreDuplicates:true}));
  const {data:saved}=checked(await db.from("leads").select("business_id,raw_fields").eq("id",leadId).maybeSingle());
  if(!saved||saved.business_id!==businessId||saved.raw_fields?.prospectId!==prospectId||!salesPreviewActive(saved.raw_fields))throw new Error("PROSPECT_PREVIEW_PERSISTENCE_FAILED");
  const persistedUrl=appUrl+"/p/"+saved.raw_fields.previewShareToken;
  checked(await db.from("prospects").update({design_preview_url:persistedUrl,preview_generated_at:new Date().toISOString()}).eq("id",prospectId).is("deleted_at",null).is("converted_business_id",null).is("outreach_exhausted_at",null));
  return {success:true,previewUrl:persistedUrl,expiresAt:saved.raw_fields.previewShareExpiresAt,aiCreditsUsed:0,reusedSource:!!reuse};
}
