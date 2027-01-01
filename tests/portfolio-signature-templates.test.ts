import test from "node:test";
import assert from "node:assert/strict";
import {WORK_SAMPLES} from "../src/lib/unifiedPortfolioStudies.ts";
import {portfolioStudyLayout} from "../src/lib/portfolioStudyLayouts.ts";
import {ACTIVE_DEMO_IDS,ARCHIVED_DEMO_IDS,DEMO_PAGES,demoStatus,isActiveDemo} from "../src/portfolio-native/data/flagshipSelection.ts";
import {NICHE_TEMPLATES,getTemplateReadiness} from "../src/constants/nicheTemplates.ts";
import {getBlueprint} from "../src/constants/pageBlueprints.ts";
import {DESIGN_PACK_LIST,recommendDesignPack} from "../src/lib/designPacks.ts";
import {readFileSync} from "node:fs";
import {contrastRatio} from "../src/lib/colorContrast.ts";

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

test("all twenty independent studies use their own visual card layout",()=>{
  assert.equal(WORK_SAMPLES.length,20);
  const layouts=WORK_SAMPLES.map(item=>portfolioStudyLayout(item.id));
  assert.equal(layouts.length,20);
  assert.equal(new Set(layouts).size,20,"Every visible and older concept must have a distinct layout");
  assert.ok(layouts.every(layout=>layout!=="editorial-default"),"No curated study should fall back to the generic card");
  const styles=readFileSync("src/styles/portfolio-study-layouts.css","utf8");
  for(const layout of layouts){
    assert.ok(styles.includes(".portfolio-study-card--"+layout),layout+" layout stylesheet missing");
  }
});

test("case-study explanations stay readable with explicit light surfaces and high-contrast type",()=>{
  const detail=readFileSync("src/components/PortfolioStudyCase.tsx","utf8");
  const styles=readFileSync("src/styles/portfolio-study-detail.css","utf8");
  assert.match(detail,/portfolio-study-detail__panel/);
  assert.match(detail,/portfolio-study-detail__intent/);
  assert.doesNotMatch(detail,/text-slate-600/);
  assert.match(styles,/background:#fff/);
  assert.match(styles,/color:#34433a!important/);
  assert.match(styles,/color-scheme:light/);
  assert.ok(contrastRatio("#34433a","#f6f6f1")>=4.5,"Body copy must meet WCAG AA on the case-study canvas");
  assert.ok(contrastRatio("#ffffff","#203b2d")>=4.5,"The primary action panel must meet WCAG AA");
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


test("portfolio uses the main site's simple typography and project-grid layout",()=>{
  const landing=readFileSync("src/components/PortfolioLanding.tsx","utf8");
  const styles=readFileSync("src/styles/portfolio-redesign.css","utf8");
  for(const id of ["kinfolk-property-group","form-and-field-architecture","solace-physiotherapy","arcana-creative-agency"]){
    assert.ok(landing.includes('"'+id+'"'),id+" must be one of the selected concepts");
  }
  assert.match(landing,/Website design portfolio/);
  assert.match(landing,/Selected concepts/);
  assert.match(landing,/More concepts/);
  assert.match(landing,/portfolio-selected-card/);
  assert.match(landing,/portfolio-more-card/);
  assert.doesNotMatch(landing,/Every good website begins/);
  assert.doesNotMatch(landing,/THE CHALLENGE|THE DESIGN RESPONSE|PRIMARY VISITOR ACTION/);
  assert.doesNotMatch(landing,/signature collection|signature directions|digital experiences, with intention/i);
  assert.match(styles,/font-family:inherit/);
  assert.match(styles,/portfolio-selected__grid/);
  assert.match(styles,/portfolio-more__grid/);
  assert.match(styles,/@media\(prefers-reduced-motion:reduce\)/);
  const featuredIds=new Set(["kinfolk-property-group","form-and-field-architecture","solace-physiotherapy","arcana-creative-agency"]);
  const archive=WORK_SAMPLES.filter(sample=>!featuredIds.has(sample.id));
  assert.equal(archive.length,16);
  assert.ok(landing.includes("data-layout={portfolioStudyLayout(sample.id)}"),"Archive concepts retain their layout identifiers");
});
