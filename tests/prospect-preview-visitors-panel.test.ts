import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const panel=readFileSync(new URL("../src/components/SuperAdmin/PreviewVisitorsPanel.tsx",import.meta.url),"utf8");
test("preview visitor list is prospect-linked and follow-up is a task-only action",()=>{
  assert.match(panel,/prospect_id/);
  assert.match(panel,/preview-follow-up/);
  assert.match(panel,/No email was sent/);
  assert.match(panel,/Open CRM/);
});
