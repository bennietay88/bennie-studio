import assert from "node:assert/strict";
import test from "node:test";
import { registerSeoAiVisibilityRoutes } from "../server/seo/aiVisibilityRoutes.ts";

test("AI visibility routes require authentication and rate limits", () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const app = Object.fromEntries(["get", "post"].map((method) => [method,
    (path: string, ...handlers: any[]) => registered.push({ method, path, handlers }),
  ])) as any;
  const authenticate = () => undefined;
  const rateLimitCalls: any[] = [];
  registerSeoAiVisibilityRoutes({
    app,
    authenticate,
    rateLimit: (options) => { rateLimitCalls.push(options); return () => undefined; },
    supabaseAdmin: {},
    assertBusinessRoleAccess: async () => undefined,
    handleAccessError: () => undefined,
    safeErrorMessage: () => "error",
  });
  assert.deepEqual(registered.map((route) => route.path), [
    "/api/seo/ai-visibility/:projectId",
    "/api/seo/ai-visibility/:projectId",
  ]);
  assert.equal(registered[0].method, "get");
  assert.equal(registered[1].method, "post");
  assert.deepEqual(registered[0].handlers[0], authenticate);
  assert.deepEqual(registered[1].handlers[0], authenticate);
  assert.deepEqual(rateLimitCalls.map((entry) => entry.keyPrefix), ["seo-ai-visibility-read", "seo-ai-visibility-write"]);
});
