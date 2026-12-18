import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const worker = readFileSync("server/auditJobService.ts", "utf8");
const audit = readFileSync("server/websiteAuditService.ts", "utf8");
const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/asyncJobRoutes.ts", import.meta.url), "utf8");
const jobQueue = readFileSync(new URL("../server/jobQueue.ts", import.meta.url), "utf8");

test("audit cron dispatches bounded independent workers and never runs inline Promise.all", () => {
  const start = routes.indexOf('app.get("/api/cron/website-audits"');
  const end = routes.indexOf("\n  });\n}", start);
  assert.ok(start > 0 && end > start);
  const cron = routes.slice(start, end);
  // A maximum of 50 independently dispatched jobs; at most 12 direct
  // HTTP worker invocations when the queue provider is unavailable.
  assert.match(cron, /\.eq\("job_type", "website_audit"\)\.eq\("execution_policy","online_only"\)\.eq\("status", "queued"\)\s*\.lte\("run_after", now\)\.order\("priority",\s*\{ascending:true\}\)\.order\("created_at", \{ ascending: true \}\)\.limit\(50\)/);
  assert.match(cron, /const dispatched = await Promise\.allSettled\(\(queued \|\| \[\]\)\.map\(\(job:any\)=>publishJobToQstash\(job\.id\)\)\)/);
  assert.match(cron, /const fallback = \(queued \|\| \[\]\)\.filter\([^\n]+\.slice\(0,12\)/);
  assert.match(cron, /const outcomes = await Promise\.allSettled\(fallback\.map/);
  assert.match(cron, /Preview generation requires an explicit instruction/);
  assert.doesNotMatch(cron, /queueProspectAssets/);
  assert.match(cron, /Promise\.allSettled/);
  assert.match(cron, /AbortSignal\.timeout\(40_000\)/);
  assert.doesNotMatch(cron, /await processQueuedJob\(/);
  assert.match(cron, /\.eq\("execution_policy","online_only"\)\.eq\("status", "processing"\)/);
  assert.match(cron, /\.eq\("locked_at", staleJob\.locked_at\)/);
  assert.match(cron, /exhaustedStaleJobs/);
});

test("the cron worker only accepts a website audit with a cron authorization token", () => {
  const start = routes.indexOf('app.post("/api/cron/website-audit-worker"');
  const end = routes.indexOf('app.get("/api/cron/website-audits"', start);
  assert.ok(start > 0 && end > start);
  const worker = routes.slice(start, end);
  assert.match(worker, /req\.headers\.authorization/);
  assert.match(worker, /candidate\.job_type !== "website_audit"/);
  assert.match(worker, /processQueuedJob\(body\.jobId\)/);
});

test("API composition registers job routes in their existing SEO and audit order", () => {
  const processRoutes = api.indexOf("registerAsyncJobProcessRoutes(app");
  const seoRoutes = api.indexOf("registerSeoCustomerRoutes({", processRoutes);
  const cronRoutes = api.indexOf("registerAsyncJobCronRoutes(app", seoRoutes);
  const publicAuditRoutes = api.indexOf("registerPublicWebsiteAuditRoutes({", cronRoutes);
  assert.ok(processRoutes > 0 && seoRoutes > processRoutes && cronRoutes > seoRoutes && publicAuditRoutes > cronRoutes);
});

test("lease tokens guard claims and completion against old executions", () => {
  assert.match(jobQueue, /\.eq\("attempts", candidate\.attempts\)/);
  assert.match(jobQueue, /\.eq\("run_after", candidate\.run_after\)/);
  assert.match(jobQueue, /JOB_LEASE_LOST/);
  assert.match(jobQueue, /\.eq\("locked_by", workerId\)/);
  assert.match(jobQueue, /\.eq\("locked_by", job\.locked_by\)/);
  assert.match(worker, /crypto\.randomUUID\(\)/);
  assert.match(worker, /completeAsyncJob\(supabaseAdmin, job\.id, result, job\.locked_by\)/);
});

test("website audit fetch has a bounded overall redirect budget", () => {
  assert.match(audit, /const totalBudgetMs = Math\.max\(1_000, Math\.min\(16_000, requestedBudgetMs\)\)/);
  assert.match(audit, /Math\.min\(5_000, remainingMs\)/);
});

test("production public asynchronous audit is dispatched outside the HTTP request", () => {
  const start = api.indexOf('app.post(\n    "/api/public/website-audit"');
  const end = api.indexOf('app.post(\n    "/api/admin/prospects/:prospectId/website-review"', start);
  assert.ok(start > 0 && end > start);
  const route = api.slice(start, end);
  assert.match(route, /waitUntil\(workerPromise\)/);
  assert.match(route, /inlineTestFallback/);
  assert.match(route, /status !== "completed" && !existing \? 202 : 200/);
});

test("public audit jobs are bound to the business verified from the submitted lead", () => {
  const start = api.indexOf('app.post(\n    "/api/public/website-audit"');
  const end = api.indexOf('app.post(\n    "/api/admin/prospects/:prospectId/website-review"', start);
  assert.ok(start > 0 && end > start);
  const route = api.slice(start, end);
  assert.match(route, /\.select\("id,business_id"\)/);
  assert.match(route, /if \(!matchingLead\?\.business_id\)/);
  assert.match(route, /businessId: matchingLead\.business_id/);
});
