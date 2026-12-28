import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerStripeConnectRoutes } from "../server/stripeConnectRoutes.js";

const businessId = "10000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000002";

function setup(options: { updateError?: Error; updateMatched?: boolean; accessError?: Error } = {}) {
  const routes = new Map<string, ((...args: any[]) => unknown)[]>();
  const calls: string[] = [];
  const app = { get(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(path, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      calls.push(`db:${table}`);
      const query: any = {};
      query.update = (payload: unknown) => { calls.push(`update:${JSON.stringify(payload)}`); return query; };
      query.eq = (_column: string, _value: unknown) => query;
      query.select = () => query;
      query.maybeSingle = async () => ({ data: options.updateMatched === false ? null : { id: businessId }, error: options.updateError || null });
      return query;
    },
  };
  registerStripeConnectRoutes({
    app,
    authenticate: "authenticate",
    getStripe: async () => ({ oauth: { token: async ({ code }: { code: string }) => { calls.push(`oauth:${code}`); return { stripe_user_id: "acct_connected" }; } } }),
    getConnectClientId: () => "ca_test_client",
    hasStripeSecret: () => true,
    publicAppUrl: () => "https://app.example.test",
    signStatePayload: (payload) => { calls.push(`sign:${payload.businessId}`); return "signed-state"; },
    verifyStatePayload: (state) => {
      calls.push(`verify:${state}`);
      if (state !== "signed-state") throw new Error("secret state verification detail");
      return { businessId, userId };
    },
    assertBusinessAdminAccess: async (actorId, tenantId) => {
      calls.push(`authorize:${actorId}:${tenantId}`);
      if (options.accessError) throw options.accessError;
    },
    handleAccessError: (res, error) => res.status(403).json({ error: error.message }),
    supabaseAdmin,
    UUID_SCHEMA: z.string().uuid(),
    logFailure: () => undefined,
  });
  return { routes, calls };
}

async function invoke(handler: (...args: any[]) => unknown, req: any = {}) {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: unknown) { out.body = body; return this; },
    redirect(url: string) { out.redirect = url; return this; },
  };
  await handler(req, res);
  return out;
}

test("Stripe Connect routes are registered from the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerStripeConnectRoutes\(/);
});

test("Connect URL is tenant-authorized and carries signed OAuth state", async () => {
  const { routes, calls } = setup();
  const handlers = routes.get("/api/stripe/connect/:businessId")!;
  assert.equal(handlers[0], "authenticate");
  const response = await invoke(handlers[1], { params: { businessId }, user: { id: userId } });
  assert.equal(response.statusCode, 200);
  const url = new URL(response.body.url);
  assert.equal(url.origin, "https://connect.stripe.com");
  assert.equal(url.searchParams.get("client_id"), "ca_test_client");
  assert.equal(url.searchParams.get("state"), "signed-state");
  assert.ok(calls.includes(`authorize:${userId}:${businessId}`));
});

test("invalid or unauthorized business requests never mint OAuth state", async () => {
  const invalid = setup();
  const invalidResponse = await invoke(invalid.routes.get("/api/stripe/connect/:businessId")![1], {
    params: { businessId: "not-a-uuid" }, user: { id: userId },
  });
  assert.equal(invalidResponse.statusCode, 400);
  assert.equal(invalid.calls.some((call) => call.startsWith("sign:")), false);

  const denied = setup({ accessError: new Error("ACCOUNT_DISABLED") });
  const deniedResponse = await invoke(denied.routes.get("/api/stripe/connect/:businessId")![1], {
    params: { businessId }, user: { id: userId },
  });
  assert.equal(deniedResponse.statusCode, 403);
  assert.equal(denied.calls.some((call) => call.startsWith("sign:")), false);
});

test("callback authorizes signed tenant before exchange and persists connected account", async () => {
  const { routes, calls } = setup();
  const response = await invoke(routes.get("/api/stripe/callback")![0], { query: { code: "oauth-code", state: "signed-state" } });
  assert.equal(response.redirect, "/dashboard/settings?success=stripe_connected");
  assert.ok(calls.indexOf(`authorize:${userId}:${businessId}`) < calls.indexOf("oauth:oauth-code"));
  assert.ok(calls.some((call) => call.includes('"stripe_connected_account_id":"acct_connected"')));
  assert.equal(calls.some((call) => call.startsWith("update:") && call.includes("stripe_secret_key")), false);
});

test("callback database failures return a fixed error without leaking provider or database details", async () => {
  const { routes } = setup({ updateError: new Error("private database detail") });
  const response = await invoke(routes.get("/api/stripe/callback")![0], { query: { code: "oauth-code", state: "signed-state" } });
  assert.equal(response.redirect, "/dashboard/settings?error=connection_failed");
  assert.doesNotMatch(response.redirect, /private|database detail/);
});

test("callback does not report success when the business update affects no row", async () => {
  const { routes } = setup({ updateMatched: false });
  const response = await invoke(routes.get("/api/stripe/callback")![0], { query: { code: "oauth-code", state: "signed-state" } });
  assert.equal(response.redirect, "/dashboard/settings?error=connection_failed");
});

test("callback rejects malformed state without exposing verification errors", async () => {
  const { routes } = setup();
  const response = await invoke(routes.get("/api/stripe/callback")![0], { query: { code: "oauth-code", state: "tampered" } });
  assert.equal(response.redirect, "/dashboard/settings?error=connection_failed");
  assert.doesNotMatch(response.redirect, /secret state/);
});
