import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("customer Growth Home uses the authenticated business dashboard summary API", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  const summary = read("server/dashboardSummaryRoutes.ts");
  assert.match(home, //api/dashboard/summary/${encodeURIComponent(businessId)}/);
  assert.match(home, /Authorization: `Bearer ${session.access_token}`/);
  assert.match(summary, /userProfile.business_id !== businessId/);
  assert.match(summary, /Unauthorized access to business data/);
  assert.match(home, /.eq("business_id", businessId)/);
});

test("Growth Home reports measured results, real tasks and a clear Website Studio path", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  assert.match(home, /label="Enquiries this month"/);
  assert.match(home, /label="Tracked page views"/);
  assert.match(home, /label="Tracked actions"/);
  assert.match(home, /label="Appointments"/);
  assert.match(home, /Saved appointments in your business workspace/);
  assert.doesNotMatch(home, /label="Bookings this month"/);
  assert.match(home, /Measured clicks and conversion actions, not estimated sales/);
  assert.match(home, /What needs your attention/);
  assert.match(home, /customer_approvals/);
  assert.match(home, /monthly_update_requests/);
  assert.match(home, /Open Website Studio/);
  assert.match(home, /Performance insights/);
});

test("legacy customer overview remains accessible as Performance Insights", () => {
  const routes = read("src/components/PrivateDashboardRoutes.tsx");
  const sidebar = read("src/components/Sidebar.tsx");
  assert.match(routes, /profile?.role === "affiliate" ? ([\s\S]*?<AffiliateDashboard \/>[\s\S]*?<CustomerGrowthHome key=/);
  assert.match(routes, /path="insights"[\s\S]*?<DashboardOverview key=/);
  assert.match(sidebar, /to: "\/dashboard", icon: LayoutDashboard, label: "Growth Home"/);
  assert.match(sidebar, /label: "Website Studio"/);
  assert.match(sidebar, /to: "\/dashboard\/insights", icon: BarChart3, label: "Performance Insights"/);
});

test("nearest upcoming appointments are shown before later bookings", () => {
  const home = read("src/components/CustomerGrowthHome.tsx");
  assert.match(home, /.sort((a, b) => `${a.date} ${a.time || ""}`.localeCompare/);
});

test("Website Studio presents state-aware next steps and gates direct editing by feature access", () => {
  const page = read("src/components/MyWebsitePage.tsx");
  assert.match(page, /<h1 className="text-3xl font-black text-slate-950">Website Studio<\/h1>/);
  assert.match(page, /const nextStepTitle/);
  assert.match(page, /const nextStepDescription/);
  assert.match(page, /noWebsite \? "/dashboard/onboarding"/);
  assert.match(page, /needsApproval \? "/dashboard/approvals"/);
  assert.match(page, /isLive \? "/dashboard/update-requests"/);
  assert.match(page, /isFeatureEnabled\("ai_synthesis"\) && isFeatureVisible\("ai_synthesis"\)/);
  assert.match(page, /canEditWebsite && <Link to="/dashboard/website"/);
});
