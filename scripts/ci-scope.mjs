import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Only narrowly scoped, explicitly reviewed paths may use reduced browser coverage.
// New, unknown, shared, commercial, authentication, database and workflow changes
// always run the complete desktop/mobile regression suite.
const portfolioPath = /^(?:src\/components\/(?:StudioExpandedLivePreview|StudioShowcaseLivePreview|StudioCaseStudyDetail|StudioShowcasePreviewRouter|DemoIndustryPhoto|IndustryExperience|PortfolioShowcaseVisual)\.tsx|src\/lib\/(?:demoDesignProfiles|demoPhotography|studioInteractiveDemos|portfolioCatalog)\.ts|src\/styles\/demoDesigns\.css|public\/images\/case-studies\/.+|e2e\/(?:portfolio-design-diversity|portfolio-expanded-demos|screenshot-defect-regressions)\.spec\.ts)$/;
const marketingPath = /^(?:src\/styles\/(?:studioCaseStudies|studioReadability|studioCreativeDirection|studioFieldNotes|studioEditorialRound3|studioEditorialRound4|homepageEditorialPolish|homepageSecondPass|conversionHomepage|studioSalesRefinements|studioSalesRound1)\.css|public\/images\/design-directions\/.+)$/;
const documentation = /^(?:[^/]+\.md|docs\/.+\.md)$/i;
const staticVisual = /^(?:src\/styles\/.+\.css|public\/images\/.+)$/;
const reportPath = /^(?:server\/platformTrafficReport\.ts|src\/lib\/trafficAnalytics\.ts|tests\/(?:platform-traffic-report|traffic-analytics)\.test\.ts)$/;
// Standalone Growth Core code is fully exercised by its package test and the
// disposable WordPress integration workflow. Shared app/runtime files stay full.
const wordpressOnlyPath = /^(?:wordpress\/bennie-growth-core\/.+|scripts\/package-bennie-growth-core\.mjs|scripts\/native-wordpress-pilot\/.+|tests\/bennie-growth-core-package\.test\.mjs)$/;
// Reviewed public metadata and static public route documents only. The homepage
// is also the generic SPA shell: changes to it, the generator, middleware,
// shared runtime, or the test policy itself must still run full verification.
const seoPath = /^(?:src\/lib\/publicSeoTitles\.ts|(?:pricing|generate-preview|services|case-studies|website-audit|resources|about|contact|how-it-works|templates|dental-clinics|clinic-website-design|renovation-contractor-website-design|beauty-salon-website-design|tuition-centre-website-design|consultant-website-design|professional-services-website-design|accounting-firm-website-design|local-service-website-design|book-demo)\/index\.html)$/;
export function classify(paths) {
 const list=paths.map(p=>p.trim()).filter(Boolean);
 const full={scope:"full",codeChanged:true,shards:4,unitScope:"full",sqlRequired:true};
 if(!list.length)return full;
 if(list.every(p=>documentation.test(p)))return {scope:"docs",codeChanged:false,shards:1,unitScope:"none",sqlRequired:false};
 const relevant=list.filter(p=>!documentation.test(p));
 if(relevant.every(p=>wordpressOnlyPath.test(p)))return {scope:"wordpress",codeChanged:true,shards:1,unitScope:"wordpress",sqlRequired:false};
 const unitScope=relevant.every(p=>staticVisual.test(p))?"visual":"full";
 if(relevant.every(p=>seoPath.test(p)))return {scope:"seo",codeChanged:true,shards:1,unitScope:"seo",sqlRequired:false};
 if(relevant.every(p=>portfolioPath.test(p)))return {scope:"portfolio",codeChanged:true,shards:1,unitScope,sqlRequired:false};
 if(relevant.every(p=>portfolioPath.test(p)||marketingPath.test(p)))return {scope:"marketing",codeChanged:true,shards:2,unitScope,sqlRequired:false};
 if(relevant.every(p=>reportPath.test(p)))return {scope:"reporting",codeChanged:true,shards:1,unitScope:"reporting",sqlRequired:false};
 return full;
}
export const visualUnitSpecs=["tests/design-system.test.ts","tests/public-preview.test.ts","tests/color-contrast.test.ts","tests/design-packs.test.ts","tests/design-trend-review.test.mjs","tests/delivery-standards.test.ts","tests/operating-system.test.ts","tests/public-pricing-clarity.test.ts","tests/performance-regression.test.ts","tests/bundle-budget.test.mjs","tests/sales-customer-loop.test.ts","tests/final-launch-crawler.test.ts","tests/permissions.test.ts","tests/billing-hardening.test.ts","tests/architecture-v2.test.ts","scripts/ci-scope.test.mjs"];
export const reportingUnitSpecs=["tests/platform-traffic-report.test.ts","tests/traffic-analytics.test.ts","tests/p1-sql-report-and-ai-boundaries.test.ts","tests/permissions.test.ts","tests/performance-regression.test.ts","scripts/ci-scope.test.mjs"];
// The heading remediation spec is included when present (it is being shipped
// in a separate PR); edits to or deletion of any test still require full CI.
export const seoUnitSpecs=["tests/seo-audit.test.ts","tests/public-pricing-clarity.test.ts","tests/performance-regression.test.ts","tests/final-launch-crawler.test.ts","tests/sales-customer-loop.test.ts","tests/permissions.test.ts","scripts/ci-scope.test.mjs",...["tests/public-heading-remediation.test.ts"].filter(file=>existsSync(file))];
// Keep revenue and access-boundary smoke tests even on reduced UI runs.
export const smokeSpecs=["e2e/api-auth-boundaries.spec.ts","e2e/revenue-path.spec.ts"];
export const reportingSpecs=[...smokeSpecs];
export const seoSpecs=[...smokeSpecs,"e2e/public-freeze-qa.spec.ts"];
export const portfolioSpecs=[...smokeSpecs,"e2e/portfolio-expanded-demos.spec.ts","e2e/portfolio-design-diversity.spec.ts","e2e/screenshot-defect-regressions.spec.ts","e2e/public-readability.spec.ts","e2e/p2-mobile-accessibility.spec.ts"];
export const marketingSpecs=[...portfolioSpecs,"e2e/agency-quality.spec.ts","e2e/creative-redesign.spec.ts","e2e/editorial-round3.spec.ts","e2e/editorial-round4.spec.ts","e2e/homepage-editorial-clarity.spec.ts","e2e/marketing-design-system.spec.ts","e2e/preview-conversion-review.spec.ts","e2e/public-freeze-qa.spec.ts","e2e/services-pricing-round1.spec.ts","e2e/short-audit-review.spec.ts"];
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=classify(readFileSync(0,"utf8").split("\n"));
 console.log("code_changed="+result.codeChanged);
 console.log("browser_scope="+result.scope);
 console.log("unit_scope="+result.unitScope);
 console.log("sql_required="+result.sqlRequired);
 console.log("shards="+result.shards);
 console.log("matrix="+JSON.stringify(Array.from({length:result.shards},(_,i)=>i+1)));
}
