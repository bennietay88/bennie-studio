import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolvePinnedPublicAddress } from "../server/fetchPinnedPublic.js";

test("pinned public fetch rejects a hostname resolving to loopback before making a request", async () => {
  await assert.rejects(resolvePinnedPublicAddress("localhost"), /PRIVATE_AUDIT_URL/);
});

test("HTTPS socket lookup is pinned to the exact address validated by DNS", () => {
  const source = readFileSync("server/fetchPinnedPublic.ts", "utf8");
  assert.match(source, /const pinned = await resolvePinnedPublicAddress\(parsed\.hostname, timeoutMs\)/);
  assert.match(source, /lookup: \(_hostname, options, callback\) => \{/);
  assert.match(source, /callback\(null, pinned\.address, pinned\.family\)/);
  assert.match(source, /callback\(null, \[pinned\]\)/);
});
