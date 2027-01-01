import test from "node:test";
import assert from "node:assert/strict";
import {WORK_SAMPLES} from "../src/lib/unifiedPortfolioStudies.ts";
import {portfolioStudyLayout} from "../src/lib/portfolioStudyLayouts.ts";
import {ACTIVE_DEMO_IDS,ARCHIVED_DEMO_IDS,DEMO_PAGES,demoStatus,isActiveDemo} from "../src/portfolio-native/data/flagshipSelection.ts";
import {NICHE_TEMPLATES,getTemplateReadiness} from "../src/constants/nicheTemplates.ts";
import {getBlueprint} from "../src/constants/pageBlueprints.ts";
import {DESIGN_PACK_LIST,recommendDesignPack} from "../src/lib/designPacks.ts";
import {readFileSync} from "node:fs";

const signature=[
  ["kinfolk-property-v1","Real Estate","Neighbourhoods","kinfolk_property"],
  ["form-field-architecture-v1","Architecture & Interiors","Approach","form_field_architecture"],
  ["solace-physiotherapy-v1","Physiotherapy","First Visit","solace_physiotherapy"],
  ["arcana-creative-v1","Creative Agency","Capabilities","arcana_creative"],
] as const;

test("four portfolio signature concepts are active, ready and represented in the actual template marketplace",()=>{
  for(const [id,industry,uniquePage,pack] of signature){
    const template=Object.values(NICHE_TEMPLATES).find(item=>item.id===id);
    assert.ok(template,id+" template missing");
    assert.equal(template!.signatureStyle,true);
    assert.equal(getTemplateReadiness(template!).ready,true,getTemplateReadiness(template!).missing.join(", "));
    assert.ok(template!.pages[0].sections.length>=4);
    const testimonial=template!.pages[0].sections.find(section=>section.type==="testimonials");
    assert.ok(testimonial,id+" must keep a reserved testimonial slot");
    assert.equal(testimonial!.isVisible,false,id+" must not publish an empty testimonial section");
    assert.deepEqual(testimonial!.content.items,[],id+" must not invent client quotes");
    assert.equal(recommendDesignPack({industry}).pack.id,pack);
    assert.ok(DESIGN_PACK_LIST.some(item=>item.id===pack));
  }
});

test("signature templates generate distinct page structures for starter, business and growth plans",()=>{
  for(const [id,industry,uniquePage] of signature){
    const starter=getBlueprint(industry,"starter",1,id);
    const business=getBlueprint(industry,"business",3,id);
    const growth=getBlueprint(industry,"business",5,id);
    assert.equal(starter.pages.length,1,id+" starter page count");
    assert.equal(business.pages.length,3,id+" business page count");
    assert.equal(growth.pages.length,5,id+" growth page count");
    assert.ok(growth.pages.some(page=>page.name===uniquePage),id+" unique page structure missing");
  }
  const pageShapes=signature.map(([id,industry])=>getBlueprint(industry,"business",5,id).pages.map(page=>page.sections.join(",")).join("|"));
  assert.equal(new Set(pageShapes).size,4,"Signature blueprints should not collapse into one section sequence");
});

test("last eight independent studies each use a distinct visual card layout",()=>{
  const finalEight=WORK_SAMPLES.slice(-8);
  assert.equal(finalEight.length,8);
  const layouts=finalEight.map(item=>portfolioStudyLayout(item.id));
  assert.equal(new Set(layouts).size,8);
  assert.ok(layouts.every(layout=>layout!=="editorial-default"));
});

test("named signature concepts and the final seven non-florist studies have interactive demos",()=>{
  const ids=[
    "kinfolk-property-group","form-and-field-architecture","solace-physiotherapy","arcana-creative-agency",
    "the-willow-house","forge-industrial-solutions","peak-performance-studio","vaultcloud-saas",
    "copperline-automotive","little-makers-lab","terra-landscape-works",
  ];
  for(const id of ids){
    assert.ok(ACTIVE_DEMO_IDS.includes(id as any),id+" missing from active demo list");
    assert.equal(isActiveDemo(id),true);
    assert.equal(demoStatus(id),"published");
    assert.ok((DEMO_PAGES[id]||[]).length>=3,id+" should have a multi-step concept journey");
    assert.ok(!ARCHIVED_DEMO_IDS.includes(id as any),id+" still marked archived");
  }
});

test("template marketplace carries the chosen template into the generator",()=>{
  const marketplace=readFileSync("src/components/TemplateMarketplace.tsx","utf8");
  const generator=readFileSync("src/components/WebsiteGenerator.tsx","utf8");
  assert.match(marketplace,/website\/regenerate\?templateId=/);
  assert.match(generator,/new URLSearchParams\(window\.location\.search\)\.get\("templateId"\)/);
  assert.match(generator,/setValue\("designPackId"/);
});
