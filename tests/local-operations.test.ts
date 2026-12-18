import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isInternalLocalJob} from "../server/localOperationsWorker.js";
import {localWorkspaceApiAllowed} from "../server/localWorkspaceBoundary.js";
const read=(p:string)=>readFileSync(p,"utf8");
const internal={job_type:"website_audit" as const,execution_policy:"local_only" as const,business_id:null,payload:{prospectId:"12345678-1234-4234-8234-123456789abc",url:"https://example.com",outreachAssetKind:"design",explicitPreviewInstruction:true,requestedBy:"22345678-1234-4234-8234-123456789abc",instructionId:"32345678-1234-4234-8234-123456789abc"}};
test("local worker accepts only explicitly requested prospect previews",()=>{
 assert.equal(isInternalLocalJob(internal),true);
 for(const patch of [{payload:{...internal.payload,leadId:"customer"}},{payload:{...internal.payload,leadEmail:"customer@example.com"}},{payload:{...internal.payload,explicitPreviewInstruction:false}},{payload:{...internal.payload,outreachAssetKind:"audit"}},{business_id:"tenant"},{execution_policy:"online_only" as const},{job_type:"seo_audit" as const},{payload:{prospectId:"invalid"}}])assert.equal(isInternalLocalJob({...internal,...patch}),false);
});
test("job routing preserves hosted default and guards claims and leases",()=>{
 const sql=read("supabase/migrations/20261215100000_local_operations_routing.sql");
 assert.match(sql,/default 'online_only'/);
 assert.match(sql,/route_internal boolean not null default false/);
 assert.match(sql,/Customer jobs cannot be local-only/);
 assert.match(sql,/old.status<>'queued'/);
 assert.ok(sql.includes("not like 'local-ops-%'"));
 assert.match(sql,/grant execute on function public.configure_local_internal_jobs\(boolean\) to service_role/);
 const queue=read("server/jobQueue.ts");
 assert.match(queue,/\.eq\("execution_policy", executionPolicy\)/);
 assert.match(queue,/\.eq\("attempts", candidate.attempts\)/);
 const cron=read("server/asyncJobRoutes.ts");
 assert.match(cron,/\.eq\("execution_policy","online_only"\)\.eq\("status", "processing"\)/);
 assert.match(cron,/localRouting===true\?\{deferredToLocal:true\}/);
});
test("local operations controls remain loopback only and do not expose public webhooks",()=>{
 assert.equal(localWorkspaceApiAllowed("GET","/api/local-operations/status"),true);
 assert.equal(localWorkspaceApiAllowed("POST","/api/local-operations/control"),true);
 assert.equal(localWorkspaceApiAllowed("POST","/api/webhooks/resend"),false);
 assert.equal(localWorkspaceApiAllowed("GET","/api/cron/website-audits"),false);
 const worker=read("server/localOperationsWorker.ts");
 assert.doesNotMatch(worker,/\.emails\.send\(|sendConfiguredEmail\(/);
 assert.match(worker,/freemem\(\)\/totalmem\(\)<0.12/);
 assert.match(worker,/configure_local_internal_jobs/);
 assert.match(worker,/local_preview_routing_ready/);
 assert.match(worker,/explicitPreviewInstruction:true/);
 assert.doesNotMatch(worker,/queueProspectAssets|archiveDueNoReplyProspects|customerPrecompute/);
});
