import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getPublicSiteConfig } from "../src/lib/publicSiteConfigCache.ts";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("marketing pages do not eagerly preload the full Recharts vendor", () => {
  const vite = source("vite.config.ts");
  assert.doesNotMatch(vite, /"vendor-charts"\s*:\s*\["recharts"\]/);
  assert.match(source("src/App.tsx"), /lazy\(\(\) => import/);
});

test("public application defers the Supabase SDK until an authenticated feature needs it", () => {
  const auth = source("src/contexts/AuthContext.tsx");
  const vite = source("vite.config.ts");
  assert.match(auth, /import\("\.\.\/lib\/supabase"\)/);
  assert.doesNotMatch(auth, /import\s+\{[^}]*\bsupabase\b[^}]*\}\s+from\s+["']\.\.\/lib\/supabase["']/);
  const traffic = source("src/hooks/useTrafficTracker.ts");
  assert.match(traffic, /import\(["']@\/src\/lib\/supabase["']\)/);
  assert.doesNotMatch(traffic, /import\s+\{[^}]*\bsupabase\b[^}]*\}\s+from/);
  assert.match(vite, /"vendor-supabase"\s*:\s*\["@supabase\/supabase-js"\]/);
});

test("global animation controller mounts once, not once per root and router", () => {
  assert.doesNotMatch(source("src/main.tsx"), /<AgencyMotionDirector\s*\/>/);
  assert.equal((source("src/App.tsx").match(/<AgencyMotionDirector\s*\/>/g) || []).length, 1);
});

test("public CSS is loaded by public chrome rather than the universal App bundle", () => {
  assert.doesNotMatch(source("src/App.tsx"), /import ["']\.\/styles\/publicBrand\.css/);
  assert.match(source("src/components/PublicSiteChrome.tsx"), /import ["']\.\.\/styles\/publicBrand\.css/);
});

test("public site configuration uses a shared in-flight request and TTL cache", async () => {
  const previous = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = (async (_url: string | URL | Request, _init?: RequestInit) => {
      calls++;
      return { ok: true, json: async () => ({ platform: { salesPageTitle: "Verified" } }) } as Response;
    }) as typeof fetch;
    const [one, two] = await Promise.all([getPublicSiteConfig(), getPublicSiteConfig()]);
    const three = await getPublicSiteConfig();
    assert.equal(calls, 1);
    assert.equal(one?.platform?.salesPageTitle, "Verified");
    assert.equal(two, one);
    assert.equal(three, one);
  } finally {
    globalThis.fetch = previous;
  }
});

test("heavy outreach history is projected before reporting, not sent as full rows", () => {
  const routes = source("server/outreachCompletionRoutes.ts");
  assert.match(routes, /getAll\(db,"sales_messages","id,prospect_id,/);
  // Task-reconciliation still reads complete records; the reporting path uses field projections.
  assert.match(routes, /reportsInFlight\.set\(key,pending\)/);
  assert.match(routes, /expiresAt:Date\.now\(\)\+15_000/);
});

test("both health endpoint aliases use the same dependency-checking handler", () => {
  assert.match(source("api/index.ts"), /app\.get\(\["\/api\/health-check", "\/api\/health"\]/);
});

test("self-contained admin workspaces do not wait for legacy platform data", () => {
  const admin = source("src/components/SuperAdminDashboard.tsx");
  const gate = admin.match(/const needsLegacyData = \[([^\]]+)\]\.includes\(activeTab\)/)?.[1];
  assert.ok(gate);
  for (const tab of ["overview", "revenue_command", "finance", "sales_home", "prospect_explorer", "support", "projects"]) assert.ok(!gate.includes('"' + tab + '"'), tab + " must load independently");
  for (const tab of ["businesses", "users", "settings", "growth_os_config", "ecosystem_architect"]) assert.ok(gate.includes('"' + tab + '"'));
  assert.match(admin, /if \(!needsLegacyData \|\| !canAccessActiveTab \|\| !legacyDataKey/);
  assert.match(admin, /if \(!active\) return;\s*const readSettled/);
});

test("customer dashboard overlaps independent reads and keeps one scoped realtime channel", () => {
  const dashboard = source("src/components/DashboardOverview.tsx");
  assert.match(dashboard, /const \[response, services\] = await Promise\.all\(\[summaryRequest, serviceRequest\]\)/);
  assert.ok(dashboard.indexOf("if (!response.ok)", dashboard.indexOf("const summaryRequest")) < dashboard.indexOf("setStats(data.stats)"));
  assert.match(dashboard, /\["leads", "websites", "appointments", "tracking_events", "managed_growth_actions"\]/);
  assert.match(dashboard, /filter: `business_id=eq\.\$\{businessId\}`/);
  assert.match(dashboard, /removeChannel\(dashboardChannel\)/);
});

test("public pricing overlaps independent checks but remains uncached and fails closed", () => {
  const pricing = source("server/publicCommercialRoutes.ts");
  assert.match(pricing, /Promise\.allSettled\(\[waiverRequest, catalogueRequest\]\)/);
  assert.match(pricing, /waiver\.status === "rejected".*503/);
  assert.match(pricing, /catalogue\.status === "rejected" \|\| catalogue\.value\.error.*503/);
  assert.match(pricing, /res\.setHeader\("Cache-Control", "no-store"\)/);
});

test("homepage downloads unvisited marketing routes only on navigation intent", () => {
  const app = source("src/App.tsx");
  const prefetch = app.slice(app.indexOf("function PublicNavigationPrefetch"), app.indexOf("function PublicNavigationPrefetch") + 2600);
  assert.doesNotMatch(prefetch, /idleTimer|1800/);
  assert.match(prefetch, /document\.addEventListener\("pointerover",prepare\)/);
  assert.match(prefetch, /document\.addEventListener\("focusin",prepare\)/);
  assert.match(prefetch, /document\.addEventListener\("touchstart",prepare/);
});
test("customer first-view shell uses CSS instead of a heavyweight animation runtime", () => {
  for (const name of ["DashboardLayout", "Sidebar", "NotificationCenter", "DashboardOverview", "FeatureTour"]) {
    const component = source("src/components/" + name + ".tsx");
    assert.doesNotMatch(component, /from "motion\/react"|<motion\.|<AnimatePresence/);
  }
  assert.match(source("src/styles/workspaceUi.css"), /prefers-reduced-motion: no-preference/);
  assert.match(source("src/components/DashboardLayout.tsx"), /bt-workspace-enter/);
});

test("sidebar disclosure panels retain unique accessible IDs without animation dependencies", () => {
  const sidebar = source("src/components/Sidebar.tsx");
  assert.match(sidebar, /const navigationId=React\.useId\(\)/);
  assert.match(sidebar, /const id=navigationId\+"-section-"\+index/);
  assert.match(sidebar, /aria-controls=\{id\}/);
  assert.match(sidebar, /<div id=\{id\} hidden=\{!expanded\}/);
  assert.doesNotMatch(sidebar, /\blayoutId\b/);
});
