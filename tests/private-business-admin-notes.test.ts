import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/20261227000300_private_business_admin_notes.sql", import.meta.url), "utf8");
const routes = readFileSync(new URL("../server/adminContractRoutes.ts", import.meta.url), "utf8");
const projection = readFileSync(new URL("../src/lib/businessAdminOverviewFields.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/components/SuperAdminDashboard.tsx", import.meta.url), "utf8");

test("internal notes are moved out of tenant-readable businesses without discarding existing values", () => {
  assert.match(migration, /INSERT INTO app_rpc_impl\.business_admin_notes[\s\S]*SELECT id, COALESCE\(admin_notes, ''\)/);
  assert.match(migration, /ALTER TABLE public\.businesses DROP COLUMN admin_notes/);
  assert.match(migration, /ON DELETE CASCADE/);
});

test("private notes storage and RPC implementations are not directly executable by customer roles", () => {
  assert.match(migration, /ALTER TABLE app_rpc_impl\.business_admin_notes ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON TABLE app_rpc_impl\.business_admin_notes FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /COALESCE\(auth\.role\(\), ''\) <> 'service_role'/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.admin_business_notes_list\(\) FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.admin_business_notes_list\(\) TO service_role/);
});

test("internal note API is authenticated and Super Admin-only", () => {
  assert.match(routes, /\/api\/admin\/businesses\/internal-notes", authenticate, superAdminOnly/);
  assert.match(routes, /\/api\/admin\/businesses\/:businessId\/internal-notes", authenticate, superAdminOnly/);
  assert.match(routes, /admin_business_notes_list/);
  assert.match(routes, /admin_business_notes_upsert/);
});

test("browser business projection and save path no longer access the public businesses.admin_notes column", () => {
  assert.doesNotMatch(projection, /admin_notes/);
  assert.doesNotMatch(dashboard, /updateBusinessStep\("Admin fields"/);
  assert.match(dashboard, /\/api\/admin\/businesses\/internal-notes/);
  assert.match(dashboard, /\/internal-notes/);
});
