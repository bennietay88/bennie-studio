import test from "node:test";
import assert from "node:assert/strict";
import { getDesignCandidateFingerprint, rankDesignCandidates, resolveDesignCandidateSeeds } from "../src/lib/designCandidateEngine.ts";

const quality = (overrides: Partial<{ score:number; productionReady:boolean; visualVariety:number; hierarchy:number; proofQuality:number; conversionClarity:number; identityPreservation:number; aiTemplateRisk:number }> = {}) => ({
  score: overrides.score ?? 90,
  productionReady: overrides.productionReady ?? true,
  checks: [],
  metrics: {
    visualVariety: overrides.visualVariety ?? 90,
    hierarchy: overrides.hierarchy ?? 90,
    proofQuality: overrides.proofQuality ?? 90,
    conversionClarity: overrides.conversionClarity ?? 90,
    identityPreservation: overrides.identityPreservation ?? 100,
    redesignAdvantage: 100,
    aiTemplateRisk: overrides.aiTemplateRisk ?? 5,
  },
});
const website = (sections: Array<{type:string; variant:string}>, colour="#ffffff", title="Original") => ({
  id:"draft",businessId:"draft",status:"draft" as const,updatedAt:0,
  theme:{primaryColor:colour},
  seo:{title:"Example",description:"Example",keywords:[]},
  pages:[{id:"home",title,slug:"",sections:sections.map((s,i)=>({
    id:String(i),type:s.type,settings:{variant:s.variant,textAlign:i%2?"left":"center"},content:{title:`content ${i}`},isVisible:true,
  }))}],
} as any);

test("candidate search scales with intent without slowing fast generation",()=>{
  assert.deepEqual(resolveDesignCandidateSeeds("fast"),[0]);
  assert.deepEqual(resolveDesignCandidateSeeds("premium"),[0,1,2,3]);
  assert.deepEqual(resolveDesignCandidateSeeds("brand_led"),[0,1,2,3]);
});
test("structural fingerprints ignore copy and colour but detect actual composition changes",()=>{
  const sections=[{type:"hero",variant:"editorial_split"},{type:"services",variant:"editorial_list"},{type:"cta",variant:"brand_band"}];
  const a=getDesignCandidateFingerprint(website(sections,"#ffffff","One"));
  const same=getDesignCandidateFingerprint(website(sections,"#000000","Different words"));
  const different=getDesignCandidateFingerprint(website([...sections].reverse()));
  assert.equal(a,same);
  assert.notEqual(a,different);
});
test("ranker favours strong quality while using structural novelty as a meaningful tie-breaker",()=>{
  const repeated=website([{type:"hero",variant:"editorial_split"},{type:"services",variant:"editorial_list"},{type:"cta",variant:"brand_band"}]);
  const alternative=website([{type:"hero",variant:"full_bleed_editorial"},{type:"portfolio",variant:"masonry"},{type:"cta",variant:"editorial"}]);
  const result=rankDesignCandidates([
    {compositionSeed:0,website:repeated,quality:quality({score:92})},
    {compositionSeed:1,website:alternative,quality:quality({score:91})},
  ]);
  assert.equal(result.length,2);
  assert.equal(result[0].uniqueCompositions,2);
  assert.ok(result.every((candidate)=>candidate.rank>0));
});
test("critical quality failures outweigh novelty",()=>{
  const repeated=website([{type:"hero",variant:"editorial_split"},{type:"services",variant:"editorial_list"}]);
  const unusual=website([{type:"hero",variant:"hero_arch_frame"},{type:"team",variant:"editorial_people"},{type:"cta",variant:"full_bleed"}]);
  const result=rankDesignCandidates([
    {compositionSeed:0,website:repeated,quality:quality({score:91,productionReady:true})},
    {compositionSeed:1,website:unusual,quality:quality({score:72,productionReady:false,aiTemplateRisk:80})},
  ]);
  assert.equal(result[0].compositionSeed,0);
});
