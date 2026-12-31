import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {localWorkspaceApiAllowed,localWorkspaceRequestAllowed} from "../server/localWorkspaceBoundary.js";
import {isPublicSupabaseKey} from "../server/localPublicConfig.mjs";

test("local workspace rejects non-loopback and DNS rebinding or cross-site requests",()=>{
 const host="127.0.0.1:4317",origin="http://"+host;
 const valid={host,origin,fetchSite:"same-origin",remoteAddress:"127.0.0.1"};
 assert.equal(localWorkspaceRequestAllowed(valid,host,origin),true);
 for(const patch of [{host:"malicious.invalid:4317"},{origin:"https://malicious.invalid"},{fetchSite:"cross-site"},{remoteAddress:"192.168.1.2"}])assert.equal(localWorkspaceRequestAllowed({...valid,...patch},host,origin),false);
});
test("local route allowlist includes outreach and imports but excludes hosted billing, crons, webhook and arbitrary endpoints",()=>{
 const id="12345678-1234-4234-8234-123456789abc";
 for(const [method,url] of [["POST","/api/admin/prospects/"+id+"/preview/generate"],["GET","/api/jobs/"+id],["POST","/api/admin/prospects/import"],["POST","/api/admin/prospects/"+id+"/outreach"],["PATCH","/api/admin/sales-automation/templates"],["GET","/api/admin/sales-inbox"],["POST","/api/local-outreach/run"]])assert.equal(localWorkspaceApiAllowed(method,url),true,url);
 for(const [method,url] of [["POST","/api/jobs/"+id],["GET","/api/jobs/other"],["GET","/api/cron/sales-automation"],["POST","/api/webhook"],["POST","/api/admin/prospects/"+id+"/convert"],["POST","/api/admin/sales-automation/run"],["GET","/api/admin/environment-manager"],["GET","/api/local-outreach/run"],["POST","/api/admin/prospects/"+id+"/website-review"]])assert.equal(localWorkspaceApiAllowed(method,url),false,url);
});
test("browser key guard accepts only publishable or anon JWT claims",()=>{
 const fakeJwt=(role:string)=>["fixture",Buffer.from(JSON.stringify({role})).toString("base64url"),"fixture"].join(".");
 assert.equal(isPublicSupabaseKey(fakeJwt("anon")),true);
 assert.equal(isPublicSupabaseKey(fakeJwt("service_role")),false);
 assert.equal(isPublicSupabaseKey("sb_publishable_"+"x".repeat(24)),true);
 assert.equal(isPublicSupabaseKey("sb_secret_"+"x".repeat(24)),false);
 assert.equal(isPublicSupabaseKey("invalid"),false);
});
test("local import leaves previews and audits idle",()=>{
 const code=readFileSync("server/prospectImportRoutes.ts","utf8");
 const server=readFileSync("scripts/local-outreach-server.ts","utf8");
 assert.match(code,/queueWebsiteAudits = false/);
 assert.ok(code.indexOf("if(!queueWebsiteAudits)")<code.indexOf('job_type: "website_audit"'));
 assert.match(code,/auditsQueued:0,auditSkipped:\[\],auditsDeferred:true/);
 assert.doesNotMatch(server,/queueWebsiteAudits:\s*true/);
 assert.match(server,/app\.listen\(port,"127\.0\.0\.1"/);
 assert.match(server,/profile\.role!=="super_admin"/);
 assert.match(server,/PROCESS APPROVED EMAILS/);
 assert.match(server,/processLocalOutreach\(db,sender\.send,5\)/);
});
test("local frontend reuses canonical editor and imports without embedding service credentials",()=>{
 const ui=readFileSync("src/localOutreachMain.tsx","utf8");
 const launcher=readFileSync("scripts/start-local-outreach.mjs","utf8");
 const vite=readFileSync("vite.local-outreach.config.ts","utf8");
 assert.match(ui,/SuperAdmin\/ProspectExplorer/);assert.match(ui,/SuperAdmin\/ProspectEmailTemplateEditor/);assert.match(ui,/SuperAdmin\/OutreachLab/);
 assert.doesNotMatch(ui,/SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY/);
 assert.match(vite,/outDir:"dist-local-outreach"/);
 assert.match(launcher,/env:browserEnv,stdio:"inherit"/);
});


test("local workspace lazy-loads route panels and gates private UI on MFA",()=>{
 const ui=readFileSync("src/localOutreachMain.tsx","utf8");
 for(const name of ["LocalCommandCenter","LocalBusinessOverview","LocalResourcesWorkspace","UnifiedCrm","LocalCustomerInbox","LocalAdvancedStudio","LocalReportingTools","LocalOperationsCenter","LocalCampaignPerformancePanel","LocalCampaignAutomationPanel"]){
  assert.ok(ui.includes('React.lazy(()=>import("./components/SuperAdmin/'+name+'")'),name+" should be route-split");
 }
 assert.match(ui,/auth\.user && \(auth\.mfaRequired \|\| auth\.mfaError\)/);
 assert.match(ui,/MfaChallenge/);
 assert.ok(ui.indexOf("auth.mfaRequired")<ui.indexOf("if(!auth.user)"));
 assert.match(ui,/Suspense/);
});
test("architecture inventory starts from both hosted and local application entry points",()=>{
 const graph=readFileSync("scripts/architecture-graph.mjs","utf8");
 for(const entry of ["src/main.tsx","api/index.ts","middleware.ts","src/localOutreachMain.tsx","vite.local-outreach.config.ts","src/lib/managedHelmet.tsx","scripts/portable-outreach.mjs","scripts/start-local-outreach.mjs","scripts/diagnose-local-outreach.mjs","scripts/local-outreach-server.ts","scripts/local-outreach-worker.ts"]){
  assert.ok(graph.includes(entry),entry+" must be an inventory root");
 }
});

test("local command centre separates Portfolio, Marketing OS, Business OS, Studio and Resources navigation",()=>{
 const ui=readFileSync("src/localOutreachMain.tsx","utf8");
 const nav=ui.slice(ui.indexOf("const navGroups=["),ui.indexOf("async function request"));
 for(const label of ["Portfolio","Overview","Operating systems","Marketing OS","Business OS","Bennie Studio","Bennie Resources"])assert.ok(nav.includes(label),label+" must be represented in primary navigation");
 for(const route of ["/admin/local_home","/admin/marketing_os","/admin/business_os","/admin/studio","/admin/studio/crm","/admin/studio/prospects","/admin/studio/outreach","/admin/studio/customers","/admin/studio/inbox","/admin/studio/followups","/admin/studio/campaigns","/admin/studio/automation","/admin/studio/research","/admin/studio/reports","/admin/studio/website","/admin/studio/operations","/admin/resources"])assert.ok(ui.includes(route),route+" must resolve locally");
 for(const name of ["LocalBusinessOverview","LocalResourcesWorkspace","UnifiedCrm"])assert.ok(ui.includes('React.lazy(()=>import("./components/SuperAdmin/'+name+'")'),name+" must be lazy loaded");
 assert.ok(ui.includes('path="/admin/marketing_os" element={<LocalMarketingOS/>}'));
 assert.ok(ui.includes('path="/admin/business_os" element={<LocalBusinessOS/>}'));
 assert.doesNotMatch(ui,/path="\/admin\/(marketing_os|business_os)" element={<Navigate/);
});
test("the local application exposes authenticated, read-only-first resources management and CRM routes",()=>{
 const server=readFileSync("scripts/local-outreach-server.ts","utf8");
 const boundary=readFileSync("server/localWorkspaceBoundary.ts","utf8");
 const resourcesServer=readFileSync("server/localResourcesV7.mjs","utf8");
 const resourcesUi=readFileSync("src/components/SuperAdmin/LocalResourcesWorkspace.tsx","utf8");
 const crm=readFileSync("server/unifiedCrmRoutes.ts","utf8");
 assert.match(server,/registerLocalResources\(/);
 assert.match(server,/registerUnifiedCrmRoutes\(/);
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-workspace/resources-management"),true);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-workspace/resources-management"),true);
 assert.equal(localWorkspaceApiAllowed("GET","/api/admin/crm"),true);
 assert.equal(localWorkspaceApiAllowed("PATCH","/api/admin/crm/labels"),true);
 assert.ok(resourcesUi.includes("/api/local-workspace/resources-management"));
 assert.match(resourcesUi,/action:"campaign",operation:"record"/);
 assert.match(resourcesUi,/Sync Resources operating intelligence/);
 for(const label of ["Attribution","Article calendar","Affiliate partners","Leads & delivery","SEO workbench","Products & fulfilment"])assert.ok(resourcesUi.includes(label),label+" panel must be available in the local Resources workspace");
 assert.match(resourcesUi,/Create reconciliation task/);
 assert.match(resourcesUi,/Create review task/);
 assert.match(resourcesUi,/Create delivery review task/);
 assert.ok(resourcesServer.includes("next=changeCampaign(s,{...a,action:a.operation},clock())"));
 assert.doesNotMatch(resourcesServer,/Shared campaigns use the hosted publication register in hybrid mode/);
 assert.match(crm,/studio_crm_list/);
});

test("the macOS local launcher verifies the environment and dependency tree before starting",()=>{
 const launcher=readFileSync("scripts/portable-outreach.mjs","utf8");
 const command=readFileSync("Start Bennie Studio.command","utf8");
 const start=readFileSync("scripts/start-local-outreach.mjs","utf8");
 for(const token of ["version!==\"26\"","npm --version","npm ls --depth=0 --json","npm ci --include=dev","inspectDependencies","package-lock.json","VITE_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","Bennie Studio & Resources Local Workspace"])assert.ok(launcher.includes(token),token+" must be checked by the launcher");
 assert.match(command,/scripts\/portable-outreach\.mjs/);
 assert.match(command,/scripts\/portable-outreach\.mjs/);
 assert.match(start,/\[vite,"build","--config","vite\\.local-outreach\\.config\\.ts"\]/);
 assert.match(start,/BROWSER_ENV|browserEnv/);
 assert.doesNotMatch(start,/SUPABASE_SERVICE_ROLE_KEY=.*browserEnv/);
});

test("local Resources operating panels are backed by normalized, read-only hosted snapshots",()=>{
 const hybrid=readFileSync("server/localResourcesHybrid.mjs","utf8");
 const resources=readFileSync("server/localResourcesV7.mjs","utf8");
 const data=readFileSync("src/lib/localResourcesV7.mjs","utf8");
 for(const path of ["/api/revenue-engine/attribution","/api/commercial-growth/affiliate-portfolio","/api/organic-overview","/api/organic-seo-workbench","/api/lead-delivery/status","/api/commercial-growth/sales-lifecycle","/api/admin/product-imports/namednest"])assert.ok(hybrid.includes(path),path+" must be explicitly allowlisted");
 assert.match(hybrid,/normalizeResourcesOperations/);
 assert.match(resources,/readResourcesOperations\(token,fetcher\)/);
 assert.match(resources,/operationsSnapshot:raw\.operations/);
 assert.match(data,/operationsSnapshot:null/);
 assert.match(hybrid,/source:\(\(\)=>\{/);
 assert.doesNotMatch(hybrid,/article\.body|row\.email|row\.sources/);
});
