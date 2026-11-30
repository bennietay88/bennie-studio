import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerWebsiteHealthRoutes } from "../server/websiteHealthRoutes.js";

const api = readFileSync("api/index.ts", "utf8");
const route = readFileSync("server/websiteHealthRoutes.ts", "utf8");
const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";

function setup(options: { accessError?: string; business?: any; website?: any; project?: any } = {}) {
  const routes = new Map<string, any[]>();
  const reads: string[] = [];
  const safeFetches: any[] = [];
  const app = { get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table };
      query.select = () => query;
      query.eq = () => query;
      query.order = () => query;
      query.limit = () => query;
      query.single = async () => { reads.push(table); return { data: options.business || null, error: null }; };
      query.maybeSingle = async () => {
        reads.push(table);
        return { data: table === "websites" ? options.website || null : options.project || null, error: null };
      };
      return query;
    },
  };
  registerWebsiteHealthRoutes({
    app: app as any,
    authenticate: "authenticated",
    rateLimit: () => "rate-limited" as any,
    getClientIp: () => "127.0.0.1",
    uuidSchema: z.string().uuid(),
    assertBusinessRoleAccess: async () => { if (options.accessError) throw new Error(options.accessError); },
    supabaseAdmin,
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    normalizeDomainInput: (domain: string) => domain.toLowerCase(),
    publicAppUrl: () => "https://studio.example.test",
    fetchAuditResource: async (url: string, method: string, budgetMs: number) => {
      safeFetches.push([url, method, budgetMs]);
      throw new Error("PRIVATE_AUDIT_URL");
    },
    safeErrorMessage: () => "Public health target was rejected.",
  });
  return { routes, reads, safeFetches };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

test("website health is registered with the existing authentication and rate limit", () => {
  assert.match(api, /registerWebsiteHealthRoutes\(/);
  assert.match(api, /websiteHealthRoutes\.js/);
  const state = setup();
  const handlers = state.routes.get("GET /api/website-health")!;
  assert.equal(handlers[0], "authenticated");
  assert.equal(handlers[1], "rate-limited");
});

test("website health rejects unauthorized callers before database reads or network access", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("GET /api/website-health")!.at(-1)(
    { user: { id: "foreign-user" }, query: { businessId: BUSINESS_ID } },
    res,
  );
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.reads, []);
  assert.deepEqual(state.safeFetches, []);
});

test("website health routes custom-domain requests through the SSRF-safe fetch budget", async () => {
  const state = setup({
    business: { id: BUSINESS_ID, custom_domain: "client.example", custom_domain_status: "connected" },
    website: { id: "20000000-0000-4000-8000-000000000002", status: "published", seo: {} },
  });
  const { out, res } = response();
  await state.routes.get("GET /api/website-health")!.at(-1)(
    { user: { id: "owner-user" }, query: { businessId: BUSINESS_ID } },
    res,
  );
  assert.equal(out.statusCode, 200);
  assert.deepEqual(state.safeFetches, [["https://client.example", "GET", 8000]]);
  assert.equal(out.body.reachable, false);
  assert.equal(out.body.error, "Public health target was rejected.");
  assert.match(route, /fetchAuditResource\(publicUrl, "GET", 8000\)/);
  assert.doesNotMatch(route, /await fetch\(publicUrl/);
});
