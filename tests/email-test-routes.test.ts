import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerEmailTestRoutes } from "../server/emailTestRoutes.js";

function setup(options: { role?: string; status?: string; disabled?: boolean; email?: string } = {}) {
  let registeredPath = "";
  let handler: ((req: any, res: any) => Promise<unknown>) | undefined;
  let rateLimitOptions: any;
  const sent: any[] = [];
  registerEmailTestRoutes({
    app: { post: (path: string, ...args: any[]) => { registeredPath = path; handler = args.at(-1); } },
    authenticate: () => undefined,
    rateLimit: (opts: any) => { rateLimitOptions = opts; return () => undefined; },
    getProfileForUser: async () => {
      if (options.disabled) throw new Error("ACCOUNT_DISABLED");
      return { role: options.role || "business_admin", status: options.status || "active" };
    },
    EMAIL_SCHEMA: { safeParse: (value: unknown) => ({ success: typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) }) },
    sendConfiguredEmail: async (purpose, message) => { sent.push({ purpose, message }); return { data: { id: "mail-test-1" } }; },
  });
  return { get registeredPath() { return registeredPath; }, get handler() { return handler!; }, rateLimitOptions, sent };
}

test("email test is fixed to the signed-in account and ignores submitted recipients and HTML", async () => {
  const state = setup({ email: "owner@example.com" });
  const response: any = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await state.handler({ user: { id: "user-1", email: "owner@example.com" }, body: { to: "victim@example.com", html: "<img src=x onerror=alert(1)>" } }, response);

  assert.equal(state.registeredPath, "/api/send-email/test");
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].purpose, "transactional");
  assert.equal(state.sent[0].message.to, "owner@example.com");
  assert.equal(state.sent[0].message.subject, "Bennie Studio transactional email test");
  assert.doesNotMatch(state.sent[0].message.html, /victim@example\.com|onerror/);
  assert.equal(response.body.success, true);
});

test("email test denies unsupported roles and malformed authenticated emails", async () => {
  const unsupported = setup({ role: "client", email: "client@example.com" });
  const denied: any = { status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await unsupported.handler({ user: { id: "user-2", email: "client@example.com" } }, denied);
  assert.equal(denied.statusCode, 403);
  assert.equal(unsupported.sent.length, 0);

  const malformed = setup({ email: "not-an-email" });
  const rejected: any = { status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await malformed.handler({ user: { id: "user-3", email: "not-an-email" } }, rejected);
  assert.equal(rejected.statusCode, 403);
  assert.equal(malformed.sent.length, 0);
});

test("email test denies disabled staff profiles before sending", async () => {
  const state = setup({ role: "super_admin", disabled: true, email: "admin@example.com" });
  const response: any = { status(code: number) { this.statusCode = code; return this; }, json(body: any) { this.body = body; return this; } };
  await state.handler({ user: { id: "disabled-admin", email: "admin@example.com" } }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(state.sent, []);
});

test("email test applies a low per-user rate limit and is registered by the API", () => {
  const state = setup();
  assert.equal(state.rateLimitOptions.windowMs, 600_000);
  assert.equal(state.rateLimitOptions.max, 3);
  assert.equal(state.rateLimitOptions.key({ user: { id: "user-4" } }), "user-4");
  assert.match(readFileSync("api/index.ts", "utf8"), /registerEmailTestRoutes\(\{ app, authenticate, rateLimit, getProfileForUser, EMAIL_SCHEMA, sendConfiguredEmail \}\)/);
  assert.match(readFileSync("src/services/emailService.ts", "utf8"), /\/api\/send-email\/test/);
});
