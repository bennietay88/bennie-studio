
import test from "node:test";
import assert from "node:assert/strict";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES, PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES, PRE_SET_AB_NEUTRAL_INTRO, PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES } from "../src/lib/conciseProspectEmailTemplates.ts";
import { PROSPECT_EMAIL_TEMPLATE_DEFINITIONS, validateProspectEmailTemplate, getEditableProspectTemplate, renderProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.ts";
import { LEGACY_PREVIEW_LED_TEMPLATES, PREVIEW_LED_TEMPLATES } from "../src/lib/previewLedOutreach.ts";
test("concise sales copy covers every existing template and preserves required evidence and asset tokens",()=>{
  for(const definition of PROSPECT_EMAIL_TEMPLATE_DEFINITIONS){
    const t=CONCISE_PROSPECT_EMAIL_TEMPLATES[definition.id];
    assert.ok(t,definition.id);assert.equal(validateProspectEmailTemplate(definition.id,t),null,definition.id);
    if (definition.id !== "intro" && !definition.id.startsWith("preview_")) assert.ok(t.body.trim().split(/\s+/).length<=50,definition.id);
  }
});

test("exact previously shipped preview-led copy upgrades but operator edits survive",()=>{
  const old=LEGACY_PREVIEW_LED_TEMPLATES.intro;
  assert.deepEqual(getEditableProspectTemplate("intro",{intro:old}),PREVIEW_LED_TEMPLATES.intro);
  const custom={...old,subject:"My own subject"};
  assert.deepEqual(getEditableProspectTemplate("intro",{intro:custom}),custom);
  const result=renderProspectEmailTemplate("intro",{first_name:"Alex",business_name:"Example",industry:"landscaping",asset_url:"https://app.bennietay.com/preview/prospect/example_12345678"}, {intro:old});
  assert.match(result.body_text,/website preview for Example/);
  assert.match(result.body_text,/preview\/prospect\/example_12345678/);
  assert.doesNotMatch(result.body_text,/I reviewed|I'm Bennie from|\{\{/);
});
test("demonstration never invents a personalized preview and offer closes the loop",()=>{
  const context={first_name:"Alex",business_name:"Example",industry:"landscaping"};
  const fallback=renderProspectEmailTemplate("day3_design",context,PREVIEW_LED_TEMPLATES);
  assert.match(fallback.body_text,/illustrative example/);
  const offer=renderProspectEmailTemplate("day8_existing",context,PREVIEW_LED_TEMPLATES);
  assert.match(offer.body_text,/hosting, maintenance and agreed updates/);
  assert.match(offer.body_text,/I'll leave it with you/);
});

test("all first-contact subjects are distinct and the immediately prior pack upgrades",()=>{ const keys=PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.map(d=>d.id).filter(k=>k in PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES) as (keyof typeof PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES)[]; assert.equal(new Set(keys.map(k=>CONCISE_PROSPECT_EMAIL_TEMPLATES[k].subject)).size,keys.length); for(const k of keys) assert.deepEqual(getEditableProspectTemplate(k,{[k]:PRIOR_CONCISE_PROSPECT_EMAIL_TEMPLATES[k]}),CONCISE_PROSPECT_EMAIL_TEMPLATES[k]); });


test("previous generic introduction is upgraded without changing custom neutral edits",()=>{
  assert.deepEqual(getEditableProspectTemplate("intro",{intro:PRE_SET_AB_NEUTRAL_INTRO}),CONCISE_PROSPECT_EMAIL_TEMPLATES.intro);
  assert.equal(getEditableProspectTemplate("intro").subject,"A website preview for {{business_name}}");
  const custom={...PRE_SET_AB_NEUTRAL_INTRO,subject:"My neutral subject"};
  assert.deepEqual(getEditableProspectTemplate("intro",{intro:custom}),custom);
});

 test("managed outreach upgrades shipped defaults but preserves custom copy and evidence",()=>{
  for(const key of ["intro","preview_existing_intro","preview_no_site_intro","preview_existing_design","preview_no_site_design"] as const){
    const old=PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES[key];
    assert.deepEqual(getEditableProspectTemplate(key,{[key]:old}),CONCISE_PROSPECT_EMAIL_TEMPLATES[key]);
    const custom={...old,subject:"Custom subject"};
    assert.deepEqual(getEditableProspectTemplate(key,{[key]:custom}),custom);
  }
  const context={first_name:"Qdos Training team",business_name:"Qdos Training",industry:"Vocational training provider",asset_url:"https://app.bennietay.com/preview/prospect/qdos_12345678"};
  const result=renderProspectEmailTemplate("intro",context,{intro:PREVIOUS_CONCISE_PROSPECT_EMAIL_TEMPLATES.intro});
  assert.match(result.body_text,/I’ve built a website preview for Qdos Training/);
  assert.match(result.body_text,/preview\/prospect\/qdos_12345678/);
  assert.match(result.body_text,/free to view/);
  assert.doesNotMatch(result.body_text,/past work|request a quote|I was looking|\{\{/);
  const missing=renderProspectEmailTemplate("preview_existing_intro",{...context,asset_url:undefined});
  assert.equal(missing.subject,"Draft blocked — preview or improvement unavailable");
  const verified=renderProspectEmailTemplate("preview_existing_intro",{...context,specific_observation:"Course dates are listed on a separate page."});
  assert.match(verified.body_text,/I’ve built a website preview for Qdos Training/);
  assert.doesNotMatch(verified.body_text,/Course dates are listed on a separate page/);
});
