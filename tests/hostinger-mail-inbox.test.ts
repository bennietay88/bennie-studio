import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertHostingerMailbox } from "../server/hostingerMailApi.ts";

const api = readFileSync("api/index.ts", "utf8");
const provider = readFileSync("server/emailProviders.ts", "utf8");
const routes = readFileSync("server/hostingerMailRoutes.ts", "utf8");
const secret = readFileSync("server/runtimeIntegrationSecrets.ts", "utf8");
const env = readFileSync("server/environmentManager.ts", "utf8");

test("Hostinger API token is registered as a vault-managed integration secret", () => {
  assert.match(secret, /HOSTINGER_MAIL_API_TOKEN/);
  assert.match(env, /HOSTINGER_MAIL_API_TOKEN/);
});

test("Hostinger inbox routes require sales access and never expose mailbox credentials", () => {
  assert.match(routes, /canManageSalesOperations/);
  assert.match(routes, /Cache-Control", "private, no-store"/);
  assert.match(routes, /\/api\/admin\/hostinger-mail\/messages/);
  assert.doesNotMatch(routes, /return res\.json\(\{[^}]*token/);
});

test("Resend remains the exclusive sales outreach sender", () => {
  assert.match(api, /getResendProvider\("sales"\)/);
  assert.match(api, /replyTo/);
  assert.match(provider, /sendHostingerMail/);
  assert.match(api, /purpose !== "sales" && selectEmailProvider/);
});

test("Resend outreach replies are directed to the Hostinger mailbox when no override is configured", () => {
  assert.match(api, /hostinger_smtp_settings/);
  assert.match(api, /hostingerReplyAddress/);
});

test("Hostinger replies are sent with a mailbox-native inReplyTo reference", () => {
  assert.match(readFileSync("server/hostingerMailApi.ts", "utf8"), /inReplyTo: \{ uid: input\.uid, folder: input\.folder \}/);
  assert.match(readFileSync("server/hostingerMailApi.ts", "utf8"), /HOSTINGER_MAIL_API_BASE/);
  assert.match(readFileSync("server/hostingerMailApi.ts", "utf8"), /\/text/);
});
