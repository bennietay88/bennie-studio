import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerPublicFunnelCheckoutRoutes } from "../server/publicFunnelCheckoutRoutes.ts";

const FUNNEL_ID = "10000000-0000-4000-8000-000000000001";
const BUSINESS_ID = "50000000-0000-4000-8000-000000000005";

function setup(options: { stripeSession?: any; checkoutAllowed?: boolean } = {}) {
  const routes = new Map<string, any[]>();
  let stripeCalls = 0;
  const app = {
    get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); },
    post(path: string, ...handlers: any[]) { routes.set(`POST ${path}`, handlers); },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { select() { return query; }, eq() { return query; } };
      query.maybeSingle = async () => table === "funnels"
        ? { data: { id: FUNNEL_ID, business_id: BUSINESS_ID, status: "published", template_key: "advanced", slug: "offer" }, error: null }
        : { data: null, error: null };
      return query;
    },
  };
  registerPublicFunnelCheckoutRoutes({
    app: app as any,
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    z,
    UUID_SCHEMA: z.string().uuid(),
    validateBody: (schema: any, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "Invalid body" }); return null; }
      return parsed.data;
    },
    supabaseAdmin,
    getStripe: async () => {
      stripeCalls++;
      if (options.stripeSession) return { checkout: { sessions: { retrieve: async () => options.stripeSession } } };
      throw new Error("Stripe should not be called in this check");
    },
    publicAppUrl: () => "https://app.example.test",
    unifiedFunnelTiersEnabled: options.checkoutAllowed !== undefined,
    funnelMayServe: async () => true,
    getUnifiedFunnelAccess: async () => ({ active: true, limits: { checkout: options.checkoutAllowed ?? true } }),
    getOrCreateFunnelSession: async () => ({ id: "session-1", lead_id: null }),
    safeErrorMessage: () => "Unavailable",
  });
  const invoke = async (method: string, path: string, params: any, body: any = {}) => {
    const handlers = routes.get(`${method} ${path}`)!;
    let status = 200;
    let payload: any;
    const res = { status(code: number) { status = code; return this; }, json(value: any) { payload = value; return this; } };
    await handlers.at(-1)({ params, body }, res);
    return { status, payload };
  };
  return { invoke, routes, stripeCalls: () => stripeCalls };
}

test("public funnel checkout routes register in checkout then status order", () => {
  const { routes } = setup();
  assert.deepEqual([...routes.keys()], [
    "POST /api/public/funnels/:funnelId/checkout",
    "GET /api/public/funnels/:funnelId/checkout-status/:sessionId",
  ]);
});

test("funnel checkout plan entitlement is checked before creating a Stripe session", async () => {
  const context = setup({ checkoutAllowed: false });
  const result = await context.invoke("POST", "/api/public/funnels/:funnelId/checkout", { funnelId: FUNNEL_ID }, {
    sessionKey: "30000000-0000-4000-8000-000000000003",
    stepId: "20000000-0000-4000-8000-000000000002",
    offerId: "40000000-0000-4000-8000-000000000004",
  });
  assert.equal(result.status, 403);
  assert.equal(context.stripeCalls(), 0);
});

test("public checkout status rejects Stripe metadata for another tenant", async () => {
  const context = setup({ stripeSession: {
    metadata: { type: "funnel_sale", funnelId: FUNNEL_ID, businessId: "another-business" },
    payment_status: "paid",
  } });
  const result = await context.invoke("GET", "/api/public/funnels/:funnelId/checkout-status/:sessionId", {
    funnelId: FUNNEL_ID,
    sessionId: "cs_test_12345678",
  });
  assert.equal(result.status, 404);
  assert.equal(context.stripeCalls(), 1);
});

test("public checkout status returns only payment confirmation for a matching Stripe session", async () => {
  const context = setup({ stripeSession: {
    metadata: { type: "funnel_sale", funnelId: FUNNEL_ID, businessId: BUSINESS_ID },
    payment_status: "paid",
  } });
  const result = await context.invoke("GET", "/api/public/funnels/:funnelId/checkout-status/:sessionId", {
    funnelId: FUNNEL_ID,
    sessionId: "cs_test_12345678",
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.payload, { paid: true, status: "paid" });
});
