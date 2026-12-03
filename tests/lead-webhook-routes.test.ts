import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { z } from "zod";
import { canonicalWebhookPayload, registerLeadWebhookRoutes } from "../server/leadWebhookRoutes.js";
import { generateIntegrationApiKey, hashIntegrationApiKey, isValidIntegrationApiKey, matchesIntegrationApiKey } from "../server/integrationApiKey.js";

const businessId = "11111111-1111-4111-8111-111111111111";
const body = { name: "Ada Lovelace", email: "ada@example.com", phone: "+60123456789", message: "Please contact me" };

function setup(keyRecord: any = null, duplicate: "same" | "different" | null = null) {
  let handler: any;
  const tables: string[] = [];
  const filters: any[] = [];
  const writes: any[] = [];
  const app = { post: (_path: string, _limiter: any, route: any) => { handler = route; } };
  const supabaseAdmin = {
    from(table: string) {
      tables.push(table);
      const builder: any = {
        select: () => builder,
        eq(column: string, value: any) { filters.push({ table, column, value }); return builder; },
        single: async () => table === "api_keys"
          ? { data: keyRecord, error: keyRecord ? null : { message: "missing" } }
           : duplicate ? { data: null, error: { code: "23505" } } : { data: { id: "lead-1" }, error: null },
        maybeSingle: async () => ({ data: { id: "lead-1", integration_payload_digest: duplicate === "same" ? writes.find(w => w.table === "leads")?.value.integration_payload_digest : "different" }, error: null }),
        insert(value: any) { writes.push({ table, value }); return builder; },
        update(value: any) { writes.push({ table, value }); return builder; },
        then(resolve: (value: any) => unknown) { resolve({ error: null }); },
      };
      return builder;
    },
  };
  const rateLimit = (options: any) => { assert.equal(options.keyPrefix, "lead-webhook"); return "rate-limit"; };
  const validateBody = (schema: any, req: any, res: any) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid body" }); return null; }
    return parsed.data;
  };
  registerLeadWebhookRoutes({ app, rateLimit, validateBody, z, TEXT_SCHEMA: z.string().trim().min(1).max(200), EMAIL_SCHEMA: z.string().email(), OPTIONAL_TEXT_SCHEMA: z.string().max(1000).optional().nullable(), supabaseAdmin });
  const output: any = { statusCode: 200, body: null };
  const res: any = {
    status(code: number) { output.statusCode = code; return this; },
    json(value: any) { output.body = value; return this; },
  };
  return { tables, filters, writes, output, invoke: (req: any) => handler(req, res) };
}

test("integration API keys use the documented format and SHA-256 hashes", () => {
  const key = generateIntegrationApiKey();
  assert.match(key, /^gros_[a-f0-9]{12}\.[A-Za-z0-9_-]{32}$/);
  assert.equal(isValidIntegrationApiKey(key), true);
  assert.equal(isValidIntegrationApiKey(`${key}x`), false);
  const hash = hashIntegrationApiKey(key);
  assert.equal(hash.length, 64);
  assert.equal(matchesIntegrationApiKey(key, hash), true);
  assert.equal(matchesIntegrationApiKey(key, "f".repeat(64)), false);
  assert.equal(matchesIntegrationApiKey(key, "malformed"), false);
  assert.match(readFileSync("server/integrationApiKey.ts", "utf8"), /timingSafeEqual\(actual, expected\)/);
});

test("malformed API keys are rejected before database access", async () => {
  const state = setup();
  await state.invoke({ headers: { "x-api-key": "gros_not-a-valid-key" }, body });
  assert.equal(state.output.statusCode, 401);
  assert.deepEqual(state.tables, []);
  assert.deepEqual(state.output.body, { error: "Invalid or inactive API key" });
});

test("valid webhook keys write leads only to the business bound to the key", async () => {
  const key = generateIntegrationApiKey();
  const keyHash = hashIntegrationApiKey(key);
  const state = setup({ business_id: businessId, key_hash: keyHash, is_active: true });
  await state.invoke({ headers: { "x-api-key": key, "user-agent": "external-crm/1.0" }, body });
  assert.equal(state.output.statusCode, 201);
  assert.equal(state.output.body.lead_id, "lead-1");
  const leadWrite = state.writes.find((write) => write.table === "leads");
  assert.equal(leadWrite.value.business_id, businessId);
  assert.equal(leadWrite.value.email, body.email);
  assert.equal(leadWrite.value.name, body.name);
  assert.equal(leadWrite.value.phone, body.phone);
  assert.equal(leadWrite.value.raw_fields.user_agent, "external-crm/1.0");
  assert.equal(leadWrite.value.source, "external_webhook");
  assert.equal(leadWrite.value.source_platform, "integration");
  assert.ok(!("full_name" in leadWrite.value) && !("phone_number" in leadWrite.value) && !("metadata" in leadWrite.value));
  assert.ok(state.filters.some((filter) => filter.table === "api_keys" && filter.column === "key_hash" && filter.value === keyHash));
});

test("hash mismatch returns the same generic unauthorized response without a lead write", async () => {
  const key = generateIntegrationApiKey();
  const state = setup({ business_id: businessId, key_hash: "f".repeat(64), is_active: true });
  await state.invoke({ headers: { "x-api-key": key }, body });
  assert.equal(state.output.statusCode, 401);
  assert.deepEqual(state.output.body, { error: "Invalid or inactive API key" });
  assert.equal(state.writes.some((write) => write.table === "leads"), false);
});

test("lead webhook retries are idempotent and conflicting payloads rejected", async () => {
  const key = generateIntegrationApiKey();
  const record = { business_id: businessId, key_hash: hashIntegrationApiKey(key), is_active: true };
  for (const mode of [null, "same", "different"] as const) {
    const state = setup(record, mode);
    await state.invoke({ headers: { "x-api-key": key, "idempotency-key": "delivery-123" }, body });
    assert.equal(state.output.statusCode, mode === "same" ? 200 : mode === "different" ? 409 : 201);
    const lead = state.writes.find(w => w.table === "leads")?.value;
    assert.match(lead.integration_request_digest, /^[a-f0-9]{64}$/);
    assert.match(lead.integration_payload_digest, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(lead).includes("delivery-123"));
  }
  const invalid = setup(record);
  await invalid.invoke({ headers: { "x-api-key": key, "idempotency-key": ["one", "two"] }, body });
  assert.equal(invalid.output.statusCode, 400);
  assert.equal(invalid.writes.length, 0);
});

test("expired and malformed integration-key expiries fail closed", async () => {
  const key = generateIntegrationApiKey();
  for (const expires_at of ["2000-01-01T00:00:00Z", "not-a-date"]) {
    const state = setup({ business_id: businessId, key_hash: hashIntegrationApiKey(key), is_active: true, expires_at });
    await state.invoke({ headers: { "x-api-key": key }, body });
    assert.equal(state.output.statusCode, 401);
    assert.equal(state.writes.length, 0);
  }
});

test("integration lead source and metadata cannot impersonate internal previews", async () => {
  const key = generateIntegrationApiKey();
  const state = setup({ business_id: businessId, key_hash: hashIntegrationApiKey(key), is_active: true, expires_at: null });
  await state.invoke({ headers: { "x-api-key": key }, body: {...body, source:"sales_preview", metadata:{previewShareToken:"fixture", previewWebsiteId:"fixture"}} });
  assert.equal(state.output.statusCode, 201);
  const lead = state.writes.find(w => w.table === "leads")?.value;
  assert.equal(lead.source, "external_webhook");
  assert.equal(lead.raw_fields.integration_source, "sales_preview");
  assert.equal(lead.raw_fields.previewShareToken, undefined);
  assert.equal(lead.raw_fields.integration_metadata.previewShareToken, "fixture");
});

test("webhook retry identity ignores object key order but preserves array ordering", () => {
  assert.equal(canonicalWebhookPayload({name:"Fixture",metadata:{z:1,a:{y:2,x:3}}}),canonicalWebhookPayload({metadata:{a:{x:3,y:2},z:1},name:"Fixture"}));
  assert.notEqual(canonicalWebhookPayload({values:[1,2]}),canonicalWebhookPayload({values:[2,1]}));
});
