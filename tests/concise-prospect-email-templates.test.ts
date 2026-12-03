
import test from "node:test";
import assert from "node:assert/strict";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES } from "../src/lib/conciseProspectEmailTemplates.ts";
import { PROSPECT_EMAIL_TEMPLATE_DEFINITIONS, validateProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.ts";
test("concise sales copy covers every existing template and preserves required evidence and asset tokens",()=>{
  for(const definition of PROSPECT_EMAIL_TEMPLATE_DEFINITIONS){
    const t=CONCISE_PROSPECT_EMAIL_TEMPLATES[definition.id];
    assert.ok(t,definition.id);assert.equal(validateProspectEmailTemplate(definition.id,t),null,definition.id);
    assert.ok(t.body.trim().split(/\s+/).length<=50,definition.id);
  }
});
