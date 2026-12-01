import assert from "node:assert/strict";
import test from "node:test";
import { registerProspectImportRoutes } from "../server/prospectImportRoutes.js";

const batchId = "10000000-0000-4000-8000-000000000001";

function setup(options: { role?: string; jobs?: any[]; batchIsValid?: boolean } = {}) {
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();
  const middleware = new Map<string, any[]>();
  const reads: string[] = [];
  const processed: string[] = [];
  const filters: Array<[string, ...any[]]> = [];
  const builder: any = {
    select() { return builder; },
    eq(...args: any[]) { filters.push(["eq", ...args]); return builder; },
    contains(...args: any[]) { filters.push(["contains", ...args]); return builder; },
    order(...args: any[]) { filters.push(["order", ...args]); return builder; },
    lte(...args: any[]) { filters.push(["lte", ...args]); return builder; },
    limit() { return builder; },
    then(resolve: (value: any) => unknown) { return Promise.resolve(resolve({ data: options.jobs || [], error: null })); },
  };
  const app = {
    post(path: string, ...args: any[]) { middleware.set(`POST ${path}`, args.slice(0, -1)); handlers.set(`POST ${path}`, args.at(-1)); },
    get(path: string, ...args: any[]) { middleware.set(`GET ${path}`, args.slice(0, -1)); handlers.set(`GET ${path}`, args.at(-1)); },
  };
  const processRateLimit = () => undefined;
  registerProspectImportRoutes({
    app: app as any,
    authenticate: "auth",
    supabaseAdmin: { from(table: string) { reads.push(table); return builder; } },
    getProfileForUser: async () => ({ role: options.role || "super_admin", status: "active" }),
    canManageSalesOperations: (profile: any) => ["super_admin", "platform_staff"].includes(profile.role) && profile.status === "active",
    validateBody: () => ({ csv: "name,email\\nExample,person@example.com" }),
    z: { object: () => ({}) },
    uuidSchema: { safeParse: (value: string) => ({ success: options.batchIsValid !== false && value === batchId }) },
    publicUrlSchema: { safeParse: (value: string) => ({ success: true, data: value }) },
    parseProspectCsv: () => ({ prospects: [], duplicates: 0 }),
    attachUploaderOutreachDeclaration: (row: any) => row,
    scoreProspect: () => ({}),
    publishJobToQstash: async () => undefined,
    getJobWorkerSecret: () => null,
    qstashConfigured: false,
    processQueuedJob: async (id: string) => { processed.push(id); return { processed: true, job: { status: "completed" } }; },
    publicAppUrl: () => "https://app.example.test",
    processRateLimit,
    waitUntil: () => undefined,
  });
  return { handlers, middleware, reads, processed, filters, processRateLimit };
}

async function invoke(handler: (...args: any[]) => Promise<any>, options: { params?: any; user?: any; body?: any } = {}) {
  const response: { statusCode: number; body?: any; headers: Record<string, string> } = { statusCode: 200, headers: {} };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
    setHeader(name: string, value: string) { response.headers[name] = value; },
  };
  await handler({ params: options.params || { batchId }, user: options.user || { id: "actor-1" }, body: options.body || {} }, res);
  return response;
}

test("prospect import and score routes deny non-sales callers before database access", async () => {
  const context = setup({ role: "business_admin" });
  for (const key of [
    "POST /api/admin/prospects/:prospectId/recalculate-score",
    "POST /api/admin/prospects/import",
    "GET /api/admin/prospects/import-audits/:batchId",
    "POST /api/admin/prospects/import-audits/:batchId/process",
  ]) {
    const result = await invoke(context.handlers.get(key)!, { params: { prospectId: batchId, batchId } });
    assert.equal(result.statusCode, 403, key);
  }
  assert.deepEqual(context.reads, []);
});

test("import-audit batch validation rejects malformed IDs before profile or database reads", async () => {
  const context = setup({ batchIsValid: false });
  const result = await invoke(context.handlers.get("GET /api/admin/prospects/import-audits/:batchId")!, { params: { batchId: "bad" } });
  assert.equal(result.statusCode, 400);
  assert.deepEqual(context.reads, []);
});

test("import-audit processing is rate-limited and only processes the caller's queued batch jobs", async () => {
  const jobs = [{ id: "job-1" }, { id: "job-2" }];
  const context = setup({ jobs });
  assert.deepEqual(context.middleware.get("POST /api/admin/prospects/import-audits/:batchId/process"), ["auth", context.processRateLimit]);
  const result = await invoke(context.handlers.get("POST /api/admin/prospects/import-audits/:batchId/process")!);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(context.processed, ["job-1", "job-2"]);
  assert.ok(context.filters.some(([method, key, value]) => method === "eq" && key === "user_id" && value === "actor-1"));
  assert.ok(context.filters.some(([method, key, value]) => method === "contains" && key === "payload" && value.importBatchId === batchId));
  assert.equal(result.headers["Cache-Control"], "private, no-store");
});
