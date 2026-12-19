import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const front = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
const salesRoutes = readFileSync(new URL("../server/salesAutomationRoutes.ts", import.meta.url), "utf8");
const salesInbox = readFileSync(new URL("../server/salesInboxRoutes.ts", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/salesOperations.ts", import.meta.url), "utf8");

test("first contact opens curiosity draft without generating a website preview", () => {
  const start = front.indexOf("const preparePreviewAndEmail =");
  const end = front.indexOf("const convertProspect =", start);
  const route = front.slice(start, end);
  assert.match(route, /await openOutreachComposer\(prospect\)/);
  assert.match(route, /first touch is a curiosity email/i);
  assert.doesNotMatch(route, /prepareDesignConcept|ensureProspectPreview|design_preview_url/);
  assert.match(front, /chooseProspectFollowUp\(prospect, history.messages \|\| \[\]\)/);
  assert.match(front, /requiredFollowUpAssetKind\(next\.policy,next\.stage\)/);
  assert.match(front, /ensureProspectPreview\(request\.prospect\)/);
  assert.match(front, /reviewedPreviewUrlRef\.current!==asset\.url/);
  assert.match(front, /specific_observation: observation/);
  assert.match(front, /Review Day /);
});

test("backend verifies stage history and preserves each campaign cadence", () => {
  assert.match(server, /OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  assert.match(server, /if \(followUpStage \|\| input.channel !== "email"/);
  assert.match(server, /outreachPolicy\s*=\s*next\.policy/);
  assert.match(server, /campaignOffsets\s*=\s*next\.offsets/);
  assert.match(server, /const gaps\s*=\s*outreachGaps\(outreachPolicy,\s*campaignOffsets\)/);
  assert.match(server, /await verifiedStageAsset\(db,prospect,required,/);
  assert.match(server, /!asset\|\|!input\.bodyText\.includes\(asset\.url\)/);
  assert.match(server, /const finalFollowUp\s*=\s*followUpStage\s*===\s*gaps\.length/);
  assert.match(server, /finalFollowUp \|\| replyToMessageId \? null : new Date\(new Date\(now\)\.getTime\(\) \+ gaps\[followUpStage\|\|0\] \* 86400000\)/);
  assert.match(server, /Superseded by manually sent follow-up/);
  assert.match(salesRoutes, /templateId: z.string\(\).trim\(\).max\(80\).regex\(\/\^\[a-z\]\[a-z0-9_-\]\*\$\/i\)/);
  assert.match(salesInbox, /provider_message_id,provider_payload/);
});

test("short secured report URLs work as follow-up assets", () => {
  assert.match(server, /const shortReview = \/\^\\\/review/);
  assert.match(front, /A-Za-z0-9_-/);
});
