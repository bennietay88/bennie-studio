import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {BulkSendError,classifyBulkFailure,executeBulkOutreach} from "../src/lib/bulkOutreachResults.js";
test("inactive execution is not an uncertain provider delivery; stop remaining batch",async()=>{
 const e=new BulkSendError("Local execution has not been activated.",409,"LOCAL_EXECUTION_NOT_ENABLED");
 const r=classifyBulkFailure(e);
 assert.equal(r.outcome.delivery,"skipped");assert.equal(r.blockRemaining,true);
 assert.match(r.outcome.remark,/No delivery attempted/);
 let calls=0;
 const results=await executeBulkOutreach([{prospectId:"a"},{prospectId:"b"}],async()=>{calls++;throw e;},()=>{},()=>{});
 assert.equal(calls,1);assert.equal(results[1].outcome.delivery,"skipped");
});
test("local and hosted use the same owner-only management endpoints, never start hosted timer",()=>{
 const endpoint=readFileSync("server/campaignManagementRoutes.ts","utf8");
 const scheduler=readFileSync("server/localCampaignAutomation.ts","utf8");
 const hosted=readFileSync("api/index.ts","utf8");
 const local=readFileSync("scripts/local-outreach-server.ts","utf8");
 assert.match(endpoint,/managementOnly:true/);
 assert.match(endpoint,/profile\.role==="super_admin"&&profile\.status==="active"/);
 assert.doesNotMatch(endpoint,/manager\.start\(/);
 assert.match(hosted,/registerCampaignManagementRoutes\(\{app,db:supabaseAdmin/);
 assert.match(local,/controller:automation/);
 assert.match(scheduler,/function start\(\)\{if\(managementOnly\|\|process\.env\.VERCEL/);
 assert.match(scheduler,/workerSeenRecently/);
});
test("experiment queue cannot accidentally invoke cloud delivery",()=>{
 const route=readFileSync("server/salesAutomationRoutes.ts","utf8");
 const ui=readFileSync("src/components/SuperAdmin/LocalCampaignPerformancePanel.tsx","utf8");
 assert.match(route,/body\.requireLocalExecution&&executionMode!=="local"/);
 assert.match(ui,/requireLocalExecution:true/);
});
