import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { registerSeoCustomerRoutes } from "../server/seo/customerRoutes.ts";

test("customer SEO routes retain authentication, rate limits and tenant checks", () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const app = Object.fromEntries(["get", "post", "delete"].map((method) => [method,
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
    "/api/seo/local-pages/:pageId/publish",
    "/api/seo/integrations/google-search-console/connect",
    "/api/seo/integrations/google-search-console/callback",
    "/api/seo/integrations/google-search-console/status/:projectId",
    "/api/seo/integrations/google-search-console/sync",
    "/api/seo/integrations/google-search-console/performance/:projectId",
    "/api/seo/integrations/google-search-console/:projectId",
    "/api/seo/integrations/google-business-profile/connect",
    "/api/seo/integrations/google-business-profile/callback",
    "/api/seo/integrations/google-business-profile/status/:projectId",
    "/api/seo/integrations/google-business-profile/locations/:projectId",
    "/api/seo/integrations/google-business-profile/select-location",
    "/api/seo/integrations/google-business-profile/reviews/:projectId",
    "/api/seo/integrations/google-business-profile/:projectId",
  ]);
  assert.deepEqual(registered[0].handlers[0], authenticate);
  assert.deepEqual(registered[1].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);
  assert.equal(rateLimitOptions[0].keyPrefix, "seo-audit");
  assert.equal(rateLimitOptions[0].key({ user: { id: "account-a" } }), "account-a");
  assert.equal(rateLimitOptions[0].key({}), "anonymous");
  assert.deepEqual(registered[2].handlers[0], authenticate);
  assert.deepEqual(registered[3].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);
  assert.deepEqual(registered[4].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);
  assert.equal(registered[5].method, "get");
  assert.deepEqual(registered[6].handlers[0], authenticate);
  assert.deepEqual(registered[7].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);
  assert.deepEqual(registered[8].handlers[0], authenticate);
  assert.deepEqual(registered[9].handlers.slice(0, 2), [authenticate, rateLimitMiddleware]);

  const source = readFileSync(new URL("../server/seo/customerRoutes.ts", import.meta.url), "utf8");
  assert.equal((source.match(/assertBusinessRoleAccess\(req\.user\.id,/g) || []).length, 15);
  assert.doesNotMatch(source, /status: "disconnected"/);
  assert.match(source, /access\.emergencyStop/);
  assert.match(source, /monthlyAuditLimit/);
  assert.match(source, /publishJobToQstash\(job\.id\)/);
  assert.match(source, /processQueuedJob\(job\.id\)/);
  assert.match(source, /process\.env\.VERCEL === "1" && waitUntil/);
  assert.match(source, /waitUntil\(workerPromise\)/);
});

test("foreign SEO opportunity content is not loaded before tenant authorization", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const reads: string[] = [];
  const app = Object.fromEntries(["get", "post", "delete"].map((method) => [method,
    (path: string, ...handlers: any[]) => registered.push({ method, path, handlers }),
  ])) as any;
  const supabaseAdmin = {
    from(table: string) {
      return {
        select(columns: string) {
          reads.push(`${table}:${columns}`);
          return {
            eq() { return this; },
            single: async () => ({ data: { id: "opportunity-a", business_id: "business-b" }, error: null }),
          };
        },
      };
    },
  };
  const authenticate = () => undefined;
  registerSeoCustomerRoutes({
    app,
    authenticate,
    rateLimit: () => () => undefined,
    UUID_SCHEMA: { safeParse: (value: string) => ({ success: value === "opportunity-a" }) } as any,
    supabaseAdmin,
    assertBusinessRoleAccess: async () => { throw new Error("FORBIDDEN_BUSINESS_ACCESS"); },
    handleAccessError: (res: any, error: Error) => res.status(403).json({ error: error.message }),
    safeErrorMessage: () => "error",
    loadSeoWorkspace: async () => ({}),
    resolveSeoAccess: async () => ({}),
    createAsyncJob: async () => ({ job: {} }),
    publishJobToQstash: async () => ({ published: false }),
    processQueuedJob: async () => ({ processed: false }),
  });

  const route = registered.find(({ path }) => path === "/api/seo/opportunities/:opportunityId/tasks");
  assert.ok(route);
  const res = {
    statusCode: 200,
    body: undefined as any,
    status(code: number) { this.statusCode = code; return this; },
    json(body: any) { this.body = body; return this; },
  };
  await route.handlers.at(-1)({ params: { opportunityId: "opportunity-a" }, user: { id: "tenant-a-user" } }, res);

  assert.equal(res.statusCode, 403);
  assert.deepEqual(reads, ["seo_opportunities:id,business_id"]);
});
