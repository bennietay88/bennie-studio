import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { hasAal2Session } from "../server/authMfa.js";

function request(aal: string, sub = "owner") {
  const payload = Buffer.from(JSON.stringify({ aal, sub })).toString("base64url");
  return { headers: { authorization: "Bearer header." + payload + ".signature" }, user: { id: "owner" } };
}

test("shared AAL2 gate accepts only the authenticated user's elevated session", () => {
  assert.equal(hasAal2Session(request("aal2")), true);
  assert.equal(hasAal2Session(request("aal1")), false);
  assert.equal(hasAal2Session(request("aal2", "another-user")), false);
});

test("shared AAL2 gate fails closed for missing or malformed bearer claims", () => {
  assert.equal(hasAal2Session({ headers: {}, user: { id: "owner" } }), false);
  assert.equal(hasAal2Session({ headers: { authorization: "Bearer malformed" }, user: { id: "owner" } }), false);
  assert.equal(hasAal2Session({ headers: { authorization: "Bearer header.@@@.signature" }, user: { id: "owner" } }), false);
  assert.equal(hasAal2Session({ headers: { authorization: "Bearer header.e30.signature" }, user: {} }), false);
});

test("all production secret write surfaces use the same AAL2 guard", () => {
  for (const path of ["server/portableConfigBackup.ts", "server/runtimeIntegrationSecrets.ts", "server/runtimeAiSecrets.ts", "server/vercelEnvironmentRoutes.ts"]) {
    const source = readFileSync(path, "utf8");
    assert.match(source, /hasAal2Session/);
    assert.doesNotMatch(source, /function hasMfa/);
  }
});
