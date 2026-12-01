import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerCheckoutStatusRoutes } from "../server/customerCheckoutStatusRoutes.js";

const api = readFileSync("api/index.ts", "utf8");
const checkout = readFileSync("server/customerCheckoutRoutes.ts", "utf8");
const ui = readFileSync("src/components/CheckoutStatusPage.tsx", "utf8");
const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";

function setup(options: { accessError?: string; sessionBusinessId?: string } = {}) {
  const routes = new Map<string, any[]>();
  const accessCalls: any[] = [];
  const stripeCalls: string[] = [];
  const app = { get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); } };
  registerCustomerCheckoutStatusRoutes({
    app: app as any,
    authenticate: "authenticated",
    rateLimit: () => "rate-limited" as any,
    getClientIp: () => "127.0.0.1",
    uuidSchema: z.string().uuid(),
    assertBusinessAdminAccess: async (userId, businessId) => {
      accessCalls.push([userId, businessId]);
      if (options.accessError) throw new Error(options.accessError);
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    getStripe: async () => ({ checkout: { sessions: { retrieve: async (sessionId: string) => {
      stripeCalls.push(sessionId);
      return {
        status: "complete",
        payment_status: "paid",
        metadata: { businessId: options.sessionBusinessId ?? BUSINESS_ID, planId: "managed-website", billingCycle: "monthly" },
      };
    } } } }),
  });
  return { routes, accessCalls, stripeCalls };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

const request = { user: { id: "user-1" }, query: { session_id: "cs_test_123", business_id: BUSINESS_ID } };

test("checkout status is registered through its tenant-authorized route module", () => {
  assert.match(api, /registerCustomerCheckoutStatusRoutes\(/);
  assert.match(api, /customerCheckoutStatusRoutes\.js/);
  assert.match(checkout, /business_id=\$\{encodeURIComponent\(businessId\)\}/);
  assert.match(ui, /business_id=\$\{encodeURIComponent\(businessId\)\}/);
});

test("checkout status authorizes the requested tenant before any Stripe lookup", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const handlers = state.routes.get("GET /api/checkout-session/status")!;
  assert.equal(handlers[0], "authenticated");
  assert.equal(handlers[1], "rate-limited");
  const { out, res } = response();
  await handlers.at(-1)(request, res);
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.accessCalls, [["user-1", BUSINESS_ID]]);
  assert.deepEqual(state.stripeCalls, []);
});

test("checkout status hides a session whose Stripe metadata belongs to another tenant", async () => {
  const state = setup({ sessionBusinessId: "20000000-0000-4000-8000-000000000002" });
  const { out, res } = response();
  await state.routes.get("GET /api/checkout-session/status")!.at(-1)(request, res);
  assert.equal(out.statusCode, 404);
  assert.deepEqual(state.accessCalls, [["user-1", BUSINESS_ID]]);
  assert.deepEqual(state.stripeCalls, ["cs_test_123"]);
});

test("checkout status returns only a session matching the authorized tenant", async () => {
  const state = setup();
  const { out, res } = response();
  await state.routes.get("GET /api/checkout-session/status")!.at(-1)(request, res);
  assert.equal(out.statusCode, 200);
  assert.deepEqual(out.body, {
    success: true,
    status: "complete",
    paymentStatus: "paid",
    planId: "managed-website",
    billingCycle: "monthly",
  });
});
