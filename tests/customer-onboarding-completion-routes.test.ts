import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerCustomerOnboardingCompletionRoutes } from "../server/customerOnboardingCompletionRoutes.js";

const api = readFileSync("api/index.ts", "utf8");

const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";
const WEBSITE_ID = "20000000-0000-4000-8000-000000000002";

function setup(options: { accessError?: string; websiteBelongsToBusiness?: boolean; proposalBusinessId?: string | null; proposalEmail?: string } = {}) {
  const routes = new Map<string, any[]>();
  const queries: any[] = [];
  const app = { post(path: string, ...handlers: any[]) { routes.set(`POST ${path}`, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [] };
      queries.push(query);
      query.select = (columns: string) => { query.columns = columns; return query; };
      query.eq = (field: string, value: unknown) => { query.filters.push([field, value]); return query; };
      query.is = (field: string, value: unknown) => { query.filters.push([field, value]); return query; };
      query.single = async () => table === "businesses"
        ? { data: { id: BUSINESS_ID, name: "Example", plan: "business", commercial_product_slug: "managed-website", subscription_status: "active", stripe_customer_id: "cus_test", stripe_subscription_id: "sub_test" }, error: null }
        : { data: null, error: null };
      query.maybeSingle = async () => {
        if (table === "websites" && options.websiteBelongsToBusiness) {
          return { data: { id: WEBSITE_ID, business_id: BUSINESS_ID }, error: null };
        }
        if (table === "proposals" && options.proposalBusinessId !== undefined && query.columns === "id,business_id,accepted_email,leads(email)") {
          const email = options.proposalEmail || "customer@example.com";
          return { data: { id: "30000000-0000-4000-8000-000000000003", business_id: options.proposalBusinessId, accepted_email: email, leads: { email } }, error: null };
        }
        return { data: null, error: null };
      };
      return query;
    },
  };
  registerCustomerOnboardingCompletionRoutes({
    app: app as any,
    authenticate: "authenticated",
    rateLimit: () => "rate-limited" as any,
    getClientIp: () => "127.0.0.1",
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    uuidSchema: z.string().uuid(),
    assertBusinessAdminAccess: async () => {
      if (options.accessError) throw new Error(options.accessError);
    },
    supabaseAdmin,
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
  });
  return { routes, queries };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: any) { out.body = body; return this; },
  };
  return { out, res };
}

const body = { businessId: BUSINESS_ID, websiteId: WEBSITE_ID, planId: "business" };

test("customer onboarding completion is authenticated, rate-limited and registered by the API", async () => {
  assert.match(api, /registerCustomerOnboardingCompletionRoutes\(/);
  assert.match(api, /customerOnboardingCompletionRoutes\.js/);
  const state = setup();
  const handlers = state.routes.get("POST /api/onboarding/complete")!;
  assert.equal(handlers[0], "authenticated");
  assert.equal(handlers[1], "rate-limited");
  assert.equal(typeof handlers.at(-1), "function");
});

test("customer onboarding completion denies cross-tenant callers before database reads", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("POST /api/onboarding/complete")!.at(-1)({ user: { id: "user-1" }, body }, res);
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.queries, []);
});

test("customer onboarding completion rejects a website outside the authorized business before handoff", async () => {
  const state = setup({ websiteBelongsToBusiness: false });
  const { out, res } = response();
  await state.routes.get("POST /api/onboarding/complete")!.at(-1)({ user: { id: "user-1" }, body }, res);
  assert.equal(out.statusCode, 404);
  assert.equal(out.body.code, "WEBSITE_BUSINESS_MISMATCH");
  assert.deepEqual(state.queries.map((query) => query.table), ["businesses", "websites"]);
});

test("customer onboarding checks proposal ownership before reading its payment configuration", async () => {
  const otherBusinessId = "40000000-0000-4000-8000-000000000004";
  const state = setup({ websiteBelongsToBusiness: true, proposalBusinessId: otherBusinessId });
  const { out, res } = response();
  await state.routes.get("POST /api/onboarding/complete")!.at(-1)({
    user: { id: "user-1", email: "customer@example.com" },
    body: { ...body, proposalId: "30000000-0000-4000-8000-000000000003" },
  }, res);
  assert.equal(out.statusCode, 403);
  assert.equal(out.body.code, "PROPOSAL_BUSINESS_MISMATCH");
  const proposalReads = state.queries.filter((query) => query.table === "proposals");
  assert.equal(proposalReads.length, 1);
  assert.equal(proposalReads[0].columns, "id,business_id,accepted_email,leads(email)");
});

test("unclaimed proposals must match the signed-in customer before configuration is read", async () => {
  const state = setup({ websiteBelongsToBusiness: true, proposalBusinessId: null, proposalEmail: "another@example.com" });
  const { out, res } = response();
  await state.routes.get("POST /api/onboarding/complete")!.at(-1)({
    user: { id: "user-1", email: "customer@example.com" },
    body: { ...body, proposalId: "30000000-0000-4000-8000-000000000003" },
  }, res);
  assert.equal(out.statusCode, 403);
  assert.equal(out.body.code, "PROPOSAL_CUSTOMER_MISMATCH");
  const proposalReads = state.queries.filter((query) => query.table === "proposals");
  assert.equal(proposalReads.length, 1);
  assert.equal(proposalReads[0].columns, "id,business_id,accepted_email,leads(email)");
});
