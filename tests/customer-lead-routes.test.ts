import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerLeadRoutes } from "../server/customerLeadRoutes.js";

function setup(accessError?: string) {
  let registeredPath = "";
  let handler: ((req: any, res: any) => Promise<unknown>) | undefined;
  let access: any;
  let inserted: any;
  let middleware: any[] = [];
  const app = { post(path: string, ...args: any[]) { registeredPath = path; handler = args.at(-1); middleware = args.slice(0, -1); } };
  const rateLimit = (options: any) => { access = options; return "rate-limited"; };
  const deps = {
    app,
    authenticate: "authenticated",
    rateLimit,
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    z,
    UUID_SCHEMA: z.string().uuid(),
    TEXT_SCHEMA: z.string().trim().min(1).max(500),
    EMAIL_SCHEMA: z.string().email(),
    supabaseAdmin: { from(table: string) {
      assert.equal(table, "leads");
      return {
        insert(row: any) { inserted = row; return this; },
        select() { return this; },
        single: async () => ({ data: { id: "lead-1" }, error: null }),
      };
    } },
    assertBusinessRoleAccess: async (...args: any[]) => {
      if (accessError) throw new Error(accessError);
      assert.deepEqual(args, ["user-1", "10000000-0000-4000-8000-000000000001", {
        customerRoles: ["business_admin", "staff"],
        platformPermissions: ["delivery"],
      }]);
    },
    handleAccessError: (res: any, error: any) => res.status(error.message === "BUSINESS_NOT_FOUND" ? 404 : 403).json({ error: error.message }),
  };
  registerCustomerLeadRoutes(deps);
  return { get registeredPath() { return registeredPath; }, get handler() { return handler!; }, get middleware() { return middleware; }, get access() { return access; }, get inserted() { return inserted; } };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

test("manual lead creation authenticates and writes only after tenant access succeeds", async () => {
  const state = setup();
  const { out, res } = response();
  await state.handler({ user: { id: "user-1" }, body: {
    businessId: "10000000-0000-4000-8000-000000000001",
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "+60123456789",
    message: "Please call me.",
  } }, res);

  assert.equal(state.registeredPath, "/api/business/leads");
  assert.equal(state.middleware[0], "authenticated");
  assert.equal(state.middleware[1], "rate-limited");
  assert.deepEqual(state.inserted, {
    business_id: "10000000-0000-4000-8000-000000000001",
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "+60123456789",
    message: "Please call me.",
    source: "manual_entry",
    status: "new",
  });
  assert.equal(out.statusCode, 201);
  assert.deepEqual(out.body, { success: true, leadId: "lead-1" });
});

test("manual lead creation denies cross-tenant access before database writes", async () => {
  const state = setup("FORBIDDEN_BUSINESS_ACCESS");
  const { out, res } = response();
  await state.handler({ user: { id: "user-1" }, body: {
    businessId: "10000000-0000-4000-8000-000000000001",
    name: "Ada Lovelace",
    email: "ada@example.com",
  } }, res);

  assert.equal(out.statusCode, 403);
  assert.equal(state.inserted, undefined);
});

test("CRM uses the authenticated manual lead route instead of public website capture", () => {
  const source = readFileSync("src/components/LeadCRM.tsx", "utf8");
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(source, /fetchAllSupabaseRows\(\(\)\s*=>/);
  assert.match(source, /\.order\("created_at", \{ ascending: false \}\)\s*\.order\("id", \{ ascending: true \}\)/);
  assert.match(source, /fetch\("\/api\/business\/leads"/);
  assert.match(source, /Authorization: `Bearer \$\{session\?\.access_token/);
  assert.match(api, /registerCustomerLeadRoutes\(\{/);
});
