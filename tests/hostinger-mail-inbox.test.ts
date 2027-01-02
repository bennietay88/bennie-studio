import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectHostingerInboundCandidate } from "../server/hostingerMailWebhook.js";
import { extractHostingerMessageText, extractHostingerSourceText } from "../server/hostingerMailApi.js";

const api = readFileSync("api/index.ts", "utf8");
const provider = readFileSync("server/emailProviders.ts", "utf8");
const routes = readFileSync("server/hostingerMailRoutes.ts", "utf8");
const inboxUi = readFileSync("src/components/SuperAdmin/HostingerMailInbox.tsx", "utf8");
const webhook = readFileSync("server/hostingerMailWebhook.ts", "utf8");
const mailApi = readFileSync("server/hostingerMailApi.ts", "utf8");
const secret = readFileSync("server/runtimeIntegrationSecrets.ts", "utf8");
const env = readFileSync("server/environmentManager.ts", "utf8");
const vaultMigration = readFileSync("supabase/migrations/20261226152537_hostinger_mail_api_secret.sql", "utf8");

test("Hostinger Mail API token is registered in the secret vault and SQL allowlist", () => {
  assert.match(secret, /HOSTINGER_MAIL_API_TOKEN/);
  assert.match(env, /HOSTINGER_MAIL_API_TOKEN/);
  assert.match(vaultMigration, /HOSTINGER_MAIL_API_TOKEN/);
  assert.match(secret, /https:\/\/api\.mail\.hostinger\.com\/api\/v1\/me/);
});

test("Hostinger inbox routes require sales access and never expose mailbox credentials", () => {
  assert.match(routes, /canManageSalesOperations/);
  assert.match(routes, /Cache-Control", "private, no-store"/);
  assert.match(routes, /\/api\/admin\/hostinger-mail\/messages/);
  assert.match(routes, /requireMfa\(req\)/);
  assert.doesNotMatch(routes, /return res\.json\(\{[^}]*token/);
});

test("Resend remains the only prospect campaign sender and uses Hostinger Reply-To", () => {
  assert.match(api, /getResendProvider\("sales"\)/);
  assert.match(api, /replyTo/);
  assert.match(api, /const resolveSalesReplyTo = async/);
  assert.match(api, /HOSTINGER_FROM_EMAIL \|\| hostinger\.HOSTINGER_SMTP_USER/);
  assert.match(api, /const payload = \{ \.\.\.routedInput, from \}/);
  assert.match(provider, /sendHostingerMail/);
  assert.match(api, /purpose !== "sales" && selectEmailProvider/);
});

test("Hostinger webhook fetches the complete message and safely rejects ambiguous matches", () => {
  assert.match(webhook, /message\.received/);
  assert.match(webhook, /getHostingerMessage\(/);
  assert.match(webhook, /HOSTINGER_INBOUND_MESSAGE_MATCH_AMBIGUOUS/);
  assert.match(webhook, /recordSalesReply\(/);
  assert.match(webhook, /timingSafeEqual/);
});

test("Hostinger message body extraction converts HTML and ignores markup-only bodies", () => {
  assert.equal(
    extractHostingerMessageText({ text: "", html: "<div>Hello&nbsp;from <strong>Hostinger</strong>.</div><script>ignore()</script>" }),
    "Hello from Hostinger .",
  );
  assert.equal(extractHostingerMessageText({ text: "", html: "<div>&nbsp;<br></div>" }), "");
  assert.equal(extractHostingerMessageText({ text: "Plain reply\r\nwith two lines", html: "<p>ignored</p>" }), "Plain reply\nwith two lines");
});

test("Hostinger webhook records metadata for manual review when body retrieval fails", () => {
  assert.match(webhook, /Hostinger email received; body retrieval failed/);
  assert.match(webhook, /hostinger_inbound_body_unavailable_persisted/);
  assert.match(webhook, /Incoming email was recorded for review/);
  assert.match(webhook, /return res\.status\(503\)/);
});

test("Hostinger replies use native threading and handle the no-content response", () => {
  assert.match(mailApi, /inReplyTo: \{ uid: input\.uid, folder: input\.folder \}/);
  assert.match(mailApi, /HOSTINGER_MAIL_API_BASE/);
  assert.match(mailApi, /if \(response\.status === 204\) return null/);
  assert.match(mailApi, /\/text/);
});

test("uncertain in-app replies reuse the same idempotency key instead of risking duplicate sends", () => {
  assert.match(inboxUi, /const requestId = replyRequestId \|\| crypto\.randomUUID\(\)/);
  assert.match(inboxUi, /requestId,/);
  assert.match(inboxUi, /setSelected\(result as MailDetail\);[\s\S]{0,100}setReplyRequestId\(null\)/);
  assert.match(routes, /This reply has already been attempted\. Check the Sent folder before retrying\./);
});

test("Hostinger webhook resolves repeated sender and subject by the uniquely nearest event timestamp", () => {
  const eventTime = new Date("2026-12-31T13:00:00.000Z");
  const candidates = [
    { uid: 41, date: "2026-12-31T12:59:00.000Z" },
    { uid: 42, date: "2026-12-31T13:00:03.000Z" },
    { uid: 43, date: "2026-12-31T13:08:00.000Z" },
  ];
  assert.equal(selectHostingerInboundCandidate(candidates, eventTime)?.uid, 42);
});

test("Hostinger webhook fails closed when repeated messages have indistinguishable timestamps", () => {
  const eventTime = new Date("2026-12-31T13:00:00.000Z");
  const candidates = [
    { uid: 51, date: "2026-12-31T12:59:59.500Z" },
    { uid: 52, date: "2026-12-31T13:00:00.500Z" },
  ];
  assert.equal(selectHostingerInboundCandidate(candidates, eventTime), null);
  assert.equal(selectHostingerInboundCandidate(candidates, null), null);
});

test("Hostinger webhook resolves a single candidate without relying on timestamps", () => {
  const candidates = [{ uid: 61, date: "2026-12-31T13:00:00.000Z" }];
  assert.equal(selectHostingerInboundCandidate(candidates, null)?.uid, 61);
});

test("Hostinger RFC822 fallback extracts plain text and decodes quoted-printable", () => {
  const source = [
    "From: customer@example.com",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    "Hello=2C Bennie=21",
  ].join("\r\n");
  assert.equal(extractHostingerSourceText(source).text, "Hello, Bennie!");
});

test("Hostinger RFC822 fallback extracts a plain-text MIME alternative", () => {
  const source = [
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="bennie-boundary"',
    "",
    "--bennie-boundary",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    "SGVsbG8gZnJvbSB0aGUgaW5ib3gu",
    "--bennie-boundary",
    "Content-Type: text/html; charset=utf-8",
    "",
    "<p>Hello from the inbox.</p>",
    "--bennie-boundary--",
    "",
  ].join("\r\n");
  assert.equal(extractHostingerSourceText(source).text, "Hello from the inbox.");
});
