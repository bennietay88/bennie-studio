import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("lead notifications open the linked inbound CRM record and mark unread items read", () => {
  const source = read("src/components/NotificationCenter.tsx");
  assert.match(source, /notification\.metadata\?\.lead_id/);
  assert.match(source, /\/admin\/inbound_leads\?lead=/);
  assert.match(source, /&detail=1/);
  assert.match(source, /onClick=\{\(\) => void openNotification\(n\)\}/);
});

test("prospect outreach exposes the stored provider failure and uncertainty details", () => {
  const source = read("src/components/SuperAdmin/ProspectExplorer.tsx");
  assert.match(source, /delivery_uncertainty_reason/);
  assert.match(source, /provider_name/);
  assert.match(source, /function OutreachFailureDetails/);
  assert.match(source, /View email failure details/);
  assert.match(source, /redacted credential/);
});

test("overdue tasks provide suggestions, save action notes and use optimistic concurrency", () => {
  const page = read("src/components/SuperAdmin/OverdueSalesTasks.tsx");
  const routes = read("server/adminRevenueHealthRoutes.ts");
  assert.match(page, /Suggested next action/);
  assert.match(page, /Action taken \/ operator note/);
  assert.match(page, /expectedUpdatedAt: task\.updated_at/);
  assert.match(page, /dueAt/);
  assert.match(page, /review_request_delivery/);
  assert.match(routes, /due_at,updated_at/);
  assert.match(routes, /recommended_next_action/);
});

test("website previews have a dedicated super-admin management route and navigation", () => {
  const dashboard = read("src/components/SuperAdminDashboard.tsx");
  const sidebar = read("src/components/Sidebar.tsx");
  const workspace = read("src/components/SuperAdmin/WebsitePreviewManagement.tsx");
  assert.match(dashboard, /last === "website_previews"/);
  assert.match(dashboard, /WebsitePreviewManagement/);
  assert.match(sidebar, /Website Preview Manager/);
  assert.match(sidebar, /Lead Management/);
  assert.match(workspace, /PreviewManager/);
  assert.match(workspace, /PreviewVisitorsPanel/);
  const api = read("api/index.ts");
  assert.ok(api.includes('import { registerPreviewManager } from "../server/previewManager.js"'));
  assert.ok(api.includes("registerPreviewManager(app, authenticate, getProfileForUser, supabaseAdmin)"));
});


test("every visible admin navigation destination has a dashboard view, including Security & MFA", () => {
  const sidebar = read("src/components/Sidebar.tsx");
  const dashboard = read("src/components/SuperAdminDashboard.tsx");
  const adminPaths = [...sidebar.matchAll(/to:\s*["'](\/admin\/[^"']+)["']/g)]
    .map((match) => match[1].split("/").pop())
    .filter(Boolean);
  const renderedTabs = new Set([...dashboard.matchAll(/activeTab\s*===\s*["']([^"']+)["']/g)].map((match) => match[1]));
  const aliases: Record<string, string> = {
    lead_management: "inbound_leads",
    geo_pricing: "plans",
    mass_campaigns: "sales_home",
    webinar_engine: "sales_home",
    launch_audit: "daily_operations",
    operations: "operations_control",
    "custom-applications": "projects",
    compliance_market: "plans",
    ai_credits: "growth_os_config",
    intelligence_lab: "growth_os_config",
  };
  const missing = adminPaths.filter((path) => !renderedTabs.has(path) && !renderedTabs.has(aliases[path] || path));
  assert.deepEqual([...new Set(missing)], []);
  assert.match(dashboard, /last === "security"\) return "security"/);
  assert.match(dashboard, /AccountSecurity/);
});


test("public and internal preview creation no longer write the removed businesses.admin_notes column", () => {
  const intake = read("server/previewIntakeRoutes.ts");
  const publisher = read("server/publicPreviewPublisherRoutes.ts");
  assert.equal(intake.includes("admin_notes:"), false);
  assert.equal(publisher.includes("admin_notes:"), false);
  assert.match(intake, /admin_business_notes_upsert/);
  assert.match(publisher, /admin_business_notes_upsert/);
});


test("prospect conversion and preview conversion store notes outside businesses.admin_notes", () => {
  const conversion = read("server/prospectConversionRoutes.ts");
  const migration = read("supabase/migrations/20261231000100_preview_conversion_private_business_notes.sql");
  assert.equal(conversion.includes("admin_notes:"), false);
  assert.match(conversion, /admin_business_notes_upsert/);
  assert.match(conversion, /internalNote/);
  assert.ok(migration.includes("INSERT INTO public.businesses ("));
  assert.equal(migration.includes("commercial_term_months, onboarding_steps, admin_notes"), false);
  assert.ok(migration.includes("app_rpc_impl.business_admin_notes"));
  assert.match(migration, /payload->>'internalNote'/);
});
