import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { applyStripeCreditTopup } from "../server/stripeCreditTopups.ts";

const businessId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const eventId = "evt_12345678901234567890";
const session = {
  id: "cs_test_12345678901234567890",
  payment_status: "paid",
  payment_intent: "pi_12345678901234567890",
  amount_total: 4900,
  currency: "usd",
  metadata: { businessId, credits: "25", creditPriceId: "price_credits_25", creditOwnerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
};

function mockDb(options: { result?: any; rpcError?: any; setting?: any; historyError?: any } = {}) {
  const calls: Array<{ table: string; method: string; args?: any[] }> = [];
  const db = {
    from(table: string) {
      calls.push({ table, method: "from" });
      const query: any = {
        select(...args: any[]) { calls.push({ table, method: "select", args }); return query; },
        eq(...args: any[]) { calls.push({ table, method: "eq", args }); return query; },
        maybeSingle: async () => ({ data: options.setting ?? { content: { bundles: [{ priceId: "price_credits_25", amount: 25 }] } }, error: null }),
        insert: async (...args: any[]) => {
          calls.push({ table, method: "insert", args });
          return { error: options.historyError || null };
        },
      };
      return query;
    },
    async rpc(name: string, args: any) {
      calls.push({ table: name, method: "rpc", args: [args] });
      return { data: options.result ?? { success: true, duplicate: false, credits_added: 25 }, error: options.rpcError || null };
    },
  };
  return { db, calls };
}

test("unpaid sessions wait for the async payment success event without reading or writing data", async () => {
  const { db, calls } = mockDb();
  const result = await applyStripeCreditTopup(db, { ...session, payment_status: "unpaid" }, eventId, async () => {
    throw new Error("line items must not load before payment");
  });
  assert.deepEqual(result, { granted: false, pendingPayment: true });
  assert.deepEqual(calls, []);
});

test("top-up validates trusted identifiers and a single line item before grant", async () => {
  const { db, calls } = mockDb();
  await assert.rejects(applyStripeCreditTopup(db, { ...session, metadata: { businessId: "bad" } }, eventId, async () => ({ data: [] })), /CREDIT_TOPUP_BUSINESS_INVALID/);
  await assert.rejects(applyStripeCreditTopup(db, session, eventId, async () => ({ data: [{ price: { id: "price_credits_25" }, quantity: 1 }], has_more: true })), /CREDIT_TOPUP_LINE_ITEMS_INVALID/);
  assert.equal(calls.length, 0);
});

test("grant RPC is scoped to event and checkout session without a redundant history write", async () => {
  const { db, calls } = mockDb();
  const result = await applyStripeCreditTopup(db, session, eventId, async (id) => {
    assert.equal(id, session.id);
    return { data: [{ price: { id: "price_credits_25" }, quantity: 1 }], has_more: false };
  });
  const grant = calls.find((call) => call.method === "rpc");
  assert.equal(grant?.table, "grant_ai_credit_topup");
  assert.deepEqual(grant?.args?.[0], {
    p_business_id: businessId,
    p_credits: 25,
    p_stripe_event_id: eventId,
    p_checkout_session_id: session.id,
    p_payment_intent_id: session.payment_intent,
    p_metadata: { priceId: "price_credits_25", amountTotal: 4900, currency: "usd", ownerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
  });
  assert.equal(result.granted, true);
  assert.equal(calls.filter((call) => call.method === "insert" && call.table === "billing_history").length, 0);
});

test("duplicate delivery does not write a legacy billing row", async () => {
  const { db, calls } = mockDb({ result: { success: true, duplicate: true, credits_added: 0 } });
  const result = await applyStripeCreditTopup(db, session, eventId, async () => ({ data: [{ price: { id: "price_credits_25" }, quantity: 1 }] }));
  assert.equal(result.granted, false);
  assert.equal(result.duplicate, true);
  assert.equal(calls.filter((call) => call.method === "insert" && call.table === "billing_history").length, 0);
});

test("invalid amounts and RPC failures fail closed", async () => {
  const invalid = mockDb({ setting: { content: { bundles: [{ priceId: "price_credits_25", amount: 0 }] } } });
  await assert.rejects(applyStripeCreditTopup(invalid.db, session, eventId, async () => ({ data: [{ price: { id: "price_credits_25" }, quantity: 1 }] })), /CREDIT_TOPUP_AMOUNT_INVALID/);
  const failed = mockDb({ rpcError: new Error("RPC unavailable") });
  await assert.rejects(applyStripeCreditTopup(failed.db, session, eventId, async () => ({ data: [{ price: { id: "price_credits_25" }, quantity: 1 }] })), /RPC unavailable/);
});

test("migration grants exactly once atomically and only to service_role", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261129144938_idempotent_ai_credit_topups.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_stripe_event_uidx/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_checkout_session_uidx/);
  assert.match(migration, /ON CONFLICT DO NOTHING[\s\S]*RETURNING id INTO v_ledger_id/);
  assert.match(migration, /UPDATE public\.businesses[\s\S]*ai_credits = coalesce\(ai_credits, 0\) \+ p_credits/);
  assert.match(migration, /SECURITY INVOKER/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.grant_ai_credit_topup[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.grant_ai_credit_topup[\s\S]*TO service_role/);
});

test("both paid Checkout completion paths call the shared idempotent top-up handler", async () => {
  const api = await readFile(new URL("../server/stripeWebhookRoutes.ts", import.meta.url), "utf8");
  assert.match(api, /case "checkout\.session\.completed"[\s\S]*applyStripeCreditTopup\(/);
  assert.match(api, /case "checkout\.session\.async_payment_succeeded"[\s\S]*applyStripeCreditTopup\(/);
});

test("unconfigured price cannot grant metadata-specified credits",async()=>{const state=mockDb({setting:{content:{bundles:[]}}});await assert.rejects(applyStripeCreditTopup(state.db,session,eventId,async()=>({data:[{price:{id:"price_unknown"},quantity:1}]})),/CREDIT_TOPUP_PRICE_UNCONFIGURED/);assert.equal(state.calls.some(c=>c.method==="rpc"),false);});
test("signed credit snapshot must agree with the purchased price",async()=>{const state=mockDb();await assert.rejects(applyStripeCreditTopup(state.db,{...session,metadata:{...session.metadata,creditPriceId:"price_other"}},eventId,async()=>({data:[{price:{id:"price_credits_25"},quantity:1}]})),/CREDIT_TOPUP_SNAPSHOT_MISMATCH/);});
