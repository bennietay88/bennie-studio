import assert from "node:assert/strict";
import test from "node:test";
import { createAiAccessGuard } from "../server/aiAccessGuard.ts";

function harness(options: {
  role?: string;
  status?: string;
  disabled?: boolean;
  businessId?: string | null;
  flags?: Record<string, boolean>;
  owner?: any;
  subscription?: any;
  subscriptionError?: Error | null;
} = {}) {
  const request: any = { user: { id: "user-1" } };
  const state: { status?: number; body?: unknown; nextCalls: number; queries: string[] } = { nextCalls: 0, queries: [] };
  const builder: any = {
    select() { return builder; },
    eq() { return builder; },
    in() { return builder; },
    or() { return builder; },
    order() { return builder; },
    limit() { return builder; },
    maybeSingle: async () => ({ data: options.subscription ?? null, error: options.subscriptionError ?? null }),
  };
  const ownerBuilder: any = {
    select() { return ownerBuilder; },
    eq() { return ownerBuilder; },
    maybeSingle: async () => ({ data: options.owner ?? null, error: null }),
  };
  const guard = createAiAccessGuard({
    getProfileForUser: async () => {
      if (options.disabled) throw new Error("ACCOUNT_DISABLED");
      return { role: options.role || "business_admin", status: options.status || "active", business_id: options.businessId ?? null };
    },
    refreshLaunchFlags: async () => options.flags || {},
    supabaseAdmin: {
      from(table: string) {
        state.queries.push(table);
        return table === "businesses" ? ownerBuilder : builder;
      },
    },
  });
  const res = {
    status(code: number) { state.status = code; return this; },
    json(body: unknown) { state.body = body; return this; },
  };
  const next = () => { state.nextCalls += 1; };
  return { guard, request, res, next, state };
}

test("AI guard respects staff and customer launch flags before plan checks", async () => {
  const blockedStaff = harness({ role: "platform_staff" });
  await blockedStaff.guard(blockedStaff.request, blockedStaff.res, blockedStaff.next);
  assert.equal(blockedStaff.state.status, 403);
  assert.equal(blockedStaff.state.body && (blockedStaff.state.body as any).code, "INTERNAL_AI_DISABLED");
  assert.deepEqual(blockedStaff.state.queries, []);

  const enabledStaff = harness({ role: "super_admin", flags: { internal_ai_content_engine: true } });
  await enabledStaff.guard(enabledStaff.request, enabledStaff.res, enabledStaff.next);
  assert.equal(enabledStaff.state.nextCalls, 1);
  assert.equal(enabledStaff.request.aiInternal, true);
  assert.deepEqual(enabledStaff.state.queries, []);

  const pausedCustomer = harness();
  await pausedCustomer.guard(pausedCustomer.request, pausedCustomer.res, pausedCustomer.next);
  assert.equal(pausedCustomer.state.status, 403);
  assert.deepEqual(pausedCustomer.state.queries, []);
});

test("AI guard denies disabled profiles before flags or database access", async () => {
  const disabled = harness({ role: "super_admin", status: "suspended", flags: { internal_ai_content_engine: true } });
  await disabled.guard(disabled.request, disabled.res, disabled.next);
  assert.equal(disabled.state.status, 403);
  assert.equal((disabled.state.body as any)?.code, "ACCOUNT_DISABLED");
  assert.equal(disabled.state.nextCalls, 0);
  assert.deepEqual(disabled.state.queries, []);
});

test("AI guard maps the shared disabled-profile error to forbidden", async () => {
  const disabled = harness({ role: "super_admin", disabled: true, flags: { internal_ai_content_engine: true } });
  await disabled.guard(disabled.request, disabled.res, disabled.next);
  assert.equal(disabled.state.status, 403);
  assert.equal((disabled.state.body as any)?.code, "ACCOUNT_DISABLED");
  assert.deepEqual(disabled.state.queries, []);
});

test("AI guard admits only entitled current subscriptions and verified internal owners", async () => {
  const customer = harness({
    businessId: "business-1",
    flags: { customer_ai_controls: true },
    subscription: { current_period_end: "2026-12-01T00:00:00.000Z", plans: { monthly_credit_limit: 120 } },
  });
  await customer.guard(customer.request, customer.res, customer.next);
  assert.equal(customer.state.nextCalls, 1);
  assert.equal(customer.request.aiInternal, false);
  assert.deepEqual(customer.state.queries, ["businesses", "user_subscriptions"]);

  const internalOwner = harness({
    businessId: "business-1",
    owner: { internal_access_mode: "owner", owner_id: "user-1" },
    subscription: { plans: { monthly_credit_limit: 60 } },
  });
  await internalOwner.guard(internalOwner.request, internalOwner.res, internalOwner.next);
  assert.equal(internalOwner.state.nextCalls, 1);
  assert.equal(internalOwner.request.aiInternal, false);
  assert.deepEqual(internalOwner.state.queries, ["businesses", "user_subscriptions"]);

  const noPlan = harness({ flags: { customer_ai_controls: true }, subscription: null });
  await noPlan.guard(noPlan.request, noPlan.res, noPlan.next);
  assert.equal(noPlan.state.status, 403);
  assert.equal(noPlan.state.nextCalls, 0);
});

test("AI subscription lookup failures fail closed with service unavailable", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const failed = harness({ flags: { customer_ai_controls: true }, subscriptionError: new Error("database unavailable") });
  await failed.guard(failed.request, failed.res, failed.next);
  assert.equal(failed.state.status, 503);
  assert.equal(failed.state.body && (failed.state.body as any).error, "AI_ACCESS_CHECK_UNAVAILABLE");
  assert.equal(failed.state.nextCalls, 0);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[0], "AI access guard failed");
  assert.match(String(log.mock.calls[0].arguments[1]), /database unavailable/);
});
