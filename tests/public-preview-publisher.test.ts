import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { registerPublicPreviewPublisherRoutes } from "../server/publicPreviewPublisherRoutes.ts";

const LEAD_ID = "e3fb1465-32a2-4ceb-b8cd-35a844fcf32a";
const NEW_BUSINESS_ID = "f440d21e-07ab-4c56-b438-3bb5134f6a33";
const NEW_WEBSITE_ID = "1b0b9ab0-b629-4fb5-b5ad-564d265e7a13";
const apiSource = readFileSync(new URL("../api/index.ts", import.meta.url), "utf8");
const routeSource = readFileSync(new URL("../server/publicPreviewPublisherRoutes.ts", import.meta.url), "utf8");

function createHarness(options: {
  lead?: any;
  existingBusiness?: any;
  businessLookupError?: any;
} = {}) {
  const registered = new Map<string, any[]>();
  const writes: Array<{ table: string; operation: string; payload: any }> = [];
  const calls: Array<{ table: string; operation: string }> = [];
  const supabaseAdmin = {
    from(table: string) {
      const builder: any = {
        select() { return this; },
        eq() { return this; },
        ilike() { return this; },
        order() { return this; },
        limit() { return this; },
        async maybeSingle() {
          calls.push({ table, operation: "maybeSingle" });
          if (table === "leads") return { data: options.lead || {
            id: LEAD_ID,
            name: "Aisha Tan",
            email: "aisha@example.com",
            phone: null,
            business_id: null,
            preview_id: "preview-1234",
            raw_fields: { businessName: "Aisha Clinic", industry: "Clinic" },
          }, error: null };
          if (table === "businesses") return { data: options.existingBusiness || null, error: options.businessLookupError || null };
          if (table === "websites") return { data: null, error: null };
          return { data: null, error: null };
        },
        insert(payload: any) {
          writes.push({ table, operation: "insert", payload });
          return { select() { return { single: async () => ({
            data: { id: table === "businesses" ? NEW_BUSINESS_ID : NEW_WEBSITE_ID }, error: null,
          }) }; } };
        },
        update(payload: any) {
          writes.push({ table, operation: "update", payload });
          return { eq: async () => ({ error: null }) };
        },
      };
      return builder;
    },
    async rpc() { return { error: null }; },
  };
  registerPublicPreviewPublisherRoutes({
    app: { post: (path: string, ...handlers: any[]) => { registered.set(path, handlers); } } as any,
    rateLimit: () => (_req: any, _res: any, next: () => void) => next(),
    getClientIp: () => "203.0.113.5",
    validateBody: (schema: any, req: any, res: any) => {
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid body" });
        return null;
      }
      return parsed.data;
    },
    z,
    uuidSchema: z.string().uuid(),
    emailSchema: z.string().email().max(254),
    supabaseAdmin,
    publicAppUrl: () => "https://app.example.test",
  });
  const handlers = registered.get("/api/public/preview-site") || [];
  const handler = handlers.at(-1);
  assert.equal(typeof handler, "function", "public preview publisher is registered");
  const invoke = async (body: Record<string, unknown>) => {
    const response: any = {
      statusCode: 200,
      body: null,
      status(code: number) { this.statusCode = code; return this; },
      json(payload: any) { this.body = payload; return this; },
    };
    await handler({ body }, response);
    return response;
  };
  return { invoke, writes, calls };
}

const validRequest = {
  previewId: "preview-1234",
  leadId: LEAD_ID,
  email: "aisha@example.com",
  website: { theme: { designProfile: "modern" }, pages: [{ title: "Home" }], seo: { title: "Aisha Clinic" } },
};

test("preview publishing requires a matching lead email and preview token before any writes", async () => {
  const harness = createHarness({ lead: {
    id: LEAD_ID, name: "Aisha", email: "aisha@example.com", business_id: null,
    preview_id: "another-preview", raw_fields: {},
  } });
  const response = await harness.invoke(validRequest);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "This preview could not be verified." });
  assert.equal(harness.writes.length, 0);
  assert.deepEqual(harness.calls, [{ table: "leads", operation: "maybeSingle" }]);
});

test("preview business lookup errors fail closed instead of creating duplicate prospect businesses", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const harness = createHarness({
    lead: {
      id: LEAD_ID, name: "Aisha", email: "aisha@example.com", business_id: "existing-business",
      preview_id: "preview-1234", raw_fields: {},
    },
    businessLookupError: new Error("database unavailable"),
  });
  const response = await harness.invoke(validRequest);
  assert.equal(response.statusCode, 500);
  assert.equal(harness.writes.some((write) => write.table === "businesses" && write.operation === "insert"), false);
  assert.equal(harness.writes.some((write) => write.table === "websites"), false);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Shareable preview persistence failed", "database unavailable"]);
});

test("owned business linked to a lead is never reused for a public preview", async () => {
  const harness = createHarness({
    lead: {
      id: LEAD_ID, name: "Aisha", email: "aisha@example.com", business_id: "customer-business",
      preview_id: "preview-1234", raw_fields: { businessName: "Aisha Clinic" },
    },
    existingBusiness: { id: "customer-business", owner_id: "real-customer" },
  });
  const response = await harness.invoke(validRequest);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.businessId, NEW_BUSINESS_ID);
  assert.equal(response.body.websiteId, NEW_WEBSITE_ID);
  assert.equal(response.body.noindex, true);
  const prospectBusiness = harness.writes.find((write) => write.table === "businesses" && write.operation === "insert");
  assert.ok(prospectBusiness);
  assert.equal(prospectBusiness.payload.owner_id, null);
  assert.equal(prospectBusiness.payload.subscription_status, "incomplete");
  assert.equal(prospectBusiness.payload.status, "pending");
  const website = harness.writes.find((write) => write.table === "websites" && write.operation === "insert");
  assert.equal(website?.payload.business_id, NEW_BUSINESS_ID);
  assert.equal(website?.payload.is_primary, true);
  assert.equal(website?.payload.generator_config?.sourcePreview, true);
  assert.equal(website?.payload.generator_config?.editableByCustomer, true);
  assert.equal(harness.writes.some((write) => write.table === "websites" && write.operation === "update" && write.payload.is_primary === false), true);
  assert.match(response.body.shareUrl, new RegExp(NEW_BUSINESS_ID));
});

test("preview route stays registered through the API composition root with its request budget", () => {
  assert.match(apiSource, /registerPublicPreviewPublisherRoutes\(\{/);
  assert.match(routeSource, /keyPrefix: "preview-site-burst-v3"/);
  assert.match(routeSource, /keyPrefix: "preview-site-lead-v3"/);
  assert.match(routeSource, /Buffer\.byteLength\(serialized, "utf8"\) > 400_000/);
  assert.match(routeSource, /\.eq\("id", body\.leadId\)\s*\.ilike\("email", body\.email\)/);
  assert.match(routeSource, /businessLookupError/);
});
