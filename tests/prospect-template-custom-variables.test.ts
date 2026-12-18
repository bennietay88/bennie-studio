import test from "node:test";
import assert from "node:assert/strict";
import {validateProspectEmailTemplate,renderProspectEmailTemplate} from "../src/lib/prospectOutreachTemplates.js";
const draft={subject:"An idea for {{business_name}}",body:"Hi {{first_name}},\n\nI came across {{business_name}} in {{industry}}.\n\n{{verified_observation}}\n\nI'd approach this differently by {{recommended_improvement}}."};
const context={first_name:"Alex",business_name:"Example Training",industry:"Training provider"};
test("custom draft supports industry and evidence variables with matching preview",()=>{
 assert.equal(validateProspectEmailTemplate("intro",draft),null);
 const rendered=renderProspectEmailTemplate("intro",{...context,specific_observation:"Course dates are listed separately.",recommended_improvement:"simplifying enrolment enquiries"},{intro:draft});
 assert.equal(rendered.subject,"An idea for Example Training");
 assert.match(rendered.body_text,/Training provider/);
 assert.match(rendered.body_text,/Course dates are listed separately/);
 assert.match(rendered.body_text,/simplifying enrolment enquiries/);
 assert.doesNotMatch(rendered.body_text,/\{\{/);
});
test("first outreach uses curiosity copy and remains draftable without an asset",()=>{
 const rendered=renderProspectEmailTemplate("intro",context,{intro:draft});
 assert.equal(rendered.subject,"An idea for Example Training");
 assert.doesNotMatch(rendered.body_text,/Add the prospect’s preview link/);
 assert.match(validateProspectEmailTemplate("intro",{...draft,body:"{{unknown_field}}"} )||"",/Unsupported variable/);
});
