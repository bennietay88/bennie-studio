import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerCustomerSubscriptionRoutes } from "../server/customerSubscriptionRoutes.js";

function setup(overrides: Record<string, any> = {}) {
  const registered: any[] = [];
  const app = { post: (path: string, ...handlers: any[]) => registered.push({ path, handlers }) } as any;
  const authenticate = () => undefined;
  const calls = { database: 0, stripe: 0, lifecycleEvents: 0, access: [] as any[], userFilters: [] as string[] };
  const deps = {
    app,
    supabaseAdmin: { from: (table: string) => { calls.database++; throw new Error(`unexpected ${table} query`); } },
    authenticate,
    getStripe: async () => { calls.stripe++; throw new Error("Stripe must not be called"); },
    assertBusinessAdminAccess: async (userId: string, businessId: string) => { calls.access.push([userId, businessId]); },
    handleAccessError: (res: any, error: any) => res.status(error.statusCode || 500).json({ error: error.message }),
    insertBillingLifecycleEvent: async () => { calls.lifecycleEvents++; },
    validateBody: (schema: z.ZodTypeAny, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "Invalid request body" }); return null; }
      return parsed.data;
    },
    uuidSchema: z.string().uuid(),
    ...overrides,
  };
  registerCustomerSubscriptionRoutes(deps);
  return { route: registered[0], calls, deps };
}

function response() {
  const out: { statusCode?: number; payload?: any } = {};
  return {
    out,
    res: {
      status(statusCode: number) { out.statusCode = statusCode; return this; },
      json(payload: any) { out.payload = payload; return this; },
    },
  };
}

test("subscription cancellation checks business ownership before reading billing state", async () => {
  const { route, calls } = setup({
    assertBusinessAdminAccess: async () => { throw Object.assign(new Error("forbidden"), { statusCode: 403 }); },
  });
  const { out, res } = response();
  await route.handlers.at(-1)({
    user: { id: "customer-user" },
    body: { businessId: "00000000-0000-4000-8000-000000000123", reason: "Please cancel this plan" },
  }, res);
  assert.equal(out.statusCode, 403);
  assert.equal(calls.database, 0);
  assert.equal(calls.stripe, 0);
});

test("already scheduled cancellation is idempotent and does not call Stripe again", async () => {
  const calls = { database: 0, stripe: 0, lifecycleEvents: 0, access: [] as any[], userFilters: [] as string[] };
  const subscription = {
    id: "sub-row",
    renewal_state: "cancellation_scheduled",
    cancellation_requested_at: "2026-11-01T00:00:00.000Z",
    cancellation_reason: "Already asked",
    cancel_at_period_end: true,
    minimum_term_end_date: null,
  };
  const db = {
    from(table: string) {
      calls.database++;
      const query: any = {
        select() { return query; },
        eq(column: string, value: string) { if (table === "user_subscriptions" && column === "user_id") calls.userFilters.push(value); return query; },
        in() { return query; }, order() { return query; }, limit() { return query; },
        async maybeSingle() { return { data: table === "businesses" ? { owner_id: "billing-owner" } : subscription, error: null }; },
      };
      return query;
    },
  };
  const { route } = setup({
    supabaseAdmin: db,
    getStripe: async () => { calls.stripe++; throw new Error("unexpected Stripe call"); },
    insertBillingLifecycleEvent: async () => { calls.lifecycleEvents++; },
    assertBusinessAdminAccess: async (...args: any[]) => { calls.access.push(args); },
  });
  const { out, res } = response();
  await route.handlers.at(-1)({
    user: { id: "customer-user" },
    body: { businessId: "00000000-0000-4000-8000-000000000123", reason: "Already requested" },
  }, res);
  assert.equal(out.statusCode, 200);
  assert.equal(out.payload.idempotent, true);
  assert.deepEqual(calls.userFilters, ["billing-owner"]);
  assert.equal(calls.stripe, 0);
  assert.equal(calls.lifecycleEvents, 0);
});
