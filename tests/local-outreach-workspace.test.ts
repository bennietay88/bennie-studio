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
 for(const [method,url] of [["POST","/api/admin/prospects/import"],["POST","/api/admin/prospects/"+id+"/outreach"],["PATCH","/api/admin/sales-automation/templates"],["GET","/api/admin/sales-inbox"],["POST","/api/local-outreach/run"]])assert.equal(localWorkspaceApiAllowed(method,url),true,url);
 for(const [method,url] of [["GET","/api/cron/sales-automation"],["POST","/api/webhook"],["POST","/api/admin/prospects/"+id+"/convert"],["POST","/api/admin/sales-automation/run"],["GET","/api/admin/environment-manager"],["GET","/api/local-outreach/run"],["POST","/api/admin/prospects/"+id+"/website-review"]])assert.equal(localWorkspaceApiAllowed(method,url),false,url);
});
test("browser key guard accepts only publishable or anon JWT claims",()=>{
 const fakeJwt=(role:string)=>["fixture",Buffer.from(JSON.stringify({role})).toString("base64url"),"fixture"].join(".");
 assert.equal(isPublicSupabaseKey(fakeJwt("anon")),true);
 assert.equal(isPublicSupabaseKey(fakeJwt("service_role")),false);
 assert.equal(isPublicSupabaseKey("sb_publishable_"+"x".repeat(24)),true);
 assert.equal(isPublicSupabaseKey("sb_secret_"+"x".repeat(24)),false);
 assert.equal(isPublicSupabaseKey("invalid"),false);
});
test("local import defers audits and normal hosted import preserves default audit path",()=>{
 const code=readFileSync("server/prospectImportRoutes.ts","utf8");
 const server=readFileSync("scripts/local-outreach-server.ts","utf8");
 assert.match(code,/queueWebsiteAudits = true/);
 assert.ok(code.indexOf("if(!queueWebsiteAudits)")<code.indexOf('job_type: "website_audit"'));
 assert.match(code,/auditsQueued:0,auditSkipped:\[\],auditsDeferred:true/);
 assert.match(server,/queueWebsiteAudits:false/);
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

test("default hosted mode allows authenticated local direct sends without switching global routing",()=>{
 const server=readFileSync("scripts/local-outreach-server.ts","utf8");
 const route=readFileSync("server/salesAutomationRoutes.ts","utf8");
 const sender=readFileSync("server/localResendSender.ts","utf8");
 assert.match(server,/sendDirectSalesEmail:sender\.sendExplicitDirect,localDirectExecution:true/);
 assert.match(route,/localDirectExecution=false/);
 assert.match(route,/body\.requireLocalExecution&&executionMode!=="local"&&!localDirectExecution/);
 assert.match(route,/deliver: sendDirectSalesEmail/);
 assert.match(sender,/explicitDirect&&isProductionConfigProfile\(env\)&&!env\.VERCEL&&!env\.VERCEL_ENV&&!env\.CI/);
 assert.match(sender,/message\.provider_payload\?\.directSend===true&&message\.provider_payload\?\.localAutoFollowUp!==true/);
 assert.match(sender,/if\(explicitDirect&&!permittedDirect\)throw Error\("LOCAL_DIRECT_ACTION_REQUIRED"\)/);
});
