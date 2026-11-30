import assert from "node:assert/strict";
import test from "node:test";
import { registerSimpleFunnelAddonRoutes } from "../server/simpleFunnelAddon.js";
import { registerUnifiedFunnelTierRoutes } from "../server/unifiedFunnelTiers.js";

function fixture(register: (app: any, db: any) => void) {
  const routes: Array<{ path: string; handlers: any[] }> = [];
  const app: any = {};
  for (const method of ["get", "post", "put", "patch", "delete"]) {
    app[method] = (path: string, ...handlers: any[]) => routes.push({ path, handlers });
  }
  const tables: string[] = [];
  const db: any = {
    from(table: string) {
      tables.push(table);
      const query: any = {
        select() { return query; },
        eq() { return query; },
        maybeSingle: async () => ({ data: { id: "user-1", role: "business_admin", business_id: "business-1", status: "pending" }, error: null }),
      };
      return query;
    },
  };
  register(app, db);
  return { routes, tables };
}

async function invokeMiddleware(route: { handlers: any[] }) {
  const response: { status?: number } = {};
  const res = { status(code: number) { response.status = code; return this; }, json() { return this; } };
  let nextCalls = 0;
  await route.handlers[1]({ user: { id: "user-1" } }, res, () => { nextCalls++; });
  return { response, nextCalls };
}

test("pending business profiles cannot access Simple Funnel customer data", async () => {
  const state = fixture((app, db) => registerSimpleFunnelAddonRoutes({
    app, db, authenticate: () => undefined, superAdminOnly: () => undefined,
    assertBusinessAdminAccess: async () => { throw new Error("unexpected tenant access"); },
    getStripe: async () => { throw new Error("unexpected Stripe access"); },
    publicAppUrl: () => "https://example.test", rateLimit: () => () => undefined,
  }));
  const route = state.routes.find((entry) => entry.path === "/api/customer/simple-funnel-addon");
  assert.ok(route);
  const { response, nextCalls } = await invokeMiddleware(route);
  assert.equal(response.status, 403);
  assert.equal(nextCalls, 0);
  assert.deepEqual(state.tables, ["profiles"]);
});

test("pending business profiles cannot access unified funnel entitlement data", async () => {
  const state = fixture((app, db) => registerUnifiedFunnelTierRoutes({
    app, db, authenticate: () => undefined, superAdminOnly: () => undefined,
    getStripe: async () => { throw new Error("unexpected Stripe access"); },
    publicAppUrl: () => "https://example.test", rateLimit: () => () => undefined,
  }));
  const route = state.routes.find((entry) => entry.path === "/api/customer/funnel-tier");
  assert.ok(route);
  const { response, nextCalls } = await invokeMiddleware(route);
  assert.equal(response.status, 403);
  assert.equal(nextCalls, 0);
  assert.deepEqual(state.tables, ["profiles"]);
});
