import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerInternalAiDraftRoutes } from "../server/internalAiDraftRoutes.js";

test("internal AI draft routes are registered with staff and super-admin boundaries", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const app = Object.fromEntries(["get", "post", "patch"].map((method) => [
    method,
    (path: string, ...handlers: any[]) => registered.push({ method, path, handlers }),
  ])) as any;
  const authenticate = () => undefined;
  const superAdminOnly = () => undefined;
  const limits: string[] = [];
  let flagReads = 0;
  registerInternalAiDraftRoutes({
    app,
    supabaseAdmin: {},
    authenticate,
    superAdminOnly,
    rateLimit: (options) => { limits.push(options.keyPrefix); return () => undefined; },
    getProfileForUser: async () => ({ role: "business_admin" }),
    refreshLaunchFlags: async () => { flagReads++; return { internal_ai_content_engine: true }; },
    validateBody: () => null,
    uuidSchema: z.string().uuid(),
  });

  const expected = [
    "POST /api/admin/ai/content-draft",
    "GET /api/admin/ai/content-drafts",
    "POST /api/admin/ai/humanise-content",
    "POST /api/admin/ai/design-direction",
    "PATCH /api/admin/ai/content-drafts/:id",
  ];
  assert.deepEqual(registered.map(({ method, path }) => `${method.toUpperCase()} ${path}`), expected);
  for (const route of registered.filter((item) => item.method === "post")) {
    assert.equal(route.handlers[0], authenticate);
    const response: { statusCode?: number; payload?: unknown } = {};
    const res = {
      status(statusCode: number) { response.statusCode = statusCode; return this; },
      json(payload: unknown) { response.payload = payload; return this; },
    };
    await route.handlers.at(-1)({ user: { id: "customer-user" } }, res);
    assert.equal(response.statusCode, 403);
  }
  for (const route of registered.filter((item) => item.method !== "post")) {
    assert.equal(route.handlers[0], authenticate);
    assert.equal(route.handlers[1], superAdminOnly);
  }
  assert.equal(flagReads, 0, "non-staff users are rejected before feature configuration or AI work");
  assert.deepEqual(limits, ["internal-ai-content", "internal-ai-humanise", "internal-ai-design-direction"]);
});

test("disabled staff profiles cannot invoke internal AI providers or feature lookup", async () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  let flagReads = 0;
  const app: any = {
    post: (path: string, ...handlers: any[]) => registered.push({ method: "post", path, handlers }),
    get: () => undefined,
    patch: () => undefined,
  };
  registerInternalAiDraftRoutes({
    app, supabaseAdmin: {}, authenticate: () => undefined, superAdminOnly: () => undefined,
    rateLimit: () => () => undefined,
    getProfileForUser: async () => ({ role: "super_admin", status: "suspended" }),
    refreshLaunchFlags: async () => { flagReads++; return { internal_ai_content_engine: true }; },
    validateBody: () => null, uuidSchema: z.string().uuid(),
  });
  const response: any = { status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await registered[0].handlers.at(-1)({ user: { id: "disabled-admin" } }, response);
  assert.equal(response.statusCode, 403);
  assert.equal(flagReads, 0);
});
