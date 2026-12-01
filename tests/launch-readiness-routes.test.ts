import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerLaunchReadinessRoutes } from "../server/launchReadinessRoutes.js";

const api = readFileSync("api/index.ts", "utf8");
const BUSINESS_ID = "10000000-0000-4000-8000-000000000001";

function setup(options: { accessError?: string } = {}) {
  const routes = new Map<string, any[]>();
  const reads: string[] = [];
  const fetches: string[] = [];
  const app = { get(path: string, ...handlers: any[]) { routes.set(`GET ${path}`, handlers); } };
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { table };
      query.select = () => query;
      query.eq = () => query;
      query.order = () => query;
      query.limit = () => query;
      query.maybeSingle = async () => { reads.push(table); return { data: null, error: null }; };
      return query;
    },
  };
  registerLaunchReadinessRoutes({
    app: app as any,
    authenticate: "authenticated",
    uuidSchema: z.string().uuid(),
    assertBusinessRoleAccess: async () => { if (options.accessError) throw new Error(options.accessError); },
    supabaseAdmin,
    handleAccessError: (res: any, error: any) => res.status(403).json({ error: error.message }),
    normalizeDomainInput: (domain: string) => domain.toLowerCase(),
    publicAppUrl: () => "https://studio.example.test",
    fetchAuditResource: async (url: string) => { fetches.push(url); throw new Error("unexpected live crawl"); },
    runFinalLaunchCrawler: async () => ({ pass: false, pageCount: 0, resourceCount: 0, discoveredResourceCount: 0, truncated: false, brokenLinks: [], brokenImages: [], navigationIssues: [], uncertainResources: [] }),
  });
  return { routes, reads, fetches };
}

function response() {
  const out: any = { statusCode: 200 };
  const res = { status(code: number) { out.statusCode = code; return this; }, json(body: any) { out.body = body; return this; } };
  return { out, res };
}

test("launch readiness route is connected through the API composition root", () => {
  assert.match(api, /registerLaunchReadinessRoutes\(/);
  assert.match(api, /launchReadinessRoutes\.js/);
  const state = setup();
  assert.equal(state.routes.get("GET /api/admin/businesses/:businessId/launch-readiness")?.[0], "authenticated");
});

test("launch readiness denies unauthorized callers before tenant reads or public fetches", async () => {
  const state = setup({ accessError: "FORBIDDEN_BUSINESS_ACCESS" });
  const { out, res } = response();
  await state.routes.get("GET /api/admin/businesses/:businessId/launch-readiness")!.at(-1)(
    { user: { id: "foreign-user" }, params: { businessId: BUSINESS_ID }, query: { preflight: "false" } },
    res,
  );
  assert.equal(out.statusCode, 403);
  assert.deepEqual(state.reads, []);
  assert.deepEqual(state.fetches, []);
});
