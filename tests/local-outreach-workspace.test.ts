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
 for(const name of ["LocalCommandCenter","LocalCustomerInbox","LocalAdvancedStudio","LocalReportingTools","LocalOperationsCenter","LocalCampaignPerformancePanel","LocalCampaignAutomationPanel"]){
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

test("local command centre exposes all four owner operating areas and dedicated Studio and Resources workspaces",()=>{
 const ui=readFileSync("src/localOutreachMain.tsx","utf8");
 const owner=readFileSync("src/components/SuperAdmin/OwnerOperations.tsx","utf8");
 for(const label of ["Marketing OS","Business OS","Bennie Studio","Bennie Resources"])assert.ok(ui.includes(label),label+" must be visible in local navigation");
 for(const route of ["/admin/marketing_os","/admin/business_os","/admin/studio","/admin/resources","/admin/local_studio_operations","/admin/local_resources_operations","/admin/local_finance"])assert.ok(ui.includes(route),route+" must resolve locally");
 assert.match(ui,/path="\\*".*Navigate to="\\/admin\\/local_home"/);
 assert.match(ui,/initialWorkspace="resources"/);
 assert.match(owner,/initialWorkspace="studio"/);
 assert.match(owner,/React\.useState<Workspace>\(initialWorkspace\)/);
 assert.equal(localWorkspaceApiAllowed("GET","/api/owner-operations/agents"),true);
});
