import assert from "node:assert/strict";
import test from "node:test";
import { finalizeSeoAuditCompletion } from "../server/seo/auditCompletion.ts";

const run = { id: "run", business_id: "tenant", project_id: "project",
  completed_at: "2026-12-02T01:00:00Z", summary: "Completed", health_score: 80 };
function fixture(rpcError: unknown = null) {
  const calls: Array<{ name: string; payload?: unknown }> = [];
  const db = {
    from(table: string) {
      if (table === "seo_audit_runs") {
        const q = { select: () => q, eq: () => q, gte: () => q, lt: async () => ({ count: 3, error: null }) };
        return q;
      }
      if (table === "seo_projects") {
        const q = { update: () => q, eq: () => q, then: (resolve: any) => resolve({ error: null }) };
        return q;
      }
      if (table === "seo_usage") return { upsert: async (payload: unknown) => { calls.push({ name: "usage", payload }); return { error: null }; } };
      throw new Error("Unexpected table: " + table);
    },
    rpc: async (name: string, payload: unknown) => { calls.push({ name, payload }); return { data: false, error: rpcError }; },
  };
  return { db, calls };
}
test("SEO completion delegates exactly-once event creation to the scoped database RPC", async () => {
  const { db, calls } = fixture();
  await finalizeSeoAuditCompletion(db, run);
  await finalizeSeoAuditCompletion(db, run);
  const rpc = calls.filter(c => c.name === "record_seo_audit_completion_once");
  assert.equal(rpc.length, 2);
  assert.deepEqual(rpc[0].payload, { p_audit_run_id: "run", p_business_id: "tenant", p_project_id: "project" });
  assert.deepEqual(rpc[1].payload, rpc[0].payload);
});
test("SEO completion propagates database failures so workers can retry", async () => {
  const { db } = fixture(new Error("database unavailable"));
  await assert.rejects(finalizeSeoAuditCompletion(db, run), /database unavailable/);
});
test("SEO completion rejects an invalid timestamp before database access", async () => {
  const { db, calls } = fixture();
  await assert.rejects(finalizeSeoAuditCompletion(db, { ...run, completed_at: "invalid" }), /SEO_AUDIT_COMPLETION_TIMESTAMP_INVALID/);
  assert.equal(calls.length, 0);
});
