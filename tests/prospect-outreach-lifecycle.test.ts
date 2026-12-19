import assert from "node:assert/strict";
import test from "node:test";
import { prospectStageLabel } from "../src/lib/prospectOutreachLifecycle.js";
import { noReplyArchiveDeadline } from "../server/prospectLifecycle.js";
test("outreach label derives from confirmed stage evidence rather than elapsed days", () => {
  const base = {cold: [], stage1: [], stage2: [], stage3: [], outreach_status: "not_started"};
  const sent = [{id:"sent"}];
  assert.equal(prospectStageLabel(base), "New");
  assert.equal(prospectStageLabel({...base, cold:sent}), "Introduction sent");
  assert.equal(prospectStageLabel({...base, cold:sent, stage1:sent}), "Introduction sent");
  assert.equal(prospectStageLabel({...base, cold:sent, stage1:sent, stage2:sent}), "Preview sent");
  assert.equal(prospectStageLabel({...base, cold:sent, stage1:sent, stage2:sent, stage3:sent}), "Close sent");
  assert.equal(prospectStageLabel({...base, outreach_status:"replied"}), "Replied");
  assert.equal(prospectStageLabel({...base, outreach_status:"lost"}), "Closed");
  assert.equal(prospectStageLabel({...base, converted_business_id:"business-1"}), "Closed");
  assert.equal(prospectStageLabel({...base, outreach_exhausted_at:"2026-12-01T00:00:00Z",outreach_status:"lost"}), "Archived");
  assert.equal(prospectStageLabel({...base, outreach_status:"contacted"}), "History unavailable");
  assert.equal(noReplyArchiveDeadline("2026-11-08T10:00:00Z"), "2026-11-10T10:00:00.000Z");
});
