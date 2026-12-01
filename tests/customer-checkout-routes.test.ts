import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { isCreditCheckout, registerCustomerCheckoutRoutes } from "../server/customerCheckoutRoutes.js";

function setup() {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const databaseCalls: string[] = [];
  let stripeCalls = 0;
  const app = { post(path: string, ...handlers: any[]) {
    assert.equal(path, "/api/create-checkout-session");
    assert.equal(handlers[0], "authenticated");
    assert.equal(handlers[1], "rate-limited");
    handler = handlers.at(-1);
  } };
  const supabaseAdmin = { from(table: string) { databaseCalls.push(table); throw new Error("unexpected tenant query"); } };
  registerCustomerCheckoutRoutes({
    app,
    authenticate: "authenticated",
    rateLimit: () => "rate-limited",
    getClientIp: () => "127.0.0.1",
    validateBody: () => ({ businessId: "10000000-0000-4000-8000-000000000001", customerEmail: "owner@example.com", type: "subscription", productSlug: "managed-website", billingCycle: "monthly", market: "INTL", termsAccepted: true }),
    UUID_SCHEMA: z.string().uuid(), EMAIL_SCHEMA: z.string().email(),
    isTestAccountEmail: () => false,
    normalizeCommercialMarket: (value: string) => value,
    supabaseAdmin,
    resolveOtcWaiver: async () => null,
    COMMERCIAL_DEFAULT_COMMITMENT_MONTHS: 12,
    refreshLaunchFlags: async () => ({ ai_credit_topups_enabled: true }),
    getMinimumTermMonths: () => 12,
    COMMERCIAL_RECURRING_COMMITMENT_MONTHS: 12,
    commercialCurrencyForMarket: () => "USD",
    getStripe: async () => { stripeCalls += 1; throw new Error("Stripe must not be called"); },
    COMMERCIAL_TERMS_VERSION: "2026.09.27",
    publicAppUrl: () => "https://example.com",
    supabase: {},
    platformSettings: {},
    safeErrorMessage: (error: unknown) => error instanceof Error ? error.message : "",
    assertBusinessAdminAccess: async () => { throw new Error("FORBIDDEN_BUSINESS_ACCESS"); },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
  });
  assert.ok(handler);
  return { handler: handler!, databaseCalls, get stripeCalls() { return stripeCalls; } };
}

async function invoke(handler: (req: any, res: any) => Promise<any>) {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  await handler({ user: { id: "user-1", email: "owner@example.com" }, body: {} }, res);
  return out;
}

test("checkout denies foreign business access before tenant reads or Stripe calls", async () => {
  const state = setup();
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(state.databaseCalls, []);
  assert.equal(state.stripeCalls, 0);
});

test("customer checkout route is registered from the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerCustomerCheckoutRoutes\(/);
});

test("legacy credit price IDs are classified as credit purchases even without an explicit type", () => {
  assert.equal(isCreditCheckout(undefined, "price_ai_credits_25"), true);
  assert.equal(isCreditCheckout("subscription", "price_AI_CREDITS_25"), true);
  assert.equal(isCreditCheckout("subscription", "price_managed_website"), false);
  assert.equal(isCreditCheckout("credits", "price_one_time"), true);
  const source = readFileSync("server/customerCheckoutRoutes.ts", "utf8");
  assert.ok(source.indexOf("isCreditCheckout(checkoutBody.type, priceId) && !launchFlags.ai_credit_topups_enabled") < source.indexOf("const stripe = await getStripe()"));
  assert.match(source, /creditPrice && checkoutBody\.type === "subscription"/);
});
