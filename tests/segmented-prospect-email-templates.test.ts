import test from "node:test";
import assert from "node:assert/strict";
import { chooseProspectIntroTemplate, prospectSourceName, renderProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.ts";
import { chooseProspectFollowUpTemplate } from "../src/lib/prospectFollowUpComposer.ts";
import { PREVIEW_LED_POLICY, PREVIEW_LED_TEMPLATES } from "../src/lib/previewLedOutreach.ts";
const context = {first_name:"Alex", business_name:"Example Co", industry:"landscaping", specific_observation:"Your work is easy to see.", source_url:"https://www.facebook.com/example", asset_url:"https://app.bennietay.com/preview/prospect/abcdefgh"};
test("two verified introduction variants and neutral fallback",()=>{
  assert.equal(chooseProspectIntroTemplate({website_status:"strong",website_finding:"Verified"},true),"preview_existing_intro");
  assert.equal(chooseProspectIntroTemplate({website_status:"no_website",website_finding:"Verified",website_evidence_source_url:context.source_url},true),"preview_no_site_intro");
  assert.equal(chooseProspectIntroTemplate({website_status:"no_website"},false),"intro");
  assert.equal(prospectSourceName(context.source_url),"Facebook");
  const a=renderProspectEmailTemplate("preview_existing_intro",context,PREVIEW_LED_TEMPLATES);
  const b=renderProspectEmailTemplate("preview_no_site_intro",context,PREVIEW_LED_TEMPLATES);
  assert.equal(a.subject,"Quick question about Example Co");
  assert.equal(b.subject,"Quick question about Example Co");
  assert.match(a.body_text,/reply/i);
  assert.match(b.body_text,/reply/i);
  assert.doesNotMatch(a.body_text,/preview\/prospect\/abcdefgh/);
  assert.doesNotMatch(b.body_text,/preview\/prospect\/abcdefgh/);
  assert.doesNotMatch(b.body_text,/Facebook|couldn't find a website/);
});
test("preview-led follow-ups route by website status and actual asset; legacy stays intact",()=>{
  for(const status of [true,false]){
    const segment=status?"existing":"no_site";
    assert.equal(chooseProspectFollowUpTemplate(1,status,"design",PREVIEW_LED_POLICY),"preview_"+segment+"_design");
    assert.equal(chooseProspectFollowUpTemplate(2,status,null,PREVIEW_LED_POLICY),"preview_"+segment+"_close");
    assert.equal(chooseProspectFollowUpTemplate(1,status,"design"),"day3_design");
    const key=status?"preview_existing_close":"preview_no_site_close";
    assert.match(renderProspectEmailTemplate(key,context).body_text,/preview\/prospect/);
    const safe=renderProspectEmailTemplate(key,{...context,asset_url:undefined});
    assert.equal(safe.subject,"Closing the loop");
    assert.doesNotMatch(safe.body_text,/sketch|\{\{/i);
  }
  assert.equal(chooseProspectFollowUpTemplate(1,true,null,PREVIEW_LED_POLICY),"day3_portfolio_existing");
  assert.equal(chooseProspectFollowUpTemplate(1,"unknown","design",PREVIEW_LED_POLICY),"day3_design");
});
