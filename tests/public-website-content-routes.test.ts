import assert from "node:assert/strict";
import test from "node:test";
import { registerCustomDomainResolveRoutes } from "../server/customDomainResolveRoutes.ts";
import type { PublishedWebsiteCache } from "../server/publishedWebsiteCache.ts";

const businessId = "20000000-0000-4000-8000-000000000001";
const websiteId = "30000000-0000-4000-8000-000000000001";

function setup() {
  const routes = new Map<string, Function[]>();
  const queries: Array<{ table: string; fields: string }> = [];
  let owner: any = { id: businessId, name: "Example", status: "active", subscription_status: "active" };
  let version = "2026-11-29T10:00:00.000Z";
  let siteBusinessId = businessId;
  let slug = "customer-site";
  let fullReads = 0;
  const site = () => ({
    id: websiteId, business_id: siteBusinessId, status: "published", is_primary: true,
    is_internal_pilot: false, archived_at: null, updated_at: version, slug,
    theme: { color: "blue" }, pages: [{ title: "Home" }], seo: { title: "Example" },
  });
  const supabaseAdmin = {
    from(table: string) {
      const query: any = { fields: "" };
      query.select = (fields: string) => { query.fields = fields; queries.push({ table, fields }); return query; };
      for (const method of ["eq", "is", "order", "limit", "in"]) query[method] = () => query;
      query.maybeSingle = async () => {
        if (table === "businesses") return { data: owner, error: null };
        if (query.fields.includes("pages")) fullReads++;
        return { data: site(), error: null };
      };
      query.then = (resolve: any, reject: any) => Promise.resolve({ data: [site()], error: null }).then(resolve, reject);
      return query;
    },
    rpc: async () => ({ data: true, error: null }),
  };
  const entries = new Map<string, string>();
  const cache: PublishedWebsiteCache = {
    async get(key) { return entries.get(key) ?? null; },
    async set(key, value) { entries.set(key, value); },
  };
  const rateLimitConfigs: any[] = [];
  const app: any = { get(path: string, ...handlers: Function[]) { routes.set(path, handlers); } };
  registerCustomDomainResolveRoutes(app, supabaseAdmin, {
    cache,
    rateLimit: (config) => { rateLimitConfigs.push(config); return (_req: any, _res: any, next: any) => next(); },
  });
  const response = () => {
    const result: any = { headers: {}, statusCode: 200 };
    result.setHeader = (name: string, value: string) => { result.headers[name] = value; return result; };
    result.status = (status: number) => { result.statusCode = status; return result; };
    result.json = (body: any) => { result.body = body; return result; };
    return result;
  };
  return {
    routes, queries, rateLimitConfigs, response,
    get fullReads() { return fullReads; },
    setOwner(value: any) { owner = value; },
    setVersion(value: string) { version = value; },
    setSiteBusinessId(value: string) { siteBusinessId = value; },
    setSlug(value: string) { slug = value; },
  };
}

test("public published website content is read through a tenant/version cache", async () => {
  const ctx = setup();
  const [rateLimit, handler] = ctx.routes.get("/api/public/websites/:businessId")!;
  assert.ok(ctx.rateLimitConfigs.some((config) => config.keyPrefix === "public-website-content"));
  const first = ctx.response();
  await handler({ params: { businessId } }, first);
  const second = ctx.response();
  await handler({ params: { businessId } }, second);
  assert.equal(first.statusCode, 200);
  assert.deepEqual(first.body.website.pages, [{ title: "Home" }]);
  assert.deepEqual(second.body, first.body);
  assert.equal(first.headers["Cache-Control"], "private, no-store");
  assert.equal(ctx.fullReads, 1);
  assert.ok(ctx.queries.some(({ table, fields }) => table === "websites" && fields.includes("updated_at")));
  assert.equal(typeof rateLimit, "function");
});

test("current eligibility is checked before cached content is returned", async () => {
  const ctx = setup();
  const handler = ctx.routes.get("/api/public/websites/:businessId")![1];
  const first = ctx.response();
  await handler({ params: { businessId } }, first);
  ctx.setOwner({ id: businessId, name: "Example", status: "suspended", subscription_status: "active" });
  const denied = ctx.response();
  await handler({ params: { businessId } }, denied);
  assert.equal(denied.statusCode, 404);
  assert.equal(ctx.fullReads, 1);
});

test("public content refuses a website row owned by another tenant", async () => {
  const ctx = setup();
  ctx.setSiteBusinessId("40000000-0000-4000-8000-000000000001");
  const handler = ctx.routes.get("/api/public/websites/:businessId")![1];
  const response = ctx.response();
  await handler({ params: { businessId } }, response);
  assert.equal(response.statusCode, 404);
  assert.equal(ctx.fullReads, 0);
});

test("website edits select a new versioned snapshot and malformed business IDs are rejected", async () => {
  const ctx = setup();
  const handler = ctx.routes.get("/api/public/websites/:businessId")![1];
  const first = ctx.response();
  await handler({ params: { businessId } }, first);
  ctx.setVersion("2026-11-29T10:01:00.000Z");
  const updated = ctx.response();
  await handler({ params: { businessId } }, updated);
  assert.equal(ctx.fullReads, 2);
  const invalid = ctx.response();
  await handler({ params: { businessId: "invalid" } }, invalid);
  assert.equal(invalid.statusCode, 400);
});

test("the legacy shareable prospect preview works without enabling unpaid customer websites", async () => {
  const ctx = setup();
  const handler = ctx.routes.get("/api/public/websites/:businessId")![1];
  ctx.setOwner({ id: businessId, name: "Prospect", status: "pending", subscription_status: "incomplete", lifecycle_stage: "prospect", custom_domain: null });
  ctx.setSlug("preview-campaign-42");
  const preview = ctx.response();
  await handler({ params: { businessId } }, preview);
  assert.equal(preview.statusCode, 200);

  ctx.setSlug("customer-site");
  const denied = ctx.response();
  await handler({ params: { businessId } }, denied);
  assert.equal(denied.statusCode, 404);
});
