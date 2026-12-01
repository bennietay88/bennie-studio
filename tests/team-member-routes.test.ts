import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { z } from "zod";
import { registerTeamMemberRoutes } from "../server/teamMemberRoutes.ts";

function setup(options: { callerRole?: string; accessError?: Error; callerError?: Error } = {}) {
  const routes: Array<{ path: string; handlers: any[] }> = [];
  const calls: string[] = [];
  const authenticate = () => undefined;
  const supabaseAdmin = {
    from(table: string) {
      calls.push(`from:${table}`);
      return {
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({ data: { id: "30000000-0000-4000-8000-000000000003", role: "platform_staff" } }),
        update(value: unknown) {
          calls.push(`update:${JSON.stringify(value)}`);
          return { eq: async () => ({ error: null }) };
        },
      };
    },
  };
  registerTeamMemberRoutes({
    app: {
      post: (path, ...handlers: any[]) => routes.push({ path, handlers }),
      patch: (path, ...handlers: any[]) => routes.push({ path, handlers }),
      delete: (path, ...handlers: any[]) => routes.push({ path, handlers }),
    } as any,
    authenticate,
    supabaseAdmin,
    validateBody: () => ({ permissions: ["delivery"] }),
    EMAIL_SCHEMA: z.string(),
    UUID_SCHEMA: z.string().uuid(),
    assertBusinessRoleAccess: async () => { if (options.accessError) throw options.accessError; },
    handleAccessError: (res: any, error: Error) => res.status(error.message === "ACCOUNT_DISABLED" ? 403 : 404).json({ error: error.message }),
    getServiceRoleKey: () => "",
    supabaseUrl: "https://example.supabase.co",
    createClient: () => ({}),
    safeErrorMessage: () => "error",
    getProfileForUser: async () => {
      if (options.callerError) throw options.callerError;
      return { role: options.callerRole ?? "super_admin", status: "active" };
    },
  });
  return { routes, calls, authenticate };
}

function response() {
  const state: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) { state.status = code; return this; },
    json(body: unknown) { state.body = body; return this; },
  };
  return { res, state };
}

test("team mutation routes register and scope business and platform permissions", async () => {
  const { routes, authenticate } = setup();
  assert.deepEqual(routes.map(({ path }) => path), [
    "/api/admin/create-member",
    "/api/admin/team-members/:memberId",
    "/api/admin/team-members/:memberId",
    "/api/admin/platform-staff/:memberId/permissions",
  ]);
  for (const route of routes) assert.equal(route.handlers[0], authenticate);
  const source = readFileSync(new URL("../server/teamMemberRoutes.ts", import.meta.url), "utf8");
  assert.equal((source.match(/assertBusinessRoleAccess\(/g) || []).length, 3);
  assert.match(source, /customerRoles: \["business_admin"\]/);
  assert.equal((source.match(/The final business admin/g) || []).length, 2);
  assert.match(source, /getServiceRoleKey\(\)/);

  const denied = setup({ callerRole: "platform_staff" });
  const deniedResponse = response();
  await denied.routes[3].handlers[1]({ params: { memberId: "30000000-0000-4000-8000-000000000003" }, user: { id: "caller" } }, deniedResponse.res);
  assert.equal(deniedResponse.state.status, 403);
  assert.deepEqual(denied.calls, []);

  const allowed = setup();
  const allowedResponse = response();
  await allowed.routes[3].handlers[1]({ params: { memberId: "30000000-0000-4000-8000-000000000003" }, user: { id: "caller" } }, allowedResponse.res);
  assert.deepEqual(allowedResponse.state.body, { success: true, permissions: ["delivery"] });
  assert.ok(allowed.calls.includes('update:{"staff_permissions":["delivery"]}'));
});

test("disabled business accounts and super-admin profiles receive 403 before team data access", async () => {
  const businessDisabled = setup({ accessError: new Error("ACCOUNT_DISABLED") });
  const createResponse = response();
  await businessDisabled.routes[0].handlers[1]({ params: {}, body: {}, user: { id: "caller" } }, createResponse.res);
  assert.equal(createResponse.state.status, 403);
  assert.deepEqual(businessDisabled.calls, []);

  const adminDisabled = setup({ callerError: new Error("ACCOUNT_DISABLED") });
  const permissionsResponse = response();
  await adminDisabled.routes[3].handlers[1]({ params: { memberId: "30000000-0000-4000-8000-000000000003" }, user: { id: "caller" } }, permissionsResponse.res);
  assert.equal(permissionsResponse.state.status, 403);
  assert.deepEqual(adminDisabled.calls, []);
});
