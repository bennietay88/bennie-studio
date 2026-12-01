import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerAiGenerationRoutes } from "../server/customerAiGenerationRoutes.js";

test("customer AI generation route keeps authentication, entitlement, and abuse limits in order", () => {
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const app = {
    post: (path: string, ...handlers: any[]) => registered.push({ method: "post", path, handlers }),
  } as any;
  const authenticate = () => undefined;
  const aiAccessGuard = () => undefined;
  const limiter = () => undefined;

  registerCustomerAiGenerationRoutes({
    app,
    authenticate,
    aiAccessGuard,
    rateLimit: () => limiter,
    getClientIp: () => "127.0.0.1",
    validateBody: () => null,
    uuidSchema: z.string().uuid(),
    supabaseAdmin: {},
    getProfileForUser: async () => null,
    assertBusinessAccess: async () => undefined,
    handleAccessError: () => undefined,
    getFallbackSynthesis: () => ({}),
  });

  assert.equal(registered.length, 1);
  assert.equal(registered[0].path, "/api/ai/generate");
  assert.deepEqual(registered[0].handlers.slice(0, 3), [authenticate, aiAccessGuard, limiter]);
  assert.equal(typeof registered[0].handlers[3], "function");
});

test("customer AI generation retains atomic charge and refund safeguards", () => {
  const source = readFileSync(new URL("../server/customerAiGenerationRoutes.ts", import.meta.url), "utf8");
  assert.match(source, /validate_and_deduct_credits/);
  assert.match(source, /refund_ai_credits/);
  assert.match(source, /p_debit_id:\s*deductionResult\.debit_id/);
  assert.match(source, /uuidSchema\.safeParse\(deductionResult\.debit_id\)/);
  assert.match(source, /p_request_id:\s*request_id/);
  assert.match(source, /AI_REQUEST_ALREADY_PROCESSED/);
  assert.match(source, /ai_credit_deduction/);
  assert.match(source, /Website administrator access required/);
  assert.match(source, /\.eq\("business_id",\s*project_id\)/);
});

test("customer AI usage route preserves authentication and AI access checks", async () => {
  const { registerCustomerAiUsageRoutes, virtualAiCreditBalance } = await import("../server/customerAiUsageRoutes.js");
  const registered: Array<{ method: string; path: string; handlers: any[] }> = [];
  const authenticate = () => undefined;
  const aiAccessGuard = () => undefined;
  registerCustomerAiUsageRoutes({
    app: { get: (path: string, ...handlers: any[]) => registered.push({ method: "get", path, handlers }) } as any,
    authenticate,
    aiAccessGuard,
    supabaseAdmin: {},
    refreshLaunchFlags: async () => ({}),
  });
  assert.equal(registered[0].path, "/api/ai/usage");
  assert.deepEqual(registered[0].handlers.slice(0, 2), [authenticate, aiAccessGuard]);
  assert.deepEqual(virtualAiCreditBalance(360, new Date("2026-01-31T12:00:00.000Z")), {
    monthly_credit_limit: 360,
    credits_used: 0,
    credits_remaining: 360,
    reset_date: "2026-02-28T12:00:00.000Z",
  });
  assert.equal(virtualAiCreditBalance(null).credits_remaining, 0);
  const source = readFileSync(new URL("../server/customerAiUsageRoutes.ts", import.meta.url), "utf8");
  assert.match(source, /queryCurrentAiSubscription\(/);
  assert.match(source, /Failed to verify usage plan/);
});
