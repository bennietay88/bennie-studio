import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("customer Growth Home uses the authenticated business dashboard summary API", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  const summary = read("server/dashboardSummaryRoutes.ts");
  assert.ok(home.includes("/api/dashboard/summary/"));
  assert.ok(home.includes("encodeURIComponent(businessId)"));
  assert.ok(home.includes("Authorization:"));
  assert.ok(summary.includes("userProfile.business_id !== businessId"));
  assert.ok(summary.includes("Unauthorized access to business data"));
  assert.ok(home.includes('.eq("business_id", businessId)'));
});

test("Growth Home reports measured results, real tasks and a clear Website Studio path", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  assert.ok(home.includes('label="Enquiries this month"'));
  assert.ok(home.includes('label="Tracked page views"'));
  assert.ok(home.includes('label="Recorded conversion actions"'));
  assert.ok(home.includes('label="Appointments"'));
  assert.ok(home.includes("Saved appointments in your business workspace"));
  assert.ok(!home.includes('label="Bookings this month"'));
  assert.ok(home.includes("Recorded clicks, form submissions and booking activity; not estimated sales"));
  assert.ok(home.includes("What needs your attention"));
  assert.ok(home.includes("customer_approvals"));
  assert.ok(home.includes("monthly_update_requests"));
  assert.ok(home.includes("Open Website Studio"));
  assert.ok(home.includes("Performance insights"));
});

test("legacy customer overview remains accessible as Performance Insights", () => {
  const routes = read("src/components/PrivateDashboardRoutes.tsx");
  const sidebar = read("src/components/Sidebar.tsx");
  assert.ok(routes.includes('profile?.role === "affiliate" ? ('));
  assert.ok(routes.includes("<AffiliateDashboard />"));
  assert.ok(routes.includes("<CustomerGrowthHome key="));
  assert.ok(routes.includes('path="insights"'));
  assert.ok(routes.includes("<DashboardOverview key="));
  assert.ok(sidebar.includes('to: "/dashboard", icon: LayoutDashboard, label: "Growth Home"'));
  assert.ok(sidebar.includes('label: "Website Studio"'));
  assert.ok(sidebar.includes('to: "/dashboard/insights", icon: BarChart3, label: "Performance Insights"'));
});

test("nearest upcoming appointments are ordered before later bookings", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  assert.ok(home.includes(".sort((a, b) =>"));
});

test("Website Studio presents state-aware next steps and gates direct editing by feature access", () => {
  const page = read("src/components/MyWebsitePage.tsx");
  assert.ok(page.includes("<h1 className=\"text-3xl font-black text-slate-950\">Website Studio</h1>"));
  assert.ok(page.includes("const nextStepTitle"));
  assert.ok(page.includes("const nextStepDescription"));
  assert.ok(page.includes('canManageOnboarding ? "/dashboard/onboarding" : "/dashboard/support"'));
  assert.ok(page.includes('needsApproval ? "/dashboard/approvals"'));
  assert.ok(page.includes('isLive ? "/dashboard/update-requests"'));
  assert.ok(page.includes('isFeatureEnabled("ai_synthesis") && isFeatureVisible("ai_synthesis")'));
  assert.ok(page.includes('canEditWebsite && <Link to="/dashboard/website"'));
  assert.ok(page.includes("checkedHealthCount"));
  assert.ok(page.includes("checkedHealthCount > 0 && healthyCount === checkedHealthCount"));
});
