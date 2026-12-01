import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerEmailProviderRoutes } from "../server/emailProviderRoutes.js";

test("disabled super-admin is denied before email provider configuration access", async () => {
  const routes: Array<{ path: string; handlers: any[] }> = [];
  const app: any = {};
  for (const method of ["get", "put", "post", "delete"]) {
    app[method] = (path: string, ...handlers: any[]) => routes.push({ path, handlers });
  }
  let providerReads = 0;
  registerEmailProviderRoutes({
    app,
    authenticate: () => undefined,
    supabaseAdmin: { from() { providerReads++; throw new Error("unexpected provider settings read"); }, rpc() { providerReads++; throw new Error("unexpected provider RPC"); } },
    getProfileForUser: async () => { throw new Error("ACCOUNT_DISABLED"); },
    refreshPlatformSettings: async () => { providerReads++; },
    getPlatformSettings: () => ({}),
    clearResendConfigCache: () => { providerReads++; },
    loadHostingerSettings: async () => { providerReads++; return {}; },
    uuidSchema: z.string().uuid(),
  });

  const statusRoute = routes.find((route) => route.path === "/api/admin/email-providers/status");
  assert.ok(statusRoute);
  const result: { status?: number } = {};
  const res = {
    status(code: number) { result.status = code; return this; },
    json() { return this; },
  };
  await statusRoute.handlers.at(-1)({ user: { id: "disabled-admin" } }, res);
  assert.equal(result.status, 403);
  assert.equal(providerReads, 0);
});
