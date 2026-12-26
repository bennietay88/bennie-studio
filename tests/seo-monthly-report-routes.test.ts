import assert from "node:assert/strict";
import test from "node:test";
import { registerSeoReportRoutes } from "../server/seo/reportRoutes.ts";

test("monthly report routes are registered with authentication and rate limiting", () => {
  const registered: any[] = [];
  const app = {
    post: (path: string, ...handlers: any[]) => registered.push({ method: "post", path, handlers }),
    get: (path: string, ...handlers: any[]) => registered.push({ method: "get", path, handlers }),
  } as any;
  const authenticate = () => undefined;
  const rateLimits: any[] = [];
  registerSeoReportRoutes({
    app, authenticate,
    rateLimit: (options) => { rateLimits.push(options); return () => undefined; },
    supabaseAdmin: {},
    assertBusinessRoleAccess: async () => undefined,
    handleAccessError: () => undefined,
    safeErrorMessage: () => "error",
  });
  assert.equal(registered.length, 2);
  assert.equal(registered[0].path, "/api/seo/reports/generate");
  assert.equal(registered[0].handlers[0], authenticate);
  assert.equal(registered[1].path, "/api/cron/seo-monthly-reports");
  assert.equal(rateLimits[0].keyPrefix, "seo-monthly-report-generate");
});
