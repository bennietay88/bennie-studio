import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerBusinessStripeCredentialRoutes } from "../server/businessStripeCredentialRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000002";
const stripeSecret = ["sk", "live", "abcdefghijklmnop123456"].join("_");
const webhookSecret = ["whsec", "abcdefghijklmnop123456"].join("_");

function setup(options: { denied?: boolean; rpcError?: boolean } = {}) {
  const routes = new Map<string, { handlers: Array<(...args: any[]) => unknown> }>();
  const calls: Array<{ name: string; args: any }> = [];
  const app: any = {
    put(path: string, ...handlers: any[]) { routes.set("PUT " + path, { handlers }); },
    delete(path: string, ...handlers: any[]) { routes.set("DELETE " + path, { handlers }); },
  };
  const supabaseAdmin: any = {
    rpc: async (name: string, args: any) => {
      calls.push({ name, args });
      return { data: null, error: options.rpcError ? new Error("private database detail") : null };
    },
  };
  const authenticate = (req: any, _res: any, next: any) => {
    req.user = { id: userId };
    next();
  };
  registerBusinessStripeCredentialRoutes({
    app,
    authenticate,
    rateLimit: () => (_req: any, _res: any, next: any) => next(),
    supabaseAdmin,
    assertBusinessAdminAccess: async () => {
      if (options.denied) throw new Error("FORBIDDEN_BUSINESS_ACCESS");
      return { role: "business_admin" };
    },
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    UUID_SCHEMA: z.string().uuid(),
    validateBody: (schema: any, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid request body." });
        return null;
      }
      return parsed.data;
    },
    getClientIp: () => "192.0.2.10",
  });
  return { routes, calls };
}

async function invoke(route: any, request: any) {
  const out: any = { statusCode: 200, headers: {}, body: undefined };
  const res = {
    set(name: string, value: string) { out.headers[name] = value; return this; },
    status(code: number) { out.statusCode = code; return this; },
    json(body: unknown) { out.body = body; return this; },
  };
  for (const handler of route.handlers) {
    let nextCalled = false;
    const next = () => { nextCalled = true; };
    await handler(request, res, next);
    if (!nextCalled) break;
  }
  return out;
}

test("business Stripe credentials are stored via the Vault RPC and never echoed", async () => {
  const { routes, calls } = setup();
  const response = await invoke(routes.get("PUT /api/businesses/:businessId/stripe-credentials"), {
    params: { businessId }, body: { stripeSecretKey: stripeSecret, stripeWebhookSecret: webhookSecret },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(calls.map((call) => call.name), [
    "set_business_integration_secret",
    "set_business_integration_secret",
  ]);
  assert.deepEqual(calls.map((call) => call.args.p_key), ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
  assert.ok(calls.every((call) => call.args.p_business_id === businessId && call.args.p_actor === userId && call.args.p_enabled));
  assert.equal(calls[0].args.p_secret, stripeSecret);
  assert.equal(calls[1].args.p_secret, webhookSecret);
  assert.doesNotMatch(JSON.stringify(response.body), /sk_live_|whsec_/);
});

test("invalid credentials are rejected before any Vault write", async () => {
  const { routes, calls } = setup();
  const response = await invoke(routes.get("PUT /api/businesses/:businessId/stripe-credentials"), {
    params: { businessId }, body: { stripeSecretKey: "pk_live_not_a_secret_key" },
  });
  assert.equal(response.statusCode, 400);
  assert.equal(calls.length, 0);
});

test("business authorization is required before a credential write", async () => {
  const { routes, calls } = setup({ denied: true });
  const response = await invoke(routes.get("PUT /api/businesses/:businessId/stripe-credentials"), {
    params: { businessId }, body: { stripeSecretKey: stripeSecret },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(calls.length, 0);
});

test("Vault failures return a generic error without exposing the submitted secret", async () => {
  const { routes } = setup({ rpcError: true });
  const response = await invoke(routes.get("PUT /api/businesses/:businessId/stripe-credentials"), {
    params: { businessId }, body: { stripeSecretKey: stripeSecret },
  });
  assert.equal(response.statusCode, 503);
  assert.doesNotMatch(JSON.stringify(response.body), /private database|sk_live_/);
});

test("credential disable operations use the server-only RPC and do not expose values", async () => {
  const { routes, calls } = setup();
  const response = await invoke(routes.get("DELETE /api/businesses/:businessId/stripe-credentials"), {
    params: { businessId }, body: { key: "STRIPE_SECRET_KEY" },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(calls[0].args.p_key, "STRIPE_SECRET_KEY");
  assert.equal(calls[0].args.p_secret, null);
  assert.equal(calls[0].args.p_enabled, false);
});

test("business settings and Stripe runtime no longer read legacy plaintext secret columns", () => {
  const settings = readFileSync("src/components/BusinessSettings.tsx", "utf8");
  const api = readFileSync("api/index.ts", "utf8");
  const webhook = readFileSync("server/stripeWebhookRoutes.ts", "utf8");
  assert.doesNotMatch(settings, /stripe_secret_key|stripe_webhook_secret/);
  assert.doesNotMatch(api, /stripe_secret_key/);
  assert.doesNotMatch(webhook, /stripe_webhook_secret/);
  assert.match(api, /get_business_integration_secret/);
  assert.match(webhook, /get_business_integration_secret/);
});

test("migration enforces NULL legacy Stripe columns after Vault migration", () => {
  const migration = readFileSync("supabase/migrations/20261228110000_business_stripe_credentials_vault.sql", "utf8");
  assert.match(migration, /vault\.create_secret/);
  assert.match(migration, /businesses_legacy_stripe_secret_must_be_null/);
  assert.match(migration, /businesses_legacy_stripe_webhook_secret_must_be_null/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.get_business_integration_secret/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.get_business_integration_secret\(uuid, text\) TO service_role/);
});
