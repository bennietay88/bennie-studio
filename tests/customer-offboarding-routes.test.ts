import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerCustomerOffboardingRoutes } from "../server/customerOffboardingRoutes.js";

function setup(options: { businessId?: string | null; accessError?: string } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const queries: Array<{ table: string; filters: Array<[string, unknown]>; projection?: string }> = [];
  const app = { get(path: string, _auth: unknown, callback: typeof handler) {
    assert.equal(path, "/api/account/offboarding-status"); handler = callback;
  } };
  const supabaseAdmin = { from(table: string) {
    const q = { table, filters: [] as Array<[string, unknown]>, projection: undefined as string | undefined };
    queries.push(q);
    const builder: any = {
      select(value: string) { q.projection = value; return builder; },
      eq(column: string, value: unknown) { q.filters.push([column, value]); return builder; },
      order() { return builder; }, limit() { return builder; },
      maybeSingle: async () => ({ data: table === "businesses" ? { id: "business-1", subscription_status: "active" } : { status: "active", renewal_state: "active" }, error: null }),
    };
    return builder;
  } };
  registerCustomerOffboardingRoutes({
    app, authenticate: "authenticated",
    getProfileForUser: async () => ({ business_id: options.businessId === undefined ? "business-1" : options.businessId }),
    assertBusinessAdminAccess: async () => { if (options.accessError) throw new Error(options.accessError); },
    handleAccessError: (res, error) => res.status(error.message === "FORBIDDEN_BUSINESS_ACCESS" ? 403 : 404).json({ error: error.message }),
    supabaseAdmin, handoverGraceDays: 14,
    subscriptionAllowsPermanentDeletion: (status) => status === null || status === "canceled",
  });
  assert.ok(handler);
  return { handler: handler!, queries };
}

async function invoke(handler: (req: any, res: any) => Promise<any>) {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  await handler({ user: { id: "user-1" } }, res);
  return out;
}

test("offboarding access denial returns forbidden before reading tenant data", async () => {
  const { handler, queries } = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const response = await invoke(handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(queries, []);
});

test("offboarding status returns scoped billing and handover state", async () => {
  const { handler, queries } = setup();
  const response = await invoke(handler);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.canDeleteAccount, false);
  assert.equal(response.body.handoverGraceDays, 14);
  assert.deepEqual(queries.find((q) => q.table === "businesses")?.filters, [["id", "business-1"]]);
  assert.deepEqual(queries.find((q) => q.table === "user_subscriptions")?.filters, [["user_id", "user-1"]]);
});

test("account without a business can delete without tenant queries", async () => {
  const { handler, queries } = setup({ businessId: null });
  const response = await invoke(handler);
  assert.deepEqual(response.body, { business: null, subscription: null, canDeleteAccount: true });
  assert.deepEqual(queries, []);
});

test("offboarding route is connected from API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerCustomerOffboardingRoutes\(/);
});
