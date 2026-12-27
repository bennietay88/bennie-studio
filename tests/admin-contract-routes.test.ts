import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerAdminContractRoutes } from "../server/adminContractRoutes.js";

function setup() {
  const routes = new Map<string, ((...args: any[]) => unknown)[]>();
  const reads: string[] = [];
  const app: any = {
    get(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`GET ${path}`, handlers); },
    post(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`POST ${path}`, handlers); },
    put(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`PUT ${path}`, handlers); },
    patch(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`PATCH ${path}`, handlers); },
  };
  registerAdminContractRoutes({
    app,
    authenticate: "authenticate",
    superAdminOnly: "super-admin",
    supabaseAdmin: { from(table: string) { reads.push(table); throw new Error("unexpected database access"); } },
    UUID_SCHEMA: z.string().uuid(),
    z,
    validateBody(schema, req, res) {
      const result = schema.safeParse(req.body);
      if (result.success) return result.data;
      res.status(400).json({ error: "Invalid body" });
      return null;
    },
    getMinimumTermMonths: ({ minimumTermMonths }) => Number(minimumTermMonths) || null,
  });
  return { routes, reads };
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

test("contract renewal and term override routes are registered behind active super-admin middleware", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerAdminContractRoutes\(/);
  const { routes } = setup();
  for (const path of ["GET /api/admin/contracts/renewals", "PATCH /api/admin/businesses/:businessId/contract-term"]) {
    assert.equal(routes.get(path)?.[0], "authenticate");
    assert.equal(routes.get(path)?.[1], "super-admin");
  }
});

test("contract term override rejects invalid tenant IDs before database access", async () => {
  const { routes, reads } = setup();
  const response = await invoke(routes.get("PATCH /api/admin/businesses/:businessId/contract-term")![2], {
    params: { businessId: "not-a-uuid" }, body: { termMonths: 12 }, user: { id: "admin" },
  });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(reads, []);
});

test("contract term override enforces the supported term range before database access", async () => {
  const { routes, reads } = setup();
  const response = await invoke(routes.get("PATCH /api/admin/businesses/:businessId/contract-term")![2], {
    params: { businessId: "10000000-0000-4000-8000-000000000001" }, body: { termMonths: 121 }, user: { id: "admin" },
  });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(reads, []);
});
