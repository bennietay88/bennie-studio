import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerSalesInboxRoutes } from "../server/salesInboxRoutes.js";

test("sales inbox and engagement routes authenticate and deny non-sales users before data access", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const authenticate = () => undefined;
  registerSalesInboxRoutes({
    app: { get: (path: string, ...handlers: any[]) => registered.push({ method: "get", path, handlers }) } as any,
    authenticate,
    supabaseAdmin: { from: () => { throw new Error("database must not be read for an unauthorized user"); } },
    getProfileForUser: async () => ({ role: "customer" }),
    canManageSalesOperations: () => false,
    uuidSchema: z.string().uuid(),
    publicAppUrl: () => "https://example.test",
  });

  assert.deepEqual(registered.map(({ path }) => path), [
    "/api/admin/sales-inbox",
    "/api/admin/prospects/:prospectId/engagement",
  ]);
  for (const route of registered) {
    assert.equal(route.handlers[0], authenticate);
    const response: { statusCode?: number; payload?: unknown } = {};
    const res = {
      status(statusCode: number) { response.statusCode = statusCode; return this; },
      json(payload: unknown) { response.payload = payload; return this; },
    };
    await route.handlers.at(-1)({ user: { id: "customer-user" }, params: { prospectId: "20000000-0000-4000-8000-000000000001" } }, res);
    assert.equal(response.statusCode, 403);
  }
});

test("sales inbox maps disabled profile lookup to 403 before CRM reads", async () => {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  let databaseReads = 0;
  registerSalesInboxRoutes({
    app: { get(path: string, ...handlers: any[]) { if (path === "/api/admin/sales-inbox") handler = handlers.at(-1); } } as any,
    authenticate: () => undefined,
    supabaseAdmin: { from() { databaseReads++; throw new Error("unexpected CRM read"); } },
    getProfileForUser: async () => { throw new Error("ACCOUNT_DISABLED"); },
    canManageSalesOperations: () => true,
    uuidSchema: z.string().uuid(),
    publicAppUrl: () => "https://example.test",
  });
  const response: { status?: number; body?: unknown } = {};
  const res = { status(code: number) { response.status = code; return this; }, json(body: unknown) { response.body = body; return this; } };
  await handler!({ user: { id: "disabled-user" } }, res);
  assert.equal(response.status, 403);
  assert.deepEqual(response.body, { error: "Account access is disabled" });
  assert.equal(databaseReads, 0);
});
