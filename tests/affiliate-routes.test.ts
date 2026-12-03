import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerAffiliateRoutes } from "../server/affiliateRoutes.js";

const affiliateId = "10000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000002";

function setup(options: { insertError?: Error; payoutError?: Error; businessId?: string } = {}) {
  const routes = new Map<string, ((...args: any[]) => unknown)[]>();
  const queries: any[] = [];
  let payoutArgs: any;
  const app = {
    get(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`GET ${path}`, handlers); },
    post(path: string, ...handlers: ((...args: any[]) => unknown)[]) { routes.set(`POST ${path}`, handlers); },
  };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table, filters: [] };
      queries.push(query);
      query.select = (columns: string) => { query.columns = columns; return query; };
      query.eq = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
      query.is = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
      query.in = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
      query.maybeSingle = async () => table === "affiliates"
        ? { data: { id: affiliateId, uid: userId, business_id: options.businessId || null }, error: null }
        : { data: null, error: null };
      query.insert = async (values: unknown) => {
        query.inserted = values;
        return { error: options.insertError || null };
      };
      return query;
    },
    async rpc(name: string, args: unknown) {
      payoutArgs = { name, args };
      return options.payoutError
        ? { data: null, error: options.payoutError }
        : { data: [{ payout_id: "payout-1", amount: 125 }], error: null };
    },
  };
  registerAffiliateRoutes({
    app,
    supabaseAdmin,
    authenticate: "authenticate", 
    superAdminOnly: "super-admin",
    rateLimit: (settings: unknown) => ({ rateLimit: settings }),
    z,
    UUID_SCHEMA: z.string().uuid(),
  });
  return { routes, queries, getPayoutArgs: () => payoutArgs };
}

async function invoke(handler: (...args: any[]) => unknown, req: any) {
  const out: any = { statusCode: 200 };
  const res = {
    status(code: number) { out.statusCode = code; return this; },
    json(body: unknown) { out.body = body; return this; },
  };
  await handler(req, res);
  return out;
}

test("affiliate route registration applies public click limits and admin payout guards", () => {
  const { routes } = setup();
  const click = routes.get("POST /api/affiliate/track-click")!;
  const payout = routes.get("POST /api/affiliate/request-payout")!;
  const unpaid = routes.get("GET /api/admin/affiliates/unpaid-total")!;
  assert.equal((click[0] as any).rateLimit.keyPrefix, "affiliate-click");
  assert.equal(payout[0], "authenticate");
  assert.equal(unpaid[0], "authenticate");
  assert.equal(unpaid[1], "super-admin");
});

test("affiliate click tracking normalizes codes and records only safe source URLs", async () => {
  const state = setup();
  const response = await invoke(state.routes.get("POST /api/affiliate/track-click")![1], {
    body: { referralCode: "  ab c-123 ", visitorId: "visitor-1", sourceUrl: "javascript:alert(1)" },
    headers: { referer: "https://example.com/page?access_token=secret#section", "user-agent": "browser" },
  });
  assert.deepEqual(response.body, { success: true });
  const lookup = state.queries.find((query) => query.table === "affiliates");
  assert.ok(lookup.filters.some(([column, value]: [string, unknown]) => column === "referral_code" && value === "ABC-123"));
  const insert = state.queries.find((query) => query.inserted);
  assert.equal(insert.inserted.source_url, null);
  assert.equal(insert.inserted.metadata.referer, "https://example.com/page");
});

test("affiliate click tracking reports database failures instead of claiming success", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const state = setup({ insertError: new Error("write failed") });
  const response = await invoke(state.routes.get("POST /api/affiliate/track-click")![1], {
    body: { referralCode: "ABC-123" },
    headers: {},
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: "Affiliate click could not be recorded." });
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Affiliate click could not be recorded:", "write failed"]);
});

test("business affiliate clicks are scoped to the linked business and active affiliate", async () => {
  const businessId = "30000000-0000-4000-8000-000000000003";
  const state = setup({ businessId });
  const response = await invoke(state.routes.get("POST /api/affiliate/track-click")![1], {
    body: { referralCode: "BIZ-REF", businessId, visitorId: "visitor-1" },
    headers: {},
  });
  assert.deepEqual(response.body, { success: true });
  const lookup = state.queries.find((query) => query.table === "affiliates");
  assert.ok(lookup.filters.some(([column, value]: [string, unknown]) => column === "business_id" && value === businessId));
  assert.ok(lookup.filters.some(([column, value]: [string, unknown]) => column === "referral_code" && value === "BIZ-REF"));
  assert.ok(lookup.filters.some(([column, value]: [string, unknown]) => column === "status" && Array.isArray(value) && value.includes("active")));
});

test("payout requests use the authenticated user's affiliate and atomic RPC", async () => {
  const state = setup();
  const response = await invoke(state.routes.get("POST /api/affiliate/request-payout")![1], {
    body: { affiliateId },
    user: { id: userId },
  });
  assert.deepEqual(response.body, { success: true, payoutId: "payout-1", amount: 125 });
  const affiliateQuery = state.queries.find((query) => query.table === "affiliates");
  assert.ok(affiliateQuery.filters.some(([column, value]: [string, unknown]) => column === "uid" && value === userId));
  assert.ok(affiliateQuery.filters.some(([column, value]: [string, unknown]) => column === "id" && value === affiliateId));
  assert.deepEqual(state.getPayoutArgs(), {
    name: "request_affiliate_payout",
    args: { p_affiliate_id: affiliateId, p_user_id: userId },
  });
});
