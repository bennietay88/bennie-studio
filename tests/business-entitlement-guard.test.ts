import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/20261129231532_guard_business_entitlement_updates.sql",
  "utf8",
);
const businessSettings = readFileSync("src/components/BusinessSettings.tsx", "utf8");
const websiteGenerator = readFileSync("src/components/WebsiteGenerator.tsx", "utf8");

test("customer business inserts cannot grant billing, trial, credit, or verified-domain state", () => {
  assert.match(migration, /if tg_op = 'INSERT' then/i);
  assert.match(migration, /'account_id', null/i);
  assert.match(migration, /'subscription_status', 'incomplete'/i);
  assert.match(migration, /'trial_ends_at', null/i);
  assert.match(migration, /'stripe_subscription_id', null/i);
  assert.match(migration, /'complimentary_access_granted_at', null/i);
  assert.match(migration, /'ai_credits', 0/i);
  assert.match(migration, /'custom_domain_status', 'not_connected'/i);
  assert.match(migration, /'custom_domain_permission_confirmed', false/i);
});

test("customer updates cannot mutate protected entitlement or ownership fields", () => {
  const protectedColumns = migration.match(/protected_columns constant text\[\] := array\[([\s\S]*?)\];/i)?.[1] || "";
  assert.ok(protectedColumns, "the protected-column list should be present");
  for (const column of [
    "account_id",
    "owner_id",
    "plan",
    "status",
    "subscription_status",
    "trial_ends_at",
    "stripe_customer_id",
    "stripe_subscription_id",
    "ai_credits",
    "custom_domain_verified_at",
    "ssl_status",
  ]) {
    assert.match(protectedColumns, new RegExp(`'${column}'`));
  }
  assert.match(migration, /is distinct from \(new_row -> protected_column\)/i);
  assert.match(migration, /using errcode = '42501'/i);
});

test("the super-admin bypass requires an active profile", () => {
  const helper = migration.split("create or replace function private.is_super_admin()")[1]?.split("$function$;")[0] || "";
  assert.ok(helper, "the shared RLS helper should be hardened in this migration");
  assert.match(helper, /security definer/i);
  assert.match(helper, /set search_path = pg_catalog, public, auth/i);
  assert.match(helper, /profile\.role = 'super_admin'[\s\S]*profile\.status = 'active'/i);
  assert.match(migration, /private\.is_super_admin\(\)[\s\S]*public\.profiles as profile[\s\S]*profile\.status = 'active'/i);
});

test("changing a custom domain clears prior verification and SSL state", () => {
  assert.match(migration, /old_row -> 'custom_domain'[\s\S]*is distinct from[\s\S]*new_row -> 'custom_domain'/i);
  assert.match(migration, /'custom_domain_verified_at', null/i);
  assert.match(migration, /'custom_domain_permission_confirmed', false/i);
  assert.match(migration, /'ssl_status', 'not_connected'/i);
  assert.match(migration, /'domain_dns_records', '\[\]'::jsonb/i);
});

test("customer business settings no longer submit server-owned billing fields", () => {
  const saveBlock = businessSettings.split(".from(\"businesses\")")[1]?.split(".eq(\"id\", profile.businessId)")[0] || "";
  assert.ok(saveBlock, "business settings save query should be present");
  assert.doesNotMatch(saveBlock, /\b(?:plan|status|trial_ends_at|ai_credits|stripe_connected_account_id)\s*:/);

  const updateBlock = websiteGenerator.split(".from(\"businesses\")")[2]?.split(".eq(\"id\", businessId)")[0] || "";
  assert.ok(updateBlock, "existing-business details update should be present");
  assert.doesNotMatch(updateBlock, /\bplan\s*:/);
});
