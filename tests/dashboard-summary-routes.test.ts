import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { registerDashboardSummaryRoutes } from "../server/dashboardSummaryRoutes.js";

const ownBusiness = "10000000-0000-4000-8000-000000000001";
const otherBusiness = "20000000-0000-4000-8000-000000000002";
const userId = "30000000-0000-4000-8000-000000000003";

function captureDashboardHandler(profile: { business_id: string | null; role: string }, failTable?: string) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const queries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];
  const analyticsSummary = {
    dailyViews: { [new Date().toISOString().slice(0, 10)]: 12 },
    dailyLeads: { [new Date().toISOString().slice(0, 10)]: 3 },
    eventCounts: { whatsapp_click: 4, call_click: 2, lead_form_submit: 3 },
    monthlyPageViews: 345,
    topEnquiryPage: "/contact",
    opportunityPage: { page_path: "/services", count: 27 },
  };
  const supabaseAdmin = {
    rpc(name: string, args: Record<string, unknown>) {
      queries.push({ table: "rpc:" + name, filters: [["args", args]] });
      return Promise.resolve({ data: analyticsSummary, error: null });
    },
    from(table: string) {
      const query = { table, filters: [] as Array<[string, unknown]> };
      queries.push(query);
      const builder: any = {
        select: () => builder,
        eq: (column: string, value: unknown) => { query.filters.push([column, value]); return builder; },
        gte: () => builder,
        order: () => builder,
        limit: () => builder,
        maybeSingle: async () => ({ data: table === "businesses" ? { id: ownBusiness, name: "Studio" } : null, error: null }),
        single: async () => ({ data: { status: "active", ...profile }, error: null }),
        then: (resolve: (value: any) => unknown, reject: (error: unknown) => unknown) =>
          Promise.resolve({ count: failTable === table ? null : 0, data: [], error: failTable === table ? {message:"Database unavailable"} : null }).then(resolve, reject),
      };
      return builder;
    },
  };
  const app = {
    get(path: string, _auth: unknown, routeHandler: typeof handler) {
      assert.equal(path, "/api/dashboard/summary/:businessId");
      handler = routeHandler;
    },
  };
  registerDashboardSummaryRoutes({ app, authenticate: () => undefined, supabaseAdmin, safeErrorMessage: () => "Request failed" });
  assert.ok(handler);
  return { handler: handler!, queries, analyticsSummary };
}

async function request(handler: (req: any, res: any) => Promise<any>, businessId: string) {
  const response: { statusCode: number; body?: any } = { statusCode: 200 };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
  };
  await handler({ params: { businessId }, user: { id: userId } }, res);
  return response;
}

test("dashboard summary rejects cross-tenant business IDs before tenant reads", async () => {
  const { handler, queries } = captureDashboardHandler({ business_id: ownBusiness, role: "business_admin" });
  const response = await request(handler, otherBusiness);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(queries.map(({ table }) => table), ["profiles"]);
});

test("dashboard summary scopes every customer data query to the authorized business", async () => {
  const { handler, queries, analyticsSummary } = captureDashboardHandler({ business_id: ownBusiness, role: "business_admin" });
  const response = await request(handler, ownBusiness);
  assert.equal(response.statusCode, 200);
  assert.ok(response.body?.analytics);
  assert.equal(response.body.conversionInsights.pageViews, analyticsSummary.monthlyPageViews);
  assert.equal(response.body.conversionInsights.topEnquiryPage, analyticsSummary.topEnquiryPage);
  assert.match(response.body.conversionInsights.opportunity, /27 measured views/);
  assert.equal(response.body.analytics.at(-1).visits, 12);
  assert.equal(response.body.analytics.at(-1).leads, 3);
  const tenantTables = new Set(["leads", "websites", "appointments", "api_keys", "businesses", "page_views", "tracking_events"]);
  for (const query of queries.filter(({ table }) => tenantTables.has(table))) {
    const businessFilter = query.filters.find(([column]) => column === "business_id" || column === "id");
    assert.deepEqual(businessFilter, [query.table === "businesses" ? "id" : "business_id", ownBusiness], `${query.table} query must stay in tenant scope`);
  }
  const analyticsQuery = queries.find(({ table }) => table === "rpc:get_dashboard_analytics_summary");
  const analyticsArgs = analyticsQuery?.filters[0]?.[1] as Record<string, unknown> | undefined;
  assert.equal(analyticsArgs?.p_business_id, ownBusiness);
  assert.equal(queries.some(({ table }) => table === "ai_credit_balances"), false);
});

test("dashboard summary route is wired into the API entrypoint", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerDashboardSummaryRoutes\(\{ app, authenticate, supabaseAdmin, safeErrorMessage \}\)/);
});

test("dashboard analytics aggregation stays service-only and bounds raw row transfer", () => {
  const migration = readFileSync("supabase/migrations/20261129122500_dashboard_analytics_summary.sql", "utf8");
  assert.match(migration, /security invoker/);
  assert.match(migration, /set search_path = pg_catalog, public/);
  assert.ok(migration.includes("grouping sets ((day_date, is_recent), (page_path), ())"));
  assert.ok(migration.includes("grouping sets ((event_type), (source_page, event_type))"));
  assert.ok(migration.includes(`nullif(source_page, '')`));
  assert.ok(migration.includes("revoke all on function public.get_dashboard_analytics_summary") && migration.includes("from public, anon, authenticated"));
  assert.ok(migration.includes("grant execute on function public.get_dashboard_analytics_summary") && migration.includes("to service_role"));
  const source = readFileSync("server/dashboardSummaryRoutes.ts", "utf8");
  assert.ok(source.includes('rpc("get_dashboard_analytics_summary"'));
  assert.ok(!source.includes('from("page_views")') && !source.includes('from("tracking_events")'));
  assert.ok(source.includes('.select("id,name,email,phone,message,status,created_at")'));
  assert.ok(source.includes('.select("id,customer_name,service,date,time,status,created_at")'));
  assert.ok(!source.includes('from("ai_credit_balances")'));
});


test("dashboard summary fails closed when a data source fails instead of reporting zero", async () => {
  const { handler } = captureDashboardHandler({ business_id: ownBusiness, role: "business_admin" }, "leads");
  const response = await request(handler, ownBusiness);
  assert.equal(response.statusCode, 503);
  assert.equal(response.body.stats, undefined);
});
test("dashboard summary rejects non-customer roles with attached business IDs", async () => {
  const { handler, queries } = captureDashboardHandler({ business_id: ownBusiness, role: "affiliate" });
  const response = await request(handler, ownBusiness);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(queries.map(q=>q.table), ["profiles"]);
});
test("tracked interactions are not counted as actual enquiries", async () => {
  const { handler } = captureDashboardHandler({ business_id: ownBusiness, role: "client" });
  const response = await request(handler, ownBusiness);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.conversionInsights.totalEnquiries, 0);
  assert.equal(response.body.conversionInsights.totalActions, 9);
});
