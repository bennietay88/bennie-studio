import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerAdminLeadMutationRoutes, registerAdminLeadReadRoutes } from "../server/adminLeadOperationsRoutes.js";

function setup(canManageLeadInbox = false) {
  const routes = new Map<string, any[]>();
  let databaseCalls = 0;
  const app = {
    get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); },
    patch(path: string, ...handlers: any[]) { routes.set(`PATCH ${path}`, handlers); },
    delete(path: string, ...handlers: any[]) { routes.set(`DELETE ${path}`, handlers); },
  };
  const supabaseAdmin = { from() { databaseCalls += 1; throw new Error("database should not be read before authorization"); } };
  const deps = {
    app: app as any,
    authenticate: (_req: any, _res: any, next: () => void) => next(),
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    getClientIp: () => "127.0.0.1",
    getProfileForUser: async () => ({ role: "staff" }),
    canManageLeadInbox: () => canManageLeadInbox,
    supabaseAdmin,
    UUID_SCHEMA: z.string().uuid(),
    validateBody: (schema: any, req: any, res: any) => {
      const result = schema.safeParse(req.body);
      if (!result.success) { res.status(400).json({ error: "Invalid body" }); return null; }
      return result.data;
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
  };
  registerAdminLeadReadRoutes(deps);
  registerAdminLeadMutationRoutes(deps);
  return { routes, get databaseCalls() { return databaseCalls; } };
}

async function invoke(handlers: any[], req: any) {
  let status = 200;
  let payload: any;
  const res = {
    setHeader(_name:string,_value:string) { return this; },
    status(code: number) { status = code; return this; },
    json(value: any) { payload = value; return this; },
  };
  await handlers.at(-1)(req, res);
  return { status, payload };
}

test("admin lead operations keep the existing protected route registrations", () => {
  const { routes } = setup();
  for (const key of [
    "GET /api/admin/leads",
    "GET /api/admin/leads/:leadId/review",
    "GET /api/admin/appointments",
    "PATCH /api/admin/leads/:leadId/status",
    "DELETE /api/admin/leads/:leadId",
  ]) assert.equal(routes.get(key)?.length, 3, `${key} retains authentication and rate limiting`);
});

test("API composition root registers both lead operation groups", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerAdminLeadReadRoutes\(\{/);
  assert.match(api, /registerAdminLeadMutationRoutes\(\{/);
});

test("lead inbox and status mutations deny non-sales users before database access", async () => {
  const context = setup();
  const leadList = await invoke(context.routes.get("GET /api/admin/leads")!, {
    user: { id: "staff-1" }, query: {},
  });
  const statusUpdate = await invoke(context.routes.get("PATCH /api/admin/leads/:leadId/status")!, {
    user: { id: "staff-1" }, params: { leadId: "10000000-0000-4000-8000-000000000001" },
    body: { status: "contacted" },
  });
  assert.equal(leadList.status, 403);
  assert.equal(statusUpdate.status, 403);
  assert.equal(context.databaseCalls, 0);
});

test("review detail denies non-sales access before reading linked records", async()=>{
 const context=setup();
 const result=await invoke(context.routes.get("GET /api/admin/leads/:leadId/review")!,{user:{id:"staff-1"},params:{leadId:"10000000-0000-4000-8000-000000000001"}});
 assert.equal(result.status,403);assert.equal(context.databaseCalls,0);
});
