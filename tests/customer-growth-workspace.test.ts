import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("Growth Home uses the authenticated business summary and shows only measured outcomes", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  const summary = read("server/dashboardSummaryRoutes.ts");
  assert.ok(home.includes("/api/dashboard/summary/"));
  assert.ok(home.includes("encodeURIComponent(businessId)"));
  assert.ok(home.includes("Authorization:"));
  assert.ok(home.includes('label="Enquiries this month"'));
  assert.ok(home.includes('label="Tracked page views"'));
  assert.ok(home.includes('label="Recorded conversion actions"'));
  assert.ok(home.includes("Saved appointments in your business workspace"));
  assert.ok(home.includes("not estimated sales"));
  assert.ok(summary.includes("userProfile.business_id !== businessId"));
  assert.ok(summary.includes("Unauthorized access to business data"));
});

test("Growth Home scopes supplementary reads to the current business and handles partial failures", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  for (const table of ["websites", "customer_approvals", "monthly_update_requests"]) {
    assert.ok(home.includes(`.from("${table}")`), `missing ${table} read`);
  }
  assert.ok(home.includes('.eq("business_id", businessId)'));
  assert.ok(home.includes("websiteLoadFailed"));
  assert.ok(home.includes("could not be loaded"));
});

test("Growth Home replaces the customer landing page while preserving the legacy insights route and affiliate dashboard", () => {
  const routes = read("src/components/PrivateDashboardRoutes.tsx");
  const sidebar = read("src/components/Sidebar.tsx");
  assert.ok(routes.includes('const CustomerGrowthHome = lazy(() => import("./CustomerGrowthHome"))'));
  assert.ok(routes.includes('profile?.role === "affiliate" ? ('));
  assert.ok(routes.includes("<AffiliateDashboard />"));
  assert.ok(routes.includes("<CustomerGrowthHome key="));
  assert.ok(routes.includes('path="insights"'));
  assert.ok(routes.includes("<DashboardOverview key="));
  assert.ok(sidebar.includes('label: "Growth Home"'));
  assert.ok(sidebar.includes('label: "Website Studio"'));
  assert.ok(sidebar.includes('"Website Studio": true'));
  assert.ok(sidebar.includes('label: "Performance Insights"'));
});

test("Website Studio presents safe state-aware actions, filters unrun health checks and gates direct editing", () => {
  const page = read("src/components/MyWebsitePage.tsx");
  assert.ok(page.includes("const nextStepTitle ="));
  assert.ok(page.includes('websiteLoadFailed ? "/dashboard/support"'));
  assert.ok(page.includes('canManageOnboarding ? "/dashboard/onboarding" : "/dashboard/support"'));
  assert.ok(page.includes('isLive ? "/dashboard/update-requests"'));
  assert.ok(page.includes("pending: !liveHealthChecked"));
  assert.ok(page.includes("setLiveHealthChecked(true)"));
  assert.ok(page.includes('liveHealthChecked ? "Live check did not return a result" : "Live check pending"'));
  assert.ok(page.includes("checkedHealthCount"));
  assert.ok(page.includes("checkedHealthCount > 0 && healthyCount === checkedHealthCount"));
  assert.ok(page.includes('isFeatureEnabled("ai_synthesis") && isFeatureVisible("ai_synthesis")'));
  assert.ok(page.includes('{canEditWebsite && <Link to="/dashboard/website"'));
});

test("customer persona navigation labels match Growth Home and Website Studio", () => {
  const persona = read("e2e/persona-access.spec.ts");
  assert.ok(persona.includes('name:"Pin Growth Home"'));
  assert.ok(persona.includes('name:"Pin Website Studio"'));
  assert.ok(persona.includes('name:"Website Studio",exact:true'));
  assert.ok(persona.includes('name:"Overview",exact:true'));
});
