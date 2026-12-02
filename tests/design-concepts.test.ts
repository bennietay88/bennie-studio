import test from "node:test";
import assert from "node:assert/strict";
import { createDemoMatrix, DESIGN_DEMO_BRIEFS, compareDesigns, composeDesignConcept, getDesignPackId } from "../src/lib/designConcepts.ts";
import { getBlueprint } from "../src/constants/pageBlueprints.ts";

test("30 illustrative drafts use 12 packs with materially distinct structures per brief", () => {
  const matrix = createDemoMatrix();
  assert.equal(matrix.length,30);
  assert.equal(new Set(matrix.map(m=>m.pack)).size,12);
  for(const brief of DESIGN_DEMO_BRIEFS){
    const concepts=matrix.filter(m=>m.brief.id===brief.id);
    assert.equal(concepts.length,3);
    assert.equal(compareDesigns(concepts.map(c=>c.website)).uniqueCompositions,3,brief.id);
    for(const {website} of concepts){
      assert.equal(website.status,"draft");
      assert.equal(website.businessId,"preview");
      assert.equal(website.id,"preview");
      assert.equal(website.pages.length,3);
      assert.equal(new Set(website.pages.map(p=>p.slug)).size,3);
      assert.equal(website.pages[0].sections[0].type,"hero");
      assert.ok(website.pages.flatMap(p=>p.sections).some(s=>s.isVisible!==false&&["cta","contact","appointment"].includes(s.type)));
    }
  }
});
test("redesign choices preserve branding, source content, navigation, and draft status",()=>{
 const website=createDemoMatrix()[0].website;
 const source={...website,theme:{...website.theme,sourceDriven:true,primaryColor:"#132435",secondaryColor:"#aabbcc",logoUrl:"https://example.org/logo.svg"}};
 const result=composeDesignConcept(source,"technology_product");
 assert.equal(result.theme.primaryColor,source.theme.primaryColor);
 assert.equal(result.theme.secondaryColor,source.theme.secondaryColor);
 assert.equal(result.theme.logoUrl,source.theme.logoUrl);
 assert.equal(result.theme.designProfile,source.theme.designProfile);
 assert.deepEqual(result.pages.map(p=>p.sections.map(s=>s.content)),source.pages.map(p=>p.sections.map(s=>s.content)));
 assert.equal(result.status,"draft");
 assert.equal(getDesignPackId("constructor"),undefined);
 assert.equal(getDesignPackId("technology_product"),"technology_product");
});
test("education and technology have distinct real enquiry architectures",()=>{
 const education=getBlueprint("Tuition centre","business",5);
 const tech=getBlueprint("Software company","business",5);
 assert.equal(education.niche,"education");
 assert.equal(tech.niche,"technology");
 assert.ok(education.pages.some(p=>p.slug==="programmes"));
 assert.ok(tech.pages.some(p=>p.slug==="solutions"));
 assert.ok(education.pages.some(p=>p.sections.includes("contact_form")));
 assert.ok(tech.pages.some(p=>p.sections.includes("contact_form")));
});
