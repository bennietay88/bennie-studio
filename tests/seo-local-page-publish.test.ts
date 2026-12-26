import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerSeoCustomerRoutes } from "../server/seo/customerRoutes.ts";

const pageId = "20000000-0000-4000-8000-000000000001";
const businessId = "30000000-0000-4000-8000-000000000001";
const websiteId = "40000000-0000-4000-8000-000000000001";

function setup(options: { websiteStatus?: string; collision?: boolean } = {}) {
  const page: any = {
    id: pageId, business_id: businessId, status: "draft", slug: "web-design-petaling-jaya",
    duplicate_risk: "low", suggestions: [], h1: "Website Design in Petaling Jaya",
    seo_title: "Website Design Petaling Jaya | Example", meta_description: "A local website design service.",
    focus_keyword: "website design Petaling Jaya", supporting_keywords: ["web designer Petaling Jaya"],
    schema_json: { "@context": "https://schema.org", "@type": "LocalBusiness", name: "Example", areaServed: ["Petaling Jaya"] },
    sections: [{ heading: "Local website design", content: "We help businesses create clear, useful websites." }],
    faqs: [{ question: "How do I start?", answer: "Contact our team for a consultation." }],
  };
  const website: any = {
    id: websiteId, business_id: businessId, status: options.websiteStatus || "published",
    updated_at: "2026-12-01T00:00:00.000Z",
    pages: options.collision ? [{ id: "existing-page", title: "Existing", slug: page.slug, sections: [] }] : [],
    seo: {}, is_primary: true, is_internal_pilot: false, archived_at: null,
  };
  const routes = new Map<string, Function[]>();
  const app: any = {
    get(path: string, ...handlers: Function[]) { routes.set(`GET ${path}`, handlers); },
    post(path: string, ...handlers: Function[]) { routes.set(`POST ${path}`, handlers); },
    delete(path: string, ...handlers: Function[]) { routes.set(`DELETE ${path}`, handlers); },
  };
  const supabaseAdmin: any = {
    from(table: string) {
      let operation = "read";
      let values: any = null;
      const filters: Record<string, any> = {};
      const query: any = {
        select() { return query; },
        update(next: any) { operation = "update"; values = next; return query; },
        insert() { operation = "insert"; return query; },
        eq(key: string, value: any) { filters[key] = value; return query; },
        is() { return query; },
        order() { return query; },
        limit() { return query; },
        maybeSingle: async () => {
          if (operation === "update" && table === "websites") {
            if (filters.id === websiteId && filters.business_id === businessId && filters.updated_at === website.updated_at) {
              Object.assign(website, values);
              return { data: { id: websiteId, updated_at: values.updated_at }, error: null };
            }
            return { data: null, error: null };
          }
          if (table === "local_seo_pages") return { data: page, error: null };
          if (table === "websites") return { data: website, error: null };
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          if (operation === "update" && table === "local_seo_pages") Object.assign(page, values);
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  registerSeoCustomerRoutes({
    app, authenticate: (_req: any, _res: any, next: any) => next(),
    rateLimit: () => (_req: any, _res: any, next: any) => next(),
    UUID_SCHEMA: z.string().uuid(), supabaseAdmin,
    assertBusinessRoleAccess: async () => undefined,
    handleAccessError: (_res: any, error: any) => error,
    safeErrorMessage: (error: any) => String(error?.message || error),
    loadSeoWorkspace: async () => ({}), resolveSeoAccess: async () => ({}),
    createAsyncJob: async () => ({}), publishJobToQstash: async () => ({ published: false }),
    processQueuedJob: async () => ({}),
  });
  const response = () => {
    const res: any = { statusCode: 200 };
    res.status = (status: number) => { res.statusCode = status; return res; };
    res.json = (body: any) => { res.body = body; return res; };
    return res;
  };
  return { page, website, handler: routes.get("POST /api/seo/local-pages/:pageId/publish")!.at(-1)!, response };
}

test("publishing writes a real page to the live website and records publication", async () => {
  const ctx = setup();
  const res = ctx.response();
  await ctx.handler({ params: { pageId }, user: { id: "50000000-0000-4000-8000-000000000001" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.url, "/web-design-petaling-jaya");
  assert.equal(ctx.website.pages.length, 1);
  assert.equal(ctx.website.pages[0].sections[0].type, "hero");
  assert.equal(ctx.website.pages[0].sections[0].content.headline, "Website Design in Petaling Jaya");
  assert.equal(ctx.website.pages[0].sections[1].type, "text_content");
  assert.equal(ctx.website.pages[0].sections[2].settings.variant, "source_faq");
  assert.equal(ctx.website.pages[0].seo.structuredData["@type"], "LocalBusiness");
  assert.equal(ctx.page.status, "published");
});

test("publishing refuses to alter a non-live website", async () => {
  const ctx = setup({ websiteStatus: "draft" });
  const res = ctx.response();
  await ctx.handler({ params: { pageId }, user: { id: "50000000-0000-4000-8000-000000000001" } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(ctx.website.pages.length, 0);
});

test("publishing refuses to overwrite an existing website slug", async () => {
  const ctx = setup({ collision: true });
  const res = ctx.response();
  await ctx.handler({ params: { pageId }, user: { id: "50000000-0000-4000-8000-000000000001" } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(ctx.website.pages.length, 1);
});
