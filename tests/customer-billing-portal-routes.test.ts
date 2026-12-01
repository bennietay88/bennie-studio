import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerCustomerBillingPortalRoutes } from "../server/customerBillingPortalRoutes.js";
import { readFileSync } from "node:fs";

const api = readFileSync("api/index.ts", "utf8");
const billingUi = readFileSync("src/components/Billing.tsx", "utf8");
const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";

function setup(options: { accessError?: string; stripeCustomerId?: string | null } = {}) {
  const routes = new Map<string, any[]>();
  const queries: any[] = [];
  const portalCalls: any[] = [];
  const app = { post(path: string, ...handlers: any[]) { routes.set(`POST ${path}`, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [] };
      queries.push(query);
      query.select = (columns: string) => { query.columns = columns; return query; };
      query.eq = (field: string, value: unknown) => { query.filters.push([field, value]); return query; };
      query.maybeSingle = async () => ({ data: options.stripeCustomerId
        ? { id: BUSINESS_ID, stripe_customer_id: options.stripeCustomerId }
        : null, error: null });
      return query;
    },
  };
  registerCustomerBillingPortalRoutes({
    app: app as any,
    authenticate: "authenticated",
    rateLimit: () => "rate-limited" as any,
    getClientIp: () => "127.0.0.1",
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    uuidSchema: z.string().uuid(),
    assertBusinessAdminAccess: async (_userId: string, _businessId: string) => {
      if (options.accessError) throw new Error(options.accessError);
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    supabaseAdmin,
    getStripe: async () => ({ billingPortal: { sessions: { create: async (params: any) => {
      portalCalls.push(params);
      return { url: "https://billing.stripe.test/session" };
    } } } }),
    publicAppUrl: () => "https://studio.example.test",
    safeErrorMessage: () => "Billing portal unavailable",
  });
  return { routes, queries, portalCalls };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

test("billing portal route is registered and the client sends only its business ID", () => {
  assert.match(api, /registerCustomerBillingPortalRoutes\(/);
  assert.match(api, /customerBillingPortalRoutes\.js/);
  assert.match(billingUi, /businessId: business\.id/);
  assert.doesNotMatch(billingUi, /customerId: business\.stripeCustomerId/);
});

test("billing portal denies inactive or unauthorized customers before tenant reads", async () => {
  const state = setup({ accessError: "ACCOUNT_DISABLED", stripeCustomerId: "cus_private" });
  const handlers = state.routes.get("POST /api/create-portal-session")!;
  assert.equal(handlers[0], "authenticated");
  assert.equal(handlers[1], "rate-limited");
  const { out, res } = response();
  await handlers.at(-1)({ user: { id: "user-1" }, body: { businessId: BUSINESS_ID } }, res);
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.queries, []);
  assert.deepEqual(state.portalCalls, []);
});

test("billing portal resolves the Stripe customer ID from the authorized business", async () => {
  const state = setup({ stripeCustomerId: "cus_server_owned" });
  const { out, res } = response();
  await state.routes.get("POST /api/create-portal-session")!.at(-1)({
    user: { id: "user-1" },
    body: { businessId: BUSINESS_ID },
  }, res);
  assert.equal(out.statusCode, 200);
  assert.equal(out.body.url, "https://billing.stripe.test/session");
  assert.deepEqual(state.queries[0].filters, [["id", BUSINESS_ID]]);
  assert.equal(state.queries[0].columns, "id,stripe_customer_id");
  assert.equal(state.portalCalls[0].customer, "cus_server_owned");
  assert.equal(state.portalCalls[0].flow_data.type, "payment_method_update");
});
