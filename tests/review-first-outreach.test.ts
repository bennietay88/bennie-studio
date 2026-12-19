import test from "node:test";
import assert from "node:assert/strict";
import { REVIEW_FIRST_POLICY,outreachGaps,outreachOffsets,validReviewFirstOffsets } from "../src/lib/previewLedOutreach.ts";
import { chooseProspectFollowUp,chooseProspectFollowUpTemplate,requiredFollowUpAssetKind } from "../src/lib/prospectFollowUpComposer.ts";
import { salesPreviewActive,salesPreviewExpiresAt,SALES_PREVIEW_TTL_MS,SALES_PREVIEW_UNVIEWED_TTL_MS } from "../src/lib/prospectPreviewLifetime.ts";
test("retired review-first snapshots normalize to the two-step preview flow",()=>{
 assert.deepEqual(outreachGaps(REVIEW_FIRST_POLICY),[2,3]);
 assert.deepEqual(outreachOffsets(REVIEW_FIRST_POLICY,[1,4,8]),[2,5]);
 const sent={direction:"outbound",channel:"email",status:"sent",sent_at:"2026-12-01T00:00:00Z",provider_payload:{outreachPolicy:REVIEW_FIRST_POLICY,outreachOffsets:[2,5,7]}};
 const p={outreach_status:"contacted"};
 assert.equal(chooseProspectFollowUp(p,[sent],new Date("2026-12-03")).stage,1);
 assert.equal(chooseProspectFollowUp(p,[sent],new Date("2026-12-03")).policy,"preview_led_v1");
 assert.equal(requiredFollowUpAssetKind(REVIEW_FIRST_POLICY,1),undefined);
});
test("unopened preview links expire after three days and opened links cap at seven days",()=>{
 const start=Date.parse("2026-12-01T00:00:00Z");
 const raw={previewPublishedAt:new Date(start).toISOString(),previewShareExpiresAt:new Date(start+90*86400000).toISOString()};
 assert.equal(salesPreviewExpiresAt(raw),start+SALES_PREVIEW_UNVIEWED_TTL_MS);
 assert.equal(salesPreviewActive(raw,start+SALES_PREVIEW_UNVIEWED_TTL_MS-1),true);
 assert.equal(salesPreviewActive(raw,start+SALES_PREVIEW_UNVIEWED_TTL_MS),false);
 const viewed={...raw,previewShareViewedAt:new Date(start+86400000).toISOString()};
 assert.equal(salesPreviewExpiresAt(viewed),start+SALES_PREVIEW_TTL_MS);
 assert.equal(salesPreviewActive({}),false);
 assert.equal(salesPreviewActive({...raw,previewShareRevokedAt:"revoked"},start),false);
});
