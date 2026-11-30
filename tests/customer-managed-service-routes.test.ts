import assert from "node:assert/strict";
import test from "node:test";
import { registerCustomerManagedServiceRoutes } from "../server/customerManagedServiceRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";

function setup(options: { denied?: boolean; minimumTermEndDate?: string | null; stripe?: any; subscription?: any } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const databaseCalls: Array<{ table: string; operation: string; filters: Array<[string, unknown]>; values?: any }> = [];
  const events: any[] = [];
  let stripeCalls = 0;
  const business = { id: businessId, name: "Client", subscription_status: "active", stripe_subscription_id: "stripe-sub" };
  const subscription = {
    id: "subscription-row", stripe_subscription_id: "stripe-sub", minimum_term_end_date: options.minimumTermEndDate ?? null,
    cancellation_requested_at: null,
  };
  const app = { post(path: string, _auth: unknown, routeHandler: typeof handler) {
    assert.equal(path, "/api/account/cancel-managed-service"); handler = routeHandler;
  } };
  const supabaseAdmin = { from(table: string) {
    const query: any = { table, operation: "select", filters: [], values: undefined };
    databaseCalls.push(query);
    query.select = () => query;
    query.eq = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
    query.order = () => query;
    query.limit = () => query;
    query.single = async () => ({ data: business, error: null });
    query.maybeSingle = async () => ({ data: subscription, error: null });
    query.update = (values: any) => { query.operation = "update"; query.values = values; return query; };
    query.then = (resolve: any, reject: any) => Promise.resolve({ error: null }).then(resolve, reject);
    return query;
  } };
  registerCustomerManagedServiceRoutes({
    app, authenticate: "authenticated",
    getProfileForUser: async () => ({ business_id: businessId }),
    assertBusinessAdminAccess: async () => { if (options.denied) throw new Error("FORBIDDEN_BUSINESS_ACCESS"); },
    handleAccessError: (res, error) => res.status(error.message === "FORBIDDEN_BUSINESS_ACCESS" ? 403 : 404).json({ error: error.message }),
    supabaseAdmin, handoverGraceDays: 14,
    handoverGraceUntil: () => "2026-12-13T00:00:00.000Z",
    getStripe: async () => { stripeCalls += 1; return options.stripe; },
    insertBillingLifecycleEvent: async (event) => { events.push(event); },
    stripeTimestampToIso: (timestamp) => timestamp ? new Date(timestamp * 1000).toISOString() : null,
    safeErrorMessage: (error) => error instanceof Error ? error.message : "",
  });
  assert.ok(handler);
  return { handler: handler!, databaseCalls, events, get stripeCalls() { return stripeCalls; } };
}

async function invoke(handler: (req: any, res: any) => Promise<any>) {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: any) { out.body = body; return this; },
  };
  await handler({ user: { id: "customer-user" }, body: { reason: "Customer requested cancellation" } }, res);
  return out;
}

test("managed cancellation denies tenant access before billing or Stripe calls", async () => {
  const state = setup({ denied: true });
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(state.databaseCalls, []);
  assert.equal(state.stripeCalls, 0);
});

test("minimum-term cancellation records a request without ending the Stripe subscription", async () => {
  const state = setup({ minimumTermEndDate: "2099-01-01" });
  const response = await invoke(state.handler);
  assert.equal(response.body.state, "cancellation_requested");
  assert.equal(state.stripeCalls, 0);
  assert.equal(state.events[0].event_type, "cancellation_requested");
  assert.equal(state.databaseCalls.find((call) => call.table === "user_subscriptions" && call.operation === "update")?.values.cancel_at_period_end, false);
});

test("managed cancellation schedules period-end cancellation and records the handover window", async () => {
  const state = setup({
    stripe: {
      subscriptions: {
        retrieve: async () => ({ status: "active", cancel_at_period_end: false }),
        update: async () => ({ status: "active", cancel_at_period_end: true, current_period_end: 1_798_000_000 }),
      },
    },
  });
  const response = await invoke(state.handler);
  assert.equal(response.body.state, "cancellation_scheduled");
  assert.equal(response.body.handoverGraceDays, 14);
  assert.equal(state.stripeCalls, 1);
  assert.equal(state.events[0].event_type, "cancellation_scheduled");
  assert.equal(state.databaseCalls.find((call) => call.table === "user_subscriptions" && call.operation === "update")?.values.renewal_state, "cancellation_scheduled");
});
