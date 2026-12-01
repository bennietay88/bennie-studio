import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerAppointmentRoutes } from "../server/customerAppointmentRoutes.js";
import { formatLocalDateKey } from "../src/lib/dateOnly.js";

const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";
const WEBSITE_ID = "20000000-0000-4000-8000-000000000002";

function setup(options: { siteStatus?: string; accessError?: string; businessEligible?: boolean } = {}) {
  const routes = new Map<string, any[]>();
  const queries: any[] = [];
  const rateLimits: any[] = [];
  const app = {
    post(path: string, ...handlers: any[]) { routes.set(`POST ${path}`, handlers); },
    patch(path: string, ...handlers: any[]) { routes.set(`PATCH ${path}`, handlers); },
    delete(path: string, ...handlers: any[]) { routes.set(`DELETE ${path}`, handlers); },
  };
  const supabaseAdmin = { from(table: string) {
    const query: any = { table, filters: [], insertions: [], updates: [], deletions: 0 };
    queries.push(query);
    query.select = (_columns?: string) => query;
    query.eq = (field: string, value: unknown) => { query.filters.push([field, value]); return query; };
    query.maybeSingle = async () => table === "websites"
      ? { data: options.siteStatus ? { id: WEBSITE_ID, business_id: BUSINESS_ID, status: options.siteStatus, is_internal_pilot: false } : null, error: null }
      : table === "businesses"
        ? { data: options.businessEligible === false
          ? { id: BUSINESS_ID, status: "active", subscription_status: "trialing", trial_ends_at: "2020-01-01T00:00:00.000Z" }
          : { id: BUSINESS_ID, status: "active", subscription_status: "active" }, error: null }
        : { data: query.updates.length || query.deletions ? { id: "appointment-1", status: "confirmed" } : null, error: null };
    query.insert = (record: any) => { query.insertions.push(record); return query; };
    query.update = (record: any) => { query.updates.push(record); return query; };
    query.delete = () => { query.deletions += 1; return query; };
    query.single = async () => ({ data: { id: "appointment-1" }, error: null });
    return query;
  } };
  registerCustomerAppointmentRoutes({
    app,
    authenticate: "authenticated",
    rateLimit: (options: any) => { rateLimits.push(options); return "rate-limited"; },
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    z,
    UUID_SCHEMA: z.string().uuid(),
    TEXT_SCHEMA: z.string().trim().min(1).max(500),
    EMAIL_SCHEMA: z.string().email(),
    supabaseAdmin,
    assertBusinessRoleAccess: async (userId: string, businessId: string, policy: any) => {
      assert.equal(userId, "user-1");
      assert.equal(businessId, BUSINESS_ID);
      assert.deepEqual(policy, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      if (options.accessError) throw new Error(options.accessError);
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
  });
  return { routes, queries, rateLimits };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

const publicBody = {
  businessId: BUSINESS_ID,
  websiteId: WEBSITE_ID,
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  service: "Consultation",
  date: "2026-12-01",
  time: "10:30",
};
const customerBody = {
  businessId: BUSINESS_ID,
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  service: "Consultation",
  date: "2026-12-01",
  time: "10:30",
};

test("customer appointment inserts require authentication and tenant role access", async () => {
  const state = setup();
  const handlers = state.routes.get("POST /api/business/appointments")!;
  assert.equal(handlers[0], "authenticated");
  const { out, res } = response();
  await handlers.at(-1)({ user: { id: "user-1" }, body: customerBody }, res);
  const inserted = state.queries.find((query) => query.table === "appointments")?.insertions[0];
  assert.equal(out.statusCode, 201);
  assert.equal(inserted.business_id, BUSINESS_ID);
  assert.equal(inserted.customer_name, "Ada Lovelace");
  assert.equal(inserted.status, "pending");
  assert.equal(inserted.website_id, undefined);
});

test("customer appointment inserts deny cross-tenant requests before database writes", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("POST /api/business/appointments")!.at(-1)({ user: { id: "user-1" }, body: customerBody }, res);
  assert.equal(out.statusCode, 403);
  assert.equal(state.queries.some((query) => query.table === "appointments"), false);
});

test("public appointment booking requires a published, subscription-eligible customer site", async () => {
  const draft = setup({ siteStatus: "draft" });
  const denied = response();
  await draft.routes.get("POST /api/public/appointments")!.at(-1)({ body: publicBody }, denied.res);
  assert.equal(denied.out.statusCode, 404);
  assert.equal(draft.queries.some((query) => query.table === "appointments"), false);

  const expired = setup({ siteStatus: "published", businessEligible: false });
  const expiredResponse = response();
  await expired.routes.get("POST /api/public/appointments")!.at(-1)({ body: publicBody }, expiredResponse.res);
  assert.equal(expiredResponse.out.statusCode, 404);
  assert.equal(expired.queries.some((query) => query.table === "appointments"), false);

  const published = setup({ siteStatus: "published" });
  const accepted = response();
  await published.routes.get("POST /api/public/appointments")!.at(-1)({ body: publicBody }, accepted.res);
  const inserted = published.queries.find((query) => query.table === "appointments")?.insertions[0];
  assert.equal(accepted.out.statusCode, 201);
  assert.equal(inserted.business_id, BUSINESS_ID);
  assert.equal(inserted.website_id, WEBSITE_ID);
  assert.equal(published.rateLimits.find((item) => item.keyPrefix === "public-appointment-create").max, 8);
});

test("browser appointment mutations use server routes and the migration removes direct insertion", () => {
  const api = readFileSync("api/index.ts", "utf8");
  const publicRenderer = readFileSync("src/components/WebsiteRenderer.tsx", "utf8");
  const interactionRoutes = readFileSync("server/publicLeadInteractionRoutes.ts", "utf8");
  const customerUi = readFileSync("src/components/Appointments.tsx", "utf8");
  const migration = readFileSync("supabase/migrations/20261129140401_server_owned_appointment_inserts.sql", "utf8");
  assert.match(api, /registerCustomerAppointmentRoutes\(\{/);
  assert.match(publicRenderer, /fetch\("\/api\/public\/appointments"/);
  assert.match(customerUi, /fetch\("\/api\/business\/appointments"/);
  assert.match(customerUi, /method: "PATCH"/);
  assert.match(customerUi, /method: "DELETE"/);
  assert.match(publicRenderer, /appointment_request_submitted/);
  assert.match(publicRenderer, /saved as a pending/);
  assert.match(publicRenderer, /has not confirmed the\s+appointment yet/);
  assert.match(interactionRoutes, /"appointment_request_submitted"/);
  assert.doesNotMatch(publicRenderer, /Your strategic session has been reserved/);
  assert.doesNotMatch(publicRenderer, /Delivered to your inbox/);
  assert.match(publicRenderer, /Preferred times/);
  assert.match(publicRenderer, /not live availability/);
  assert.doesNotMatch(publicRenderer, /from\("appointments"\)\.insert/);
  assert.doesNotMatch(customerUi, /from\("appointments"\)\.(?:insert|update|delete)\(/);
  assert.match(migration, /revoke insert, truncate, references, trigger on table public\.appointments from anon, authenticated/i);
  assert.match(migration, /drop policy if exists "Public can insert appointments"/i);
});

test("staff appointment updates and deletes authorize the tenant before scoped writes", async () => {
  for (const method of ["PATCH", "DELETE"]) {
    const state = setup();
    const route = state.routes.get(`${method} /api/business/appointments/:appointmentId`)!;
    assert.equal(route[0], "authenticated");
    const { out, res } = response();
    await route.at(-1)({
      user: { id: "user-1" },
      params: { appointmentId: "30000000-0000-4000-8000-000000000003" },
      body: method === "PATCH" ? { businessId: BUSINESS_ID, status: "confirmed" } : { businessId: BUSINESS_ID },
    }, res);
    const write = state.queries.find((query) => query.table === "appointments" && (query.updates.length || query.deletions));
    assert.equal(out.statusCode, 200);
    assert.deepEqual(write?.filters, [["id", "30000000-0000-4000-8000-000000000003"], ["business_id", BUSINESS_ID]]);
    assert.deepEqual(state.rateLimits.find((item) => item.keyPrefix === `customer-appointment-${method === "PATCH" ? "update" : "delete"}`).max, method === "PATCH" ? 60 : 30);
  }
});

test("staff appointment updates and deletes deny cross-tenant requests before writes", async () => {
  for (const method of ["PATCH", "DELETE"]) {
    const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
    const { out, res } = response();
    await state.routes.get(`${method} /api/business/appointments/:appointmentId`)!.at(-1)({
      user: { id: "user-1" },
      params: { appointmentId: "30000000-0000-4000-8000-000000000003" },
      body: method === "PATCH" ? { businessId: BUSINESS_ID, status: "cancelled" } : { businessId: BUSINESS_ID },
    }, res);
    assert.equal(out.statusCode, 403);
    assert.equal(state.queries.some((query) => query.table === "appointments"), false);
  }
});

test("website bookings serialize the selected local calendar day without a UTC date shift", () => {
  const selectedDay = new Date(2026, 11, 1, 0, 30);
  assert.equal(formatLocalDateKey(selectedDay), "2026-12-01");
});
