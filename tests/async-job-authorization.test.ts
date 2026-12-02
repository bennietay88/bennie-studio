import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canReadAsyncJob, getReadableAsyncJob } from "../server/jobQueue.js";

const customerJob = { job_type: "seo_audit" as const, business_id: "biz-a", user_id: "user-a" };

test("job results require an owner, a same-tenant profile, or the matching staff permission", () => {
  assert.equal(canReadAsyncJob(customerJob, { role: "business_admin", status: "active", business_id: "biz-a" }, "user-b"), true);
  assert.equal(canReadAsyncJob(customerJob, { role: "business_admin", status: "active", business_id: "biz-b" }, "user-b"), false);
  assert.equal(canReadAsyncJob(customerJob, { role: "business_admin", status: "active", business_id: null }, "user-a"), true);
  assert.equal(canReadAsyncJob(customerJob, { role: "business_admin", status: "active", business_id: null }, "user-b"), false);
  assert.equal(canReadAsyncJob(customerJob, { role: "platform_staff", status: "active", staff_permissions: ["sales"] }, "staff"), false);
  assert.equal(canReadAsyncJob(customerJob, { role: "platform_staff", status: "active", staff_permissions: ["delivery"] }, "staff"), true);
  assert.equal(canReadAsyncJob(customerJob, { role: "super_admin", status: "active" }, "admin"), true);
  assert.equal(canReadAsyncJob(customerJob, { role: "super_admin", status: "suspended" }, "admin"), false);
  assert.equal(canReadAsyncJob(customerJob, null, "user-a"), false);
});

test("job status route sets private no-store caching before validating or reading", () => {
  const routes = readFileSync(new URL("../server/asyncJobRoutes.ts", import.meta.url), "utf8");
  const start = routes.indexOf('app.get("/api/jobs/:jobId"');
  const end = routes.indexOf("\n  });", start);
  assert.ok(start > 0 && end > start);
  const route = routes.slice(start, end);
  assert.ok(route.indexOf('res.setHeader("Cache-Control", "private, no-store")') < route.indexOf("uuidSchema.safeParse"));
  assert.ok(route.indexOf("getProfileForUser(req.user.id)") < route.indexOf("getReadableAsyncJob("));
  assert.match(route, /getReadableAsyncJob\(supabaseAdmin, req\.params\.jobId, profile, req\.user\.id\)/);
  assert.doesNotMatch(route, /getAsyncJob\(supabaseAdmin, req\.params\.jobId\)/);
});

function scopedJobDb(metadata: any, result: any) {
  const calls: Array<{ select?: string; filters: Array<[string, string]> }> = [];
  const db: any = {
    from(table: string) {
      assert.equal(table, "async_jobs");
      const call: { select?: string; filters: Array<[string, string]> } = { filters: [] };
      calls.push(call);
      const query: any = {
        select(columns: string) { call.select = columns; return query; },
        eq(column: string, value: string) { call.filters.push([column, value]); return query; },
        or(filter: string) { call.filters.push(["or", filter]); return query; },
        maybeSingle: async () => calls.length === 1
          ? { data: metadata, error: null }
          : { data: result, error: null },
      };
      return query;
    },
  };
  return { db, calls };
}

test("foreign tenant job result is denied after metadata-only lookup", async () => {
  const foreign = { id: "job-1", job_type: "seo_audit", business_id: "biz-b", user_id: "user-b" };
  const { db, calls } = scopedJobDb(foreign, { ...foreign, result: { private: true } });
  const access = await getReadableAsyncJob(db, "job-1", { role: "business_admin", status: "active", business_id: "biz-a" }, "user-a");
  assert.deepEqual(access, { job: null, forbidden: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].select, "id,job_type,business_id,user_id");
  assert.deepEqual(calls[0].filters.find(([key]) => key === "or"), ["or", "user_id.eq.user-a,business_id.eq.biz-a"]);
});

test("authorized tenant result query repeats the server-derived scope and excludes payload", async () => {
  const tenantJob = { id: "job-2", job_type: "seo_audit", business_id: "biz-a", user_id: "user-b" };
  const result = { ...tenantJob, status: "completed", result: { summary: "done" } };
  const { db, calls } = scopedJobDb(tenantJob, result);
  const access = await getReadableAsyncJob(db, "job-2", { role: "business_admin", status: "active", business_id: "biz-a" }, "user-a");
  assert.equal(access.job?.result?.summary, "done");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].filters.find(([key]) => key === "or"), ["or", "user_id.eq.user-a,business_id.eq.biz-a"]);
  assert.doesNotMatch(calls[1].select || "", /payload/);
});

test("platform staff job results still require the job-type permission", async () => {
  const job = { id: "job-3", job_type: "seo_audit", business_id: "biz-a", user_id: "user-b" };
  const { db, calls } = scopedJobDb(job, { ...job, status: "completed", result: { summary: "done" } });
  const denied = await getReadableAsyncJob(db, "job-3", { role: "platform_staff", status: "active", staff_permissions: ["sales"] }, "staff-a");
  assert.deepEqual(denied, { job: null, forbidden: true });
  assert.equal(calls.length, 1);
});
