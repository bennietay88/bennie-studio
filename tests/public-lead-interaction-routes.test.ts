import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerPublicLeadInteractionRoutes } from "../server/publicLeadInteractionRoutes.js";

function setup(siteStatus: string) {
  let handler: ((req: any, res: any) => Promise<unknown>) | undefined;
  const queries: any[] = [];
  const app = { post(path: string, limiter: any, callback: typeof handler) {
    assert.equal(path, "/api/leads/interaction");
    assert.equal(limiter, "rate-limited");
    handler = callback;
  } };
  const supabaseAdmin = { from(table: string) {
    const query: any = { table, filters: [], insertions: [] };
    queries.push(query);
    query.select = () => query;
    query.eq = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
    query.order = () => query;
    query.limit = () => query;
    query.maybeSingle = async () => ({ data: null, error: null });
    query.insert = (payload: any) => { query.insertions.push(payload); return query; };
    query.single = async () => ({ data: { id: "lead-1" }, error: null });
    query.then = (resolve: any, reject: any) => Promise.resolve({
      data: table === "websites" ? [{ id: "site-1", status: siteStatus, is_primary: true }] : null,
      error: null,
    }).then(resolve, reject);
    return query;
  } };
  registerPublicLeadInteractionRoutes({
    app,
    rateLimit: () => "rate-limited",
    validateBody: (schema: any, req: any) => schema.parse(req.body),
    z,
    UUID_SCHEMA: z.string().uuid(),
    OPTIONAL_TEXT_SCHEMA: z.string().max(5000).optional().nullable(),
    supabaseAdmin,
    choosePrimaryWebsite: (sites: any[]) => sites[0],
  });
  return { get handler() { return handler!; }, queries };
}

async function invoke(handler: (req: any, res: any) => Promise<unknown>, body: any) {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(value: any) { out.body = value; return this; } };
  await handler({
    body,
    ip: "203.0.113.10",
    headers: { "user-agent": "test-agent" },
    get: () => null,
  }, res);
  return out;
}

const baseBody = {
  businessId: "10000000-0000-4000-8000-000000000001",
  websiteId: "20000000-0000-4000-8000-000000000002",
  eventType: "nav_click",
  label: "Home",
  pagePath: "/",
};

test("public interactions reject non-published websites before recording any activity", async () => {
  const state = setup("draft");
  const response = await invoke(state.handler, baseBody);
  assert.equal(response.statusCode, 404);
  assert.equal(state.queries.some((query) => query.insertions.length), false);
  assert.ok(state.queries.find((query) => query.table === "websites")?.filters.some(([field, value]) => field === "business_id" && value === baseBody.businessId));
});

test("published interactions stay scoped to their tenant and create leads only for intent actions", async () => {
  const state = setup("published");
  const response = await invoke(state.handler, baseBody);
  assert.deepEqual(response.body, { success: true, leadId: null });
  assert.equal(state.queries.find((query) => query.table === "leads"), undefined);
  for (const query of state.queries.filter((entry) => ["page_views", "tracking_events"].includes(entry.table))) {
    assert.equal(query.insertions[0].business_id, baseBody.businessId);
    assert.equal(query.insertions[0].website_id, "site-1");
  }

  const intent = setup("published");
  const intentResponse = await invoke(intent.handler, { ...baseBody, eventType: "appointment_requested", name: "Ada", email: "ada@example.com" });
  assert.equal(intentResponse.body.leadId, "lead-1");
  assert.equal(intent.queries.filter((query) => query.table === "leads").reduce((count, query) => count + query.insertions.length, 0), 1);
});

test("public interaction handler is registered through the API root", () => {
  assert.match(readFileSync("api/index.ts", "utf8"), /registerPublicLeadInteractionRoutes\(\{/);
});
