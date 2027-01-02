import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getConfirmedReviewObservation, getConfirmedReviewInsight, appendRecipientReviewLink } from "../src/lib/salesAutomation.ts";
import { buildEmailTemplateDraft, hasUnresolvedEmailPlaceholders } from "../src/components/SuperAdmin/EmailTemplateHub.tsx";

const reviewUrl = "https://app.example.com/website-audit?report=00000000-0000-4000-8000-000000000001&key=secret";
const prospect = { name: "Example Dental", location: "London", preview_url: reviewUrl };
const finding = "No clear contact or booking action was found in the sampled page links";

test("confirmed audit evidence is used, not unverified assumptions", () => {
  assert.equal(getConfirmedReviewObservation({ findings: [
    { observation: "needs_review", priority: "high", whatWeFound: "Assumed UX failure" },
    { observation: "confirmed", priority: "medium", whatWeFound: finding },
  ] }), finding);
  assert.equal(getConfirmedReviewObservation({ findings: [
    { observation: "needs_review", whatWeFound: "We think something is wrong" },
  ] }), "");
});

test("new outreach drafts present verified findings without automatically exposing the audit link", () => {
  for (const templateId of ["enquiry", "portfolio", "services", "mobile", "booking", "follow-up"]) {
    const draft = buildEmailTemplateDraft(templateId, prospect, finding);
    assert.equal(draft.split(reviewUrl).length - 1, 0, templateId);
    assert.equal(hasUnresolvedEmailPlaceholders(draft), false, templateId);
    assert.match(draft, /enquiry action clearer|No clear contact or booking action/);
  }
  const introduction = buildEmailTemplateDraft("introduction", prospect, finding);
  assert.match(introduction, /preview idea tailored to your business/);
  assert.doesNotMatch(introduction, /practical improvement|https?:\/\//);
  const auditFollowUp = buildEmailTemplateDraft("audit-follow-up", prospect, finding);
  assert.match(auditFollowUp, /app\.bennietay\.com\/portfolio/);
  assert.doesNotMatch(auditFollowUp, /website-audit\?report=/);
});

test("missing verified observation is blocked until a human records evidence", () => {
  const draft = buildEmailTemplateDraft("enquiry", prospect, "");
  assert.equal(hasUnresolvedEmailPlaceholders(draft), true);
  assert.match(draft, /add a specific, verified page or listing observation/);
  assert.doesNotMatch(draft, /website-audit\?/);
});

test("review link is not duplicated by repeated draft rendering", () => {
  const draft = buildEmailTemplateDraft("enquiry", prospect, finding);
  const first = appendRecipientReviewLink(draft, reviewUrl);
  assert.equal(first.split(reviewUrl).length - 1, 1);
  assert.equal(appendRecipientReviewLink(first, reviewUrl), first);
  assert.equal(appendRecipientReviewLink("Hello", "javascript:alert(1)"), "Hello");
});

test("prospect workflow uses on-demand previews without requesting a report", () => {
  const ui = readFileSync("src/components/SuperAdmin/ProspectExplorer.tsx", "utf8");
  assert.match(ui, /buildEmailTemplateDraft/);
});

test("audit inline insight selects verified issue with its corresponding fix, not a generic link", () => {
  const report = { findings: [
    { observation: "needs_review", priority: "high", whatWeFound: "Suspicious issue not yet verified", recommendation: "Do not use this" },
    { observation: "confirmed", priority: "medium", whatWeFound: "Service area is missing from the service page", recommendation: "List the towns served beside the enquiry action" },
    { observation: "confirmed", priority: "high", whatWeFound: "The main quote button is not visible on the homepage", recommendation: "Put a Request a Quote action beside the service headline" },
  ] };
  const insight = getConfirmedReviewInsight(report);
  assert.deepEqual(insight, {
    observation: "The main quote button is not visible on the homepage",
    recommendation: "Put a Request a Quote action beside the service headline",
  });
  const draft = buildEmailTemplateDraft("enquiry", prospect, insight!.observation, insight!.recommendation);
  assert.match(draft, /main quote button is not visible/);
  assert.match(draft, /Put a Request a Quote action beside the service headline/);
  assert.doesNotMatch(draft, /website-audit\?|https?:\/\//);
  assert.equal(getConfirmedReviewInsight({ findings: [
    { observation: "needs_review", whatWeFound: "This needs checking on the page", recommendation: "Make the contact path clearer" },
  ] }), null);
});

test("sequence enrollment composes stage-aware verified preview or honest portfolio drafts", () => {
  const sales = readFileSync("server/salesAutomationRoutes.ts", "utf8");
  assert.match(sales, /body_text: followUpDraft\?\.body_text \|\| render\(step\.body_template\),/);
  assert.match(sales, /resolveProspectFollowUpAsset\(entity\)/);
  assert.match(sales, /renderProspectFollowUpStage\(/);
  assert.doesNotMatch(sales, /Your website review: \$\{savedReview\}/);
  assert.match(sales, /recommendation: body\.recommendation/);
});

test("prospect composer keeps the introduction simple and schedules policy-specific labelled follow-ups", () => {
  const ui = readFileSync("src/components/SuperAdmin/ProspectExplorer.tsx", "utf8");
  assert.doesNotMatch(ui, /website-review|reviewCache|import-audits/);
  assert.match(ui, /ensureProspectPreview/);
  assert.match(ui, /reviewUrl: null/);
  assert.match(ui, /const generatedUrl = await ensureProspectPreview\(targetProspect\)/);
  const composerStart = ui.indexOf("const openOutreachComposer =");
  const composerEnd = ui.indexOf("const closeOutreachComposer", composerStart);
  const composer = ui.slice(composerStart, composerEnd);
  assert.ok(composerStart >= 0 && composerEnd > composerStart);
  assert.match(composer, /if \(required === "design"\) \{/);
  assert.match(composer, /setOutreachSubject\(draft\.subject\)/);
  assert.match(composer, /setOutreachBody\(draft\.body_text\)/);
  assert.doesNotMatch(composer, /await sendOutreach\(/);
  assert.doesNotMatch(ui, /Recommended fix \(included in the email\)/);
  assert.doesNotMatch(ui, /outreachRecommendation/);
  const operations = readFileSync("server/salesOperations.ts", "utf8");
  assert.match(operations, /directProspectFollowUp: true/);
  assert.match(operations, /const savedOffsets\s*=\s*firstMessage\.provider_payload\?\.outreachOffsets/);
  assert.match(operations, /const offsets\s*=\s*configuredOutreachOffsets\(policy,\s*savedOffsets\)/);
  assert.match(operations, /const gaps\s*=\s*outreachGaps\(policy,\s*savedOffsets\)/);
  assert.match(operations, /delayHours:\s*gaps\[i\]\s*\*\s*24/);
  assert.match(operations, /followUpStage: "FOLLOW_UP_" \+ \(i \+ 1\) \+ "_OF_" \+ gaps.length/);
  // Manual follow-ups remain ineligible by default; automatic enrollment is
  // limited to the explicitly enabled, evidence-first local policy.
  assert.match(operations, /const automatic=Boolean\(input\.localAutoPolicyId && evidencePackActive && policy===PREVIEW_LED_POLICY && gaps\.length===2 && firstMessage\.provider_name==="resend" && firstMessage\.provider_accepted_at && !salesEmailPermissionBlockReason\(contact,new Date\(now\)\) && !input\.experimentId\)/);
  assert.match(operations, /autoSendEligible: automatic, awaitingPriorStage: i > 0/);
  assert.match(operations, /status: automatic&&i===0\?"queued":"draft"/);
  assert.match(operations, /localAutoPolicyId:input\.localAutoPolicyId,approvedCopyHash:autoCopyHash/);
  assert.doesNotMatch(ui, /prospect\.preview_url \? ` I prepared a quick preview here:/);
});
