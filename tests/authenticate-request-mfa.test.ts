import assert from "node:assert/strict";
import test from "node:test";
import { createAuthenticateRequest } from "../server/authenticateRequest.js";

function token(aal: string, userId = "user-1") {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return [part({ alg: "HS256", typ: "JWT" }), part({ sub: userId, aal, aud: "authenticated" }), "signature"].join(".");
}
function response() {
  const res: any = { statusCode: 200, body: null };
  res.status = (status: number) => { res.statusCode = status; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
}
async function invoke(authenticate: any, accessToken: string) {
  const req: any = { headers: { authorization: `Bearer ${accessToken}` } };
  const res = response();
  let next = false;
  await authenticate(req, res, () => { next = true; });
  return { req, res, next };
}
function authClient(user: any) {
  return { auth: { getUser: async () => ({ data: { user }, error: null }) } };
}

test("MFA middleware preserves normal access for accounts without verified factors", async () => {
  const middleware = createAuthenticateRequest(authClient({ id: "user-1", factors: [{ factor_type: "totp", status: "unverified" }] }));
  const result = await invoke(middleware, token("aal1"));
  assert.equal(result.next, true);
  assert.equal(result.res.statusCode, 200);
});

test("MFA middleware blocks AAL1 for accounts with a verified authenticator", async () => {
  const middleware = createAuthenticateRequest(authClient({ id: "user-1", factors: [{ factor_type: "totp", status: "verified" }] }));
  const result = await invoke(middleware, token("aal1"));
  assert.equal(result.next, false);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.res.body.code, "MFA_REQUIRED");
});

test("MFA middleware allows Supabase-verified AAL2 for enrolled accounts", async () => {
  const middleware = createAuthenticateRequest(authClient({ id: "user-1", factors: [{ factor_type: "totp", status: "verified" }] }));
  const result = await invoke(middleware, token("aal2"));
  assert.equal(result.next, true);
  assert.equal(result.req.user.id, "user-1");
});

test("MFA middleware fails closed on malformed factor metadata", async () => {
  const middleware = createAuthenticateRequest(authClient({ id: "user-1", factors: { status: "verified" } }));
  const result = await invoke(middleware, token("aal1"));
  assert.equal(result.next, false);
  assert.equal(result.res.statusCode, 503);
});

test("MFA middleware rejects a token whose subject does not match the verified user", async () => {
  const middleware = createAuthenticateRequest(authClient({ id: "user-2", factors: [{ factor_type: "totp", status: "verified" }] }));
  const result = await invoke(middleware, token("aal1", "user-1"));
  assert.equal(result.next, false);
  assert.equal(result.res.statusCode, 401);
});
