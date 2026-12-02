import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { z } from "zod";
import { registerAdminLaunchFlagRoutes, registerDeliveryBusinessMetricsRoute } from "../server/adminOperationsRoutes.js";

test("admin operational routes keep their original registration position", () => {
  const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
  const catalogue = api.indexOf("registerAdminCatalogueReadRoutes(");
  const flags = api.indexOf("registerAdminLaunchFlagRoutes(");
  const metrics = api.indexOf("registerDeliveryBusinessMetricsRoute(");
  const reports = api.indexOf("registerMonthlyGrowthReportRoutes(");
  assert.ok(catalogue > 0 && flags > catalogue && metrics > flags && reports > metrics);
});

function routeApp() {
  const routes = new Map<string, { middleware: any[]; handler: any }>();
  return {
    routes,
    get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, { middleware: handlers.slice(0, -1), handler: handlers.at(-1) }); },
    patch(path: string, ...handlers: any[]) { routes.set(`PATCH ${path}`, { middleware: handlers.slice(0, -1), handler: handlers.at(-1) }); },
  } as any;
}

function response() {
  const out: any = { statusCode: 200, body: null };
  out.status = (value: number) => { out.statusCode = value; return out; };
  out.json = (value: any) => { out.body = value; return out; };
  return out;
}

test("launch flag routes remain behind authentication and active super-admin middleware", async () => {
  const app = routeApp();
  const authenticate = () => {};
  const superAdminOnly = () => {};
  let refreshes = 0;
  registerAdminLaunchFlagRoutes(app, {
    authenticate, superAdminOnly, validateBody: (schema, req, res) => { const parsed = schema.safeParse(req.body); if (!parsed.success) res.status(400).json({ error: "invalid" }); return parsed.success ? parsed.data : null; },
    z, supabaseAdmin: { from() { return { upsert: async () => ({ error: null }) }; } },
    refreshLaunchFlags: async () => { refreshes++; return { analytics_v2: false }; },
    normalizeLaunchFlags: (flags) => flags,
    cacheLaunchFlags: () => {},
  });
  for (const key of ["GET /api/admin/launch-flags", "PATCH /api/admin/launch-flags"]) {
    assert.deepEqual(app.routes.get(key)?.middleware, [authenticate, superAdminOnly]);
  }
  const res = response();
  await app.routes.get("GET /api/admin/launch-flags").handler({}, res);
  assert.deepEqual(res.body, { flags: { analytics_v2: false } });
  assert.equal(refreshes, 1);
});

test("launch flag updates preserve omitted values and refresh the in-memory cache only after save", async () => {
  const app = routeApp();
  let saved: any;
  let cached: any;
  const current = { otc_mrc_catalogue: true, internal_ai_content_engine: false, analytics_v2: true,
    customer_ai_controls: false, ai_credit_topups_enabled: false, monthly_reporting_workflow: true };
  registerAdminLaunchFlagRoutes(app, {
    authenticate: () => {}, superAdminOnly: () => {}, validateBody: (schema, req, res) => { const parsed = schema.safeParse(req.body); if (!parsed.success) res.status(400).json({ error: "invalid" }); return parsed.success ? parsed.data : null; },
    z, supabaseAdmin: { from(table: string) { assert.equal(table, "settings"); return { upsert: async (value: any) => { saved = value; return { error: null }; } }; } },
    refreshLaunchFlags: async (force) => { assert.equal(force, true); return current; },
    normalizeLaunchFlags: (flags) => flags,
    cacheLaunchFlags: (flags, loadedAt) => { cached = { flags, loadedAt }; },
  });
  const res = response();
  await app.routes.get("PATCH /api/admin/launch-flags").handler({ body: { analyticsV2: false } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(saved.id, "launch_flags");
  assert.equal(saved.content.analytics_v2, false);
  assert.equal(saved.content.monthly_reporting_workflow, true);
  assert.deepEqual(cached.flags, saved.content);
  assert.equal(typeof cached.loadedAt, "number");
});

test("delivery metrics keeps the super-admin gate and fails closed if either RPC fails", async () => {
  const app = routeApp();
  const authenticate = () => {};
  const superAdminOnly = () => {};
  registerDeliveryBusinessMetricsRoute(app, {
    authenticate, superAdminOnly,
    supabaseAdmin: { rpc: async (name: string) => name === "delivery_business_metrics"
      ? { data: { businesses: 3 }, error: null }
      : { data: null, error: new Error("unavailable") } },
  });
  const route = app.routes.get("GET /api/admin/delivery-business-metrics");
  assert.deepEqual(route.middleware, [authenticate, superAdminOnly]);
  const res = response();
  await route.handler({}, res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: "Delivery metrics unavailable." });
});
