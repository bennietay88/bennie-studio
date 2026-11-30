import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("prospect import audit polling stops at terminal results and pauses when hidden", () => {
  const source = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
  const start = source.indexOf("// Jobs persist on the server; a closed upload dialog never cancels audits.");
  const end = source.indexOf("const exportImportAudits", start);
  assert.ok(start > 0 && end > start);
  const polling = source.slice(start, end);
  assert.match(polling, /\["queued", "running", "processing"\]\.includes\(audit\.status\)/);
  assert.match(polling, /keepPolling = await refresh\(\)/);
  assert.match(polling, /document\.hidden/);
  assert.match(polling, /document\.addEventListener\("visibilitychange"/);
  assert.match(polling, /clearTimeout\(poll\)/);
  assert.doesNotMatch(polling, /setInterval/);
});
