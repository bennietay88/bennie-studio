import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("AI charge records a refundable debit and returns its identity", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261129153000_idempotent_ai_credit_refunds.sql", import.meta.url), "utf8");
  assert.match(migration, /INSERT INTO public\.ai_credit_ledger[\s\S]*'debit'[\s\S]*v_credit_cost[\s\S]*v_usage_date/);
  assert.match(migration, /'debit_id', v_debit_id/);
  assert.match(migration, /'usage_date', v_usage_date/);
  assert.match(migration, /ai_credit_ledger_one_debit_per_request_uidx/);
  assert.match(migration, /AI_REQUEST_ALREADY_PROCESSED/);
  const client = await readFile(new URL("../src/lib/gemini.ts", import.meta.url), "utf8");
  assert.ok(client.indexOf("const requestId = crypto.randomUUID()") < client.indexOf("for (let attempt"));
  assert.match(client, /request_id: requestId/);
});

test("refund is linked to one debit and restores its original amount and usage date", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261129153000_idempotent_ai_credit_refunds.sql", import.meta.url), "utf8");
  assert.match(migration, /ai_credit_ledger_one_refund_per_debit_uidx[\s\S]*WHERE event_type = 'refund'/);
  assert.match(migration, /WHERE id = p_debit_id[\s\S]*AND user_id = p_user_id[\s\S]*AND event_type = 'debit'[\s\S]*FOR UPDATE/);
  assert.match(migration, /ON CONFLICT \(related_ledger_id\)[\s\S]*DO NOTHING/);
  assert.match(migration, /UPDATE public\.ai_daily_usage[\s\S]*usage_date = v_usage_date/);
  assert.match(migration, /credits_remaining = least\(monthly_credit_limit, credits_remaining \+ v_credit_cost\)/);
  assert.match(migration, /DROP FUNCTION IF EXISTS public\.refund_ai_credits\(uuid, text, boolean\)/);
});
