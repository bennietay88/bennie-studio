import assert from "node:assert/strict";
import test from "node:test";
import { registerProspectConversionRoutes } from "../server/prospectConversionRoutes.js";

const prospectId = "10000000-0000-4000-8000-000000000001";

function setup(options: { role?: string; validId?: boolean } = {}) {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  let profileReads = 0;
  let validationCalls = 0;
  const databaseReads: string[] = [];
  const chain: any = {
    default: () => chain,
    optional: () => chain,
    nullable: () => chain,
    strict: () => chain,
    trim: () => chain,
    min: () => chain,
    max: () => chain,
    int: () => chain,
    finite: () => chain,
    email: () => chain,
    uuid: () => chain, regex: () => chain,
  };
  const z = {
    object: () => chain,
    enum: () => chain,
    number: () => chain,
    string: () => chain,
  };
  registerProspectConversionRoutes({
    app: { post(path: string, ...args: any[]) {
      assert.equal(path, "/api/admin/prospects/:prospectId/convert");
      assert.equal(args[0], "authenticate");
      handler = args.at(-1);
    } } as any,
    authenticate: "authenticate",
    UUID_SCHEMA: { safeParse: (value: string) => ({ success: options.validId !== false && value === prospectId }) },
    validateBody: () => { validationCalls++; return { productSlug: "managed-website", market: "MY", setupFee: 0, recurringFee: 0 }; },
    z,
    getProfileForUser: async () => { profileReads++; return { role: options.role || "business_admin", status: "active" }; },
    canManageSalesOperations: (profile: any) => profile.role === "super_admin" && profile.status === "active",
    supabaseAdmin: { from(table: string) { databaseReads.push(table); throw new Error("database should not be accessed"); } },
    salesRecordId: (key: string) => key,
    normalizeSalesEmail: () => null,
    deliverCustomerOnboardingInvite: async () => { throw new Error("invite should not be sent"); },
    customerOnboardingUrl: () => "https://app.example.test/signup",
  });
  assert.ok(handler);
  return { handler: handler!, get profileReads() { return profileReads; }, get validationCalls() { return validationCalls; }, databaseReads };
}

async function invoke(handler: (req: any, res: any) => Promise<any>, id = prospectId) {
  const response: { statusCode: number; body?: any } = { statusCode: 200 };
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: any) { response.body = body; return this; },
  };
  await handler({ params: { prospectId: id }, user: { id: "actor-1" } }, res);
  return response;
}

test("prospect conversion rejects invalid IDs before validation or profile reads", async () => {
  const context = setup({ validId: false });
  const response = await invoke(context.handler, "invalid");
  assert.equal(response.statusCode, 400);
  assert.equal(context.validationCalls, 0);
  assert.equal(context.profileReads, 0);
  assert.deepEqual(context.databaseReads, []);
});

test("prospect conversion denies callers without sales access before database access", async () => {
  const context = setup({ role: "business_admin" });
  const response = await invoke(context.handler);
  assert.equal(response.statusCode, 403);
  assert.equal(context.validationCalls, 1);
  assert.equal(context.profileReads, 1);
  assert.deepEqual(context.databaseReads, []);
});
