import test from "node:test";
import assert from "node:assert/strict";
import { PREVIEW_LED_POLICY, PREVIEW_LED_TEMPLATES, previewLedProfile, inboundThreadReferences, outreachGaps, safeContactGreeting, previewPreparationPath } from "../src/lib/previewLedOutreach.ts";
import { PROSPECT_TEMPLATE_KEYS, renderProspectEmailTemplate, validateProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.ts";
import { chooseProspectFollowUp } from "../src/lib/prospectFollowUpComposer.ts";
test("all seventeen preview-led templates are valid and neutral intro can render without website proof",()=>{
  assert.equal(Object.keys(PREVIEW_LED_TEMPLATES).length,17);
  for(const key of PROSPECT_TEMPLATE_KEYS)assert.equal(validateProspectEmailTemplate(key,PREVIEW_LED_TEMPLATES[key]),null,key);
  const draft=renderProspectEmailTemplate("intro",{first_name:"there",business_name:"Example Landscapes",industry:"Landscaping"},PREVIEW_LED_TEMPLATES);
  assert.match(draft.body_text,/project galleries/i);
  assert.match(draft.body_text,/free interactive website concept/i);
  assert.doesNotMatch(draft.body_text,/\{\{|I reviewed|I noticed/);
  const followup=renderProspectEmailTemplate("day3_neutral",{first_name:"there",business_name:"Example Landscapes",industry:"landscaping"},PREVIEW_LED_TEMPLATES);
  assert.match(followup.body_text,/\/case-studies\/showcase\/landscape-design\/preview/);
});
test("industry and greeting fallbacks do not fabricate recipient identity or claims",()=>{
  assert.equal(previewLedProfile("unmapped").demoSlug,null);
  assert.equal(safeContactGreeting("info@abc.test","ABC"),"ABC team");
  assert.equal(safeContactGreeting("Jamie Smith","ABC"),"Jamie");
  assert.match(previewPreparationPath({id:"p1",name:"A & B"}),/business=A\+%26\+B/);
});
test("new direct campaigns use day 4 and 10 while historic campaigns remain unchanged",()=>{
  const first={direction:"outbound",channel:"email",status:"sent",sent_at:"2026-12-01T00:00:00Z",provider_payload:{outreachPolicy:PREVIEW_LED_POLICY}};
  assert.deepEqual(outreachGaps(PREVIEW_LED_POLICY),[4,6]);
  assert.equal(chooseProspectFollowUp({},[first],new Date("2026-12-04T00:00:00Z")).kind,"wait");
  assert.equal(chooseProspectFollowUp({},[first],new Date("2026-12-05T00:00:00Z")).stage,1);
  const second={...first,sent_at:"2026-12-05T00:00:00Z"};
  assert.equal(chooseProspectFollowUp({},[first,second],new Date("2026-12-11T00:00:00Z")).stage,2);
  assert.equal(chooseProspectFollowUp({},[first,second,{...first,sent_at:"2026-12-11T00:00:00Z"}],new Date("2026-12-20")).kind,"stop");
  assert.equal(chooseProspectFollowUp({},[{...first,provider_payload:{}}],new Date("2026-12-04")).stage,1);
});
test("extract thread references from case-insensitive RFC headers without guessing identities",()=>{
  assert.deepEqual(inboundThreadReferences({headers:{"In-Reply-To":"<abc@example.test>",References:"<root@example.test> <abc@example.test>"}}),["abc@example.test","root@example.test"]);
  assert.deepEqual(inboundThreadReferences({headers:[{name:"References",value:"<a@b.test>"}]}),["a@b.test"]);
});
