import test from "node:test";
import assert from "node:assert/strict";
import { REPLY_FIRST_TEMPLATES } from "../src/lib/replyFirstOutreachTemplates.ts";
import { PROSPECT_EMAIL_TEMPLATE_DEFINITIONS, renderProspectEmailTemplate, validateProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.ts";

test("reply-first pack covers all runtime templates with valid required variables",()=>{
  assert.equal(Object.keys(REPLY_FIRST_TEMPLATES).length,PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.length);
  for (const {id} of PROSPECT_EMAIL_TEMPLATE_DEFINITIONS) assert.equal(validateProspectEmailTemplate(id, REPLY_FIRST_TEMPLATES[id]), null, id);
});
test("curiosity intro asks one reply-led website question without inventing a review",()=>{
  const result=renderProspectEmailTemplate("intro",{first_name:"Qdos Training team",business_name:"Qdos Training",industry:"Vocational training provider"},REPLY_FIRST_TEMPLATES);
  assert.match(result.body_text,/considering a new website or improvements/i);
  assert.match(result.body_text,/reply and I’ll send a preview idea/i);
  assert.equal(result.body_text.split("?").length-1,1);
  assert.doesNotMatch(result.body_text,/I reviewed|past work|request a quote/);
  assert.ok(!result.body_text.includes("{{"));
});
test("preview follow-up offers recurring plan and does not invent a preview when missing",()=>{
  const context={first_name:"Alex",business_name:"Example Training",industry:"training",asset_url:"https://example.com/preview"};
  const result=renderProspectEmailTemplate("preview_existing_design",context,REPLY_FIRST_TEMPLATES);
  assert.match(result.body_text,/monthly costs/);
  assert.ok(result.body_text.includes(context.asset_url));
  assert.doesNotMatch(renderProspectEmailTemplate("preview_existing_design",{...context,asset_url:undefined},REPLY_FIRST_TEMPLATES).body_text,/Here's a clickable concept/);
});
