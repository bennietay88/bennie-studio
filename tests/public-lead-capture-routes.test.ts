import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { buildPublicLeadNotificationEmail, registerPublicLeadCaptureRoutes } from "../server/publicLeadCaptureRoutes.js";

function setup() {
  let handler: ((req: any, res: any) => Promise<any>) | undefined;
  const queries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];
  const app = { post(path: string, limiter: unknown, callback: typeof handler) {
    assert.equal(path, "/api/leads/submit");
    assert.equal(limiter, "rate-limited");
    handler = callback;
  } };
  const supabaseAdmin = { from(table: string) {
    const query: any = { table, filters: [] as Array<[string, unknown]>, inserted: false };
    queries.push(query);
    query.select = () => query;
    query.eq = (column: string, value: unknown) => { query.filters.push([column, value]); return query; };
    query.order = () => query;
    query.limit = () => query;
    query.insert = () => { query.inserted = true; return query; };
    query.then = (resolve: any, reject: any) => Promise.resolve({ data: table === "websites" ? [{ id: "draft-site", status: "draft", is_primary: true }] : null, error: null }).then(resolve, reject);
    return query;
  } };
  registerPublicLeadCaptureRoutes({
    app,
    rateLimit: () => "rate-limited",
    validateBody: () => ({ businessId: "10000000-0000-4000-8000-000000000001", websiteId: "20000000-0000-4000-8000-000000000002", name: "Ada", email: "ada@example.com", message: "Hello" }),
    z,
    UUID_SCHEMA: z.string().uuid(),
    TEXT_SCHEMA: z.string().trim().min(1).max(500),
    EMAIL_SCHEMA: z.string().email(),
    OPTIONAL_TEXT_SCHEMA: z.string().optional().nullable(),
    supabaseAdmin,
    choosePrimaryWebsite: (sites: any[]) => sites[0],
    normalizeAffiliateReferralCode: (value: string) => value,
    sendConfiguredEmail: async () => { throw new Error("email must not send for an unpublished site"); },
  });
  assert.ok(handler);
  return { handler: handler!, queries };
}

async function invoke(handler: (req: any, res: any) => Promise<any>) {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  await handler({ get: () => null }, res);
  return out;
}

test("public lead capture rejects non-published websites before lead insertion or email", async () => {
  const state = setup();
  const response = await invoke(state.handler);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { error: "Website preview not found" });
  const siteQuery = state.queries.find((query) => query.table === "websites");
  assert.ok(siteQuery?.filters.some(([column, value]) => column === "business_id" && value === "10000000-0000-4000-8000-000000000001"));
  assert.ok(siteQuery?.filters.some(([column, value]) => column === "id" && value === "20000000-0000-4000-8000-000000000002"));
  assert.equal(state.queries.some((query) => query.table === "leads"), false);
});

test("public lead email escapes submitted HTML and strips subject line breaks", () => {
  const email = buildPublicLeadNotificationEmail({
    ownerName: "<script>owner</script>",
    businessName: "<img src=x onerror=alert(1)>",
    name: "<svg onload=alert(1)>\r\nBcc: attacker@example.com",
    email: "<script>lead@example.com</script>",
    phone: "<b>123</b>",
    message: "<script>alert(1)</script>\nsecond line",
  });
  assert.doesNotMatch(email.subject, /[\r\n]/);
  assert.doesNotMatch(email.html, /<script|<img|<svg/i);
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;<br\/>second line/);
  assert.match(email.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("public lead capture route is connected from the API composition root", () => {
  const api = readFileSync("api/index.ts", "utf8");
  assert.match(api, /registerPublicLeadCaptureRoutes\(/);
});
