import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const migration = readFileSync(
  "supabase/migrations/20261129231532_guard_business_entitlement_updates.sql",
  "utf8",
);
const businessSettings = readFileSync("src/components/BusinessSettings.tsx", "utf8");
const authContext = readFileSync("src/contexts/AuthContext.tsx", "utf8");
const websiteEditor = readFileSync("src/components/WebsiteEditor.tsx", "utf8");
const localSeoDashboard = readFileSync("src/components/LocalSeoDashboard.tsx", "utf8");
const monthlyUpdateRequests = readFileSync("src/components/MonthlyUpdateRequests.tsx", "utf8");
const superAdminDashboard = readFileSync("src/components/SuperAdminDashboard.tsx", "utf8");
const operationsControlCenter = readFileSync("src/components/SuperAdmin/OperationsControlCenter.tsx", "utf8");
const websiteRenderer = readFileSync("src/components/WebsiteRenderer.tsx", "utf8");
const websiteGenerator = readFileSync("src/components/WebsiteGenerator.tsx", "utf8");

function collectTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return collectTypeScriptFiles(path);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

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

test("customer settings never fetch stored Stripe secrets or legacy AI balances", () => {
  const businessRead = businessSettings.split('.from("businesses")')[1]?.split('.eq("id", profile.businessId)')[0] || "";
  assert.doesNotMatch(businessRead, /select\("\*"\)/);
  assert.doesNotMatch(businessRead, /stripe_secret_key|stripe_webhook_secret|ai_credits(?:_used)?/);
  assert.doesNotMatch(businessSettings, /stripeSecretKey:\s*data\.stripe_secret_key|stripeWebhookSecret:\s*data\.stripe_webhook_secret/);
  assert.match(businessSettings, /Secret credentials are write-only and encrypted in secure\s+server storage/);

  for (const source of [
    readFileSync("src/hooks/useFeatures.ts", "utf8"),
    readFileSync("src/components/DashboardLayout.tsx", "utf8"),
  ]) {
    assert.doesNotMatch(source, /ai_credits(?:_used)?/);
  }

  const saveBlock = businessSettings.split("const stripeCredentials: Record<string, string> = {};")[1]?.split("if (Object.keys(stripeCredentials).length > 0)")[0] || "";
  assert.match(saveBlock, /business\.stripeSecretKey/);
  assert.match(saveBlock, /business\.stripeWebhookSecret/);
  assert.doesNotMatch(saveBlock, /\.from\(["']businesses["']\)/);
  assert.match(businessSettings, /fetch\(\`\/api\/businesses\/\$\{encodeURIComponent\(profile\.businessId\)\}\/stripe-credentials\`/);
  assert.match(businessSettings, /body: JSON\.stringify\(stripeCredentials\)/);
});

test("shared auth context uses an explicit business projection without payment secrets", () => {
  assert.equal((authContext.match(/\.from\("businesses"\)/g) || []).length, 2);
  assert.equal((authContext.match(/\.select\(AUTH_BUSINESS_FIELDS\)/g) || []).length, 2);
  const projection = authContext.match(/const AUTH_BUSINESS_FIELDS = "([^"]+)"/)?.[1] || "";
  assert.ok(projection);
  assert.doesNotMatch(projection, /stripe_secret_key|stripe_webhook_secret|ai_credits(?:_used)?/);
});

test("browser business reads use explicit projections and public rendering avoids the private table", () => {
  for (const file of collectTypeScriptFiles("src")) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(
      source,
      /\.from\(["']businesses["']\)\s*\.select\(\s*["']\*["']\s*(?:,|\))/,
      `${file} must select an explicit business projection`,
    );
  }

  const editorProjection = websiteEditor.match(/const WEBSITE_EDITOR_BUSINESS_FIELDS = "([^"]+)"/)?.[1] || "";
  assert.ok(editorProjection, "website editor should use its safe business projection");
  assert.doesNotMatch(editorProjection, /stripe_secret_key|stripe_webhook_secret|ai_credits(?:_used)?/);

  const adminProjection = readFileSync("src/lib/businessAdminOverviewFields.ts", "utf8");
  assert.doesNotMatch(adminProjection, /stripe_secret_key|stripe_webhook_secret|ai_credits(?:_used)?/);
  assert.doesNotMatch(websiteRenderer, /\.from\("businesses"\)/);
});
