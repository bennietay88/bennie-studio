import { test } from "node:test";
import assert from "node:assert/strict";
import { classify,portfolioSpecs,marketingSpecs,smokeSpecs } from "./ci-scope.mjs";
import { existsSync } from "node:fs";
test("documentation only skips application jobs",()=>assert.equal(classify(["README.md","docs/guide.md"]).scope,"docs"));
test("known portfolio-only changes use targeted tests",()=>assert.equal(classify(["src/components/IndustryExperience.tsx","public/images/case-studies/captures/example.webp"]).scope,"portfolio"));
test("marketing and portfolio stylesheet changes retain marketing coverage",()=>assert.equal(classify(["src/styles/studioReadability.css","src/styles/demoDesigns.css"]).scope,"marketing"));
test("mixed or unknown risk always runs complete coverage",()=>{
 for(const file of ["src/App.tsx","src/index.css","src/components/AgencyVisualDirector.tsx","src/lib/permissions.ts","api/index.ts","supabase/rollout/schema.sql","package-lock.json",".github/workflows/ci.yml","playwright.config.ts","scripts/ci-scope.mjs","e2e/commercial-lifecycle.spec.ts","unknown.ts"]){
  assert.equal(classify(["src/styles/demoDesigns.css",file]).scope,"full",file);
 }
 assert.equal(classify([]).scope,"full");
});
test("reduced suites include access and revenue smoke checks and all selected files exist",()=>{
 for(const suite of [portfolioSpecs,marketingSpecs])for(const spec of smokeSpecs)assert.ok(suite.includes(spec));
 for(const spec of new Set(marketingSpecs))assert.ok(existsSync(spec),spec);
});

import { visualUnitSpecs, reportingUnitSpecs } from "./ci-scope.mjs";
import { receiptCovers } from "./ci-reuse.mjs";
test("low-risk static changes avoid full unit and SQL work without weakening shared code",()=>{
 const low=classify(["src/styles/demoDesigns.css"]);
 assert.equal(low.unitScope,"visual");assert.equal(low.sqlRequired,false);assert.equal(low.shards,1);
 assert.equal(classify(["src/components/IndustryExperience.tsx"]).unitScope,"full");
 assert.equal(classify(["src/styles/demoDesigns.css","server/customerAiGenerationRoutes.ts"]).sqlRequired,true);
 assert.equal(classify(["server/platformTrafficReport.ts"]).unitScope,"reporting");
 assert.equal(classify(["server/platformTrafficReport.ts","api/index.ts"]).unitScope,"full");
 assert.equal(classify(["supabase/migrations/example.sql"]).sqlRequired,true);
 assert.equal(classify(["README.md"]).sqlRequired,false);
 for(const file of [...visualUnitSpecs,...reportingUnitSpecs])assert.ok(existsSync(file),file);
});
test("main reuse requires exact tree, PR head and sufficient prior coverage",()=>{
 const required={tree:"tree1",prNumber:57,headSha:"head1",scope:"full",unitScope:"full",sqlRequired:true};
 const receipt={version:1,passed:true,...required};
 assert.equal(receiptCovers(receipt,required),true);
 for(const patch of [{tree:"tree2"},{headSha:"head2"},{prNumber:58},{passed:false},{scope:"marketing"},{unitScope:"visual"},{sqlRequired:false}]){
  assert.equal(receiptCovers({...receipt,...patch},required),false);
 }
 assert.equal(receiptCovers(receipt,{...required,scope:"portfolio",unitScope:"visual",sqlRequired:false}),true);
});
