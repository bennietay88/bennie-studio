import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerOtcWaiverRoutes } from "../server/otcWaiverRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";

function setup(options: { denyAccess?: boolean } = {}) {
  const routes = new Map<string, ((...args: any[]) => unknown)[]>();
  const reads: string[] = [];
  const writes: unknown[] = [];
  const app: any = {
    get(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`GET ${path}`, handlers); },
    patch(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`PATCH ${path}`, handlers); },
  };
  const supabaseAdmin = {
    from(table: string) {
      reads.push(table);
      const query: any = {};
      query.select = () => query;
      query.order = () => query;
      query.limit = () => query;
      query.eq = () => query;
      query.update = (value: unknown) => { writes.push(value); return query; };
      query.upsert = (value: unknown) => { writes.push(value); return query; };
      query.insert = (value: unknown) => { writes.push(value); return query; };
      query.single = async () => ({ data: { scope: "global", waived: false }, error: null });
      query.maybeSingle = async () => ({ data: { id: businessId, name: "Client" }, error: null });
      return query;
    },
  };
  registerOtcWaiverRoutes({
    app,
    authenticate: "authenticate",
    superAdminOnly: "super-admin",
    supabaseAdmin,
    validateBody(schema, req, res) {
      const parsed = schema.safeParse(req.body);
      if (parsed.success) return parsed.data;
      res.status(400).json({ error: "Invalid body" });
      return null;
    },
    z,
    UUID_SCHEMA: z.string().uuid(),
    assertBusinessAdminAccess: async () => { if (options.denyAccess) throw new Error("denied"); },
    resolveOtcWaiver: async () => ({ source: "customer" }),
  });
  return { routes, reads, writes };
}

async function invoke(handler: (...args: any[]) => unknown, req: any = {}) {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: unknown) { out.body = body; return this; },
  };
  await handler(req, res);
  return out;
}

test("OTC waiver routes keep admin controls behind authentication and super-admin access", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerOtcWaiverRoutes\(/);
  const { routes } = setup();
  for (const path of ["GET /api/admin/otc-waivers", "PATCH /api/admin/otc-waivers/global", "PATCH /api/admin/otc-waivers/customers/:businessId"]) {
    assert.equal(routes.get(path)?.[0], "authenticate");
    assert.equal(routes.get(path)?.[1], "super-admin");
  }
  assert.equal(routes.get("GET /api/account/otc-waiver")?.[0], "authenticate");
});

test("global waiver cannot be enabled without an operator reason", async () => {
  const { routes, reads, writes } = setup();
  const response = await invoke(routes.get("PATCH /api/admin/otc-waivers/global")![2], { body: { waived: true, reason: "   " }, user: { id: "admin" } });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
});

test("invalid customer waiver target is rejected before database reads", async () => {
  const { routes, reads } = setup();
  const response = await invoke(routes.get("PATCH /api/admin/otc-waivers/customers/:businessId")![2], { params: { businessId: "bad-id" }, body: { waived: false, reason: "" }, user: { id: "admin" } });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(reads, []);
});

test("customer waiver read enforces tenant admin access before resolving waiver state", async () => {
  const { routes } = setup({ denyAccess: true });
  const response = await invoke(routes.get("GET /api/account/otc-waiver")![1], { query: { businessId }, user: { id: "member" } });
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Could not verify customer waiver" });
});
