import assert from "node:assert/strict";
import test from "node:test";
import {
  canManageSalesOperations, deliveryStatus, normalizeSalesEmail, recordSalesDeliveryEvent,
  recordSalesReply, reconcileSalesReply, runSalesDelivery, saveManualOutreach, saveSalesCallOutcome, sendDirectProspectOutreach, suppressSalesRecipient,
} from "../server/salesOperations.ts";
import { classifyReply, getOutreachObservation, hasDocumentedMarketingConsent, toLocalFollowUpInput } from "../src/lib/salesAutomation.ts";
import { parseProspectCsv } from "../src/lib/prospectImport.ts";
import { archiveNoReplyProspect, reactivateArchivedProspect } from "../server/prospectLifecycle.ts";

type Row = Record<string, any>;
const NOW = "2026-08-31T10:00:00.000Z";
const websiteProof = { website_status: "weak", website_verified_at: "2026-08-25T10:00:00.000Z", website_evidence_source_url: "https://clinic.example.com/contact", website_verification_method: "manual browser review", website_finding: "Verified the contact page has no clear enquiry button", website_verified_by: "admin", website_evidence_confidence: "high" };
const permissioned = { ...websiteProof, marketing_consent: true, consent_timestamp: "2026-08-25T10:00:00.000Z",
  consent_source: "Recipient subscribed through a verified email consent form", consent_email: "clinic@example.com",
  contact_jurisdiction: "MY", contact_recipient_type: "business", contact_lawful_basis: "consent" };

// In-memory adapter exercises the real service queries, including conditional
// updates and unique upserts. It never loads app env vars or contacts a provider.
class MemoryDb {
  tables: Record<string, Row[]>;
  fail?: (table: string, op: string, values: Row) => boolean;
  constructor(seed: Record<string, Row[]> = {}) {
    this.tables = structuredClone({ sales_messages: [], sales_email_provider_events: [], sales_suppressions: [], sales_tasks: [], outreach_enrollments: [], outreach_sequences: [], outreach_sequence_steps: [], leads: [], prospects: [], sales_call_bookings: [], ...seed });
  }
  from = (table: string): any => new Query(this, table);
}

class Query {
  filters: ((row: Row) => boolean)[] = [];
  op = "select"; values: Row = {}; conflict = "id"; ignore = false; one = false;
  count = Infinity; ordering: [string, boolean][] = [];
  constructor(public db: MemoryDb, public table: string) {}
  select(_columns = "*") { return this; }
  update(values: Row) { this.op = "update"; this.values = values; return this; }
  insert(values: Row) { this.op = "insert"; this.values = values; return this; }
  upsert(values: Row, options: any = {}) { this.op = "upsert"; this.values = values; this.conflict = options.onConflict || "id"; this.ignore = options.ignoreDuplicates; return this; }
  eq(key: string, value: any) { this.filters.push((row) => key.split(".").reduce((v, k) => v?.[k], row) === value); return this; }
  neq(key: string, value: any) { this.filters.push((row) => key.split(".").reduce((v, k) => v?.[k], row) !== value); return this; }
  in(key: string, values: any[]) { this.filters.push((row) => values.includes(row[key])); return this; }
  is(key: string, value: any) { this.filters.push((row) => (row[key] ?? null) === value); return this; }
  not(key: string, _op: string, _value: any) { this.filters.push((row) => row[key] != null); return this; }
  lte(key: string, value: any) { this.filters.push((row) => row[key] <= value); return this; }
  gte(key: string, value: any) { this.filters.push((row) => row[key] >= value); return this; }
  ilike(key: string, value: string) { this.filters.push((row) => String(row[key] || "").toLowerCase() === value.replace(/\\([\\_%])/g, "$1").toLowerCase()); return this; }
  contains(key: string, value: Row) { this.filters.push((row) => Object.entries(value).every(([k, v]) => row[key]?.[k] === v)); return this; }
  order(key: string, options: any = {}) { this.ordering.push([key, options.ascending !== false]); return this; }
  limit(count: number) { this.count = count; return this; }
  maybeSingle() { this.one = true; return this; }
  single() { this.one = true; return this; }
  enriched(row: Row) {
    const value = { ...row };
    if (this.table === "sales_messages" && row.enrollment_id) value.outreach_enrollments = this.db.tables.outreach_enrollments.find((x) => x.id === row.enrollment_id);
    if (value.outreach_enrollments) value.outreach_enrollments = { ...value.outreach_enrollments, outreach_sequences: this.db.tables.outreach_sequences.find((x) => x.id === value.outreach_enrollments.sequence_id) };
    if (this.table === "outreach_enrollments") value.outreach_sequences = this.db.tables.outreach_sequences.find((x) => x.id === row.sequence_id);
    return value;
  }
  async execute() {
    if (this.db.fail?.(this.table, this.op, this.values)) return { data: null, error: new Error("Fixture database failure") };
    const table = this.db.tables[this.table] ||= [];
    let rows = table.filter((row) => this.filters.every((filter) => filter(this.enriched(row))));
    for (const [key, ascending] of [...this.ordering].reverse()) rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (ascending ? 1 : -1));
    rows = rows.slice(0, this.count);
    if (this.op === "update") rows.forEach((row) => Object.assign(row, this.values));
    if (this.op === "insert") { const row = structuredClone(this.values); table.push(row); rows = [row]; }
    if (this.op === "upsert") {
      const conflictKeys = this.conflict.split(",").map((key) => key.trim());
      const existing = table.find((row) => conflictKeys.every((key) => row[key] === this.values[key]));
      if (existing) { if (!this.ignore) Object.assign(existing, this.values); rows = [existing]; }
      else { const row = { status: "open", ...structuredClone(this.values) }; table.push(row); rows = [row]; }
    }
    const result = rows.map((row) => structuredClone(this.enriched(row)));
    return { data: this.one ? result[0] || null : result, error: null };
  }
  then(resolve: any, reject: any) { return this.execute().then(resolve, reject); }
}

function fixture() {
  return new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "queued", contact_email: "clinic@example.com", notes: "Keep this research\nSecond note", marketing_consent: true, consent_timestamp: "2026-08-25T10:00:00.000Z", consent_source: "Newsletter preference form submitted by recipient", consent_email: "clinic@example.com", contact_jurisdiction: "MY", contact_recipient_type: "business", contact_lawful_basis: "consent" }],
    outreach_sequences: [{ id: "s1", status: "active", audience_type: "cold" }],
    outreach_enrollments: [{ id: "e1", sequence_id: "s1", prospect_id: "p1", status: "active" }],
    outreach_sequence_steps: [{ id: "step1", sequence_id: "s1", step_order: 1, delay_hours: 0 }, { id: "step2", sequence_id: "s1", step_order: 2, delay_hours: 48 }],
    sales_messages: [{ id: "m1", enrollment_id: "e1", prospect_id: "p1", recipient: "clinic@example.com", status: "approved", direction: "outbound", channel: "email", scheduled_at: "2026-08-28T10:00:00.000Z", body_text: "Approved message", idempotency_key: "send-1", provider_message_id: "outbound-provider-1", provider_payload: { stepId: "step1", stepOrder: 1, delayHours: 0 } }],
  });
}
const run = (db: MemoryDb, send = async (_message: Row) => ({ id: "provider-1" })) => runSalesDelivery({ db: db as any, send, now: new Date(NOW) });


test("admin manual send uses verified recipient permission without a checkbox", async () => {
  const db = new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started",
      contact_email: "clinic@example.com", ...permissioned, notes: "" }],
  });
  let sendCount = 0;
  const input = {
    prospectId: "p1", channel: "email" as const,
    subject: "Your website", bodyText: websiteProof.website_finding + ". A visible enquiry button could help.",
    observation: "Verified the contact page has no clear enquiry button",
    requestId: "direct-test-1", actorId: "admin-1",
    deliver: async (_message: Row) => { sendCount++; return { id: "provider-direct-1" }; },
  };
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sendCount, 1);
  assert.ok(db.tables.sales_messages.some((message) => message.prospect_id === "p1" && message.channel === "email"));
  assert.equal(db.tables.prospects[0].marketing_consent, true);
  assert.equal(db.tables.prospects[0].consent_timestamp, permissioned.consent_timestamp);
  await assert.rejects(sendDirectProspectOutreach(new MemoryDb({ prospects: [{ ...db.tables.prospects[0], marketing_consent: false, outreach_status: "not_started" }] }) as any, { ...input, recipientPermissionConfirmed: true }, NOW), /CONTACT_SUPPRESSED/);
  assert.equal(sendCount, 1);
});

test("manual bulk intro sends with verified eligibility without modifying consent record", async () => {
  const db = new MemoryDb({ prospects: [{ id: "p1", name: "Example Clinic", status: "qualified",
    outreach_status: "not_started", contact_email: "clinic@example.com", ...permissioned, notes: "" }] });
  let sends = 0;
  const input = { prospectId: "p1", channel: "email" as const, templateId: "bulk-introduction",
    subject: "A website question", bodyText: websiteProof.website_finding + ". Can we help?", observation: websiteProof.website_finding,
    requestId: "bulk-intro-1", actorId: "admin",
    deliver: async () => { sends++; return { id: "provider-bulk-intro" }; } };
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
  assert.ok(db.tables.sales_messages.some((message) => message.prospect_id === "p1" && message.channel === "email"));
  assert.equal(db.tables.prospects[0].marketing_consent, true);
});

test("manual bulk intros reject earlier attempts to the same address even from another prospect", async () => {
  const db = new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started",
      contact_email: "clinic@example.com", notes: "", ...permissioned }],
    sales_messages: [{ id: "old-intro", prospect_id: "p2", recipient: "clinic@example.com",
      channel: "email", direction: "outbound", status: "delivered", sent_at: "2026-01-01T10:00:00.000Z" }],
  });
  await assert.rejects(sendDirectProspectOutreach(db as any, {
    prospectId: "p1", channel: "email", templateId: "bulk-introduction",
    subject: "Hello", bodyText: "Hello, a new website question",
    requestId: "duplicate-bulk", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => { throw new Error("Provider must not be called"); },
  }, NOW), /OUTREACH_INTRO_ALREADY_ATTEMPTED/);
});

test("manual bulk intros reject replies and active outreach enrollments", async () => {
  const input = { prospectId: "p1", channel: "email" as const, templateId: "bulk-introduction",
    subject: "Hello", bodyText: "Hello, a new website question",
    requestId: "another-bulk-intro", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => { throw new Error("Provider must not be called"); } };
  const prospect = { id: "p1", name: "Example Clinic", status: "qualified",
    outreach_status: "not_started", contact_email: "clinic@example.com", notes: "", ...permissioned };
  const replyDb = new MemoryDb({ prospects: [prospect],
    sales_messages: [{ id: "inbound", prospect_id: "p1", direction: "inbound", channel: "email", status: "replied" }] });
  await assert.rejects(sendDirectProspectOutreach(replyDb as any, input, NOW), /OUTREACH_INTRO_ALREADY_REPLIED/);
  const enrolledDb = new MemoryDb({ prospects: [prospect],
    outreach_enrollments: [{ id: "e1", prospect_id: "p1", status: "active" }] });
  await assert.rejects(sendDirectProspectOutreach(enrolledDb as any, input, NOW), /OUTREACH_ACTIVE_SEQUENCE/);
});

test("manual prospect follow-ups stay as drafts and require explicit sends at each stage", async () => {
  const db = new MemoryDb({
    prospects: [{
      id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started",
      contact_email: "clinic@example.com",
      ...websiteProof, design_preview_url: "https://app.bennietay.com/preview/prospect/preview_1234567890",
      marketing_consent: true, consent_timestamp: "2026-08-25T10:00:00.000Z",
      consent_source: "Recipient subscribed through a verified email consent form",
      consent_email: "clinic@example.com", contact_jurisdiction: "MY", contact_recipient_type: "business", contact_lawful_basis: "consent", notes: "",
    }],
  });
  const intro = await sendDirectProspectOutreach(db as any, {
    prospectId: "p1", channel: "email", subject: "Website idea",
    bodyText: websiteProof.website_finding + ". I noticed a useful improvement",
    observation: "The contact route is not clear enough",
    requestId: "initial-clinic-1", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => ({ id: "intro-provider" }),
  }, NOW);
  assert.equal(intro.message.status, "sent");
  const followups = db.tables.sales_messages.filter((row) => row.provider_payload?.directProspectFollowUp);
  assert.deepEqual(followups.map((row) => row.status), ["draft", "draft"]);
  assert.deepEqual(followups.map((row) => row.provider_payload.autoSendEligible), [false, false]);
  let automaticSends = 0;
  const automatic = async () => { automaticSends++; return { id: "unexpected" }; };
  assert.equal((await runSalesDelivery({ db: db as any, send: automatic, now: new Date("2026-09-03T10:00:00Z") })).sent, 0);
  assert.equal(automaticSends, 0);
  // Even previously queued messages are forced back into manual review.
  followups[0].status = "queued";
  const legacy = await runSalesDelivery({ db: db as any, send: automatic, now: new Date("2026-09-03T10:00:00Z") });
  assert.equal(legacy.sent, 0);
  assert.equal(followups[0].status, "draft");
  assert.match(followups[0].error, /Manual review and send required/);
  assert.equal(automaticSends, 0);

  const manualStage = (stage: 1 | 2 | 3, templateId: string, time: string) =>
    sendDirectProspectOutreach(db as any, {
      prospectId: "p1", channel: "email", templateId,
      subject: "Reviewed follow-up for Example Clinic",
      bodyText: "A carefully reviewed individual follow-up with the prospect." + (templateId==="day3_design" ? " https://app.bennietay.com/preview/prospect/preview_1234567890" : ""),
      requestId: "manually-sent-stage-" + stage, actorId: "admin", recipientPermissionConfirmed: true,
      deliver: async () => ({ id: "manual-provider-" + stage }),
    }, time);
  await assert.rejects(manualStage(1, "day3_design", "2026-09-01T10:00:00Z"), /OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  const day3 = await manualStage(1, "day3_design", "2026-09-02T10:00:00Z");
  assert.equal(day3.message.status, "sent");
  await assert.rejects(manualStage(2, "day8_existing", "2026-09-04T10:00:00Z"), /OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  assert.equal((await manualStage(2, "day8_existing", "2026-09-05T10:00:00Z")).message.status, "sent");
  assert.equal(db.tables.prospects[0].outreach_status, "contacted");
  assert.equal(db.tables.prospects[0].next_follow_up_at, "2026-09-07T10:00:00.000Z");
  assert.equal(await archiveNoReplyProspect(db as any, "p1", "2026-09-08T10:00:00Z"), true);
  assert.equal(db.tables.prospects[0].outreach_exhausted_at, "2026-09-08T10:00:00Z");
  assert.equal(db.tables.prospects[0].next_follow_up_at, null);
  assert.equal(automaticSends, 0);
});

test("no-website prospect receives no automated follow-ups and can be manually contacted using portfolio copy", async () => {
  const db = new MemoryDb({
    prospects: [{
      id: "p1", name: "American Carpentry NC LLC", domain: null, website_status: "no_website",
      status: "qualified", outreach_status: "not_started", contact_email: "carpentry@example.com",
      ...permissioned, consent_email: "carpentry@example.com", notes: "", website_evidence_source_url: "https://business-directory.example/record",
      website_verified_at: "2026-08-25T10:00:00.000Z", website_verification_method: "manual search",
      website_finding: "No independent website found after checking company profile and search listings",
      website_evidence_confidence: "high", website_verified_by: "admin",
    }],
    outreach_sequences: [{ id: "s1", name: "Permissioned website review", settings: { emailTemplateOverrides: {} } }],
  });
  const started = await sendDirectProspectOutreach(db as any, {
    prospectId: "p1", channel: "email", templateId: "general-introduction",
    subject: "A website question", bodyText: "One improvement idea to consider: A simple page could list your services and contact details.", observation: "One improvement idea to consider: A simple page could list your services and contact details.",
    requestId: "no-site-intro-1", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => ({ id: "intro-accepted" }),
  }, NOW);
  assert.equal(started.message.status, "sent");
  const drafts = db.tables.sales_messages.filter((message) => message.provider_payload?.directProspectFollowUp);
  assert.deepEqual(drafts.map((message) => message.status), ["draft", "draft"]);
  assert.match(drafts[0].body_text, /https:\/\/app.bennietay.com\/portfolio/);
  assert.doesNotMatch(drafts[0].body_text, /prepared a short review|put together a homepage concept/i);
  let sent = 0;
  const day3 = await sendDirectProspectOutreach(db as any, {
    prospectId: "p1", channel: "email", templateId: "day3_portfolio_no_site",
    subject: "Following up on my earlier email — American Carpentry NC LLC",
    bodyText: drafts[0].body_text,
    requestId: "no-site-manual-stage1", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => ({ id: "manually-accepted-" + ++sent }),
  }, "2026-09-02T10:00:00Z");
  assert.equal(day3.message.status, "sent");
  assert.equal(sent, 1);
  assert.equal(drafts[0].status, "cancelled");
  assert.equal(drafts[1].status, "draft");
  assert.equal((await runSalesDelivery({ db: db as any, send: async () => { throw Error("Never auto-send"); },
    now: new Date("2026-09-08T10:00:00Z") })).sent, 0);
});

test("managed prospect follow-up sequences never dispatch a queued follow-up automatically", async () => {
  const company = { id: "p1", name: "Example Carpenter", domain: null, website_status: "no_website",
    status: "qualified", outreach_status: "contacted", contact_email: "carpentry@example.com",
    marketing_consent: true, consent_email: "carpentry@example.com", contact_jurisdiction: "US", contact_recipient_type: "business", contact_lawful_basis: "consent",
    consent_timestamp: "2026-08-25T10:00:00.000Z", consent_source: "Recipient subscribed via verified opt-in form" };
  const db = new MemoryDb({
    prospects: [company],
    outreach_sequences: [{ id: "s1", name: "Permissioned website review", status: "active", audience_type: "cold" }],
    outreach_enrollments: [{ id: "e1", sequence_id: "s1", prospect_id: "p1", status: "active" }],
    outreach_sequence_steps: [
      { id: "step1", sequence_id: "s1", step_order: 1, delay_hours: 0 },
      { id: "step2", sequence_id: "s1", step_order: 2, delay_hours: 72 },
    ],
    sales_messages: [
      { id: "intro", enrollment_id: "e1", prospect_id: "p1", recipient: company.contact_email,
        status: "sent", direction: "outbound", channel: "email",
        scheduled_at: NOW, sent_at: NOW, provider_payload: { stepId: "step1", stepOrder: 1, delayHours: 0 } },
      { id: "followup", enrollment_id: "e1", prospect_id: "p1", recipient: company.contact_email,
        status: "queued", direction: "outbound", channel: "email",
        scheduled_at: "2026-09-03T10:00:00.000Z", provider_payload: {
          sequenceId: "s1", stepId: "step2", stepOrder: 2, delayHours: 72, followUpStage: "FOLLOW_UP_1_OF_3",
        } },
    ],
  });
  let sends = 0;
  const result = await runSalesDelivery({ db: db as any, now: new Date("2026-09-03T10:00:00Z"),
    send: async () => { sends++; return { id: "unexpected-auto" }; } });
  assert.equal(result.sent, 0);
  assert.equal(sends, 0);
  assert.equal(db.tables.sales_messages[1].status, "draft");
  assert.match(db.tables.sales_messages[1].error, /Manual review and send required/);
});

test("recipient reply cancels all direct prospect follow-ups before they send", async () => {
  const db = new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", status: "qualified",
      outreach_status: "not_started", contact_email: "clinic@example.com", notes: "", ...permissioned }],
  });
  await sendDirectProspectOutreach(db as any, {
    prospectId: "p1", channel: "email", subject: "Website idea", bodyText: websiteProof.website_finding,
    observation: "The contact button is not prominent on the homepage",
    requestId: "reply-test-1", actorId: "admin", recipientPermissionConfirmed: true,
    deliver: async () => ({ id: "initial-provider-1" }),
  }, NOW);
  const replyEvent = { data: { email_id: "recipient-reply-1", from: "clinic@example.com", in_reply_to: "initial-provider-1" } };
  await recordSalesReply(db as any, replyEvent, async () => "Thanks for sharing", NOW);
  assert.equal(db.tables.prospects[0].outreach_status, "replied");
  assert.deepEqual(db.tables.sales_messages.filter((row) => row.provider_payload?.directProspectFollowUp)
    .map((row) => row.status), ["cancelled", "cancelled"]);
});
test("admin direct email respects suppression and unsubscribed status", async () => {
  const base = { id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started",
    contact_email: "clinic@example.com", marketing_consent: false, notes: "" };
  const input = {
    prospectId: "p1", channel: "email" as const, subject: "Website",
    bodyText: "Hello, I have a relevant observation.",
    observation: "Verified the contact page has no clear enquiry button",
    requestId: "blocked-test", actorId: "admin-1", recipientPermissionConfirmed: true,
    deliver: async (_message: Row) => { throw Error("Should never reach provider"); },
  };
  const suppressed = new MemoryDb({
    prospects: [base], sales_suppressions: [{ id: "s1", email: "clinic@example.com" }],
  });
  await assert.rejects(sendDirectProspectOutreach(suppressed as any, input, NOW), /CONTACT_SUPPRESSED/);
  assert.equal(suppressed.tables.sales_messages.length, 0);
  const unsubscribed = new MemoryDb({ prospects: [{ ...base, outreach_status: "unsubscribed" }] });
  await assert.rejects(sendDirectProspectOutreach(unsubscribed as any, input, NOW), /CONTACT_CLOSED/);
  assert.equal(unsubscribed.tables.sales_messages.length, 0);
});

test("marketing opt-in requires boolean permission, actual timestamp and meaningful source", () => {
  const good = { marketing_consent: true, consent_timestamp: "2026-08-25T10:00:00.000Z", consent_source: "Original subscriber form confirmation", consent_email: "clinic@example.com", contact_email: "clinic@example.com" };
  assert.equal(hasDocumentedMarketingConsent(good, new Date(NOW)), true);
  assert.equal(hasDocumentedMarketingConsent({ ...good, marketing_consent: false }, new Date(NOW)), false);
  assert.equal(hasDocumentedMarketingConsent({ ...good, consent_source: "website" }, new Date(NOW)), false);
  assert.equal(hasDocumentedMarketingConsent({ ...good, contact_email: "new@example.com" }, new Date(NOW)), false);
  assert.equal(hasDocumentedMarketingConsent({ ...good, consent_timestamp: "2027-01-01T00:00:00Z" }, new Date(NOW)), false);
});

test("operator checkbox does not bypass a missing recipient permission record", async () => {
  const db = fixture(); let sends = 0;
  db.tables.prospects[0].marketing_consent = false;
  db.tables.sales_messages[0].enrollment_id = null;
  const outcome = await run(db, async () => { sends++; return { id: "receipt" }; });
  assert.equal(sends, 0);
  assert.equal(outcome.deliveryBlocked, 1);
  assert.equal(db.tables.sales_messages[0].status, "draft");
});

test("cold prospect sequence fails closed without documented recipient permission", async () => {
  const db = fixture(); let sends = 0;
  db.tables.prospects[0].marketing_consent = false;
  const outcome = await run(db, async () => { sends++; return { id: "receipt" }; });
  assert.equal(sends, 0);
  assert.equal(outcome.deliveryBlocked, 1);
  assert.equal(db.tables.sales_messages[0].status, "draft");
});

test("database eligibility rejections retire one stale prospect and do not stop later sales messages", async () => {
  const db = new MemoryDb({
    prospects: [
      { id: "p1", name: "Stale Prospect", status: "qualified", outreach_status: "queued",
        contact_email: null, marketing_consent: false, consent_timestamp: null, notes: "" },
      { id: "p2", name: "Verified Prospect", status: "qualified", outreach_status: "queued",
        contact_email: "verified@example.com", ...permissioned, consent_email: "verified@example.com",
        notes: "" },
    ],
    sales_messages: [
      { id: "stale-message", enrollment_id: null, prospect_id: "p1", recipient: "stale@example.com",
        status: "queued", direction: "outbound", channel: "email", scheduled_at: "2026-08-30T10:00:00.000Z",
        subject: "Stale", body_text: "This message must not be sent.", provider_payload: {} },
      { id: "valid-message", enrollment_id: null, prospect_id: "p2", recipient: "verified@example.com",
        status: "queued", direction: "outbound", channel: "email", scheduled_at: "2026-08-30T11:00:00.000Z",
        subject: "Verified", body_text: "This permitted message can be sent.", provider_payload: {} },
    ],
  });
  const originalFrom = db.from.bind(db);
  let rejectedClaim = false;
  db.from = (table: string) => {
    const query = originalFrom(table);
    const originalUpdate = query.update.bind(query);
    query.update = (values: Row) => {
      originalUpdate(values);
      if (table === "sales_messages" && values.status === "sending") {
        const originalThen = query.then.bind(query);
        query.then = (resolve: any, reject: any) => {
          if (!rejectedClaim) {
            rejectedClaim = true;
            const error = Object.assign(new Error("prospect is not eligible for outreach"), { code: "P0001" });
            return Promise.resolve({ data: null, error }).then(resolve, reject);
          }
          return originalThen(resolve, reject);
        };
      }
      return query;
    };
    return query;
  };
  const sent: string[] = [];
  const outcome = await run(db, async (message) => {
    sent.push(message.id);
    return { id: "receipt-" + message.id };
  });

  assert.equal(rejectedClaim, true);
  assert.equal(db.tables.sales_messages[0].status, "draft");
  assert.match(db.tables.sales_messages[0].error, /no longer eligible/i);
  assert.deepEqual(sent, ["valid-message"]);
  assert.equal(db.tables.sales_messages[1].status, "sent");
  assert.equal(outcome.deliveryBlocked, 1);
  assert.equal(outcome.sent, 1);
});

test("two concurrent workers claim and send the message once", async () => {
  const db = fixture(); let sent = 0;
  const send = async () => { sent++; return { id: "receipt" }; };
  await Promise.all([run(db, send), run(db, send)]);
  assert.equal(sent, 1);
  assert.equal(db.tables.sales_messages[0].status, "sent");
  assert.equal(db.tables.outreach_enrollments[0].status, "completed");
});

test("paused sequences do not send or starve standalone booking messages", async () => {
  const db = fixture(); db.tables.outreach_sequences[0].status = "paused";
  db.tables.sales_messages.push({ ...db.tables.sales_messages[0], id: "booking", enrollment_id: null });
  const sent: string[] = [];
  await run(db, async (message) => { sent.push(message.id); return { id: "booking-receipt" }; });
  assert.deepEqual(sent, ["booking"]);
});

test("follow-ups retain a 48h gap after late approval of the first email", async () => {
  const db = fixture();
  db.tables.sales_messages.push({ ...db.tables.sales_messages[0], id: "m2", status: "queued", provider_payload: { stepId: "step2", stepOrder: 2, delayHours: 48 } });
  const result = await run(db);
  assert.equal(result.sent, 1);
  assert.equal(db.tables.sales_messages[1].scheduled_at, "2026-09-02T10:00:00.000Z");
  assert.equal(db.tables.sales_messages[1].status, "queued");
});

test("suppression lookup errors fail closed without leaving an unsent message stuck", async () => {
  const db = fixture(); db.fail = (table) => table === "sales_suppressions";
  let sends = 0; const result = await run(db, async () => { sends++; return { id: "receipt" }; });
  assert.equal(sends, 0); assert.equal(result.deliveryBlocked, 1);
  assert.equal(db.tables.sales_messages[0].status, "approved");
});

test("provider acceptance followed by persistence failure never auto-requeues", async () => {
  const db = fixture(); db.fail = (table, op, values) => table === "sales_messages" && op === "update" && values.status === "sent";
  await run(db);
  assert.equal(db.tables.sales_messages[0].status, "sending");
  assert.equal((await run(db)).sent, 0);
});

test("closed contacts and recorded replies stop all remaining sequence work", async () => {
  for (const status of ["replied", "won", "call_booked"]) {
    const db = fixture(); db.tables.prospects[0].outreach_status = status;
    assert.equal((await run(db)).sent, 0);
    assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
    assert.equal(db.tables.sales_messages[0].status, "cancelled");
  }
});

test("suppression is repeatable with the existing partial email index", async () => {
  const db = fixture();
  await suppressSalesRecipient(db as any, "CLINIC@example.com", "opt_out", "test", NOW);
  await suppressSalesRecipient(db as any, "clinic@example.com", "opt_out", "test", NOW);
  assert.equal(db.tables.sales_suppressions.length, 1);
  assert.equal(db.tables.sales_messages[0].status, "suppressed");
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
});

test("delivery callbacks confirm delivery without rewriting engagement status or sequence metadata", async () => {
  const db = fixture(); Object.assign(db.tables.sales_messages[0], { provider_message_id: "r1", status: "clicked" });
  const metadata = structuredClone(db.tables.sales_messages[0].provider_payload);
  await recordSalesDeliveryEvent(db as any, { type: "email.sent", data: { email_id: "r1" } }, NOW);
  assert.equal(db.tables.sales_messages[0].status, "clicked");
  assert.equal(db.tables.sales_messages[0].delivery_state, "provider_accepted");
  assert.deepEqual(db.tables.sales_messages[0].provider_payload, metadata);
  await recordSalesDeliveryEvent(db as any, { id: "evt-delivered", type: "email.delivered", created_at: NOW, data: { email_id: "r1" } }, NOW);
  await recordSalesDeliveryEvent(db as any, { id: "evt-delivered", type: "email.delivered", created_at: NOW, data: { email_id: "r1" } }, NOW);
  assert.equal(db.tables.sales_messages[0].status, "clicked");
  assert.equal(db.tables.sales_messages[0].delivery_state, "delivery_confirmed");
  await recordSalesDeliveryEvent(db as any, { id: "evt-late-accepted", type: "email.sent", created_at: NOW, data: { email_id: "r1" } }, NOW);
  assert.equal(db.tables.sales_messages[0].delivery_state, "delivery_confirmed");
  assert.equal(db.tables.sales_messages[0].delivery_uncertainty_reason, null);
  assert.equal(db.tables.sales_email_provider_events.length, 3);
  await recordSalesDeliveryEvent(db as any, { id: "evt-bounce", type: "email.bounced", created_at: NOW, data: { email_id: "r1", to: ["clinic@example.com"], bounce: { type: "Permanent", reason: "hard bounce" } } }, NOW);
  await recordSalesDeliveryEvent(db as any, { id: "evt-late-delivered", type: "email.delivered", created_at: NOW, data: { email_id: "r1" } }, NOW);
  assert.equal(db.tables.sales_messages[0].delivery_state, "bounced");
  assert.equal(db.tables.sales_suppressions[0].reason, "bounced");
  assert.equal(deliveryStatus("suppressed", "opened"), "suppressed");
});

test("unmatched permanent bounces and complaints suppress recipients from signed provider evidence", async () => {
  const db = new MemoryDb();
  await recordSalesDeliveryEvent(db as any, {
    id: "evt-unmatched-permanent-bounce",
    type: "email.bounced",
    created_at: NOW,
    data: { email_id: "provider-only-bounce", to: ["Bad.Address@example.com"], bounce: { type: "Permanent", reason: "mailbox does not exist" } },
  }, NOW);
  await recordSalesDeliveryEvent(db as any, {
    id: "evt-unmatched-complaint",
    type: "email.complained",
    created_at: NOW,
    data: { email_id: "provider-only-complaint", to: ["Opted.Out@example.com"] },
  }, NOW);

  assert.deepEqual(db.tables.sales_suppressions.map(row => [row.email, row.reason]).sort(), [
    ["bad.address@example.com", "bounced"],
    ["opted.out@example.com", "complained"],
  ]);
  assert.equal(db.tables.sales_email_provider_events.every(row => row.match_method === "unmatched"), true);
});

test("unmatched transient and undetermined bounces are recorded without global suppression", async () => {
  const db = new MemoryDb();
  for (const [emailId, bounceType] of [["transient-event", "Transient"], ["undetermined-event", "Undetermined"]]) {
    await recordSalesDeliveryEvent(db as any, {
      id: "evt-" + emailId,
      type: "email.bounced",
      created_at: NOW,
      data: { email_id: emailId, to: ["Temporary@example.com"], bounce: { type: bounceType, reason: "temporary delivery issue" } },
    }, NOW);
  }
  assert.equal(db.tables.sales_email_provider_events.length, 2);
  assert.equal(db.tables.sales_suppressions.length, 0);
});

const inbound = { type: "email.received", created_at: NOW, data: { email_id: "inbound-1", from: "Example Clinic <CLINIC@example.com>", subject: "Website review", in_reply_to: "outbound-provider-1" } };
test("duplicate inbound callbacks create one reply and one task without reopening completed work", async () => {
  const db = fixture(); Object.assign(db.tables.sales_messages[0], { status: "sent", sent_at: NOW });
  await recordSalesReply(db as any, inbound, async () => "Yes, send it", NOW);
  db.tables.sales_tasks[0].status = "completed";
  await recordSalesReply(db as any, inbound, async () => { throw new Error("Must reuse stored reply"); }, NOW);
  assert.equal(db.tables.sales_messages.filter((row) => row.direction === "inbound").length, 1);
  assert.equal(db.tables.sales_tasks.length, 1);
  assert.equal(db.tables.sales_tasks[0].status, "completed");
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
  assert.equal(db.tables.prospects[0].outreach_status, "replied");
});

test("unmatched inbound mail enters reconciliation instead of sender-recency matching", async () => {
  const db = fixture();
  const unrelated = { type: "email.received", data: { email_id: "unmatched-1", from: "clinic@example.com", subject: "Question" } };
  const result = await recordSalesReply(db as any, unrelated, async () => "Could you send details?", NOW);
  assert.equal(result?.matched, false);
  const row = db.tables.sales_messages.find((message) => message.direction === "inbound");
  assert.equal(row?.prospect_id, null);
  assert.equal(row?.reply_to_message_id, null);
  assert.equal(db.tables.sales_tasks[0]?.task_type, "reply_reconciliation");
  assert.equal(db.tables.prospects[0].outreach_status, "queued");
});

test("automatic replies are retained for review and excluded from human reply status", async () => {
  const db = fixture();
  const event = { ...inbound, data: { ...inbound.data, email_id: "auto-1", subject: "Automatic reply: out of office" } };
  await recordSalesReply(db as any, event, async () => "I am out of office until next week.", NOW);
  const row = db.tables.sales_messages.find((message) => message.direction === "inbound");
  assert.equal(row?.classification, "automatic_reply");
  assert.equal(db.tables.sales_tasks[0]?.task_type, "reply_review");
  assert.equal(db.tables.prospects[0].outreach_status, "queued");
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
});

test("reply retrieval failure still stops follow-ups and retains a manual-review reply", async () => {
  const db = fixture(); Object.assign(db.tables.sales_messages[0], { status: "sent", sent_at: NOW });
  await recordSalesReply(db as any, inbound, async () => { throw new Error("Sending key cannot read"); }, NOW);
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
  assert.equal(db.tables.sales_messages.length, 2);
  const reply = db.tables.sales_messages.find((message) => message.direction === "inbound");
  assert.equal(reply?.status, "replied");
  assert.match(reply?.body_text || "", /body retrieval failed/i);
  assert.doesNotMatch(reply?.body_text || "", /Sending key cannot read/i);
  assert.equal(db.tables.sales_tasks.length, 1);
});

test("opt-outs suppress further sales without creating a reply-sales task", async () => {
  const db = fixture(); Object.assign(db.tables.sales_messages[0], { status: "sent", sent_at: NOW });
  await recordSalesReply(db as any, inbound, async () => "Please stop emailing me", NOW);
  assert.equal(db.tables.sales_suppressions.length, 1);
  assert.equal(db.tables.sales_tasks.length, 0);
});

test("an opt-out also dismisses open manual sales follow-ups, preserving unrelated work", async () => {
  const db = fixture();
  db.tables.sales_tasks.push({ id: "manual", prospect_id: "p1", status: "open", task_type: "follow_up" },
    { id: "unrelated", prospect_id: "p2", status: "open", task_type: "follow_up" },
    { id: "delivery", prospect_id: "p1", status: "open", task_type: "delivery" });
  await suppressSalesRecipient(db as any, "clinic@example.com", "opt_out", "test", NOW);
  assert.equal(db.tables.sales_tasks[0].status, "dismissed");
  assert.equal(db.tables.sales_tasks[1].status, "open");
  assert.equal(db.tables.sales_tasks[2].status, "open");
});

test("classification ignores quoted unsubscribe text and avoids substring matches", () => {
  assert.equal(classifyReply("Yes, send it\nOn Monday Bennie wrote:\nUnsubscribe"), "interested");
  assert.equal(classifyReply("Our showroom looks good"), "unknown");
  assert.equal(normalizeSalesEmail("Company <OWNER@example.com>"), "owner@example.com");
  assert.equal(classifyReply("Automatic reply: out of office until Monday"), "automatic_reply");
  assert.equal(classifyReply("Delivery status notification: message not delivered"), "delivery_notification");
});

test("preparing manual outreach preserves notes and does not claim an email was sent", async () => {
  const db = fixture();
  const input = { prospectId: "p1", action: "prepare" as const, channel: "email" as const, observation: "The contact button is below the fold", bodyText: "Hello", requestId: "manual1", actorId: "admin" };
  await saveManualOutreach(db as any, input, NOW);
  assert.equal(db.tables.prospects[0].outreach_status, "queued");
  assert.equal(db.tables.sales_messages.length, 1);
  assert.match(db.tables.prospects[0].notes, /Keep this research\nSecond note/);
  assert.equal(getOutreachObservation(db.tables.prospects[0].notes), input.observation);
  await saveManualOutreach(db as any, { ...input, action: "contacted" }, NOW);
  await saveManualOutreach(db as any, { ...input, action: "contacted" }, NOW);
  assert.equal(db.tables.sales_tasks.length, 1);
  assert.equal(db.tables.sales_messages.length, 2);
});

test("saving a call twice creates one follow-up and cancelling stops queued reminders", async () => {
  const db = fixture(); db.tables.sales_call_bookings.push({ id: "call1", prospect_id: "p1", status: "booked" });
  db.tables.sales_messages.push({ id: "reminder", status: "queued", provider_payload: { bookingId: "call1" } });
  await saveSalesCallOutcome(db as any, "call1", { nextAction: "Send agreed scope" }, NOW);
  db.tables.sales_tasks[0].status = "completed";
  await saveSalesCallOutcome(db as any, "call1", { nextAction: "Send agreed scope", status: "cancelled" }, NOW);
  assert.equal(db.tables.sales_tasks.length, 1);
  assert.equal(db.tables.sales_tasks[0].status, "completed");
  assert.equal(db.tables.sales_messages[1].status, "cancelled");
});

test("customer users and platform staff without sales permission cannot operate outreach", () => {
  assert.equal(canManageSalesOperations({ role: "super_admin", status: "active" }), true);
  assert.equal(canManageSalesOperations({ role: "platform_staff", status: "active", staff_permissions: ["sales"] }), true);
  assert.equal(canManageSalesOperations({ role: "super_admin", status: "suspended" }), false);
  for (const role of ["business_admin", "staff", "customer_staff", "platform_staff"]) {
    assert.equal(canManageSalesOperations({ role, staff_permissions: ["customer_health"] }), false);
  }
});

test("CSV import accepts BOM, quoted commas, escaped quotes and multiline notes", () => {
  const { prospects, duplicates } = parseProspectCsv('\uFEFFbusiness name,website,email,phone,notes\r\n"Example, Clinic",https://WWW.Example.com/path,OWNER@example.com,+60 (12) 345-6789,"First line\nVerified ""contact"" button"\r\n');
  assert.equal(duplicates, 0);
  assert.equal(prospects.length, 1);
  assert.equal(prospects[0].name, "Example, Clinic");
  assert.equal(prospects[0].domain, "example.com");
  assert.equal(prospects[0].contact_email, "owner@example.com");
  assert.equal(prospects[0].contact_phone, "60123456789");
  assert.equal(prospects[0].notes, 'First line\nVerified "contact" button');
});

test("CSV import validates the entire file and rejects broken or oversized records", () => {
  for (const csv of [
    'name,email\nExample,not-an-email', 'name,notes\nExample,"unclosed',
    'name,notes\nExample,"closed"text', 'name,name\nExample,Other',
    'name,domain\nExample,javascript://alert.com', 'name,domain\nExample,https://user:secret@example.com',
    'name,phone\nExample,123', 'name,email\nValid,valid@example.com\nInvalid,broken',
    'name\n' + Array.from({ length: 501 }, (_, i) => `Company ${i}`).join('\n'),
    'a'.repeat(500001), '', 'name,email\n',
  ]) assert.throws(() => parseProspectCsv(csv));
});

test("CSV import deduplicates normalized domains, emails and names within one batch", () => {
  const { prospects, duplicates } = parseProspectCsv('name,domain,email,location\nExample,example.com,one@example.com,KL\nOther,www.example.com,two@example.com,SG\nThird,third.com,ONE@example.com,GB\nEXAMPLE,another.com,another@example.com,kl');
  assert.equal(prospects.length, 1);
  assert.equal(duplicates, 3);
  const noHeader = parseProspectCsv('Example,example.com,Clinic,KL,owner@example.com');
  assert.equal(noHeader.prospects[0].source, "csv_import");
});

test("follow-up datetime input preserves local wall-clock time, not UTC", () => {
  const before = process.env.TZ;
  try {
    process.env.TZ = "Asia/Kuala_Lumpur";
    assert.equal(toLocalFollowUpInput("2026-08-31T10:30:00.000Z"), "2026-08-31T18:30");
    assert.equal(new Date(toLocalFollowUpInput("2026-08-31T10:30:00.000Z")).toISOString(), "2026-08-31T10:30:00.000Z");
    assert.equal(toLocalFollowUpInput(null), "");
    assert.equal(toLocalFollowUpInput("invalid"), "");
  } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
});


test("completed no-reply outreach archives in place and cancels pending work idempotently", async () => {
  const db = new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", contact_email: "clinic@example.com",
      status: "qualified", outreach_status: "contacted", next_follow_up_at: NOW }],
    sales_messages: [
      { id: "sent1", prospect_id: "p1", direction: "outbound", status: "sent", sent_at: NOW },
      { id: "pending1", prospect_id: "p1", direction: "outbound", status: "queued" },
    ],
    sales_tasks: [{ id: "task1", prospect_id: "p1", task_type: "follow_up", status: "open" }],
    outreach_enrollments: [{ id: "e1", prospect_id: "p1", status: "active" }],
  });
  assert.equal(await archiveNoReplyProspect(db as any, "p1", NOW), true);
  assert.equal(await archiveNoReplyProspect(db as any, "p1", NOW), false);
  assert.equal(db.tables.prospects[0].outreach_exhausted_at, NOW);
  assert.equal(db.tables.prospects[0].next_follow_up_at, null);
  assert.equal(db.tables.prospects[0].outreach_status, "lost");
  assert.equal(db.tables.sales_messages.find(m => m.id === "sent1")?.status, "sent");
  assert.equal(db.tables.sales_messages.find(m => m.id === "pending1")?.status, "cancelled");
  assert.equal(db.tables.sales_tasks[0].status, "dismissed");
  assert.equal(db.tables.outreach_enrollments[0].status, "stopped");
});

test("a human reply, a converted customer or an in-flight delivery prevents no-reply archival", async () => {
  for (const variant of ["reply", "converted", "sending"]) {
    const db = new MemoryDb({
      prospects: [{ id: "p1", status: "qualified", outreach_status: "contacted",
        ...(variant === "converted" ? { converted_business_id: "business-1" } : {}) }],
      sales_messages: variant === "reply" ? [{ id: "reply", prospect_id: "p1", direction: "inbound" }] :
        variant === "sending" ? [{ id: "sending", prospect_id: "p1", status: "sending" }] : [],
    });
    assert.equal(await archiveNoReplyProspect(db as any, "p1", NOW), false, variant);
    assert.equal(db.tables.prospects[0].outreach_exhausted_at, undefined);
  }
});

test("reactivation requires archived state and never sends or resets previous communications", async () => {
  const db = new MemoryDb({
    prospects: [{ id: "p1", name: "Example Clinic", contact_email: "clinic@example.com",
      status: "lost", outreach_status: "lost", outreach_exhausted_at: NOW,
      marketing_consent: false, next_follow_up_at: null }],
    sales_messages: [{ id: "sent1", prospect_id: "p1", direction: "outbound", status: "sent" }],
    outreach_enrollments: [{ id: "old", prospect_id: "p1", status: "completed" }],
  });
  const restored = await reactivateArchivedProspect(db as any, "p1", "2026-09-22T10:00:00Z");
  assert.equal(restored.outreach_exhausted_at, null);
  assert.equal(restored.outreach_status, "not_started");
  assert.equal(restored.next_follow_up_at, null);
  assert.equal(restored.marketing_consent, false);
  assert.equal(db.tables.sales_messages[0].status, "sent");
  assert.equal(db.tables.outreach_enrollments[0].status, "completed");
  await assert.rejects(reactivateArchivedProspect(db as any, "p1", NOW), /PROSPECT_NOT_ARCHIVED/);
});

test("reactivation fails closed on suppression, active enrollment, sending and conversions", async () => {
  for (const variant of ["suppressed", "active", "sending", "converted"]) {
    const db = new MemoryDb({
      prospects: [{ id: "p1", contact_email: "clinic@example.com", status: "lost",
        outreach_status: "lost", outreach_exhausted_at: NOW,
        ...(variant === "converted" ? { converted_business_id: "b1" } : {}) }],
      sales_suppressions: variant === "suppressed" ? [{ id: "s1", email: "clinic@example.com" }] : [],
      outreach_enrollments: variant === "active" ? [{ id: "e1", prospect_id: "p1", status: "active" }] : [],
      sales_messages: variant === "sending" ? [{ id: "m1", prospect_id: "p1", status: "sending" }] : [],
    });
    await assert.rejects(reactivateArchivedProspect(db as any, "p1", NOW));
    assert.equal(db.tables.prospects[0].outreach_exhausted_at, NOW);
  }
});

test("manual bulk send accepts verified external evidence without CRM consent mutation", async () => {
 const prospect = {...websiteProof,id:"p1",name:"Example Clinic",status:"qualified",outreach_status:"not_started",contact_email:"clinic@example.com",marketing_consent:false,notes:""};
 const evidence = {email:"clinic@example.com",timestamp:"2026-08-25T10:00:00Z",reference:"Recipient signup form record 123",jurisdiction:"MY",recipientType:"business" as const};
 let sends=0;
 const input={prospectId:"p1",channel:"email" as const,templateId:"bulk-introduction",subject:"Hello",bodyText:websiteProof.website_finding + ". A website question for you.",observation:websiteProof.website_finding,requestId:"manual-external-intro",actorId:"admin",
  recipientEvidence:evidence,deliver:async(message:Row)=>{sends++;assert.equal(message.provider_payload.recipientPermissionVerified,true);assert.equal(message.provider_payload.permissionSource,"external_record");assert.match(message.provider_payload.permissionEvidenceHash,/^[a-f0-9]{64}$/);return {id:"fixture-external-provider"};}};
 const blocked = new MemoryDb({prospects:[{...prospect}]});
 await assert.rejects(sendDirectProspectOutreach(blocked as any,{...input,templateId:undefined,observation:"Verified contact page enquiry button is missing",recipientEvidence:undefined},NOW),/CONTACT_PERMISSION_NOT_VERIFIED/);
 assert.equal(sends,0);
 assert.equal(blocked.tables.sales_messages.length,0);
 assert.equal(blocked.tables.prospects[0].marketing_consent,false);
 const db = new MemoryDb({prospects:[{...prospect}]});
 await sendDirectProspectOutreach(db as any,input,NOW);
 assert.equal(sends,1);
 assert.equal(db.tables.prospects[0].marketing_consent,false);
 assert.equal(db.tables.prospects[0].consent_timestamp,undefined);
 assert.equal(db.tables.sales_messages[0].provider_payload.permissionRecipient,"clinic@example.com");
 assert.equal(db.tables.sales_messages[0].provider_message_id,"fixture-external-provider");
 await assert.rejects(sendDirectProspectOutreach(new MemoryDb({prospects:[{...prospect,...permissioned}]}) as any,{...input,recipientEvidence:{...evidence,email:"wrong@example.com"}},NOW),/CONTACT_PERMISSION_NOT_VERIFIED/);
 await assert.rejects(sendDirectProspectOutreach(new MemoryDb({prospects:[prospect],sales_suppressions:[{id:"s1",email:"clinic@example.com"}]}) as any,input,NOW),/CONTACT_SUPPRESSED/);
 assert.equal(sends,1);
});


test("manual introductions and due staged follow-ups retain historical eligibility without manufacturing permission", async () => {
  const db = new MemoryDb({prospects:[{...websiteProof,id:"p1",name:"Example Clinic",status:"qualified",outreach_status:"not_started",contact_email:"clinic@example.com",marketing_consent:false,notes:""}]});
  let sends=0;
  const deliver=async(message:Row)=>{
    assert.equal(message.provider_payload.manualProspectEmail,true);
    assert.equal(message.provider_payload.recipientPermissionVerified,false);
    assert.equal(message.provider_payload.permissionVerifiedAt,null);
    return {id:"manual-fixture-"+ ++sends};
  };
  const intro={prospectId:"p1",channel:"email" as const,templateId:"bulk-introduction",subject:"Hello",bodyText:websiteProof.website_finding,observation:websiteProof.website_finding,requestId:"manual-intro-historical",actorId:"admin",deliver};
  await assert.rejects(sendDirectProspectOutreach(db as any,{...intro,observation:websiteProof.website_finding,bodyText:"No verified finding"},NOW),/OUTREACH_(?:VERIFIED_FINDING_REQUIRED|PREVIEW_IMPROVEMENT_MISMATCH)/);
  assert.equal(sends,0);
  await sendDirectProspectOutreach(db as any,intro,NOW);
  assert.equal(sends,1);
  const followUp={...intro,templateId:"day3_neutral",requestId:"manual-stage1-historical"};
  const due=new Date(new Date(NOW).getTime()+3*86400000).toISOString();
  await assert.rejects(sendDirectProspectOutreach(db as any,followUp,NOW),/OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  db.tables.prospects[0].consent_timestamp=NOW;
  await assert.rejects(sendDirectProspectOutreach(db as any,followUp,due),/CONTACT_SUPPRESSED/);
  assert.equal(sends,1);
  delete db.tables.prospects[0].consent_timestamp;
  await sendDirectProspectOutreach(db as any,followUp,due);
  assert.equal(sends,2);
  assert.equal(db.tables.prospects[0].marketing_consent,false);
  assert.equal(db.tables.prospects[0].consent_timestamp,undefined);
});


test("a prospect-stage claim is stable across refreshed request IDs and can retry only known failed deliveries", async () => {
  const prospect = {
    ...websiteProof, id: "p1", name: "Example Clinic", status: "qualified",
    outreach_status: "contacted", contact_email: "clinic@example.com",
    marketing_consent: false, notes: "",
  };
  const history = {
    id: "intro", prospect_id: "p1", recipient: "clinic@example.com",
    direction: "outbound", channel: "email", status: "sent", sent_at: NOW,
    delivery_state: "provider_accepted", provider_payload: { outreachPolicy: "preview_led_v1" },
  };
  const followUp = {
    prospectId: "p1", channel: "email" as const, templateId: "day3_portfolio_existing",
    subject: "A thoughtful follow-up", bodyText: "A useful next step based on my earlier note.",
    actorId: "admin",
  };
  const dueAt = "2026-09-02T10:00:00.000Z";
  const db = new MemoryDb({ prospects: [prospect], sales_messages: [history] });
  let sends = 0;
  const send = (requestId: string) => sendDirectProspectOutreach(db as any, {
    ...followUp, requestId, deliver: async () => ({ id: "stage-provider-" + ++sends }),
  }, dueAt);
  const first = await send("client-request-one");
  const second = await send("client-request-two");
  assert.equal(first.message.status, "sent");
  assert.equal(second.alreadySent, true);
  assert.equal(second.message.id, first.message.id);
  assert.equal(sends, 1);
  assert.equal(db.tables.sales_messages.filter(row => row.idempotency_key === "direct-prospect-stage:p1:1").length, 1);

  const uncertain = new MemoryDb({
    prospects: [prospect],
    sales_messages: [history, {
      id: "uncertain-stage", idempotency_key: "direct-prospect-stage:p1:1",
      prospect_id: "p1", recipient: prospect.contact_email, direction: "outbound",
      channel: "email", status: "failed", delivery_state: "uncertain",
      provider_payload: { directStage: 1, templateId: "day3_portfolio_existing" },
    }],
  });
  let uncertainSends = 0;
  await assert.rejects(sendDirectProspectOutreach(uncertain as any, {
    ...followUp, requestId: "new-request-after-timeout",
    deliver: async () => { uncertainSends++; return { id: "must-not-send" }; },
  }, dueAt), /OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  assert.equal(uncertainSends, 0);

  const rejected = new MemoryDb({
    prospects: [prospect],
    sales_messages: [history, {
      id: "rejected-stage", idempotency_key: "direct-prospect-stage:p1:1",
      prospect_id: "p1", recipient: prospect.contact_email, direction: "outbound",
      channel: "email", status: "failed", delivery_state: "failed",
      provider_payload: { directStage: 1, templateId: "day3_portfolio_existing" },
    }],
  });
  let retrySends = 0;
  const retry = await sendDirectProspectOutreach(rejected as any, {
    ...followUp, requestId: "retry-after-confirmed-rejection",
    deliver: async () => { retrySends++; return { id: "known-retry-receipt" }; },
  }, dueAt);
  assert.equal(retry.message.status, "sent");
  assert.equal(retrySends, 1);
});

test("manual bulk introduction uses the preview when no verified site finding is available", async () => {
  const db = new MemoryDb({ prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started", contact_email: "clinic@example.com", marketing_consent: false, website_status: "unknown", design_preview_url: "https://previews.example.com/clinic", notes: "" }] });
  let sends = 0;
  const input = { prospectId: "p1", channel: "email" as const, templateId: "bulk-introduction", subject: "A website preview", bodyText: "Hi Example Clinic team, preview: https://previews.example.com/clinic", observation: "", requestId: "neutral-bulk-intro", actorId: "admin", deliver: async () => { sends++; return { id: "neutral-provider-id" }; } };
  await assert.rejects(sendDirectProspectOutreach(db as any, { ...input, observation: "Unverified website finding", bodyText: input.bodyText + " Unverified website finding" }, NOW), /OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH/);
  assert.equal(sends, 0);
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
  await sendDirectProspectOutreach(db as any, input, NOW);
  await sendDirectProspectOutreach(db as any, { ...input, requestId: "neutral-bulk-intro-refreshed-request" }, NOW);
  assert.equal(sends, 1);
  assert.equal(db.tables.sales_messages.filter(message => message.provider_payload?.directProspectFollowUp).length, 2);
});

test("operator reconciliation links an existing inbound record to a verified earlier message without sending",async()=>{
  const db=fixture();Object.assign(db.tables.sales_messages[0],{status:"sent",sent_at:"2026-08-30T10:00:00Z"});
  await recordSalesReply(db as any,{...inbound,data:{...inbound.data,email_id:"unmatched-manual",in_reply_to:""}},async()=>"Yes, send it",NOW);
  const reply=db.tables.sales_messages.find(m=>m.direction==="inbound")!;
  assert.equal(reply.reply_to_message_id,null);
  await reconcileSalesReply(db as any,reply.id,db.tables.sales_messages[0].id,"admin","Verified original thread in the mailbox",NOW);
  assert.equal(db.tables.sales_messages.filter(m=>m.direction==="inbound").length,1);
  assert.equal(reply.reply_to_message_id,db.tables.sales_messages[0].id);
  assert.equal(reply.provider_payload.attribution,"operator_confirmed");
  assert.equal(db.tables.sales_tasks.find(t=>t.task_type==="reply_reconciliation")?.status,"dismissed");
});
test("preview-led manual policy preserves historical eligibility and schedules two manual drafts only",async()=>{
  const prospect={id:"p1",name:"Example Clinic",status:"qualified",outreach_status:"not_started",contact_email:"clinic@example.com",design_preview_url:"https://previews.example.com/clinic",...permissioned};
  const config={id:"s1",name:"Permissioned website review",status:"paused",settings:{outreachPolicy:"preview_led_v1",emailTemplateOverrides:{}}};
  let calls=0;
  const input={prospectId:"p1",channel:"email" as const,templateId:"bulk-introduction",subject:"Website idea",bodyText:"Preview: https://previews.example.com/clinic",requestId:"v2-intro",actorId:"admin",deliver:async()=>{calls++;return {id:"v2-provider"};}};
  const manualProspect={...prospect,marketing_consent:false,consent_timestamp:null,consent_email:null,consent_source:null,contact_jurisdiction:null,contact_recipient_type:null,contact_lawful_basis:null};
  const withdrawn=new MemoryDb({prospects:[{...manualProspect,consent_timestamp:NOW}],outreach_sequences:[config]});
  await assert.rejects(sendDirectProspectOutreach(withdrawn as any,input,NOW),/CONTACT_SUPPRESSED/);
  assert.equal(calls,0);
  const db=new MemoryDb({prospects:[manualProspect],outreach_sequences:[config]});
  await sendDirectProspectOutreach(db as any,input,NOW);
  const drafts=db.tables.sales_messages.filter(m=>m.provider_payload?.directProspectFollowUp);
  assert.equal(calls,1);
  assert.equal(drafts.length,2);
  assert.deepEqual(drafts.map(m=>m.scheduled_at),["2026-09-02T10:00:00.000Z","2026-09-05T10:00:00.000Z"]);
  assert.ok(drafts.every(m=>m.status==="draft"&&m.provider_payload.autoSendEligible===false));
  assert.deepEqual(drafts.map(m=>m.provider_payload.followUpStage),["FOLLOW_UP_1_OF_2","FOLLOW_UP_2_OF_2"]);
  assert.deepEqual(drafts.map(m=>m.provider_payload.delayHours),[48,72]);
  const stage=(templateId:string,date:string)=>sendDirectProspectOutreach(db as any,{...input,templateId,requestId:"v2-"+templateId},date);
  await assert.rejects(stage("day3_neutral","2026-09-01T10:00:00Z"),/OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  await stage("day3_neutral","2026-09-02T10:00:00Z");
  assert.equal(db.tables.prospects[0].next_follow_up_at,"2026-09-05T10:00:00.000Z");
  await assert.rejects(stage("day8_neutral","2026-09-04T10:00:00Z"),/OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  const terminal=await stage("day8_neutral","2026-09-05T10:00:00Z");
  assert.equal(terminal.message.provider_payload.followUpStage,"FOLLOW_UP_2_OF_2");
  assert.equal(terminal.message.provider_payload.recipientPermissionVerified,false);
  assert.equal(terminal.message.provider_payload.manualProspectEmail,true);
  assert.equal(db.tables.prospects[0].marketing_consent,false);
  assert.equal(db.tables.prospects[0].consent_timestamp,null);
  assert.equal(db.tables.prospects[0].next_follow_up_at,"2026-09-07T10:00:00.000Z");
  await assert.rejects(stage("day15_neutral","2026-09-09T10:00:00Z"),/OUTREACH_FOLLOW_UP_STAGE_NOT_DUE/);
  assert.equal(calls,3);
});
test("personal replies preserve verified notes and cannot start a new cold campaign",async()=>{
  const notes="Verified website observation: Original verified finding\nResearch remains intact.";
  const db=new MemoryDb({prospects:[{id:"p1",name:"Example Clinic",status:"qualified",outreach_status:"replied",contact_email:"clinic@example.com",notes}],sales_messages:[{id:"inbound1",prospect_id:"p1",direction:"inbound",channel:"email",recipient:"clinic@example.com",classification:"interested",status:"replied",sent_at:NOW}],sales_tasks:[{id:"task1",prospect_id:"p1",task_type:"reply",status:"open"}]});
  const result=await sendDirectProspectOutreach(db as any,{prospectId:"p1",channel:"email",subject:"Re: Website idea",bodyText:"Thanks for your reply. I can prepare a concept.",observation:"Personal reply is not website research",replyToMessageId:"inbound1",requestId:"personal-reply-test",actorId:"admin",deliver:async()=>({id:"personal-reply-provider"})},NOW);
  assert.equal(result.message.reply_to_message_id,"inbound1");
  assert.equal(result.message.provider_payload.observation,null);
  assert.equal(db.tables.prospects[0].notes,notes);
  assert.equal(db.tables.prospects[0].outreach_status,"replied");
  assert.equal(db.tables.sales_tasks[0].status,"completed");
  assert.equal(db.tables.sales_messages.length,2);
  assert.equal(result.followUp,null);
});

test("local approved delivery stops before claiming a second message after a shared provider failure", async () => {
  for (const code of ["EMAIL_RATE_LIMITED","RESEND_AUTH_REJECTED","RESEND_CONFIG_ERROR","EMAIL_DELIVERY_FAILED"]) {
    const db = fixture();
    db.tables.sales_messages.push({...db.tables.sales_messages[0],id:"m2",scheduled_at:"2026-08-29T10:00:00.000Z",idempotency_key:"second-send"});
    let attempted=0;
    await runSalesDelivery({db:db as any,scope:"prospects",stopOnSharedProviderFailure:true,now:new Date(NOW),send:async()=>{attempted++;throw Error(code);}});
    assert.equal(attempted,1,code);
    assert.equal(db.tables.sales_messages.find(row=>row.id==="m2")?.status,"approved",code);
  }
});

test("evidence-first template activation preserves previously supported manual outreach without a CRM consent record",async()=>{
 const prospect={id:"p1",name:"Example Clinic",status:"qualified",outreach_status:"not_started",contact_email:"clinic@example.com",marketing_consent:false,website_status:"unknown",design_preview_url:"https://previews.example.com/clinic",notes:""};
 const db=new MemoryDb({prospects:[prospect],outreach_sequences:[{id:"s1",name:"Permissioned website review",status:"active",settings:{evidencePackVersion:"evidence-reply-v1",outreachPolicy:"preview_led_v1"}}]});
 let sends=0;
 const input={prospectId:"p1",channel:"email" as const,templateId:"bulk-introduction",subject:"Hello",bodyText:"Hi Example Clinic team, preview: https://previews.example.com/clinic",observation:"",requestId:"manual-evidence-regression",actorId:"admin",deliver:async(message:Row)=>{sends++;assert.equal(message.provider_payload.manualProspectEmail,true);assert.equal(message.provider_payload.recipientPermissionVerified,false);assert.equal(message.provider_payload.permissionVerifiedAt,null);return {id:"manual-evidence-provider",provider:"resend"};}};
 await sendDirectProspectOutreach(db as any,input,NOW);
 assert.equal(sends,1);
 assert.equal(db.tables.prospects[0].marketing_consent,false);
 assert.equal(db.tables.prospects[0].consent_timestamp,undefined);
 assert.ok(db.tables.sales_messages.filter(m=>m.provider_payload?.directProspectFollowUp).every(m=>m.status==="draft"));
 const blocked=new MemoryDb({prospects:[{...prospect,consent_timestamp:NOW}],outreach_sequences:db.tables.outreach_sequences});
 await assert.rejects(sendDirectProspectOutreach(blocked as any,input,NOW),/CONTACT_SUPPRESSED/);
 assert.equal(sends,1);
});

 test("active evidence-first library blocks an unversioned historical prospect draft before dispatch",async()=>{
 const db=fixture();
 db.tables.outreach_sequences[0].name="Permissioned website review";
 db.tables.outreach_sequences[0].settings={evidencePackVersion:"evidence-reply-v1"};
 let calls=0;const result=await run(db,async()=>{calls++;return {id:"unexpected"};});
 assert.equal(calls,0);assert.equal(result.deliveryBlocked,1);assert.equal(db.tables.sales_messages[0].status,"draft");assert.match(db.tables.sales_messages[0].error,/Historical prospect draft/);
});

test("manual bulk introduction accepts a neutral first message without a preview exactly once", async () => {
  const db = new MemoryDb({ prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started", contact_email: "clinic@example.com", marketing_consent: false, website_status: "unknown", design_preview_url: "https://previews.example.com/clinic", notes: "" }] });
  let sends = 0;
  const input = { prospectId: "p1", channel: "email" as const, templateId: "bulk-introduction", subject: "A website preview", bodyText: "Hi Example Clinic team, would a website project be relevant this year?", observation: "", requestId: "neutral-bulk-intro", actorId: "admin", deliver: async () => { sends++; return { id: "neutral-provider-id" }; } };
  await assert.rejects(sendDirectProspectOutreach(db as any, { ...input, observation: "Unverified website finding", bodyText: input.bodyText + " Unverified website finding" }, NOW), /OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH/);
  assert.equal(sends, 0);
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
});
