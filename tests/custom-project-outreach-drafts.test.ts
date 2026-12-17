import test from "node:test";
import assert from "node:assert/strict";
import {CUSTOM_PROJECT_OUTREACH_DRAFTS} from "../src/lib/customProjectOutreachDrafts";
import {validateProspectEmailTemplate,renderProspectEmailTemplate,type ProspectEmailTemplateKey} from "../src/lib/prospectOutreachTemplates";
test("custom project draft options preserve required evidence placeholders and avoid a recurring-first offer",()=>{
 for(const [k,v] of Object.entries(CUSTOM_PROJECT_OUTREACH_DRAFTS)){
  assert.equal(validateProspectEmailTemplate(k as ProspectEmailTemplateKey,v),null,k);
  if (["intro","preview_existing_intro","preview_no_site_intro"].includes(k)) assert.match(v.body,/If you’re interested, just reply/);
  else assert.equal((v.body.match(/\?/g)||[]).length,1,k);
  assert.doesNotMatch(v.body,/guaranteed|monthly plan|monthly costs/i);
 }
 const context={first_name:"Alex",business_name:"Example",industry:"professional services",asset_url:"https://example.com/concept"};
 const result=renderProspectEmailTemplate("preview_review_first_offer",context,CUSTOM_PROJECT_OUTREACH_DRAFTS);
 assert.match(result.body_text,/individual project quotation/);
 assert.doesNotMatch(result.body_text,/\{\{/);
});
