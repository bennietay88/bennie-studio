import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("shared owner workspace data is service-role only with RLS enabled", async () => {
  const sql = await read("../supabase/migrations/20261228100000_shared_owner_workspace_operations.sql");
  for (const table of ["owner_workspace_records","owner_workspace_agents","owner_workspace_schedules","owner_workspace_jobs"]) {
    assert.match(sql, new RegExp("create table if not exists public\\."+table));
    assert.match(sql, new RegExp("alter table public\\."+table+" enable row level security"));
  }
  assert.match(sql, /revoke all on public\.owner_workspace_records[\s\S]*from anon,authenticated/);
  assert.match(sql, /grant all on public\.owner_workspace_records[\s\S]*to service_role/);
  assert.match(sql, /claim_owner_workspace_job/);
  assert.match(sql, /LEASE_EXPIRED/);
  assert.doesNotMatch(sql, /security definer/i);
});

test("owner APIs require the authenticated super-admin route chain and revision checks", async () => {
  const source = await read("../server/ownerOperationsRoutes.ts");
  assert.match(source, /app\.get\("\/api\/owner-operations\/records",\.\.\.admin/);
  assert.match(source, /app\.post\("\/api\/owner-operations\/records",\.\.\.admin/);
  assert.match(source, /expectedRevision/);
  assert.match(source, /Record changed in another session/);
  assert.match(source, /onLocalAgentHeartbeat/);
  const worker = await read("../server/localOwnerOperationsWorker.ts");
  assert.match(worker, /LOCAL_WORKER_TASK_NOT_ALLOWED/);
  assert.match(source, /CRON_SECRET/);
  assert.match(source, /PRICE_DRAFT_KEY_MISMATCH/);
  assert.match(source, /PRICE_DRAFT_NOT_APPROVED/);
});

test("local worker is owner-scoped and does not run customer-critical price or CMS changes", async () => {
  const worker = await read("../server/localOwnerOperationsWorker.ts");
  assert.match(worker, /p_owner_user_id: ownerUserId/);
  assert.match(worker, /bindOwner/);
  assert.match(worker, /workspace_snapshot/);
  assert.match(worker, /executeOwnerOperationsJob/);
  const route = await read("../server/localWorkspaceBoundary.ts");
  assert.match(route, /owner-operations/);
  assert.equal(route.includes("/api/owner-operations/cron"), false);
});

test("Studio price changes require approved drafts and verified Stripe prices", async () => {
  const source = await read("../server/ownerOperationsRoutes.ts");
  assert.match(source, /MATCHING_STRIPE_PRICE_REQUIRED/);
  assert.match(source, /STRIPE_PRICE_DOES_NOT_MATCH/);
  assert.match(source, /obj\.currency!==currency/);
  assert.match(source, /commercial_market_price\.approved_change/);
  const legacy = await read("../server/adminCommercialCatalogueRoutes.ts");
  assert.match(legacy, /Live price changes now require an approved Owner Operations price draft/);
});

test("Studio CMS releases are validated and executed by the hosted worker", async () => {
  const source = await read("../server/ownerOperationsRoutes.ts");
  assert.match(source, /publish_studio_platform_cms/);
  assert.match(source, /validatePlatformSiteCms/);
  assert.match(source, /CMS_RECORD_NOT_APPROVED/);
  const ui = await read("../src/components/SuperAdmin/OwnerOperations.tsx");
  assert.match(ui, /Studio CMS release/);
  assert.match(ui, /Approve and schedule CMS release/);
  assert.match(ui, /PortfolioCms/);
});

test("local and hosted admin expose the same OwnerOperations component", async () => {
  const local = await read("../src/localOutreachMain.tsx");
  const hosted = await read("../src/components/SuperAdminDashboard.tsx");
  const nav = await read("../src/constants/adminModules.ts");
  assert.match(local, /OwnerOperations local/);
  assert.match(local, /local_owner_operations/);
  assert.match(local, /ownerOperationsHeartbeat/);
  assert.match(hosted, /activeTab === "owner_operations"/);
  assert.match(hosted, /OwnerOperations initialView="studio-pricing"/);
  assert.match(nav, /id: "owner_operations"/);
});

test("local server exposes shared read and write routes but not direct live price mutation", async () => {
  const server = await read("../scripts/local-outreach-server.ts");
  const boundary = await read("../server/localWorkspaceBoundary.ts");
  assert.match(server, /registerOwnerOperationsRoutes/);
  assert.match(server, /registerPortfolioCmsRoutes/);
  assert.match(boundary, /portfolio-cms/);
  assert.match(server, /createLocalOwnerOperationsWorker/);
  assert.match(server, /ownerOperations\.start\(\)/);
  assert.match(boundary, /api\\\/owner-operations\\\/records/);
  assert.match(boundary, /api\\\/owner-operations\\\/schedules/);
  assert.doesNotMatch(server, /registerAdminCataloguePricingRoutes/);
});

test("Vercel Schedules provides protected cloud fallback every 15 minutes", async () => {
  const config = JSON.parse(await read("../vercel.json"));
  const schedule = config.schedules["owner-operations-cloud-fallback"];
  assert.equal(schedule.path, "/api/owner-operations/cron");
  assert.equal(schedule.schedule, "*/15 * * * *");
  assert.equal(schedule.requestMethod, "POST");
  assert.equal(schedule.timezone, "Asia/Kuala_Lumpur");
  const backend = await read("../server/ownerOperationsRoutes.ts");
  assert.match(backend, /req\.headers\.authorization/);
  assert.match(backend, /Bearer\\s/);
});
