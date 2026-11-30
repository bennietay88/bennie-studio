import assert from "node:assert/strict";
import test from "node:test";
import { registerProspectLifecycleRoutes } from "../server/prospectLifecycleRoutes.js";

const id = "10000000-0000-4000-8000-000000000001";

function setup(options: { role?: string; prospect?: any; body?: any } = {}) {
  const handlers = new Map<string, (req: any, res: any) => Promise<any>>();
  const dbReads: string[] = [];
  const actorTokens: string[] = [];
  const app = {
    post(path: string, ...args: any[]) { handlers.set(path, args.at(-1)); },
  };
  const builder: any = {
    select() { return builder; },
    eq() { return builder; },
    maybeSingle: async () => ({ data: options.prospect || null, error: null }),
    from() { return builder; },
  };
  const supabaseAdmin = {
    from(table: string) { dbReads.push(table); return builder; },
  };
  registerProspectLifecycleRoutes({
    app,
    authenticate: "auth-middleware",
    UUID_SCHEMA: { safeParse: (value: string) => ({ success: value === id }) },
    validateBody: () => options.body || { days: [3], startAt: "2099-01-01T00:00:00.000Z", ids: [id], action: "delete" },
    getProfileForUser: async () => ({ role: options.role ?? "super_admin", status: "active" }),
    supabaseAdmin,
    createActorClient: (authorization) => { actorTokens.push(authorization); return {}; },
  });
  return { handlers, dbReads, actorTokens };
}

async function invoke(handler: (req: any, res: any) => Promise<any>, path: string, user = { id: "actor-1" }) {
  const response: { statusCode: number; body?: any } = { statusCode: 200 };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
  };
  await handler({ params: { prospectId: id }, headers: { authorization: "Bearer caller-token" }, user, body: {} }, res);
  return response;
}

test("prospect lifecycle mutations reject non-sales callers before database or actor-client access", async () => {
  const { handlers, dbReads, actorTokens } = setup({ role: "business_admin" });
  for (const path of [
    "/api/admin/prospects/:prospectId/follow-up-plan",
    "/api/admin/prospects/:prospectId/reactivate",
    "/api/admin/prospects/bulk",
  ]) {
    const response = await invoke(handlers.get(path)!, path);
    assert.equal(response.statusCode, 403);
    assert.deepEqual(response.body, { error: "Sales access required" });
  }
  assert.deepEqual(dbReads, []);
  assert.deepEqual(actorTokens, []);
});

test("prospect lifecycle routes reject malformed IDs before profile and database reads", async () => {
  let profileReads = 0;
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  registerProspectLifecycleRoutes({
    app: { post(path: string, ...args: any[]) { if (path.endsWith("/reactivate")) handler = args.at(-1); } },
    authenticate: "auth",
    UUID_SCHEMA: { safeParse: () => ({ success: false }) },
    validateBody: () => ({ days: [3], startAt: "2099-01-01T00:00:00.000Z" }),
    getProfileForUser: async () => { profileReads++; return { role: "super_admin", status: "active" }; },
    supabaseAdmin: { from() { throw new Error("unexpected database access"); } },
    createActorClient: () => { throw new Error("unexpected actor client"); },
  });
  assert.ok(handler);
  const response = await invoke(handler, "/api/admin/prospects/:prospectId/reactivate");
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: "Invalid prospect ID" });
  assert.equal(profileReads, 0);
});

test("follow-up scheduling blocks closed prospects before suppression checks or writes", async () => {
  const { handlers, dbReads } = setup({ prospect: { id, status: "lost", outreach_status: "lost" } });
  const response = await invoke(handlers.get("/api/admin/prospects/:prospectId/follow-up-plan")!, "/api/admin/prospects/:prospectId/follow-up-plan");
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.body, { error: "Closed or converted prospects cannot receive a new follow-up plan." });
  assert.deepEqual(dbReads, ["prospects"]);
});
