import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerSalesTaskRoutes } from "../server/salesTaskRoutes.js";

test("manual follow-up and task update endpoints reject non-sales users before writes", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const authenticate = () => undefined;
  registerSalesTaskRoutes({
    app: {
      post: (path: string, ...handlers: any[]) => registered.push({ method: "post", path, handlers }),
      patch: (path: string, ...handlers: any[]) => registered.push({ method: "patch", path, handlers }),
    } as any,
    authenticate,
    supabaseAdmin: { from: () => { throw new Error("database write must not run for unauthorized users"); } },
    getProfileForUser: async () => ({ role: "customer" }),
    validateBody: (schema: any) => schema.shape.status ? { status: "completed" } : { dueAt: null, note: null },
    uuidSchema: z.string().uuid(),
  });

  assert.deepEqual(registered.map(({ method, path }) => `${method.toUpperCase()} ${path}`), [
    "POST /api/admin/prospects/:prospectId/follow-up",
    "PATCH /api/admin/sales-tasks/:taskId",
  ]);
  for (const route of registered) {
    assert.equal(route.handlers[0], authenticate);
    const response: { statusCode?: number } = {};
    const res = {
      status(statusCode: number) { response.statusCode = statusCode; return this; },
      json() { return this; },
    };
    const params = route.method === "patch"
      ? { taskId: "20000000-0000-4000-8000-000000000001" }
      : { prospectId: "20000000-0000-4000-8000-000000000001" };
    await route.handlers.at(-1)({ user: { id: "customer-user" }, params }, res);
    assert.equal(response.statusCode, 403);
  }
});

test("sales task routes map disabled profile lookup to 403 before CRM reads", async () => {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  let databaseReads = 0;
  registerSalesTaskRoutes({
    app: {
      post: () => undefined,
      patch(path: string, ...handlers: any[]) { if (path === "/api/admin/sales-tasks/:taskId") handler = handlers.at(-1); },
    } as any,
    authenticate: () => undefined,
    supabaseAdmin: { from() { databaseReads++; throw new Error("unexpected CRM read"); } },
    getProfileForUser: async () => { throw new Error("ACCOUNT_DISABLED"); },
    validateBody: () => ({ status: "completed" }),
    uuidSchema: z.string().uuid(),
  });
  const response: { status?: number; body?: unknown } = {};
  const res = { status(code: number) { response.status = code; return this; }, json(body: unknown) { response.body = body; return this; } };
  await handler!({ user: { id: "disabled-user" }, params: { taskId: "20000000-0000-4000-8000-000000000001" } }, res);
  assert.equal(response.status, 403);
  assert.deepEqual(response.body, { error: "Account access is disabled" });
  assert.equal(databaseReads, 0);
});
