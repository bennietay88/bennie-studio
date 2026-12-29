import { test } from "node:test";
import assert from "node:assert/strict";
import { classify,portfolioSpecs,marketingSpecs,smokeSpecs,seoSpecs,seoUnitSpecs } from "./ci-scope.mjs";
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

test("reviewed SEO documents select targeted unit and browser coverage",()=>{
 const expected={scope:"seo",codeChanged:true,shards:1,unitScope:"seo",sqlRequired:false};
 for(const path of ["src/lib/publicSeoTitles.ts","pricing/index.html","generate-preview/index.html","services/index.html","case-studies/index.html","website-audit/index.html","resources/index.html"]){
  assert.deepEqual(classify([path]),expected,path);
  assert.deepEqual(classify([path,"docs/seo.md"]),expected,path);
 }
 assert.deepEqual(classify(["pricing/index.html","src/lib/publicSeoTitles.ts"]),expected);
 for(const file of seoUnitSpecs)assert.ok(existsSync(file),file);
 for(const spec of seoSpecs)assert.ok(existsSync(spec),spec);
 for(const spec of smokeSpecs)assert.ok(seoSpecs.includes(spec),spec);
 assert.ok(seoSpecs.includes("e2e/public-freeze-qa.spec.ts"));
});
test("SEO mixed with shared runtime, sensitive or unreviewed paths is fail-closed",()=>{
 for(const file of ["index.html","src/App.tsx","scripts/public-route-html.ts","public/public-start.js","public/public-start.css","middleware.ts","vercel.json","package.json","package-lock.json","src/lib/managedHelmet.tsx","src/lib/permissions.ts","api/index.ts","supabase/migrations/example.sql","tests/public-heading-remediation.test.ts","unknown/index.html","src/styles/demoDesigns.css",".github/workflows/ci.yml","scripts/ci-scope.mjs"]){
  const result=classify(["src/lib/publicSeoTitles.ts",file]);
  assert.equal(result.scope,"full",file);
  assert.equal(result.unitScope,"full",file);
  assert.equal(result.sqlRequired,true,file);
  assert.equal(result.shards,4,file);
 }
});
test("SEO receipts never authorize full regression reuse",()=>{
 const required={tree:"tree1",prNumber:78,headSha:"head1",scope:"seo",unitScope:"seo",sqlRequired:false};
 const receipt={version:1,passed:true,...required};
 assert.equal(receiptCovers(receipt,required),true);
 assert.equal(receiptCovers(receipt,{...required,scope:"full",unitScope:"full",sqlRequired:true}),false);
 assert.equal(receiptCovers({...receipt,scope:"full",unitScope:"full",sqlRequired:true},required),true);
});

test("standalone Growth Core changes use the dedicated WordPress verification lane",()=>{
 const expected={scope:"wordpress",codeChanged:true,shards:1,unitScope:"wordpress",sqlRequired:false};
 for(const path of [
  "wordpress/bennie-growth-core/bennie-growth-core.php",
  "wordpress/bennie-growth-core/assets/form.js",
  "wordpress/bennie-growth-core/assets/form.css",
  "wordpress/bennie-growth-core/uninstall.php",
  "scripts/package-bennie-growth-core.mjs",
  "scripts/native-wordpress-pilot/bootstrap.php",
  "scripts/native-wordpress-pilot/run.ts",
  "tests/bennie-growth-core-package.test.mjs"
 ]){
  assert.deepEqual(classify([path]),expected,path);
  assert.deepEqual(classify([path,"docs/wordpress.md"]),expected,path);
 }
 for(const path of [
  "server/customProductionRoutes.ts",
  "server/customProductionTheme.ts",
  "server/websiteReleaseRoutes.ts",
  "src/lib/websiteBlueprint.ts",
  "src/lib/customProductionPlan.ts",
  "tests/website-blueprint-fulfillment.test.ts",
  "package.json",
  ".github/workflows/ci.yml",
  ".github/workflows/native-wordpress-integration.yml",
  "scripts/ci-scope.mjs",
  "unknown.ts"
 ]){
  const result=classify(["wordpress/bennie-growth-core/bennie-growth-core.php",path]);
  assert.equal(result.scope,"full",path);
  assert.equal(result.unitScope,"full",path);
  assert.equal(result.sqlRequired,true,path);
  assert.equal(result.shards,4,path);
 }
});
