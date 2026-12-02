import assert from "node:assert/strict";
import test from "node:test";
import { createAuditJobService } from "../server/auditJobService.ts";

const completedRun = {
  id: "run-1",
  business_id: "business-1",
  project_id: "project-1",
  status: "completed",
  completed_at: "2026-12-02T04:00:00.000Z",
  source_url: "https://client.example/",
  summary: "Audit complete",
  health_score: 84,
  metrics: { findingCount: 2 },
  pages_crawled: 1,
};

function fixture() {
  const calls: Array<{ table: string; operation: string; payload?: any; args?: any[] }> = [];
  const db = {
    from(table: string) {
      const query: any = {
        select(...args: any[]) { calls.push({ table, operation: "select", args }); return query; },
        eq(...args: any[]) { calls.push({ table, operation: "eq", args }); return query; },
        gte(...args: any[]) { calls.push({ table, operation: "gte", args }); return query; },
        lt(...args: any[]) { calls.push({ table, operation: "lt", args }); return query; },
        maybeSingle: async () => ({ data: completedRun, error: null }),
        update(payload: any) { calls.push({ table, operation: "update", payload }); return query; },
        upsert: async (payload: any, ...args: any[]) => { calls.push({ table, operation: "upsert", payload, args }); return { error: null }; },
        then(resolve: (value: any) => unknown) {
          const value = table === "seo_audit_runs" ? { count: 1, error: null } : { error: null };
          return Promise.resolve(resolve(value));
        },
      };
      return query;
    },
    rpc: async (name: string, payload: any) => {
      calls.push({ table: "rpc", operation: name, payload });
      return { data: true, error: null };
    },
  };
  let fetchCount = 0;
  const service = createAuditJobService({
    supabaseAdmin: db as any,
    fetchAuditResource: async () => { fetchCount += 1; throw new Error("completed audits must not fetch the customer site again"); },
    safeStatus: async () => true,
    runWebsiteAudit: async () => ({} as any),
    getPlatformSettings: () => null,
    publicAppUrl: () => "https://app.bennietay.com",
    loadHostingerSettings: async () => process.env,
    getResendProvider: async () => null,
    escapeHtml: String,
    sendConfiguredEmail: async () => null,
    safeErrorMessage: String,
  });
  return { service, calls, get fetchCount() { return fetchCount; } };
}

test("SEO lease retry resumes completion reconciliation without repeating the audit", async () => {
  const f = fixture();
  const payload = { auditRunId: "run-1", projectId: "project-1", businessId: "business-1", requestId: "job-1" };

  const first = await f.service.runSeoAudit(payload);
  const retry = await f.service.runSeoAudit(payload);

  assert.deepEqual(first, retry);
  assert.equal(f.fetchCount, 0);
  assert.equal(f.calls.filter((call) => call.table === "seo_usage" && call.operation === "upsert").length, 2);
  assert.equal(f.calls.filter((call) => call.table === "rpc" && call.operation === "record_seo_audit_completion_once").length, 2);
  assert.ok(f.calls.filter((call) => call.table === "seo_usage").every((call) => call.payload.quantity === 1));
});
