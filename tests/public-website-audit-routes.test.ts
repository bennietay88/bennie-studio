import assert from "node:assert/strict";
import test from "node:test";
import { registerPublicWebsiteAuditRoutes } from "../server/publicWebsiteAuditRoutes.ts";

const UUID = "00000000-0000-4000-8000-000000000123";

function setup(job: any = null) {
  const routes = new Map<string, any>();
  const reads: any[] = [];
  const app: any = Object.fromEntries(["get"].map((method) => [method, (path: string, ...handlers: any[]) => routes.set(`${method} ${path}`, handlers)]));
  const supabaseAdmin = { from(table: string) {
    return { select: (fields: string) => ({
      eq: (field: string, value: string) => ({
        contains: (_field: string, match: any) => ({ limit: () => ({ maybeSingle: async () => {
          reads.push({ table, fields, field, value, match });
          return { data: job, error: null };
        } }) }),
      }),
    }) };
  } };
  registerPublicWebsiteAuditRoutes({
    app,
    rateLimit: () => () => undefined,
    UUID_SCHEMA: { safeParse: (value: string) => ({ success: value === UUID }) } as any,
    EMAIL_SCHEMA: { safeParse: (value: string) => ({ success: value.includes("@") }) } as any,
    supabaseAdmin,
    getAsyncJob: async () => job,
    normalizeWebsiteAuditResult: (report) => ({ summary: report.summary }),
    safeErrorMessage: () => "safe error",
  });
  const response = () => {
    const res: any = { headers: {}, statusCode: 200 };
    res.setHeader = (name: string, value: string) => { res.headers[name] = value; return res; };
    res.status = (status: number) => { res.statusCode = status; return res; };
    res.json = (body: any) => { res.body = body; return res; };
    return res;
  };
  return { routes, reads, response };
}

test("share links reject malformed codes before lookup and disable indexing", async () => {
  const ctx = setup();
  const res = ctx.response();
  const handlers = ctx.routes.get("get /api/public/website-audit/shares/:code");
  await handlers[1]({ params: { code: "bad" } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.headers["Cache-Control"], "private, no-store");
  assert.equal(res.headers["Referrer-Policy"], "no-referrer");
  assert.equal(res.headers["X-Robots-Tag"], "noindex, nofollow");
  assert.equal(ctx.reads.length, 0);
});

test("authorized audit reports use timing-safe bearer checks and a restricted projection", async () => {
  const job = {
    id: UUID,
    job_type: "website_audit",
    status: "completed",
    payload: { reportAccessKey: "k".repeat(64), businessName: "Example", leadEmail: "secret@example.com" },
    result: { report: { summary: "Safe", privateField: "secret" } },
    last_error: null,
    updated_at: "now",
    completed_at: "now",
  };
  const ctx = setup(job);
  const handler = ctx.routes.get("get /api/public/website-audit/jobs/:jobId")[1];
  const denied = ctx.response();
  await handler({ params: { jobId: UUID }, query: { key: "x".repeat(64) } }, denied);
  assert.equal(denied.statusCode, 403);
  const allowed = ctx.response();
  await handler({ params: { jobId: UUID }, query: { key: "k".repeat(64) } }, allowed);
  assert.equal(allowed.statusCode, 200);
  assert.equal(allowed.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(allowed.body.report, { summary: "Safe" });
  assert.equal("payload" in allowed.body, false);
  assert.equal("leadEmail" in allowed.body, false);
});
