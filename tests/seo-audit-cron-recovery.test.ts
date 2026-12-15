import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const api = readFileSync(new URL("../server/asyncJobRoutes.ts", import.meta.url), "utf8");

test("SEO audit recovery reconciles stale job leases with the tenant-scoped audit run", () => {
  const start = api.indexOf('app.get("/api/cron/website-audits"');
  const end = api.indexOf("\n  });\n}", start);
  assert.ok(start > 0 && end > start);
  const cron = api.slice(start, end);

  assert.match(cron, /\.in\("job_type", \["website_audit", "seo_audit"\]\)/);
  assert.match(cron, /\.eq\("execution_policy","online_only"\)\.eq\("status", "processing"\)/);
  assert.match(cron, /\.eq\("locked_at", staleJob\.locked_at\)/);
  assert.match(cron, /\.eq\("attempts", staleJob\.attempts\)/);
  assert.match(cron, /\.eq\("business_id", staleJob\.business_id\)\.eq\("job_id", staleJob\.id\)/);
  assert.match(cron, /status: exhausted \? "failed" : "queued"/);
  assert.match(cron, /const \{ data: queuedSeo/);
});

test("SEO retry dispatch sweeps due queued jobs and reports unavailable dispatch", () => {
  const start = api.indexOf('app.get("/api/cron/website-audits"');
  const end = api.indexOf("\n  });\n}", start);
  const cron = api.slice(start, end);
  assert.match(cron, /\.eq\("job_type", "seo_audit"\)\.eq\("execution_policy","online_only"\)\.eq\("status", "queued"\)/);
  assert.match(cron, /\.lte\("run_after", now\).*\.limit\(12\)/s);
  assert.match(cron, /Promise\.allSettled\(\(queuedSeo \|\| \[\]\)\.map/);
  assert.match(cron, /failedSeoDispatches/);
});
