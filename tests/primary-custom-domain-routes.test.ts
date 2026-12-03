import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerPrimaryCustomDomainRoutes } from "../server/primaryCustomDomainRoutes.js";

function setup(access: () => Promise<void>) {
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();
  const app: any = {};
  for (const method of ["post", "delete"]) app[method] = (...args: any[]) => handlers.set(args[0], args.at(-1));
  const calls: string[] = [];
  const db = new Proxy({}, { get: (_target, table: string) => (..._args: any[]) => { calls.push(table); throw new Error("unexpected database call"); } });
  registerPrimaryCustomDomainRoutes({
    app,
    authenticate: (_req: any, _res: any, next: () => void) => next(),
    validateBody: (schema: any, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (parsed.success) return parsed.data;
      res.status(400).json({ error: "Invalid request" });
      return undefined;
    },
    z,
    supabaseAdmin: { from: (table: string) => { calls.push(table); throw new Error("unexpected database call"); } },
    assertBusinessAdminAccess: access,
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    safeErrorMessage: () => "Request failed",
  });
  return { handlers, calls };
}

test("primary custom-domain mutations reject disabled accounts before database or provider access", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  for (const [route, method] of [["/api/custom-domain/verify", "POST"], ["/api/custom-domain/vercel", "DELETE"]] as const) {
    const { handlers, calls } = setup(async () => { throw new Error("ACCOUNT_DISABLED"); });
    const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
    await handlers.get(route)!({ user: { id: "user-1" }, body: { businessId: "00000000-0000-4000-8000-000000000001", domain: "example.com" } }, response);
    assert.equal(response.statusCode, 403, `${method} ${route}`);
    assert.deepEqual(response.body, { error: "ACCOUNT_DISABLED" });
    assert.deepEqual(calls, []);
  }
  assert.equal(log.mock.callCount(), 0, "Expected access denials are not server failures");
});

test("primary custom-domain mutations reject malformed identifiers before authorization", async () => {
  let accessCalls = 0;
  const { handlers, calls } = setup(async () => { accessCalls++; });
  const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await handlers.get("/api/custom-domain/verify")!({ user: { id: "user-1" }, body: { businessId: "invalid", domain: "example.com" } }, response);
  assert.equal(response.statusCode, 400);
  assert.equal(accessCalls, 0);
  assert.deepEqual(calls, []);
});

test("primary custom-domain TLS probe pins the network address and verifies hostname SNI", () => {
  const source = readFileSync("server/primaryCustomDomainRoutes.ts", "utf8");
  assert.match(source, /connect\(\{ host: VERCEL_APEX_A, port: 443, servername: domain, rejectUnauthorized: true \}\)/);
  assert.doesNotMatch(source, /axios\.get\(`https:\/\$\{domain\}`/);
});
