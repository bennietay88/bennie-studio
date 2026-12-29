import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { registerPlatformLeadRoutes } from "../server/platformLeadRoutes.ts";

const LEAD_ID = "e3fb1465-32a2-4ceb-b8cd-35a844fcf32a";

function createHarness(options: { existingLead?: any; suppressed?: boolean; rejectStructuredInsert?: boolean } = {}) {
  const registered = new Map<string, any[]>();
  const writes: Array<{ table: string; operation: string; payload: any }> = [];
  const scheduled: Promise<unknown>[] = [];
  let deliveryCalls = 0;
  const supabaseAdmin = {
    from(table: string) {
      const builder: any = {
        select() { return this; },
        ilike() { return this; },
        contains() { return this; },
        order() { return this; },
        limit() { return this; },
        async maybeSingle() { return { data: options.existingLead || null, error: null }; },
        insert(payload: any) {
          writes.push({ table, operation: "insert", payload });
          if (table === "leads") {
            if (options.rejectStructuredInsert && payload.raw_fields) return { select() { return { single: async () => ({ data: null, error: { message: "fixture insert rejected" } }) }; } };
            return { select() { return { single: async () => ({ data: { id: LEAD_ID }, error: null }) }; } };
          }
          return Promise.resolve({ error: null });
        },
        upsert(payload: any) {
          writes.push({ table, operation: "upsert", payload });
          return Promise.resolve({ error: null });
        },
      };
      return builder;
    },
  };
  const rateLimit = () => (_req: any, _res: any, next: () => void) => next();
  registerPlatformLeadRoutes({
    app: { post: (path: string, ...handlers: any[]) => registered.set(path, handlers) },
    rateLimit,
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
    TEXT_SCHEMA: z.string().trim().min(1).max(500),
    EMAIL_SCHEMA: z.string().email().max(254),
    OPTIONAL_TEXT_SCHEMA: z.string().trim().max(5000).optional().nullable(),
    supabaseAdmin,
    isSalesSuppressed: async () => options.suppressed === true,
    normalizeSalesEmail: (email: string) => email.trim().toLowerCase(),
    exactEmailPattern: (email: string) => email.replace(/[\\%_]/g, "\\$&"),
    verifyPreviewTurnstile: async () => ({ success: true, skipped: false }),
    buildInboundLeadSnapshot: () => ({
      automation_score: 50,
      automation_temperature: "Warm",
      automation_next_action: "Reply today.",
      next_follow_up_at: "2026-11-30T12:00:00.000Z",
    }),
    processDueSalesMessages: async () => { deliveryCalls++; return { processed: 1 }; },
    waitUntil: (promise: Promise<unknown>) => { scheduled.push(promise); },
    structuredLog: () => undefined,
    safeErrorMessage: () => "internal error",
  });

  const handler = registered.get("/api/platform-leads")?.at(-1);
  assert.equal(typeof handler, "function", "platform lead route is registered");
  const invoke = async (body: Record<string, unknown>) => {
    const response: any = {
      statusCode: 200,
      body: null,
      status(code: number) { this.statusCode = code; return this; },
      json(payload: any) { this.body = payload; return this; },
    };
    await handler({ body, headers: {}, get: () => undefined }, response);
    return response;
  };
  return { invoke, writes, scheduled, get deliveryCalls() { return deliveryCalls; } };
}

test("discarded honeypot preview enquiries never reach persistence", async () => {
  const harness = createHarness();
  const response = await harness.invoke({ name: "Aisha", email: "aisha@example.com", website: "bot" });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { success: true, filtered: true });
  assert.equal(harness.writes.length, 0);
});

test("newsletter opt-in fails closed without explicit consent or supported recipient details", async () => {
  const harness = createHarness();
  const missingConsent = await harness.invoke({
    name: "Aisha", email: "aisha@example.com", leadType: "newsletter_opt_in",
    country: "MY", recipientType: "business",
  });
  assert.equal(missingConsent.statusCode, 400);
  assert.equal(harness.writes.length, 0);

  const unsupportedMarket = await harness.invoke({
    name: "Aisha", email: "aisha@example.com", leadType: "newsletter_opt_in",
    country: "AU", recipientType: "business", marketingConsent: true,
  });
  assert.equal(unsupportedMarket.statusCode, 422);
  assert.equal(harness.writes.length, 0);
});

test("suppressed newsletter addresses cannot be resubscribed through the public form", async () => {
  const harness = createHarness({ suppressed: true });
  const response = await harness.invoke({
    name: "Aisha", email: "aisha@example.com", leadType: "newsletter_opt_in",
    country: "MY", recipientType: "business", marketingConsent: true,
  });
  assert.equal(response.statusCode, 409);
  assert.equal(harness.writes.length, 0);
});

test("repeat newsletter opt-in reuses the existing consented lead and queues idempotent messages", async () => {
  const harness = createHarness({ existingLead: { id: LEAD_ID, marketing_consent: true } });
  const response = await harness.invoke({
    name: "Aisha", email: "aisha@example.com", leadType: "newsletter_opt_in",
    country: "MY", recipientType: "business", marketingConsent: true,
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { success: true, leadId: LEAD_ID, reused: true });
  const queueWrite = harness.writes.find((write) => write.table === "sales_messages" && write.operation === "upsert");
  assert.ok(queueWrite);
  assert.equal((queueWrite.payload as any[]).length, 5);
  assert.equal(harness.writes.some((write) => write.table === "leads" && write.operation === "insert"), false);
  assert.equal(harness.deliveryCalls, 0);
  assert.equal(harness.scheduled.length, 0);
});

test("new newsletter opt-in persists consent before queuing delivery", async () => {
  const previousEnvironment = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "production";
  try {
    const harness = createHarness();
    const response = await harness.invoke({
      name: "Aisha Tan", email: "aisha@example.com", leadType: "newsletter_opt_in",
      country: "MY", recipientType: "individual", marketingConsent: true,
      sourcePage: "/newsletter",
    });
    assert.equal(response.statusCode, 201);
    assert.deepEqual(response.body, { success: true, leadId: LEAD_ID, subscribed: true });
    const leadWrite = harness.writes.find((write) => write.table === "leads" && write.operation === "insert");
    assert.ok(leadWrite);
    assert.equal(leadWrite.payload.marketing_consent, true);
    assert.equal(leadWrite.payload.contact_jurisdiction, "MY");
    assert.equal(leadWrite.payload.contact_recipient_type, "individual");
    assert.equal(leadWrite.payload.contact_lawful_basis, "consent");
    assert.equal(typeof leadWrite.payload.consent_timestamp, "string");
    assert.match(leadWrite.payload.consent_text, /unsubscribe/i);
    const queueWrite = harness.writes.find((write) => write.table === "sales_messages" && write.operation === "upsert");
    assert.ok(queueWrite);
    assert.equal((queueWrite.payload as any[]).length, 5);
    assert.equal(harness.deliveryCalls, 1);
    assert.equal(harness.scheduled.length, 1);
  } finally {
    if (previousEnvironment === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousEnvironment;
  }
});

test("custom MYR enquiry persists the actual package and server reference without reusing preview lead", async () => {
  const harness = createHarness({existingLead:{id:LEAD_ID}});
  const response = await harness.invoke({name:"Test Customer",email:"customer@example.com",leadType:"managed_website_review",market:"MY",currency:"USD",selectedProduct:"custom-wordpress",customPackage:"corporate",customPaymentPlan:"deposit",previewId:"old-preview"});
  assert.equal(response.statusCode,201);
  const rows=harness.writes.filter(w=>w.table==="leads"&&w.operation==="insert");
  assert.equal(rows.length,1);
  assert.equal(rows[0].payload.currency,"MYR");
  assert.equal(rows[0].payload.preview_id,null);
  assert.equal(rows[0].payload.raw_fields.previewId,"old-preview");
  assert.equal(rows[0].payload.raw_fields.customQuoteReference.initialPaymentAmount,75000);
  assert.equal(rows[0].payload.raw_fields.customQuoteReference.balanceDue,75000);
  assert.equal(rows[0].payload.raw_fields.customQuoteReference.nonBinding,true);
  assert.equal(rows[0].payload.marketing_consent,false);
});
test("custom enquiry refuses lossy fallback when structured insert fails",async()=>{
  const harness=createHarness({rejectStructuredInsert:true});
  const response=await harness.invoke({name:"Test Customer",email:"customer@example.com",selectedProduct:"custom-wordpress",market:"MY",customPackage:"landing",customPaymentPlan:"full"});
  assert.ok(response.statusCode>=400);
  assert.equal(harness.writes.filter(w=>w.table==="leads"&&w.operation==="insert").length,1);
  assert.equal(harness.deliveryCalls,0);
});

test("new USD catalogue preserves a Malaysian location without creating a MYR package reference",async()=>{
 const h=createHarness({});
 const result=await h.invoke({name:"Example",email:"example@example.org",market:"MY",currency:"USD",quoteBook:"studio-usd",leadType:"custom_website_consultation",selectedProduct:"custom-wordpress",customPackage:"brand",service:"Business website"});
 assert.equal(result.statusCode,201);
 const row=h.writes.find(w=>w.table==="leads"&&w.operation==="insert")!;
 assert.equal(row.payload.currency,"USD");
 assert.equal(row.payload.raw_fields.customQuoteReference,null);
});
