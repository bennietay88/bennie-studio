import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildWebsiteStudioMilestones,
  getWebsiteStudioNextAction,
  getWebsiteStudioContentSignature,
  hasUnsavedWebsiteStudioChanges,
} from "../src/lib/websiteStudioWorkspace.js";

const read = (path: string) => readFileSync(path, "utf8");

const baseWebsite = () => ({
  pages: [{ id: "home", title: "Home", slug: "", sections: [{ id: "hero", type: "hero" }] }],
  theme: { primaryColor: "#123456", fontFamily: "Inter" },
  seo: {
    title: "Studio website",
    description: "A clear website description",
    keywords: ["studio"],
    workflowStatus: "draft",
    deliveryQuality: { responsiveQaApproved: false },
    launchGate: { ready: false },
    buttonHealth: { total: 1, working: 1 },
  },
});

test("Website Studio content signature tracks editable pages, design and SEO fields", () => {
  const original = baseWebsite();
  const signature = getWebsiteStudioContentSignature(original);
  assert.equal(hasUnsavedWebsiteStudioChanges(original, signature), false);
  assert.equal(hasUnsavedWebsiteStudioChanges(original, ""), true);
  assert.equal(hasUnsavedWebsiteStudioChanges(null, ""), false);

  const contentChange = baseWebsite();
  contentChange.pages[0].sections[0].type = "services";
  assert.equal(hasUnsavedWebsiteStudioChanges(contentChange, signature), true);

  const designChange = baseWebsite();
  designChange.theme.primaryColor = "#654321";
  assert.equal(hasUnsavedWebsiteStudioChanges(designChange, signature), true);

  const seoChange = baseWebsite();
  seoChange.seo.title = "A better title";
  assert.equal(hasUnsavedWebsiteStudioChanges(seoChange, signature), true);
});

test("operational workflow updates do not masquerade as unsaved website content", () => {
  const original = baseWebsite();
  const signature = getWebsiteStudioContentSignature(original);
  const workflowUpdate = baseWebsite();
  workflowUpdate.seo.workflowStatus = "in_review";
  workflowUpdate.seo.deliveryQuality.responsiveQaApproved = true;
  workflowUpdate.seo.launchGate = { ready: true };
  workflowUpdate.seo.buttonHealth = { total: 2, working: 2 };
  assert.equal(hasUnsavedWebsiteStudioChanges(workflowUpdate, signature), false);
});

test("Website Studio milestones surface unsaved work and launch blockers", () => {
  const steps = buildWebsiteStudioMilestones({
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: true,
    qualityBlockerCount: 3,
    isLive: false,
    isInternalOperator: false,
    internalReviewApproved: false,
    responsiveQaApproved: false,
    customerApprovalRecorded: false,
  });
  assert.deepEqual(steps.map(step => step.id), ["build", "preview", "quality", "approval"]);
  assert.equal(steps[0].status, "attention");
  assert.match(steps[0].detail, /Unsaved changes/);
  assert.equal(steps[2].status, "attention");
  assert.match(steps[2].detail, /3 quality issues/);
  assert.match(steps[3].detail, /Submit the saved draft/);
});

test("review workflow states distinguish queued review from requested changes", () => {
  const base = {
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: false,
    qualityBlockerCount: 2,
    isLive: false,
    isInternalOperator: false,
    internalReviewApproved: false,
    responsiveQaApproved: false,
    customerApprovalRecorded: false,
  };
  const inReview = buildWebsiteStudioMilestones({ ...base, workflowStatus: "in_review" });
  assert.equal(inReview[3].status, "current");
  assert.match(inReview[3].detail, /Waiting for Bennie Studio/);

  const changesRequested = buildWebsiteStudioMilestones({ ...base, workflowStatus: "changes_requested" });
  assert.equal(changesRequested[3].status, "attention");
  assert.match(changesRequested[3].detail, /Address the review notes/);

  const readyToLaunch = buildWebsiteStudioMilestones({ ...base, workflowStatus: "ready_to_launch" });
  assert.equal(readyToLaunch[3].status, "current");
  assert.match(readyToLaunch[3].detail, /final launch checks/);
});

test("live websites show completed approval and launch milestones", () => {
  const steps = buildWebsiteStudioMilestones({
    pageCount: 5,
    sectionCount: 18,
    hasUnsavedChanges: false,
    qualityBlockerCount: 0,
    isLive: true,
    isInternalOperator: true,
    internalReviewApproved: true,
    responsiveQaApproved: true,
    customerApprovalRecorded: true,
  });
  assert.equal(steps[0].status, "complete");
  assert.equal(steps[2].status, "complete");
  assert.equal(steps[3].status, "complete");
  assert.equal(steps[3].detail, "Published and live");
});

test("responsive QA, quality and customer approval have distinct progress stages", () => {
  const steps = buildWebsiteStudioMilestones({
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: false,
    qualityBlockerCount: 0,
    isLive: false,
    isInternalOperator: true,
    internalReviewApproved: true,
    responsiveQaApproved: true,
    customerApprovalRecorded: false,
  });
  assert.equal(steps[1].status, "complete");
  assert.equal(steps[2].status, "complete");
  assert.equal(steps[3].status, "pending");
  assert.match(steps[3].detail, /Waiting for customer approval/);
});

test("Website Studio exposes a single guided workflow and blocks unsaved publication", () => {
  const editor = read("src/components/WebsiteEditor.tsx");
  const workflow = read("src/components/WebsiteStudioWorkflow.tsx");
  assert.match(editor, /<WebsiteStudioWorkflow/);
  assert.match(editor, /id="website-studio-launch-gate"/);
  assert.match(editor, /if \(hasUnsavedChanges\) \{/);
  assert.match(editor, /Save your latest draft changes before submitting or publishing/);
  assert.match(editor, /\["in_review", "ready_to_launch", "live"\]\.includes\(newStatus\)/);
  assert.match(workflow, /aria-label="Website Studio workflow"/);
  assert.match(workflow, /role="progressbar"/);
});

test("Website Studio supports keyboard save and preserves SEO form edits across tabs", () => {
  const editor = read("src/components/WebsiteEditor.tsx");
  assert.match(editor, /event\.metaKey \|\| event\.ctrlKey/);
  assert.match(editor, /event\.key\.toLowerCase\(\) !== "s"/);
  assert.match(editor, /void handleSubmitSeo\(handleSave\)\(\)/);
  assert.match(editor, /const seoValues = data && !isWebsiteObject \? data : getValuesSeo\(\)/);
  assert.match(editor, /if \(isSeoDirty\) resetSeo\(getValuesSeo\(\)\)/);
});

test("all publish controls funnel into the confirmation and server preflight path", () => {
  const editor = read("src/components/WebsiteEditor.tsx");
  const statusHandler = editor.slice(
    editor.indexOf('const handleUpdateStatus = async'),
    editor.indexOf('const handleUpdateWorkflowStatus'),
  );
  const workflowHandler = editor.slice(
    editor.indexOf('const handleUpdateWorkflowStatus'),
    editor.indexOf('const handleDeleteWebsite'),
  );
  const publishHandler = editor.slice(
    editor.indexOf('const handlePublish = async'),
    editor.indexOf('const handleUpdateStatus = async'),
  );
  assert.match(statusHandler, /setShowPublishConfirm\(true\)/);
  assert.doesNotMatch(statusHandler, /status:\s*"published"/);
  assert.match(workflowHandler, /newStatus === "live"[\s\S]*setShowPublishConfirm\(true\)/);
  assert.doesNotMatch(workflowHandler, /status:\s*"published"/);
  assert.match(publishHandler, /launch-readiness\?preflight=true/);
  assert.match(publishHandler, /await snapshotSavedWebsiteVersion\(website\.id\)/);
  assert.match(publishHandler, /status:\s*"published"/);
});

test("website saves and publication require a confirmed recovery snapshot", () => {
  const editor = read("src/components/WebsiteEditor.tsx");
  const snapshot = editor.slice(
    editor.indexOf("const snapshotSavedWebsiteVersion"),
    editor.indexOf("const restoreWebsiteRevision"),
  );
  assert.match(snapshot, /if \(!session\?\.access_token\) throw new Error/);
  assert.match(snapshot, /if \(!response\.ok\) throw new Error/);
  assert.match(snapshot, /throw error;/);
  assert.match(editor, /await snapshotSavedWebsiteVersion\(website\.id\);/);
  assert.match(editor, /Version history could not be opened/);
  assert.match(editor, /Save the current draft before requesting review or approving a launch/);
  assert.match(editor, /beforeunload/);
  assert.match(editor, /!hasUnsavedChangesRef\.current/);
});

test("Website Studio presents saving as the first next action when edits are unsaved", () => {
  const milestones = buildWebsiteStudioMilestones({
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: true,
    qualityBlockerCount: 0,
    isLive: false,
    isInternalOperator: true,
    internalReviewApproved: true,
    responsiveQaApproved: true,
    customerApprovalRecorded: true,
  });
  const action = getWebsiteStudioNextAction(milestones, true, false);
  assert.equal(action.target, "save");
  assert.equal(action.buttonLabel, "Save draft");
});

test("Website Studio next action follows build, preview, quality and approval order", () => {
  const base = {
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: false,
    qualityBlockerCount: 2,
    isLive: false,
    isInternalOperator: true,
    internalReviewApproved: false,
    responsiveQaApproved: false,
    customerApprovalRecorded: false,
  };
  const preview = buildWebsiteStudioMilestones(base);
  assert.equal(getWebsiteStudioNextAction(preview, false, false).target, "preview");

  const quality = buildWebsiteStudioMilestones({ ...base, responsiveQaApproved: true });
  assert.equal(getWebsiteStudioNextAction(quality, false, false).target, "quality");

  const approval = buildWebsiteStudioMilestones({
    ...base,
    qualityBlockerCount: 0,
    responsiveQaApproved: true,
  });
  assert.equal(getWebsiteStudioNextAction(approval, false, false).target, "approval");
});

test("a live website has no further release action", () => {
  const milestones = buildWebsiteStudioMilestones({
    pageCount: 4,
    sectionCount: 12,
    hasUnsavedChanges: false,
    qualityBlockerCount: 0,
    isLive: true,
    isInternalOperator: true,
    internalReviewApproved: true,
    responsiveQaApproved: true,
    customerApprovalRecorded: true,
  });
  const action = getWebsiteStudioNextAction(milestones, false, true);
  assert.equal(action.target, "complete");
  assert.equal(action.buttonLabel, "Published");
});

test("the workflow primary action saves drafts through the editor's validated save handler", () => {
  const editor = read("src/components/WebsiteEditor.tsx");
  const workflow = read("src/components/WebsiteStudioWorkflow.tsx");
  assert.match(editor, /onSaveDraft=\{\(\) => \{/);
  assert.match(editor, /void handleSubmitSeo\(handleSave\)\(\)/);
  assert.match(workflow, /onSaveDraft\(\)/);
  assert.match(workflow, /aria-label=\{nextAction\.title \+ ": " \+ nextAction\.buttonLabel\}/);
});
