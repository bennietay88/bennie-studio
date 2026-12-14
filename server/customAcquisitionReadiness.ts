import {projectOfferList,isProjectOfferId} from "../src/lib/customProjectOffers.js";
import {nativeProjectMode} from "./nativeCustomProjectRoutes.js";
export function customAcquisitionMetrics(leads:any[],prospects:any[],proposals:any[]){
 const offers=projectOfferList.map(p=>{
  const relevant=leads.filter(l=>l.raw_fields?.selectedProduct==="custom-wordpress"&&l.raw_fields?.customPackage===p.id);
  const quoteRows=proposals.filter(q=>q.config?.pilotId==="custom-wordpress"&&q.config?.customProjectAgreement?.packageId===p.id);
  return {id:p.id,name:p.name,startingPrice:p.price,enquiries:relevant.length,unanswered:relevant.filter(l=>l.status==="new"&&!l.first_response_at).length,proposals:quoteRows.length,accepted:quoteRows.filter(q=>q.status==="Accepted").length};
 });
 return {offers,unassignedCustomEnquiries:leads.filter(l=>l.raw_fields?.selectedProduct==="custom-wordpress"&&!isProjectOfferId(l.raw_fields?.customPackage)).length,
 qualifiedProspects:prospects.filter(p=>["tier_a","tier_b"].includes(p.qualification_category)).length,
 websiteEvidenceRecorded:prospects.filter(p=>Boolean(p.website_verified_at)).length,
 eligibilityReviewRecorded:prospects.filter(p=>Boolean(p.contact_eligibility_reviewed_at)).length,
 unclassifiedProspects:prospects.filter(p=>!["tier_a","tier_b","tier_c"].includes(p.qualification_category)).length,
 missingWebsiteEvidence:prospects.filter(p=>!p.website_verified_at).length,
 missingContactReview:prospects.filter(p=>!p.contact_eligibility_reviewed_at).length,
 qualifiedMissingReview:prospects.filter(p=>["tier_a","tier_b"].includes(p.qualification_category)&&(!p.website_verified_at||!p.contact_eligibility_reviewed_at)).length,
 activeProspects:prospects.length};
}
export function nativeConfigurationReadiness(env:NodeJS.ProcessEnv=process.env,guard:boolean|null=null,vaultKeyReady=false){
 const recoveryKey=Buffer.from(env.WORDPRESS_RECOVERY_ENCRYPTION_KEY||"","base64");
 return {paymentMode:nativeProjectMode(env)||"disabled",databaseGuard:guard,wordpressEnabled:env.WORDPRESS_PROVISIONING_ENABLED==="true",recoveryKeyConfigured:env.WORDPRESS_RECOVERY_ENCRYPTION_KEY?recoveryKey.length===32:env.VERCEL_ENV==="production"&&vaultKeyReady};
}
