import test from "node:test";
import assert from "node:assert/strict";
import {customAcquisitionMetrics,nativeConfigurationReadiness} from "../server/customAcquisitionReadiness";
test("named custom offers count recorded enquiries and accepted proposals, not inferred payments",()=>{
 const r=customAcquisitionMetrics([{status:"new",raw_fields:{selectedProduct:"custom-wordpress",customPackage:"growth"}},{status:"new",raw_fields:{selectedProduct:"custom-wordpress"}},{status:"new",raw_fields:{selectedProduct:"website-growth",customPackage:"growth"}}],[{qualification_category:"tier_a",website_verified_at:"2026-12-01"},{qualification_category:"tier_c"}],[{status:"Accepted",config:{pilotId:"custom-wordpress",customProjectAgreement:{packageId:"growth"}}}]);
 assert.equal(r.offers[1].startingPrice,5800);assert.equal(r.offers[1].enquiries,1);assert.equal(r.offers[1].unanswered,1);assert.equal(r.offers[1].accepted,1);assert.equal(r.unassignedCustomEnquiries,1);assert.equal(r.qualifiedProspects,1);assert.equal(r.websiteEvidenceRecorded,1);assert.equal(r.eligibilityReviewRecorded,0);
});
test("activation configuration is fail closed without exposing credential values",()=>{
 assert.deepEqual(nativeConfigurationReadiness({},null),{paymentMode:"disabled",databaseGuard:null,wordpressEnabled:false,recoveryKeyConfigured:false});
 assert.deepEqual(nativeConfigurationReadiness({CUSTOM_PROJECT_PAYMENTS_MODE:"live",VERCEL_ENV:"production",WORDPRESS_PROVISIONING_ENABLED:"true",WORDPRESS_RECOVERY_ENCRYPTION_KEY:Buffer.alloc(32).toString("base64")},true),{paymentMode:"live",databaseGuard:true,wordpressEnabled:true,recoveryKeyConfigured:true});
});
test("production vault readiness cannot leak a secret or enable preview",()=>{
 assert.equal(nativeConfigurationReadiness({VERCEL_ENV:"production"},true,true).recoveryKeyConfigured,true);
 assert.equal(nativeConfigurationReadiness({VERCEL_ENV:"preview"},true,true).recoveryKeyConfigured,false);
 assert.equal(nativeConfigurationReadiness({VERCEL_ENV:"production",WORDPRESS_RECOVERY_ENCRYPTION_KEY:"invalid"},true,true).recoveryKeyConfigured,false);
});
