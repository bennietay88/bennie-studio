import assert from "node:assert/strict";
import test from "node:test";
import { recoverHostingerInboundBodies } from "../server/hostingerMailRecovery.js";

const token = "hostinger-test-token-12345";
const baseRow = {
  id: "inbound-1",
  recipient: "customer@example.com",
  subject: "Re: Website enquiry",
  sent_at: "2027-01-01T10:00:00.000Z",
  provider_message_id: "hostinger:AC123:INBOX:42",
  provider_payload: {
    provider: "hostinger",
    hostingerMailboxResourceId: "AC123",
    hostingerMailboxAddress: "hello@example.com",
    hostingerFolder: "INBOX",
    hostingerUid: "42",
    hostingerMessageId: "<mail-42@example.com>",
    references: ["<sent-1@example.com>"],
  },
  body_text: "[Hostinger email received; body retrieval failed (HOSTINGER_INBOUND_BODY_UNAVAILABLE). Preview: Hello. Open the Hostinger inbox to read the original message.]",
};

function createDb(rows: any[]) {
  const calls: string[] = [];
  let selectedLimit = rows.length;
  const builder: any = {
    select(columns: string) { calls.push("select:" + columns); return this; },
    eq(column: string, value: unknown) { calls.push("eq:" + column + ":" + String(value)); return this; },
    or(value: string) { calls.push("or:" + value); return this; },
    like(column: string, value: string) { calls.push("like:" + column + ":" + value); return this; },
    order(column: string) { calls.push("order:" + column); return this; },
    limit(value: number) { calls.push("limit:" + value); selectedLimit = value; return this; },
    update(value: unknown) { calls.push("update:" + JSON.stringify(value)); return this; },
    then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
      return Promise.resolve({ data: rows.slice(0, selectedLimit), error: null }).then(resolve, reject);
    },
  };
  return { db: { from: (table: string) => { calls.push("from:" + table); return builder; } }, calls };
}

const recoveredMessage = {
  message: {
    uid: 42,
    path: "INBOX",
    date: "2027-01-01T10:00:00.000Z",
    subject: "Re: Website enquiry",
    from: { name: "Customer", address: "customer@example.com" },
    messageId: "<reply-42@example.com>",
    inReplyTo: "<sent-1@example.com>",
    references: ["<sent-1@example.com>"],
    headers: { "x-mailbox": "hello@example.com" },
  },
  content: { text: "Hello, please send the proposal." },
};

test("Hostinger recovery upgrades the existing idempotent placeholder without sending mail", async () => {
  const { db, calls } = createDb([baseRow]);
  const saved: any[] = [];
  const result = await recoverHostingerInboundBodies({
    db,
    resolveApiToken: async () => token,
    loadMessage: async (_token, mailbox, folder, uid) => {
      assert.equal(mailbox, "AC123");
      assert.equal(folder, "INBOX");
      assert.equal(uid, 42);
      return recoveredMessage as any;
    },
    saveReply: async (_db, event, getBody, now) => {
      saved.push({ event, body: await getBody(), now });
      return { matched: true, classification: "interested" };
    },
    now: () => "2027-01-02T00:00:00.000Z",
  });

  assert.deepEqual(result, {
    status: "completed", scanned: 1, attempted: 1, recovered: 1, pending: 0, skipped: 0, failed: 0, manualReview: 0,
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].body, "Hello, please send the proposal.");
  assert.equal(saved[0].event.provider, "hostinger");
  assert.equal(saved[0].event.data.email_id, baseRow.provider_message_id);
  assert.equal(saved[0].event.data.provider_payload.hostingerUid, "42");
  assert.equal(saved[0].event.data.in_reply_to, "<sent-1@example.com>");
  assert.ok(calls.includes("from:sales_messages"));
  assert.ok(calls.some(call => call.startsWith("or:provider_payload->>hostingerRecoveryStatus")));
});

test("Hostinger recovery does not query messages when the provider token is absent", async () => {
  const { db, calls } = createDb([baseRow]);
  const result = await recoverHostingerInboundBodies({ db, resolveApiToken: async () => undefined });
  assert.equal(result.status, "not_configured");
  assert.equal(result.attempted, 0);
  assert.equal(calls.length, 0);
});

test("Hostinger recovery skips invalid stored mailbox coordinates without contacting the provider", async () => {
  const { db } = createDb([{ ...baseRow, provider_payload: { provider: "hostinger", hostingerUid: "not-a-uid" } }]);
  let called = false;
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async () => { called = true; return recoveredMessage as any; },
    saveReply: async () => { throw new Error("must not save"); },
  });
  assert.equal(called, false);
  assert.equal(result.skipped, 1);
  assert.equal(result.recovered, 0);
  assert.equal(result.status, "partial");
});

test("Hostinger recovery never changes a stored recipient when provider metadata disagrees", async () => {
  const { db } = createDb([baseRow]);
  let saved = false;
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async () => ({
      ...recoveredMessage,
      message: { ...recoveredMessage.message, from: { address: "different@example.com", name: "Other" } },
    } as any),
    saveReply: async () => { saved = true; return { matched: false, classification: "manual_review" }; },
  });
  assert.equal(saved, false);
  assert.equal(result.skipped, 1);
  assert.equal(result.recovered, 0);
});

test("Hostinger recovery leaves empty provider bodies pending for another bounded attempt", async () => {
  const { db } = createDb([baseRow]);
  let saved = false;
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async () => ({ ...recoveredMessage, content: {} } as any),
    saveReply: async () => { saved = true; return { matched: false, classification: "manual_review" }; },
  });
  assert.equal(saved, false);
  assert.equal(result.pending, 1);
  assert.equal(result.recovered, 0);
  assert.equal(result.status, "partial");
});

test("Hostinger recovery reports provider errors per row and continues to later records", async () => {
  const second = { ...baseRow, id: "inbound-2", provider_message_id: "hostinger:AC123:INBOX:43", provider_payload: { ...baseRow.provider_payload, hostingerUid: "43" } };
  const { db } = createDb([baseRow, second]);
  let saved = 0;
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async (_token, _mailbox, _folder, uid) => {
      if (uid === 42) throw Object.assign(new Error("provider down"), { code: "HOSTINGER_PROVIDER_TEMPORARY" });
      return recoveredMessage as any;
    },
    saveReply: async () => { saved += 1; return { matched: false, classification: "manual_review" }; },
  });
  assert.equal(saved, 1);
  assert.equal(result.scanned, 2);
  assert.equal(result.attempted, 2);
  assert.equal(result.failed, 1);
  assert.equal(result.recovered, 1);
  assert.equal(result.status, "partial");
});

test("Hostinger recovery caps its batch at twenty records", async () => {
  const { db, calls } = createDb(Array.from({ length: 30 }, (_, index) => ({
    ...baseRow,
    id: "inbound-" + index,
    provider_message_id: "hostinger:AC123:INBOX:" + (42 + index),
    provider_payload: { ...baseRow.provider_payload, hostingerUid: String(42 + index) },
  })));
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token, limit: 500,
    loadMessage: async () => recoveredMessage as any,
    saveReply: async () => ({ matched: false, classification: "manual_review" }),
  });
  assert.equal(result.scanned, 20);
  assert.ok(calls.includes("limit:20"));
});


test("Hostinger recovery marks malformed coordinates as manual review and excludes them next time", async () => {
  const malformed = { ...baseRow, provider_payload: { provider: "hostinger", hostingerUid: "invalid" } };
  const { db, calls } = createDb([malformed]);
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async () => { throw new Error("must not fetch"); },
    saveReply: async () => { throw new Error("must not save"); },
  });
  assert.equal(result.manualReview, 1);
  assert.ok(calls.some(call => call.includes('"hostingerRecoveryStatus":"manual_review"')));
});

test("Hostinger recovery applies bounded retry metadata to transient provider failures", async () => {
  const { db, calls } = createDb([baseRow]);
  const result = await recoverHostingerInboundBodies({
    db, resolveApiToken: async () => token,
    loadMessage: async () => { throw Object.assign(new Error("temporary"), { code: "HOSTINGER_TEMPORARY" }); },
    saveReply: async () => ({ matched: false, classification: "manual_review" }),
    now: () => "2027-01-02T00:00:00.000Z",
  });
  assert.equal(result.failed, 1);
  assert.ok(calls.some(call => call.includes('"hostingerRecoveryStatus":"retry"')));
  assert.ok(calls.some(call => call.includes('"hostingerRecoveryAttempts":1')));
});
