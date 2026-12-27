import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerPublicCheckoutRoutes } from "../server/publicCheckoutRoutes.ts";

const BUSINESS_ID = "50000000-0000-4000-8000-000000000005";
const ALLOWED_BUSINESS_COLUMNS = new Set([
  "id", "name", "owner_id", "plan", "status", "subscription_status", "industry",
  "location", "subdomain", "custom_domain", "created_at", "business_nature",
  "trial_ends_at", "commercial_product_slug", "commercial_market", "commercial_currency",
  "commercial_term_months", "referred_by_affiliate_id", "lifecycle_stage",
  "lifecycle_stage_changed_at", "business_type",
]);

const PRODUCT = {
  id: "30000000-0000-4000-8000-000000000003",
  slug: "managed-website",
  name: "Managed Website",
  description: "Managed website service",
  sales_motion: "self_serve",
  entitlement_plan_slug: "managed-website",
  active: true,
  commercial_market_prices: [{
    market: "INTL",
    currency: "USD",
    recurring_monthly_price: 59,
    recurring_setup_fee: 99,
    minimum_term_months: 0,
    recurring_config_status: "live",
    active: true,
  }],
};

function setup() {
  const routes = new Map<string, any[]>();
  const writes: Array<{ table: string; values: any }> = [];
  let stripeSessionInput: any = null;
  let businessInsert: any = null;
  const app = {
    post(path: string, ...handlers: any[]) { routes.set("POST " + path, handlers); },
    get(path: string, ...handlers: any[]) { routes.set("GET " + path, handlers); },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = {
        values: null,
        select() { return query; },
        eq() { return query; },
        insert(values: any) {
          query.values = values;
          writes.push({ table, values });
          if (table === "businesses") businessInsert = values;
          return query;
        },
        update(values: any) {
          query.values = values;
          writes.push({ table, values });
          return query;
        },
        maybeSingle: async () => ({ data: table === "commercial_products" ? PRODUCT : null, error: null }),
        single: async () => ({ data: table === "businesses" ? { id: BUSINESS_ID } : null, error: null }),
        then(resolve: any, reject: any) {
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  registerPublicCheckoutRoutes({
    app: app as any,
    supabaseAdmin: supabaseAdmin as any,
    authenticate: (_req: any, _res: any, next: () => void) => next(),
    UUID_SCHEMA: z.string().uuid(),
    EMAIL_SCHEMA: z.string().email(),
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    validateBody: (schema: any, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid body" });
        return null;
      }
      return parsed.data;
    },
    getClientIp: () => "127.0.0.1",
    getProfileForUser: async () => null,
    publicAppUrl: () => "https://app.example.test",
    getStripe: async () => ({
      checkout: {
        sessions: {
          create: async (input: any) => {
            stripeSessionInput = input;
            return { id: "cs_test_public_checkout", url: "https://checkout.stripe.test/session" };
          },
        },
      },
    }) as any,
    COMMERCIAL_TERMS_VERSION: "managed-website-terms-v1",
    commercialCurrencyForMarket: () => "USD",
    commercialMarketForCurrency: () => "INTL",
    resolveOtcWaiver: async () => null,
    syncCommercialStripeProductLabel: async () => { throw new Error("Inline prices must not query a Price ID"); },
    resolvePlatformAffiliateAttribution: async () => null,
    createPreviewClaimToken: () => "test-claim-token",
    verifyPreviewClaimToken: () => null,
  } as any);

  const invoke = async (body: any) => {
    const handlers = routes.get("POST /api/public/plan-checkout");
    assert.ok(handlers);
    let status = 200;
    let payload: any;
    const res = {
      status(code: number) { status = code; return this; },
      json(value: any) { payload = value; return this; },
    };
    await handlers!.at(-1)({ body, headers: {} }, res);
    return { status, payload };
  };

  return { invoke, writes, get businessInsert() { return businessInsert; }, get stripeSessionInput() { return stripeSessionInput; } };
}

test("public plan checkout creates a business using only live schema columns and starts the verified Stripe session", async () => {
  const context = setup();
  const result = await context.invoke({
    productSlug: "managed-website",
    billingCycle: "monthly",
    currency: "USD",
    customerEmail: "buyer@example.com",
    termsAccepted: true,
  });

  assert.equal(result.status, 200);
  assert.equal(result.payload.success, true);
  assert.equal(result.payload.businessId, BUSINESS_ID);
  assert.equal(result.payload.dueToday, 158);
  assert.equal(result.payload.monthly, 59);
  assert.equal(result.payload.setup, 99);

  assert.ok(context.businessInsert);
  for (const key of Object.keys(context.businessInsert)) {
    assert.ok(ALLOWED_BUSINESS_COLUMNS.has(key), "unsupported businesses column: " + key);
  }
  assert.equal(context.businessInsert.subscription_status, "incomplete");
  assert.equal(context.businessInsert.lifecycle_stage, "checkout");
  assert.equal(context.businessInsert.commercial_product_slug, "managed-website");

  assert.equal(context.stripeSessionInput.mode, "subscription");
  assert.equal(context.stripeSessionInput.metadata.businessId, BUSINESS_ID);
  assert.equal(context.stripeSessionInput.metadata.publicOrder, "1");
  assert.equal(context.stripeSessionInput.metadata.termsVersion, "managed-website-terms-v1");
  assert.ok(context.stripeSessionInput.metadata.termsAcceptedAt);
  assert.equal(context.stripeSessionInput.line_items.length, 2);
  assert.equal(context.stripeSessionInput.line_items[0].price_data.unit_amount, 5900);
  assert.equal(context.stripeSessionInput.line_items[1].price_data.unit_amount, 9900);
  assert.ok(context.writes.some(write => write.table === "tracking_events"
    && write.values.event_type === "public_checkout_session_created"));
});

test("public checkout and Stripe recovery contain no writes to removed businesses columns", () => {
  const checkout = readFileSync("server/publicCheckoutRoutes.ts", "utf8");
  const webhook = readFileSync("server/stripeWebhookRoutes.ts", "utf8");

  assert.doesNotMatch(checkout, /admin_notes\s*:/);
  assert.doesNotMatch(checkout, /from\(["']businesses["']\)\.update\(\{[^}]*updated_at\s*:/s);
  const restoreStart = webhook.indexOf("if (!activatedBusiness) {");
  const restoreEnd = webhook.indexOf("if (restoreBusinessError)", restoreStart);
  assert.ok(restoreStart >= 0 && restoreEnd > restoreStart);
  assert.doesNotMatch(webhook.slice(restoreStart, restoreEnd), /admin_notes\s*:/);

  const trialStart = webhook.indexOf('if (subscription.status === "trialing")');
  const trialEnd = webhook.indexOf("// Payment is the handoff boundary", trialStart);
  assert.ok(trialStart >= 0 && trialEnd > trialStart);
  assert.doesNotMatch(webhook.slice(trialStart, trialEnd), /updated_at\s*:/);
});
