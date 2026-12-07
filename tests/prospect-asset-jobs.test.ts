import test from "node:test";
import assert from "node:assert/strict";
import { prospectAssetWindow, selectProspectAssetCandidates } from "../server/prospectAssetJobs.ts";
test("prepare reviews early and design only close to the planned send",()=>{
 const now=Date.parse("2026-12-07T01:00:00Z");
 assert.equal(prospectAssetWindow(1,"2026-12-09T01:00:00Z",now),true);
 assert.equal(prospectAssetWindow(2,"2026-12-12T01:00:00Z",now),false);
 assert.equal(prospectAssetWindow(2,"2026-12-08T01:00:00Z",now),true);
 assert.equal(prospectAssetWindow(3,"2026-12-08T01:00:00Z",now),false);
 const base={prospect_id:"p",scheduled_at:"2026-12-08T01:00:00Z",provider_payload:{outreachPolicy:"review_first_v2",directStage:1}};
 assert.equal(selectProspectAssetCandidates([{...base,status:"draft"},{...base,status:"suppressed"},{...base,status:"cancelled"}],now).length,1);
});
