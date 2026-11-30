import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { registerSeoCustomerRoutes } from "../server/seo/customerRoutes.ts";

test("customer SEO routes retain authentication, rate limits and tenant checks", () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const app = Object.fromEntries(["get", "post"].map((method) => [method,
    (path: string, ...handlers: any[]) => registered.push({ method, path, handlers }),
  ])) as any;
  const authenticate = () => undefined;
  const rateLimitMiddleware = () => undefined;
  const rateLimitOptions: any[] = [];
  const rateLimit = (options: any) => { rateLimitOptions.push(options); return rateLimitMiddleware; };
  registerSeoCustomerRoutes({
    app,
    authenticate,
    rateLimit,
    UUID_SCHEMA: { safeParse: () => ({ success: false }) } as any,
    validateBody: () => undefined,
    supabaseAdmin: {},
    assertBusinessRoleAccess: async () => undefined,
    handleAccessError: () => undefined,
    safeErrorMessage: () => "error",
    loadSeoWorkspace: async () => ({}),
    resolveSeoAccess: async () => ({}),
    createAsyncJob: async () => ({ job: {} }),
    publishJobToQstash: async () => ({ published: false }),
    processQueuedJob: async () => ({ processed: false }),
  });

  assert.deepEqual(registered.map(({ path }) => path), [
    "/api/seo/workspace/:businessId",
    "/api/seo/projects/:projectId/audit",
    "/api/seo/opportunities/:opportunityId/tasks",
  ]);
  assert.deepEqual(registered[0].handlers[0], authenticate);
  assert.deepEqual(registered[1].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);
  assert.equal(rateLimitOptions[0].keyPrefix, "seo-audit");
  assert.equal(rateLimitOptions[0].key({ user: { id: "account-a" } }), "account-a");
  assert.equal(rateLimitOptions[0].key({}), "anonymous");
  assert.deepEqual(registered[2].handlers[0], authenticate);

  const source = readFileSync(new URL("../server/seo/customerRoutes.ts", import.meta.url), "utf8");
  assert.equal((source.match(/assertBusinessRoleAccess\(req\.user\.id,/g) || []).length, 3);
  assert.match(source, /access\.emergencyStop/);
  assert.match(source, /monthlyAuditLimit/);
  assert.match(source, /publishJobToQstash\(job\.id\)/);
  assert.match(source, /processQueuedJob\(job\.id\)/);
  assert.match(source, /process\.env\.VERCEL === "1" && waitUntil/);
  assert.match(source, /waitUntil\(workerPromise\)/);
});
