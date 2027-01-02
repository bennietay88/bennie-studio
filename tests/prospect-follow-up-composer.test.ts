import assert from "node:assert/strict";
import test from "node:test";
import { chooseProspectFollowUp, chooseProspectFollowUpTemplate, isStagedFollowUpTemplate } from "../src/lib/prospectFollowUpComposer.js";

const first = { direction: "outbound", channel: "email", status: "sent", sent_at: "2026-11-05T00:26:03.848Z" };
const prospect = { outreach_status: "contacted", website_status: "unknown", domain: null };

test("real Nashville prospect history selects a no-site Day 3 follow-up", () => {
  const next = chooseProspectFollowUp(prospect, [first], new Date("2026-11-08T07:31:00Z"));
  assert.equal(next.kind, "follow_up");
  assert.equal(next.stage, 1);
  assert.equal(chooseProspectFollowUpTemplate(1, false), "day3_portfolio_no_site");
  assert.equal(chooseProspectFollowUpTemplate(1, true, "audit"), "day3_audit");
  assert.equal(chooseProspectFollowUpTemplate(2, false), "day8_no_site");
  assert.equal(chooseProspectFollowUpTemplate(3, false), "day15_no_site");
  assert.equal(chooseProspectFollowUpTemplate(1, "unknown"), "day3_neutral");
  assert.equal(chooseProspectFollowUpTemplate(2, "unknown"), "day8_neutral");
});

test("preview cadence has two follow-ups and sequence cap uses only confirmed sends", () => {
  assert.equal(chooseProspectFollowUp(prospect, [], new Date("2026-11-08")).kind, "intro");
  assert.equal(chooseProspectFollowUp(prospect, [first], new Date("2026-11-06")).kind, "wait");
  const day3 = { ...first, sent_at: "2026-11-08T00:27:00Z" };
  assert.equal(chooseProspectFollowUp(prospect, [first, day3], new Date("2026-11-10T00:28:00Z")).stage, 2);
  const close = { ...first, sent_at: "2026-11-10T00:28:00Z" };
  assert.equal(chooseProspectFollowUp(prospect, [first, day3, close], new Date("2026-11-13T00:29:00Z")).kind, "stop");
});

test("replies, closed records and queued stage sends cannot cause duplicate outreach", () => {
  assert.equal(chooseProspectFollowUp(prospect, [first, { direction: "inbound" }], new Date("2026-11-10")).kind, "stop");
  assert.equal(chooseProspectFollowUp({outreach_status:"lost"}, [first], new Date("2026-11-10")).kind, "stop");
  assert.equal(chooseProspectFollowUp(prospect, [first, {direction:"outbound",channel:"email",status:"queued", provider_payload:{directStage:1}}],new Date("2026-11-10")).kind,"stop");
  assert.equal(chooseProspectFollowUp(prospect, [first, {direction:"outbound",status:"draft",provider_payload:{directStage:1}}],new Date("2026-11-10")).kind,"follow_up");
  assert.equal(isStagedFollowUpTemplate("day3_portfolio_no_site"), true);
  assert.equal(isStagedFollowUpTemplate("general-introduction"), false);
});


test("uncertain failed stage attempts block re-sends while confirmed provider rejections remain retryable", () => {
  const now = new Date("2026-11-10T00:00:00Z");
  const failedUncertain = {
    direction: "outbound", channel: "email", status: "failed", delivery_state: "uncertain",
    provider_payload: { directStage: 1 },
  };
  const failedRejected = { ...failedUncertain, delivery_state: "failed" };
  assert.equal(chooseProspectFollowUp(prospect, [first, failedUncertain], now).kind, "stop");
  assert.match(String(chooseProspectFollowUp(prospect, [first, failedUncertain], now).reason), /uncertain delivery outcome/i);
  assert.equal(chooseProspectFollowUp(prospect, [first, failedRejected], now).kind, "follow_up");
});

test("old and missing policy snapshots normalize to the supported preview flow", () => {
  for (const policy of [undefined, "preview_led_v1", "review_first_v2"]) {
    const intro = {...first, sent_at: "2026-12-01T00:00:00Z", provider_payload: {outreachPolicy: policy, outreachOffsets: [2,5,7]}};
    const preview = {...first, sent_at: "2026-12-03T00:00:00Z"};
    assert.equal(chooseProspectFollowUp(prospect,[intro],new Date("2026-12-02")).kind,"wait");
    assert.equal(chooseProspectFollowUp(prospect,[intro],new Date("2026-12-03")).stage,1);
    assert.equal(chooseProspectFollowUp(prospect,[intro,preview],new Date("2026-12-05")).stage,2);
    const close = {...first, sent_at: "2026-12-06T00:00:00Z"};
    const final=chooseProspectFollowUp(prospect,[intro,preview,close],new Date("2026-12-11"));
    assert.equal(final.kind,"stop");
  }
});


import { readFileSync } from "node:fs";
test("preparing a design follow-up opens an email draft without sending it", () => {
  const source = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
  const start = source.indexOf("const openOutreachComposer = async");
  const end = source.indexOf("const closeOutreachComposer", start);
  assert.ok(start >= 0 && end > start, "outreach composer implementation should exist");
  const implementation = source.slice(start, end);
  assert.doesNotMatch(implementation, /await sendOutreach\\(/);
  assert.match(implementation, /if \\(required === "design"\\) \\{[\\s\\S]*?setOutreachProspect\\(targetProspect\\);[\\s\\S]*?setOutreachSubject\\(draft\\.subject\\);[\\s\\S]*?setOutreachBody\\(draft\\.body_text\\);[\\s\\S]*?return;/);
});
