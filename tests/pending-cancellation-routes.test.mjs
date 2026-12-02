import assert from "node:assert/strict";
import test from "node:test";
import {
  createPendingCancellationsProcessor,
  registerPendingCancellationRoutes,
} from "../server/pendingCancellationRoutes.ts";

function response() {
  const out = { statusCode: 200, payload: undefined };
  return {
    out,
    res: {
      status(code) { out.statusCode = code; return this; },
      json(body) { out.payload = body; return this; },
    },
  };
}

function createApp() {
  const routes = [];
  return {
    routes,
    get(path, handler) { routes.push({ method: "GET", path, handler }); },
    post(path, handler) { routes.push({ method: "POST", path, handler }); },
  };
}

function processorDb(pendingRows) {
  const calls = { runInserts: [], runUpdates: [], subscriptionUpdates: [], businessUpdates: [], filters: [] };
  const db = {
    from(table) {
      if (table === "billing_worker_runs") return {
        insert(row) {
          calls.runInserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "worker-run-1" }, error: null }) }) };
        },
        update(row) {
          calls.runUpdates.push(row);
          return { eq: async () => ({ data: null, error: null }) };
        },
      };
      if (table === "user_subscriptions") return {
        select(columns) {
          calls.filters.push({ type: "select", columns });
          const query = {
            eq(...args) { calls.filters.push(["eq", ...args]); return query; },
            lte(...args) { calls.filters.push(["lte", ...args]); return query; },
            in(...args) { calls.filters.push(["in", ...args]); return query; },
            not(...args) { calls.filters.push(["not", ...args]); return query; },
            limit(value) { calls.filters.push(["limit", value]); return query; },
            then(resolve, reject) { return Promise.resolve({ data: pendingRows, error: null }).then(resolve, reject); },
          };
          return query;
        },
        update(row) {
          calls.subscriptionUpdates.push(row);
          return { eq: async () => ({ data: null, error: null }) };
        },
      };
      if (table === "businesses") return {
        update(row) {
          calls.businessUpdates.push(row);
          return { eq: async () => ({ data: null, error: null }) };
        },
      };
      throw new Error(`Unexpected table: ${table}`);
    },
  };
  return { db, calls };
}

test("cron GET and POST share the bearer-guarded handler and preserve response contracts", async () => {
  const app = createApp();
  let runs = 0;
  registerPendingCancellationRoutes({
    app,
    supabaseAdmin: { from() { throw new Error("status endpoint must not query here"); } },
    processPendingCancellations: async () => { runs += 1; return { processed: 2, failed: 0 }; },
  });
  const post = app.routes.find((route) => route.method === "POST");
  const get = app.routes.find((route) => route.method === "GET" && route.path.endsWith("process-cancellations"));
  assert.equal(post.path, "/api/internal/billing/process-cancellations");
  assert.equal(get.path, post.path);
  assert.equal(get.handler, post.handler);

  const previous = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    const denied = response();
    await post.handler({ headers: { authorization: "Bearer anything" } }, denied.res);
    assert.equal(denied.out.statusCode, 401);
    assert.equal(runs, 0);

    process.env.CRON_SECRET = "cron-test-secret";
    const unauthorized = response();
    await get.handler({ headers: { authorization: "Bearer wrong" } }, unauthorized.res);
    assert.equal(unauthorized.out.statusCode, 401);
    assert.equal(runs, 0);

    const authorized = response();
    await post.handler({ headers: { authorization: "Bearer cron-test-secret" } }, authorized.res);
    assert.equal(authorized.out.statusCode, 200);
    assert.deepEqual(authorized.out.payload, { success: true, processed: 2, failed: 0 });
    assert.equal(runs, 1);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});

test("cron worker error keeps the stable retry response", async () => {
  const app = createApp();
  registerPendingCancellationRoutes({ app, supabaseAdmin: {}, processPendingCancellations: async () => { throw new Error("database secret detail"); } });
  const route = app.routes.find((entry) => entry.method === "POST");
  const previous = process.env.CRON_SECRET;
  const previousError = console.error;
  process.env.CRON_SECRET = "cron-test-secret";
  console.error = () => {};
  try {
    const result = response();
    await route.handler({ headers: { authorization: "Bearer cron-test-secret" } }, result.res);
    assert.equal(result.out.statusCode, 500);
    assert.deepEqual(result.out.payload, { error: "Billing cancellation worker failed; retry scheduled." });
  } finally {
    console.error = previousError;
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});

test("status endpoint requires the cron secret and returns only the latest ten worker runs", async () => {
  const app = createApp();
  const calls = [];
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: `run-${i}` }));
  const query = {
    select(columns) { calls.push(["select", columns]); return query; },
    eq(...args) { calls.push(["eq", ...args]); return query; },
    order(...args) { calls.push(["order", ...args]); return query; },
    limit(value) { calls.push(["limit", value]); return Promise.resolve({ data: rows, error: null }); },
  };
  registerPendingCancellationRoutes({
    app,
    supabaseAdmin: { from(table) { calls.push(["from", table]); return query; } },
    processPendingCancellations: async () => ({}),
  });
  const route = app.routes.find((entry) => entry.path.endsWith("cancellation-status"));
  const previous = process.env.CRON_SECRET;
  try {
    process.env.CRON_SECRET = "cron-test-secret";
    const denied = response();
    await route.handler({ headers: {} }, denied.res);
    assert.equal(denied.out.statusCode, 401);
    assert.equal(calls.length, 0);

    const result = response();
    await route.handler({ headers: { authorization: "Bearer cron-test-secret" } }, result.res);
    assert.equal(result.out.statusCode, 200);
    assert.deepEqual(result.out.payload, { runs: rows });
    assert.deepEqual(calls.at(-1), ["limit", 10]);
    assert.deepEqual(calls.find((call) => call[0] === "eq"), ["eq", "worker_name", "pending-cancellations"]);
    assert.deepEqual(calls.find((call) => call[0] === "order"), ["order", "started_at", { ascending: false }]);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});

test("processor retries Stripe scheduling through an idempotent read and records lifecycle completion", async () => {
  const pending = [{ id: "subscription-1", user_id: "user-1", stripe_subscription_id: "sub-1" }];
  const { db, calls } = processorDb(pending);
  const events = [];
  const stripeCalls = [];
  const process = createPendingCancellationsProcessor({
    supabaseAdmin: db,
    getStripe: async () => ({
      subscriptions: {
        retrieve: async (id) => { stripeCalls.push(["retrieve", id]); return { status: "active", cancel_at_period_end: false }; },
        update: async (id, patch) => { stripeCalls.push(["update", id, patch]); return { cancel_at_period_end: true }; },
      },
    }),
    getProfileForUser: async () => null,
    handoverGraceUntil: () => "unused",
    insertBillingLifecycleEvent: async (event) => { events.push(event); },
  });

  const result = await process();
  assert.equal(result.processed, 1);
  assert.equal(result.failed, 0);
  assert.deepEqual(result.results, [{ id: "subscription-1", state: "cancellation_scheduled" }]);
  assert.deepEqual(stripeCalls, [
    ["retrieve", "sub-1"],
    ["update", "sub-1", { cancel_at_period_end: true }],
  ]);
  assert.equal(calls.subscriptionUpdates.length, 1);
  assert.equal(calls.subscriptionUpdates[0].renewal_state, "cancellation_scheduled");
  assert.equal(calls.subscriptionUpdates[0].cancel_at_period_end, true);
  assert.equal(calls.runInserts[0].worker_name, "pending-cancellations");
  assert.equal(calls.runUpdates[0].status, "completed");
  assert.deepEqual(events[0].metadata, { subscriptionId: "subscription-1", stripeSubscriptionId: "sub-1" });
});

test("processor records a retryable per-subscription failure without exposing provider detail", async () => {
  const pending = [{ id: "subscription-2", user_id: "user-2", stripe_subscription_id: "sub-2" }];
  const { db, calls } = processorDb(pending);
  const previousError = console.error;
  console.error = () => {};
  try {
    const process = createPendingCancellationsProcessor({
      supabaseAdmin: db,
      getStripe: async () => ({ subscriptions: { retrieve: async () => { throw new Error("provider credential detail"); } } }),
      getProfileForUser: async () => null,
      handoverGraceUntil: () => "unused",
      insertBillingLifecycleEvent: async () => { throw new Error("must not write lifecycle on failed Stripe read"); },
    });
    const result = await process();
    assert.equal(result.processed, 1);
    assert.equal(result.failed, 1);
    assert.deepEqual(result.results, [{ id: "subscription-2", state: "failed", error: "RETRYABLE_STRIPE_RECONCILIATION_FAILURE" }]);
    assert.equal(calls.runUpdates[0].status, "failed");
  } finally {
    console.error = previousError;
  }
});

test("processor reconciles an already-canceled Stripe subscription and opens handover grace", async () => {
  const pending = [{ id: "subscription-3", user_id: "user-3", stripe_subscription_id: "sub-3" }];
  const { db, calls } = processorDb(pending);
  let handoverInput;
  const process = createPendingCancellationsProcessor({
    supabaseAdmin: db,
    getStripe: async () => ({ subscriptions: { retrieve: async () => ({ status: "canceled", cancel_at_period_end: false }) } }),
    getProfileForUser: async (userId) => ({ id: userId, business_id: "business-3" }),
    handoverGraceUntil: (value) => { handoverInput = value; return "2027-01-15T00:00:00.000Z"; },
    insertBillingLifecycleEvent: async () => { throw new Error("canceled reconciliation does not create a scheduled event"); },
  });

  const result = await process();
  assert.deepEqual(result.results, [{ id: "subscription-3", state: "cancelled", reconciled: true }]);
  assert.equal(result.failed, 0);
  assert.equal(calls.subscriptionUpdates[0].status, "canceled");
  assert.equal(calls.subscriptionUpdates[0].renewal_state, "cancelled");
  assert.equal(calls.businessUpdates.length, 1);
  assert.equal(calls.businessUpdates[0].subscription_status, "canceled");
  assert.equal(calls.businessUpdates[0].status, "inactive");
  assert.equal(calls.businessUpdates[0].handover_grace_until, "2027-01-15T00:00:00.000Z");
  assert.ok(handoverInput);
  assert.equal(calls.runUpdates[0].status, "completed");
});
