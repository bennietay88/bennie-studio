import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {EVIDENCE_REPLY_TEMPLATES} from "../src/lib/evidenceReplyTemplates.js";
import {PROSPECT_EMAIL_TEMPLATE_DEFINITIONS,validateProspectEmailTemplate,renderProspectEmailTemplate} from "../src/lib/prospectOutreachTemplates.js";
import {outreachOffsets,outreachGaps,PREVIEW_LED_POLICY,REVIEW_FIRST_POLICY} from "../src/lib/previewLedOutreach.js";
import {SALES_REPLY_DRAFTS} from "../src/lib/salesReplyDrafts.js";
test("all 27 preview-first defaults pass the shared validator",()=>{
 assert.equal(Object.keys(EVIDENCE_REPLY_TEMPLATES).length,27);
 assert.equal(PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.length,27);
 for(const row of PROSPECT_EMAIL_TEMPLATE_DEFINITIONS){
  assert.deepEqual(row.defaultTemplate,EVIDENCE_REPLY_TEMPLATES[row.id]);
  assert.equal(validateProspectEmailTemplate(row.id,row.defaultTemplate),null,row.id);
 }
});
test("neutral introduction and closing do not invent proof or a completed preview",()=>{
 const context={first_name:"Alex",business_name:"Example Business"};
 assert.doesNotMatch(renderProspectEmailTemplate("intro",context).body_text,/\{\{|I reviewed|I found|I've prepared/);
 assert.doesNotMatch(renderProspectEmailTemplate("preview_existing_close",context).body_text,/\{\{|link:|concept is here/);
});
test("new cadence uses two preview-led follow-ups; retired review-first offsets are normalized",()=>{
 assert.deepEqual(outreachOffsets(PREVIEW_LED_POLICY),[2,5]);
 assert.deepEqual(outreachGaps(PREVIEW_LED_POLICY),[2,3]);
 assert.deepEqual(outreachOffsets(REVIEW_FIRST_POLICY,[2,5,7]),[2,5]);
});
test("activation preserves a backup in optimistic update, and real preview is read-only",()=>{
 const routes=readFileSync("server/salesAutomationRoutes.ts","utf8");
 assert.match(routes,/body\.activateEvidencePack&&existing\.settings\?\.evidencePackBackup/);
 assert.match(routes,/evidencePackBackup:\{createdAt:updatedAt,actorId:req\.user\.id,previousUpdatedAt:existing\.updated_at,overrides:existing\.settings\?\.emailTemplateOverrides/);
 assert.match(routes,/outreachPolicy:PREVIEW_LED_POLICY/);
 assert.match(routes,/\.eq\("updated_at", existing\.updated_at\)/);
 assert.match(routes,/app\.get\("\/api\/admin\/sales-automation\/template-context/);
 const engine=readFileSync("server/salesOperations.ts","utf8");
 assert.match(engine,/!input.replyToMessageId && \(!manualProspectEmail \|\| externalEvidence\)/);
 assert.match(engine,/prospect.marketing_consent === false && prospect.consent_timestamp/);
 assert.match(engine,/const automatic=Boolean\([^\n]+!salesEmailPermissionBlockReason\(contact,new Date\(now\)\)/);
 assert.match(engine,/const liveEvidence=input\.recipientEvidence/);
 assert.match(engine,/nextAction:positive\?"prepare_preview"/);
 assert.equal(SALES_REPLY_DRAFTS.length,6);
});
