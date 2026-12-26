import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
  findMatchingSearchConsoleProperty,
  isGoogleSearchConsoleMetricDate,
  signSeoOAuthState,
  verifySeoOAuthState,
} from "../server/seo/googleSearchConsole.js";

test("Google refresh tokens are encrypted and authenticated", () => {
  process.env.SEO_TOKEN_ENCRYPTION_KEY = "test-encryption-key-with-enough-entropy";
  const encrypted = encryptGoogleRefreshToken("refresh-token-secret");
  assert.ok(!encrypted.includes("refresh-token-secret"));
  assert.equal(decryptGoogleRefreshToken(encrypted), "refresh-token-secret");
  const altered = JSON.parse(encrypted);
  altered.data = Buffer.from("tampered").toString("base64");
  assert.throws(() => decryptGoogleRefreshToken(JSON.stringify(altered)));
});

test("Google OAuth state is signed, validated and expires", () => {
  process.env.SEO_OAUTH_STATE_SECRET = "test-state-secret";
  const now = Date.now();
  const state = { nonce: "nonce", businessId: "business", projectId: "project", userId: "user", issuedAt: now };
  const signed = signSeoOAuthState(state);
  assert.deepEqual(verifySeoOAuthState(signed, now), state);
  assert.throws(() => verifySeoOAuthState(signed + "tamper", now));
  assert.throws(() => verifySeoOAuthState(signSeoOAuthState({ ...state, issuedAt: now - 11 * 60_000 }), now), /EXPIRED/);
});

test("Search Console property selection matches domain and URL-prefix properties", () => {
  const properties = [
    { siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" },
    { siteUrl: "https://www.example.com/", permissionLevel: "siteFullUser" },
  ];
  assert.equal(findMatchingSearchConsoleProperty(properties, "https://example.com").siteUrl, "sc-domain:example.com");
  assert.equal(findMatchingSearchConsoleProperty(properties.slice(1), "https://example.com").siteUrl, "https://www.example.com/");
  assert.equal(findMatchingSearchConsoleProperty(properties, "other.com"), null);
  assert.equal(findMatchingSearchConsoleProperty([{ siteUrl: "https://example.com/blog/" }], "https://example.com"), null);
});


test("Search Console metric dates must be real ISO calendar dates", () => {
  assert.equal(isGoogleSearchConsoleMetricDate("2026-12-26"), true);
  assert.equal(isGoogleSearchConsoleMetricDate("2026-02-29"), false);
  assert.equal(isGoogleSearchConsoleMetricDate("2026-13-01"), false);
  assert.equal(isGoogleSearchConsoleMetricDate("not-a-date"), false);
});
