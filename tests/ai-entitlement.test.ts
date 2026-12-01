import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { queryCurrentAiSubscription } from "../server/aiEntitlement.ts";

test("AI entitlement lookup matches charge RPC subscription status and period selection", async () => {
  const calls: Array<[string, ...unknown[]]> = [];
  const row = { current_period_end: "2026-12-01T00:00:00.000Z", plans: { monthly_credit_limit: 120, chatgpt_enabled: true } };
  const builder: any = {
    select(value: string) { calls.push(["select", value]); return builder; },
    eq(...values: unknown[]) { calls.push(["eq", ...values]); return builder; },
    in(...values: unknown[]) { calls.push(["in", ...values]); return builder; },
    or(value: string) { calls.push(["or", value]); return builder; },
    order(...values: unknown[]) { calls.push(["order", ...values]); return builder; },
    limit(value: number) { calls.push(["limit", value]); return builder; },
    maybeSingle: async () => ({ data: row, error: null }),
  };
  const db = { from(table: string) { calls.push(["from", table]); return builder; } };
  const now = new Date("2026-11-29T12:00:00.000Z");

  const result = await queryCurrentAiSubscription(db, "user-1", now);
  assert.deepEqual(result.data, row);
  assert.deepEqual(calls, [
    ["from", "user_subscriptions"],
    ["select", "current_period_end,plans(monthly_credit_limit,chatgpt_enabled)"],
    ["eq", "user_id", "user-1"],
    ["in", "status", ["active", "trialing"]],
    ["or", "current_period_end.is.null,current_period_end.gte.2026-11-29T12:00:00.000Z"],
    ["order", "current_period_end", { ascending: false, nullsFirst: false }],
    ["limit", 1],
  ]);
});

test("AI gate and usage display share the same subscription resolver", () => {
  const api = readFileSync("api/index.ts", "utf8");
  const usage = readFileSync("server/customerAiUsageRoutes.ts", "utf8");
  assert.match(api, /createAiAccessGuard\(\{ getProfileForUser, refreshLaunchFlags, supabaseAdmin \}\)/);
  const accessGuard = readFileSync("server/aiAccessGuard.ts", "utf8");
  assert.match(accessGuard, /queryCurrentAiSubscription\(supabaseAdmin, req\.user\.id\)/);
  assert.match(usage, /queryCurrentAiSubscription\(/);
  const chargeMigration = readFileSync("supabase/migrations/20260914132414_production_hardening_ai_webhook.sql", "utf8");
  assert.match(chargeMigration, /current_period_end is null or us\.current_period_end >= now\(\)/);
  assert.match(chargeMigration, /order by us\.current_period_end desc nulls last/);
});
