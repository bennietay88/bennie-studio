import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { registerSeoAdminRoutes } from "../server/seo/adminRoutes.ts";

test("SEO administration routes stay in a dedicated super-admin module", () => {
  const registered: Array<{ path: string; handlers: any[] }> = [];
  const authenticate = () => undefined;
  const superAdminOnly = () => undefined;
  registerSeoAdminRoutes({
    app: { get: (path: string, ...handlers: any[]) => registered.push({ path, handlers }),
      patch: (path: string, ...handlers: any[]) => registered.push({ path, handlers }),
      put: (path: string, ...handlers: any[]) => registered.push({ path, handlers }),
      post: (path: string, ...handlers: any[]) => registered.push({ path, handlers }) } as any,
    authenticate,
    superAdminOnly,
    supabaseAdmin: {},
    validateBody: () => undefined,
    UUID_SCHEMA: { safeParse: () => ({ success: false }) } as any,
    safeErrorMessage: () => "error",
    publishJobToQstash: async () => ({ published: false }),
    processQueuedJob: async () => ({ processed: false }),
  });

  assert.deepEqual(registered.map(({ path }) => path), [
    "/api/seo/admin",
    "/api/seo/admin/config",
    "/api/seo/admin/modules/:moduleKey",
    "/api/seo/admin/entitlements/:planKey/:moduleKey",
    "/api/seo/admin/projects/activate",
    "/api/seo/admin/customers/:businessId",
    "/api/seo/admin/jobs/:jobId/retry",
  ]);
  for (const route of registered) assert.deepEqual(route.handlers.slice(0, 2), [authenticate, superAdminOnly]);

  const api = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
  assert.match(api, /registerSeoAdminRoutes\(\{[\s\S]*processQueuedJob,[\s\S]*\}\);/);
});
