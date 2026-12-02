import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { claimPendingCustomerBusiness, registerProfileProvisioningRoutes } from "../server/profileProvisioningRoutes.js";

function fixtureApp() {
  const calls: Array<{ path: string; handlers: any[] }> = [];
  return { calls, post(path: string, ...handlers: any[]) { calls.push({ path, handlers }); } } as any;
}

function response() {
  const result: any = { statusCode: 200, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: any) => { result.body = body; return result; };
  return result;
}

test("profile route remains at its authenticated position before business access setup", () => {
  const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
  const auth = api.indexOf("const authenticate = createAuthenticateRequest(supabase)");
  const registration = api.indexOf("registerProfileProvisioningRoutes(app", auth);
  const businessAccess = api.indexOf("const { getProfileForUser", registration);
  assert.ok(auth > 0 && registration > auth && businessAccess > registration);
});

test("signup metadata can select only affiliate or the default customer role", async () => {
  for (const signupKind of ["affiliate", "super_admin"]) {
    let inserted: any;
    const db = {
      from(table: string) {
        if (table === "profiles") return {
          select() { return { eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }; },
          insert(value: any) { inserted = value; return { select: () => ({ single: async () => ({ data: value, error: null }) }) }; },
        };
        if (table === "businesses") {
          const query: any = {};
          for (const method of ["select", "is", "eq", "contains", "order", "limit"]) query[method] = () => query;
          query.maybeSingle = async () => ({ data: null, error: null });
          return query;
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };
    const app = fixtureApp();
    const authenticate = () => {};
    registerProfileProvisioningRoutes(app, { authenticate, supabaseAdmin: db });
    const route = app.calls[0];
    assert.equal(route.path, "/api/auth/ensure-profile");
    assert.equal(route.handlers[0], authenticate);
    const res = response();
    await route.handlers[1]({ user: { id: "user-1", email: " USER@example.com ", user_metadata: { signup_kind: signupKind, role: "super_admin" } } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(inserted.email, "user@example.com");
    assert.equal(inserted.role, signupKind === "affiliate" ? "affiliate" : "business_admin");
  }
});

test("existing privileged profiles are returned unchanged and never claim a customer workspace", async () => {
  const existing = { id: "admin", role: "super_admin", business_id: null };
  const db = { from(table: string) { assert.equal(table, "profiles"); return {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing, error: null }) }) }),
  }; } };
  const app = fixtureApp();
  registerProfileProvisioningRoutes(app, { authenticate: () => {}, supabaseAdmin: db });
  const res = response();
  await app.calls[0].handlers[1]({ user: { id: "admin", email: "admin@example.com", user_metadata: {} } }, res);
  assert.deepEqual(res.body, { profile: existing, created: false });
});

test("pending workspace claim matches normalized email and compare-and-swaps owner and profile scope", async () => {
  const calls: any[] = [];
  const db = { from(table: string) {
    const query: any = { table, filters: [] };
    calls.push(query);
    query.update = (value: any) => { query.updateData = value; return query; };
    for (const method of ["select", "is", "eq", "contains", "order", "limit"]) query[method] = (...args: any[]) => { query.filters.push([method, ...args]); return query; };
    query.maybeSingle = async () => ({ data: { id: "business-1" }, error: null });
    query.single = async () => ({ data: { id: "user-1", business_id: "business-1", role: "business_admin" }, error: null });
    return query;
  } };
  const result = await claimPendingCustomerBusiness(db, "user-1", " CUSTOMER@Example.com ");
  assert.equal(result?.businessId, "business-1");
  assert.deepEqual(calls[0].filters.find(([method]: any[]) => method === "contains"), ["contains", "onboarding_steps", { customerContact: { email: "customer@example.com" } }]);
  assert.ok(calls[0].filters.some(([method, column, value]: any[]) => method === "is" && column === "owner_id" && value === null));
  assert.deepEqual(calls[1].updateData.owner_id, "user-1");
  assert.ok(calls[1].filters.some(([method, column, value]: any[]) => method === "is" && column === "owner_id" && value === null));
  assert.deepEqual(calls[2].updateData, { business_id: "business-1", role: "business_admin", status: "active", onboarding_completed: false });
  assert.ok(calls[2].filters.some(([method, column, value]: any[]) => method === "is" && column === "business_id" && value === null));
});
