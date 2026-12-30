import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { MAX_MANUAL_BULK_INTRO, prepareManualBulkIntro } from "../src/lib/manualBulkProspectIntros.ts";

const CONTACT = {
  id: "p1", name: "Example Carpentry", contact_email: "info@example.com",
  design_preview_url: "https://app.bennietay.com/p/s_12345678901234567890",
  outreach_status: "not_started", status: "qualified",
  website_status: "weak", website_verified_at: new Date(Date.now()-86400000).toISOString(), website_evidence_source_url: "https://example.com/contact", website_verification_method: "Manual browser review", website_finding: "The contact page has no visible quote button", website_verified_by: "admin", website_evidence_confidence: "high",
  marketing_consent: true, consent_email: "info@example.com",
  consent_timestamp: "2026-08-25T10:00:00Z", consent_source: "Recipient requested information via website signup",
  contact_jurisdiction: "US", contact_recipient_type: "business", contact_lawful_basis: "consent",
};
const SENT = { direction: "outbound", channel: "email", status: "sent", sent_at: "2026-10-01T09:00:00Z" };

test("manual bulk introductions show up to 25 personalized opening emails", () => {
  assert.equal(MAX_MANUAL_BULK_INTRO, 25);
  const preview = prepareManualBulkIntro(CONTACT, []);
  assert.equal(preview.kind, "ready");
  assert.match(String(preview.subject), /Example Carpentry/);
  assert.match(String(preview.bodyText), /Bennie Studio/);
  assert.match(String(preview.bodyText), /Example Carpentry team/);
});

test("saved intro template overrides are rendered for every individual prospect", () => {
  const preview = prepareManualBulkIntro({ ...CONTACT, contact_first_name: "Jamie", website_verified_at:null, design_preview_url:"https://previews.example.com/carpentry" }, [], {
    intro: { subject: "Hello {{business_name}}", body: "Hi {{first_name}},\n\n{{specific_observation}}\n\nHere is our portfolio: {{portfolio_url}}\n\nBennie" },
  });
  assert.equal(preview.kind, "ready");
  assert.equal(preview.subject, "Hello Example Carpentry");
  assert.match(String(preview.bodyText), /Hi Jamie,/);
  assert.doesNotMatch(String(preview.bodyText), /https:\/\/previews\.example\.com\/carpentry/);
});

test("manual bulk introductions skip any existing email record, including drafts, failures and cancellations", () => {
  for (const status of ["sent", "delivered", "draft", "sending", "queued", "failed", "cancelled", "bounced"]) {
    const outcome = prepareManualBulkIntro(CONTACT, [{ ...SENT, status }]);
    assert.equal(outcome.kind, "skip", status);
    assert.match(String(outcome.reason), /already exists/);
  }
  const reply = prepareManualBulkIntro(CONTACT, [{ direction: "inbound", status: "replied" }]);
  assert.equal(reply.kind, "skip");
  assert.match(String(reply.reason), /replied/);
});

test("manual bulk introductions exclude missing emails, queued and closed or converted prospects", () => {
  assert.equal(prepareManualBulkIntro({ ...CONTACT, contact_email: "" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, contact_email: "bad-email" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, outreach_status: "queued" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, outreach_status: "contacted" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, outreach_status: "replied" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, status: "lost" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, outreach_exhausted_at: "2026-10-01" }, []).kind, "skip");
  assert.equal(prepareManualBulkIntro({ ...CONTACT, converted_business_id: "customer-1" }, []).kind, "skip");
});

test("unresolved placeholders never become send-ready messages", () => {
  const outcome = prepareManualBulkIntro({...CONTACT,website_verified_at:null}, [], {
    intro: { subject: "For {{business_name}}", body: "Hello {{first_name}}, please see [INSERT LINK]." },
  });
  assert.equal(outcome.kind, "skip");
  assert.match(String(outcome.reason), /Refresh the prospect record/);
});


test("bulk send uses an explicit send action without separate permission management", () => {
  const bulkIntro = readFileSync("src/components/SuperAdmin/ManualBulkProspectIntros.tsx", "utf8");
  const bulkFollowUp = readFileSync("src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", "utf8");
  for (const bulk of [bulkIntro, bulkFollowUp]) {
    assert.match(bulk, /if \(sending \|\| finished \|\| loading \|\| !ready.length \|\| loadError\) return;/);
    assert.match(bulk, /Authorization: "Bearer " \+ session.access_token/);
    assert.doesNotMatch(bulk, /InlineRecipientPermission|Recipient Consent Import|recipientPermissionConfirmed|permissionConfirmed/);
    assert.match(bulk, /dispatchLock.current = true/);
    assert.match(bulk, /executeBulkOutreach\(ready,/);
    assert.match(bulk, /submitOutreachRequest\(/);
    const bulkResults = readFileSync("src/lib/bulkOutreachResults.ts", "utf8");
    assert.match(bulkResults, /CONTACT_PERMISSION_NOT_VERIFIED/);
    assert.match(bulkResults, /Authorization:\s*"Bearer "\s*\+\s*token/);
    assert.match(bulkResults, /eligibilityCodes\.has\(code\)/);
    assert.match(bulk, /onClick=\{\(\) => void sendSelected\(\)\}/);
  }
});

test("manual preview reports missing permission without fabricating opt-in", () => {
  const prospect = { ...CONTACT, marketing_consent: false, consent_timestamp: null, consent_email: null };
  const preview = prepareManualBulkIntro(prospect, []);
  assert.equal(preview.kind, "permission_review");
  assert.equal(prospect.marketing_consent, false);
});

test("manual preview does not assert jurisdiction proof from missing fields", () => {
  const preview = prepareManualBulkIntro({ ...CONTACT, contact_jurisdiction: "" }, []);
  assert.equal(preview.kind, "permission_review");
});

test("manual intro preview distinguishes missing CRM evidence from known withdrawal", () => {
  const ui = readFileSync("src/components/SuperAdmin/ManualBulkProspectIntros.tsx", "utf8");
  assert.doesNotMatch(ui, /permissionReview.length|awaiting recipient evidence/);
  assert.match(ui, /const ready = rows.filter/);
  assert.match(ui, /marketing_consent === false && history\.prospect\.consent_timestamp/);
  assert.match(ui, /recipientEvidence: externalRecords\[/);
  const processor = readFileSync("src/lib/bulkOutreachResults.ts", "utf8");
  assert.match(ui, /executeBulkOutreach\(ready,/);
  assert.match(processor, /CONTACT_PERMISSION_NOT_VERIFIED/);
  assert.match(processor, /No delivery attempted/);
  assert.match(processor, /eligibilityCodes\.has\(code\)/);
  assert.match(processor, /delivery:skipped\?"skipped":"failed"/);
  assert.match(ui, /"Send " \+ ready.length \+ " introduction"/);
});

test("intro preview reports specific eligibility failures", () => {
 assert.match(prepareManualBulkIntro({...CONTACT, contact_jurisdiction:"XX"},[]).reason || "", /jurisdiction is missing or unsupported/);
 assert.match(prepareManualBulkIntro({...CONTACT, contact_recipient_type:"unknown"},[]).reason || "", /Recipient type is missing/);
 assert.match(prepareManualBulkIntro({...CONTACT, contact_lawful_basis:null},[]).reason || "", /consent basis is missing/);
 for (const country of ["CA","AU"]) assert.equal(prepareManualBulkIntro({...CONTACT,contact_jurisdiction:country},[]).kind,"ready");
});

test("draft-only composition remains read-only and dispatch validates eligibility separately", () => {
  const prospect = { ...CONTACT, marketing_consent: false, consent_timestamp: null, consent_email: null, contact_jurisdiction: "" };
  const before = JSON.stringify(prospect);
  const draft = prepareManualBulkIntro(prospect, [], {}, { draftOnly: true });
  assert.equal(draft.kind, "ready");
  assert.ok(draft.subject && draft.bodyText);
  assert.equal(JSON.stringify(prospect), before);
  assert.equal(prepareManualBulkIntro(prospect, [SENT], {}, { draftOnly: true }).kind, "skip");
  assert.equal(prepareManualBulkIntro({...prospect, outreach_status:"replied"}, [], {}, { draftOnly: true }).kind, "skip");
  assert.equal(prepareManualBulkIntro(prospect, []).kind, "permission_review");
  const ui = readFileSync("src/components/SuperAdmin/ManualBulkProspectIntros.tsx", "utf8");
  assert.match(ui, /prepareManualBulkIntro\(/);
  assert.match(ui, /emails=\{ready\.map/);
  assert.match(ui, /drafts prepared/);
  const server = readFileSync("server/salesOperations.ts", "utf8");
  assert.match(server, /salesEmailPermissionBlockReason\(prospect, new Date\(now\)\)/);
  assert.match(server, /CONTACT_PERMISSION_NOT_VERIFIED/);
});

test("saved preview remains usable when website status or audit evidence is missing", () => {
  for (const website_status of [null, "unknown", "no_website", "weak", "average", "strong"]) {
    for (const prospect of [{...CONTACT, website_verified_at:null}, {...CONTACT, website_verified_at:"2020-01-01T00:00:00Z"}, {...CONTACT,website_evidence_confidence:"low"}]) {
      const preview = prepareManualBulkIntro({...prospect, website_status}, [], {}, {draftOnly:true});
      assert.equal(preview.kind,"ready");
      assert.ok(preview.bodyText);
      assert.ok(!preview.bodyText?.includes(CONTACT.design_preview_url));
    }
  }
  const verified = prepareManualBulkIntro(CONTACT, []);
  assert.equal(verified.observation, "One change I noticed on your site: " + CONTACT.website_finding);
  assert.ok(verified.bodyText);
  assert.doesNotMatch(verified.bodyText || "", /One improvement I focused/);
  const generic = prepareManualBulkIntro({...CONTACT,website_verified_at:null}, [], {intro:{subject:"Hello",body:"Hi there, a generic message: {{asset_url}}"}});
  assert.equal(generic.kind,"ready");
  assert.equal(generic.observation,"");
});


test("bulk and server introduction render identical Set A, Set B and neutral drafts", async () => {
  const {renderProspectInitialEmail} = await import("../server/salesOperations.ts");
  const {PREVIEW_LED_TEMPLATES} = await import("../src/lib/previewLedOutreach.ts");
  const overrides = {...PREVIEW_LED_TEMPLATES, intro:{subject:"Custom neutral",body:PREVIEW_LED_TEMPLATES.intro.body}};
  for (const [prospect,key,subject] of [
    [CONTACT,"preview_existing_intro","Quick question about Example Carpentry"],
    [{...CONTACT,website_status:"no_website",website_finding:"No independent website found after research",website_evidence_source_url:"https://www.facebook.com/example"},"preview_no_site_intro","Quick question about Example Carpentry"],
    [{...CONTACT,name:"Hortlands Ltd",website_status:"unknown",website_verified_at:null},"intro","Custom neutral"],
  ] as const) {
    const bulk=prepareManualBulkIntro(prospect,[],overrides,{draftOnly:true});
    const single=renderProspectInitialEmail(prospect,overrides);
    assert.equal(bulk.templateId,key);
    assert.equal(bulk.subject,subject);
    assert.equal(bulk.subject,single.subject);
    assert.equal(bulk.bodyText,single.body_text);
  }
});

import { previewIntroContentError } from "../src/lib/outreachSegmentation.ts";
test("bulk drafts pass first-contact validation without a preview and retain verified observations",()=>{
 for(const verified of [true,false]){
  const p={...CONTACT,website_verified_at:verified?CONTACT.website_verified_at:null,design_preview_url:null};
  const row=prepareManualBulkIntro(p,[],{},{draftOnly:true});
  assert.equal(row.kind,"ready");
  assert.equal(Boolean(row.observation),verified);
  assert.equal(previewIntroContentError("bulk-introduction",p,row.observation,row.bodyText!),null);
  assert.equal(previewIntroContentError("bulk-introduction",p,"Unsupported observation",row.bodyText!),"OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH");
  assert.equal(previewIntroContentError("preview_existing_intro",p,"",row.bodyText!),"OUTREACH_PREVIEW_OR_IMPROVEMENT_REQUIRED");
 }
});


test("bulk email composers ignore automatic close requests and close only from explicit controls", () => {
  const intro = readFileSync("src/components/SuperAdmin/ManualBulkProspectIntros.tsx", "utf8");
  const followUp = readFileSync("src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", "utf8");
  for (const source of [intro, followUp]) {
    // Non-modal dialogs avoid browser-tab focus transitions being treated as dismissals.
    // Controlled dialogs must not translate focus/visibility-driven close requests
    // into parent state changes. Explicit Cancel/Close and the dedicated X remain.
    assert.match(source, /onOpenChange=\{\(next\) => \{ if \(next\) onOpenChange\(true\); \}\}/);
    assert.match(source, /modal=\{false\}/);
    assert.match(source, /disablePointerDismissal=\{true\}/);
    assert.match(source, /showCloseButton=\{false\}/);
    assert.match(source, /aria-label="Close email composer"/);
    assert.match(source, /onClick=\{\(\) => onOpenChange\(false\)\}/);
    assert.match(source, /disabled=\{sending\}/);
    assert.doesNotMatch(source, /onOpenChange=\{\(next\) => \{ if \(!sending\) onOpenChange\(next\); \}\}/);
  }
});

 
test("bulk outreach opens a separate persistent composer window and closes only on explicit exit", () => {
  const explorer = readFileSync("src/components/SuperAdmin/ProspectExplorer.tsx", "utf8");
  const intro = readFileSync("src/components/SuperAdmin/ManualBulkProspectIntros.tsx", "utf8");
  const followUp = readFileSync("src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", "utf8");
  assert.match(explorer, /window\.open\([\s\S]*?popup=yes,width=1120,height=900,resizable=yes,scrollbars=yes/);
  assert.match(explorer, /bennieBulkComposer/);
  assert.match(explorer, /BULK_COMPOSER_STORAGE_PREFIX/);
  assert.match(explorer, /detachedBulkLaunch \? "hidden"/);
  assert.match(explorer, /window\.close\(\)/);
  for (const source of [intro, followUp]) {
    assert.match(source, /modal=\{false\} disablePointerDismissal=\{true\}/);
    assert.match(source, /onOpenChange=\{\(next\) => \{ if \(next\) onOpenChange\(true\); \}\}/);
  }
});
