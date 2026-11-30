import assert from "node:assert/strict";
import test from "node:test";
import { registerPublicUnsubscribeRoutes } from "../server/publicUnsubscribeRoutes.ts";

function setup(message: any = { recipient: "person@example.com" }, lookupError: any = null, revokeError: any = null) {
  const routes = new Map<string, any>();
  const calls: any[] = [];
  const app: any = Object.fromEntries(["get", "post"].map((method) => [method, (path: string, handler: any) => routes.set(`${method} ${path}`, handler)]));
  const supabaseAdmin = { from(table: string) {
    calls.push(["from", table]);
    return {
      select: () => ({ eq: (_field: string, token: string) => ({ maybeSingle: async () => ({ data: message, error: lookupError, token }) }) }),
      update: (body: any) => ({ ilike: (_field: string, email: string) => ({ eq: async () => ({ error: revokeError, body, email }) }) }),
    };
  } };
  const suppressed: any[] = [];
  registerPublicUnsubscribeRoutes({
    app,
    UUID_SCHEMA: { safeParse: (token: string) => ({ success: token === "valid-token" }) } as any,
    supabaseAdmin,
    exactEmailPattern: (email) => `exact:${email}`,
    suppressSalesRecipient: async (...args) => { suppressed.push(args); },
  });
  const response = () => {
    const result: any = { headers: {}, statusCode: 200 };
    result.setHeader = (name: string, value: string) => { result.headers[name] = value; return result; };
    result.status = (statusCode: number) => { result.statusCode = statusCode; return result; };
    result.type = (type: string) => { result.contentType = type; return result; };
    result.send = (body: string) => { result.body = body; return result; };
    return result;
  };
  return { routes, calls, suppressed, response };
}

test("unsubscribe GET renders a confirmation and never changes recipient state", async () => {
  const ctx = setup();
  const res = ctx.response();
  await ctx.routes.get("get /api/public/unsubscribe/:token")({ params: { token: "valid-token" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Cache-Control"], "no-store");
  assert.match(res.body, /method="post"/);
  assert.equal(ctx.calls.length, 0);
  assert.equal(ctx.suppressed.length, 0);
});

test("unsubscribe POST suppresses the exact recipient and revokes consent", async () => {
  const ctx = setup();
  const res = ctx.response();
  await ctx.routes.get("post /api/public/unsubscribe/:token")({ params: { token: "valid-token" } }, res);
  assert.equal(ctx.suppressed[0][1], "person@example.com");
  assert.equal(ctx.suppressed[0][2], "opt_out");
  assert.equal(ctx.suppressed[0][3], "email_unsubscribe");
  assert.equal(ctx.calls.length, 2);
  assert.equal(res.headers["Cache-Control"], "no-store");
  assert.match(res.body, /You have been unsubscribed/);
});

test("invalid unsubscribe tokens are rejected before lookup", async () => {
  const ctx = setup();
  const res = ctx.response();
  await ctx.routes.get("post /api/public/unsubscribe/:token")({ params: { token: "invalid" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(ctx.calls.length, 0);
  assert.equal(ctx.suppressed.length, 0);
});
