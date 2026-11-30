import assert from "node:assert/strict";
import test from "node:test";
import { registerAiCreditBalanceSyncRoutes } from "../server/aiCreditBalanceSyncRoutes.js";

const businessId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";

function setup({ profile, business, existingBalance = null }: { profile: any; business: any; existingBalance?: any }) {
  let handler: any;
  let registration: any[] = [];
  const reads: string[] = [];
  const writes: any[] = [];
  const filters: any[] = [];
  const app = { post: (path: string, ...handlers: any[]) => { registration = [path, ...handlers]; handler = handlers.at(-1); } };
  const supabaseAdmin = {
    from(table: string) {
      reads.push(table);
      let values: any;
      const builder: any = {
        select: () => builder,
        eq: (column: string, value: any) => { filters.push({ table, column, value }); return builder; },
        maybeSingle: async () => ({ data: table === "profiles" ? profile : table === "businesses" ? business : existingBalance, error: null }),
        insert: async (value: any) => { writes.push({ table, value }); return { error: null }; },
        update: (value: any) => { writes.push({ table, value }); return builder; },
        then: (resolve: (value: any) => unknown) => resolve({ error: null }),
      };
      return builder;
    },
  };
  registerAiCreditBalanceSyncRoutes({ app, authenticate: "auth", superAdminOnly: "admin", supabaseAdmin });
  const result: any = { statusCode: 200, body: null };
  const res: any = {
    status(code: number) { result.statusCode = code; return this; },
    json(body: any) { result.body = body; return this; },
  };
  return { run: (body: any) => handler({ body }, res), reads, writes, filters, result, registration };
}

test("admin credit sync rejects a cross-business user before reading balances", async () => {
  const state = setup({ profile: { id: userId, business_id: "33333333-3333-4333-8333-333333333333" }, business: { id: businessId, owner_id: "44444444-4444-4444-8444-444444444444" } });
  assert.deepEqual(state.registration.slice(0, 3), ["/api/admin/ai-credit-balances/sync", "auth", "admin"]);
  await state.run({ businessId, userId, monthlyCreditLimit: 100 });
  assert.equal(state.result.statusCode, 400);
  assert.equal(state.reads.includes("ai_credit_balances"), false);
  assert.deepEqual(state.writes, []);
});

test("admin credit sync allows the selected business owner and writes only that user's balance", async () => {
  const state = setup({ profile: { id: userId, business_id: null }, business: { id: businessId, owner_id: userId }, existingBalance: { id: "balance-1" } });
  await state.run({ businessId, userId, monthlyCreditLimit: 100, creditsUsed: 35 });
  assert.equal(state.result.statusCode, 200);
  assert.equal(state.result.body.creditsRemaining, 65);
  assert.equal(state.writes[0].table, "ai_credit_balances");
  assert.equal(state.writes[0].value.user_id, userId);
  assert.equal(state.writes[0].value.business_id, businessId);
  assert.equal(state.writes[0].value.credits_remaining, 65);
  assert.ok(state.filters.some((filter) => filter.table === "ai_credit_balances" && filter.column === "id" && filter.value === "balance-1"));
  assert.ok(state.filters.some((filter) => filter.table === "ai_credit_balances" && filter.column === "user_id" && filter.value === userId));
});
