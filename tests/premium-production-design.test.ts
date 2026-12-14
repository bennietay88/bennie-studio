import test from "node:test";
import assert from "node:assert/strict";
import {ProductionBriefSchema,ProductionPlanSchema,createFoundation,assessProduction} from "../src/lib/customProductionPlan";
import {applyProductionArt,packDirection,premiumConcepts,premiumFingerprint,premiumQuality,structuralSimilarity,makeProductionPreset,applyProductionPreset,assessBrandIdentity} from "../src/lib/premiumProductionDesign";
import {DESIGN_PACK_LIST} from "../src/lib/designPacks";
import {buildProductionTheme,previewProductionPages,productionCss} from "../server/customProductionTheme";
const id="00000000-0000-4000-8000-000000000001";
const brief=ProductionBriefSchema.parse({brand:"Orchid Design",industry:"Interior design",audience:"Home owners",goal:"Discuss a renovation project",services:[{title:"Space planning",body:"Review room layouts and customer requirements."},{title:"Consultation",body:"Review materials and the project scope."}],facts:["Consultations by appointment."],identityFacts:["Established in 2012."],brandNotes:"Keep original colour and editorial typography.",sourceUrl:"https://orchid.example.org",logo:"https://orchid.example.org/logo.png",heroImage:"https://orchid.example.org/project.jpg",heroAlt:"A completed interior project",tone:"Editorial and understated",email:"hello@example.org",primary:"#243242",accent:"#e0c497",style:"editorial"});
const base=createFoundation(brief);
function unzip(zip:Buffer){const files=new Map<string,string>();let offset=0;while(zip.readUInt32LE(offset)===0x04034b50){const size=zip.readUInt32LE(offset+18),nameLength=zip.readUInt16LE(offset+26),extra=zip.readUInt16LE(offset+28),name=zip.subarray(offset+30,offset+30+nameLength).toString(),start=offset+30+nameLength+extra;files.set(name,zip.subarray(start,start+size).toString());offset=start+size;}return files;}
test("all twelve approved packs export actual variant HTML and CSS, not a colour swap",()=>{
 const fingerprints=new Set<string>();
 for(const pack of DESIGN_PACK_LIST){
  const plan=ProductionPlanSchema.parse(applyProductionArt(base,pack.id));
  assert.equal(plan.art?.packId,pack.id);assert.equal(plan.primary,brief.primary);assert.equal(plan.accent,brief.accent);assert.equal(plan.logo,brief.logo);assert.equal(plan.email,brief.email);
  assert.equal(assessBrandIdentity(brief,plan).blockers.length,0);
  assert.equal(plan.pages[0].sections[0].kind,"hero");assert.ok(plan.pages[0].sections.every(s=>s.layout));
  const fp=premiumFingerprint(plan);fingerprints.add(fp);
  const built=buildProductionTheme(id,1,plan);const files=unzip(Buffer.from(built.zipBase64,"base64"));const manifest=JSON.parse(files.get(built.slug+"/pages.json")!);const css=files.get(built.slug+"/style.css")!;
  assert.equal(manifest.art.packId,pack.id);assert.equal(manifest.logo,brief.logo);
  assert.ok(css.endsWith(productionCss(plan)));
  for(const [i,page] of plan.pages.entries())for(const section of page.sections){assert.ok(manifest.pages[i].html.includes("bs-v-"+section.layout));assert.ok(built.previews[i].html.includes("bs-v-"+section.layout));}
  assert.ok(css.includes("prefers-reduced-motion:reduce"));assert.ok(css.includes("bs-v-"+plan.pages[0].sections[0].layout));
 }
 assert.ok(fingerprints.size>=10,"approved packs should offer materially different structural combinations");
});
test("three ranked concepts retain source identity and have distinct fingerprints",()=>{
 const concepts=premiumConcepts(brief,base);assert.equal(concepts.length,3);assert.equal(new Set(concepts.map(c=>c.quality.fingerprint)).size,3);
 for(const c of concepts)assert.equal(assessBrandIdentity(brief,c.plan).blockers.length,0);
 assert.equal(structuralSimilarity("hero:one|services:list","hero:one|services:list"),100);
 assert.equal(structuralSimilarity("hero:one|services:list","hero:two|services:grid"),0);
 assert.ok(structuralSimilarity("hero:one|services:list","hero:one|services:grid")<85);
});
test("AI creative direction is constrained by original variant allowlist and applies to theme",()=>{
 const art=packDirection("luxury_editorial");
 const next=applyProductionArt(base,"luxury_editorial",{...art.direction,heroVariant:"minimal_statement",servicesVariant:"editorial_list",motionProfile:"none"});
 assert.equal(next.pages[0].sections[0].layout,"minimal_statement");assert.ok(previewProductionPages(next)[0].html.includes("bs-v-minimal_statement"));
 assert.throws(()=>applyProductionArt(base,"luxury_editorial",{...art.direction,heroVariant:"evil<script>"}));
 const invalid={...next,pages:[{...next.pages[0],sections:[{...next.pages[0].sections[0],layout:"arbitrary"},...next.pages[0].sections.slice(1)]},...next.pages.slice(1)]};
 assert.equal(ProductionPlanSchema.safeParse(invalid).success,false);
});
test("brand preservation and anti-AI gates catch missing identity and generic copy",()=>{
 const next=applyProductionArt(base,"editorial_authority");
 assert.ok(assessBrandIdentity(brief,{...next,logo:undefined}).blockers.length);
 assert.ok(assessBrandIdentity(brief,{...next,primary:"#ffffff"}).blockers.length);
 const changed={...next,pages:next.pages.filter(p=>p.slug!=="about")};assert.ok(assessBrandIdentity(brief,changed).blockers.length);
 next.pages[0].sections[0].title="Unlock the power of tailored solutions";assert.ok(assessProduction(next).blockers.length);
});
test("approved reusable recipes strip copy, source identity and assets and do not overwrite target content",()=>{
 const p=applyProductionArt(base,"enterprise_corporate"),preset=makeProductionPreset(p),raw=JSON.stringify(preset);
 assert.doesNotMatch(raw,/Orchid|example|2012|Space planning|hello@/);
 const other=ProductionBriefSchema.parse({...brief,brand:"Cedar",logo:undefined,sourceUrl:undefined,heroImage:undefined,heroAlt:undefined,identityFacts:[],email:"contact@cedar.org"});
 const restored=applyProductionPreset(createFoundation(other),preset);
 assert.equal(restored.brand,"Cedar");assert.equal(restored.email,"contact@cedar.org");assert.equal(restored.logo,undefined);assert.equal(restored.art?.packId,p.art?.packId);
 assert.equal(restored.pages.length,4);assert.equal(assessBrandIdentity(other,restored).blockers.length,0);
});

test("reusable recipes match repeated sections by occurrence and retain unmatched content",()=>{
 const p=applyProductionArt(base,"enterprise_corporate",undefined,true);
 const home=p.pages[0];
 const cards=home.sections.find(s=>s.kind==="cards")!;
 const about=home.sections.find(s=>s.kind==="text")!;
 const contact=home.sections.find(s=>s.kind==="contact")!;
 home.sections=[home.sections[0],{...cards,title:"First services",layout:"editorial_list"},about,{...cards,title:"Second services",layout:"bento"},contact];
 const preset=makeProductionPreset(p);
 const restored=applyProductionPreset(p,preset);
 assert.deepEqual(restored.pages[0].sections.map(s=>[s.kind,s.layout,s.title]),home.sections.map(s=>[s.kind,s.layout,s.title]));
 const extra={...p,pages:[{...home,sections:[...home.sections,{...cards,title:"Additional unmatched services"}]},...p.pages.slice(1)]};
 const applied=applyProductionPreset(extra,preset);
 assert.equal(applied.pages[0].sections.length,6);
 assert.deepEqual(applied.pages[0].sections.slice(0,5).map(s=>s.title),home.sections.map(s=>s.title));
 assert.equal(applied.pages[0].sections[5].title,"Additional unmatched services");
});
