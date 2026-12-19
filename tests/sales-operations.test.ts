Warning: truncated output (original token count: 14259)
Total output lines: 799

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
  const db = new MemoryDb({…8259 tokens truncated…ernal-provider");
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


test("manual bulk introduction uses the preview when no verified site finding is available", async () => {
  const db = new MemoryDb({ prospects: [{ id: "p1", name: "Example Clinic", status: "qualified", outreach_status: "not_started", contact_email: "clinic@example.com", marketing_consent: false, website_status: "unknown", design_preview_url: "https://previews.example.com/clinic", notes: "" }] });
  let sends = 0;
  const input = { prospectId: "p1", channel: "email" as const, templateId: "bulk-introduction", subject: "A website preview", bodyText: "Hi Example Clinic team, preview: https://previews.example.com/clinic", observation: "", requestId: "neutral-bulk-intro", actorId: "admin", deliver: async () => { sends++; return { id: "neutral-provider-id" }; } };
  await assert.rejects(sendDirectProspectOutreach(db as any, { ...input, observation: "Unverified website finding", bodyText: input.bodyText + " Unverified website finding" }, NOW), /OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH/);
  assert.equal(sends, 0);
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
  await sendDirectProspectOutreach(db as any, input, NOW);
  assert.equal(sends, 1);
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
