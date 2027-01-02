import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("prospect imports never resume or poll obsolete website audit batches", () => {
  const source = readFileSync(new URL("../src/components/SuperAdmin/ProspectExplorer.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /import-audits|bt_last_prospect_audit|importAuditBatchId|automatic website audits/);
  assert.match(source, /setLastImportSummary/);
  assert.match(source, /const ensureProspectPreview = async/);
  assert.match(source, /\/preview\/generate/);
  assert.match(source, /\/api\/jobs\//);
});
