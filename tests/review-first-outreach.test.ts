import test from "node:test";
import assert from "node:assert/strict";
import { REVIEW_FIRST_POLICY,outreachGaps,outreachOffsets,validReviewFirstOffsets } from "../src/lib/previewLedOutreach.ts";
import { chooseProspectFollowUp,chooseProspectFollowUpTemplate,requiredFollowUpAssetKind } from "../src/lib/prospectFollowUpComposer.ts";
import { salesPreviewActive,salesPreviewExpiresAt,SALES_PREVIEW_TTL_MS } from "../src/lib/prospectPreviewLifetime.ts";
test("new campaigns retain the review first cadence snapshot",()=>{
 assert.deepEqual(outreachGaps(REVIEW_FIRST_POLICY),[2,3,2]);
 assert.deepEqual(outreachOffsets(REVIEW_FIRST_POLICY,[1,4,8]),[1,4,8]);
 assert.equal(validReviewFirstOffsets([2,2,7]),false);
 const sent={direction:"outbound",channel:"email",status:"sent",sent_at:"2026-12-01T00:00:00Z",provider_payload:{outreachPolicy:REVIEW_FIRST_POLICY,outreachOffsets:[2,5,7]}};
 const p={outreach_status:"contacted"};
 assert.equal(chooseProspectFollowUp(p,[sent],new Date("2026-12-02")).kind,"wait");
 const next=chooseProspectFollowUp(p,[sent],new Date("2026-12-03"));
 assert.equal(next.stage,1);assert.equal(next.policy,REVIEW_FIRST_POLICY);
 assert.equal(chooseProspectFollowUpTemplate(1,true,"design",REVIEW_FIRST_POLICY),"preview_review_first_report");
 assert.equal(chooseProspectFollowUpTemplate(2,true,"audit",REVIEW_FIRST_POLICY),"preview_review_first_design");
 assert.equal(chooseProspectFollowUpTemplate(3,true,null,REVIEW_FIRST_POLICY),"preview_review_first_offer");
 assert.equal(requiredFollowUpAssetKind(REVIEW_FIRST_POLICY,1),"audit");
 assert.equal(requiredFollowUpAssetKind(REVIEW_FIRST_POLICY,2),"design");
});
test("seven day lifetime caps legacy 90 day expiry and fails closed",()=>{
 const start=Date.parse("2026-12-01T00:00:00Z");
 const raw={previewPublishedAt:new Date(start).toISOString(),previewShareExpiresAt:new Date(start+90*86400000).toISOString()};
 assert.equal(salesPreviewExpiresAt(raw),start+SALES_PREVIEW_TTL_MS);
 assert.equal(salesPreviewActive(raw,start+SALES_PREVIEW_TTL_MS-1),true);
 assert.equal(salesPreviewActive(raw,start+SALES_PREVIEW_TTL_MS),false);
 assert.equal(salesPreviewActive({}),false);
 assert.equal(salesPreviewActive({...raw,previewShareRevokedAt:"revoked"},start),false);
});
