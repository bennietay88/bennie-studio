import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const front = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
const bulkFollowUps = readFileSync(new URL("../src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", import.meta.url), "utf8");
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
  assert.match(front, /await ensureProspectPreview\(targetProspect\)/);
  const composerStart = front.indexOf("const openOutreachComposer =");
  const composerEnd = front.indexOf("const closeOutreachComposer", composerStart);
  const composer = front.slice(composerStart, composerEnd);
  assert.ok(composerStart >= 0 && composerEnd > composerStart);
  assert.match(composer, /setOutreachSubject\(draft\.subject\)/);
  assert.match(composer, /setOutreachBody\(draft\.body_text\)/);
  assert.doesNotMatch(composer, /await sendOutreach\(/);
  assert.doesNotMatch(front, /previewForReview|previewGenerationRequest|reviewedPreviewUrlRef/);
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


test("bulk outreach uses in-page popup dialogs and sends after either batch preparation choice", () => {
  const launcherStart = front.indexOf("const openBulkComposerWindow =");
  const launcherEnd = front.indexOf("const personalizedIntro", launcherStart);
  const launcher = front.slice(launcherStart, launcherEnd);
  assert.doesNotMatch(launcher, /window\.open|localStorage|window\.close/);
  assert.match(launcher, /setManualBulkIntroOpen\(true\)/);
  assert.match(launcher, /setManualBulkOpen\(true\)/);
  assert.match(bulkFollowUps, /Preview all & send/);
  assert.match(bulkFollowUps, /Portfolio all & send/);
  assert.match(bulkFollowUps, /await sendRows\(workingRows,sendable\)/);
  assert.match(bulkFollowUps, /await sendRows\(portfolioRows,sendable\)/);
  assert.doesNotMatch(bulkFollowUps, /previewReviewUrl|previewOpened|Open each generated preview|I checked the previews/);
});
