import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync("src/components/SuperAdmin/ProspectExplorer.tsx", "utf8");
const salesRoutes = readFileSync("server/salesAutomationRoutes.ts", "utf8");
const api = readFileSync("api/index.ts", "utf8");
const sales = readFileSync("server/salesOperations.ts", "utf8");
const lifecycleRoutes = readFileSync("server/prospectLifecycleRoutes.ts", "utf8");

test("prospect table exposes sorting and uses sorted rows", () => {
  assert.match(ui, /setSortMode/);
  assert.match(ui, /Highest score/);
  assert.match(ui, /sortedProspects\.map/);
});

test("email sends in-app while WhatsApp continues through wa.me", () => {
  assert.equal(/mailto:/.test(ui), false);
  assert.match(ui, /https:\/\/wa\.me\//);
  assert.match(ui, /Send email/);
  assert.doesNotMatch(ui, /Send WhatsApp/);
});

test("direct outreach endpoint sends email through the server and records delivery", () => {
  assert.match(salesRoutes, /action: z\.enum\(\["prepare", "contacted", "send"\]\)/);
  assert.match(salesRoutes, /sendDirectSalesEmail/);
  assert.doesNotMatch(salesRoutes, /sendDirectSalesWhatsApp/);
  assert.match(salesRoutes, /Direct WhatsApp is not enabled/);
  assert.match(sales, /sendDirectProspectOutreach/);
  assert.match(sales, /status: "sent"/);
});


test("prospect table headers expose clickable directional sort controls", () => {
  assert.match(ui, /SortableHeader label="Company"/);
  assert.match(ui, /SortableHeader label="Contact"/);
  assert.match(ui, /SortableHeader label="Website"/);
  assert.match(ui, /SortableHeader label="Opportunity"/);
  assert.match(ui, /SortableHeader label="Score \/ next action"/);
  assert.match(ui, /SortableHeader label="Outreach"/);
  assert.match(ui, /SortableHeader label="Next Step"/);
  assert.match(ui, /ArrowUpDown/);
  assert.match(ui, /aria-sort=/);
});

test("prospect composer avoids extra checkboxes while server rules reject missing evidence and suppressions", () => {
  assert.match(ui, /min-h-0 min-w-0 flex-1 overflow-y-auto/);
  assert.match(ui, /shrink-0 gap-3 border-t/);
  assert.doesNotMatch(ui, /hasDocumentedMarketingConsent\(outreachProspect\)/);
  assert.doesNotMatch(ui, /Recipient email permission/);
  assert.doesNotMatch(ui, /recipientPermissionConfirmed/);
  assert.match(sales, /salesEmailPermissionBlockReason\(prospect, new Date\(now\)\)/);
  assert.doesNotMatch(ui, /Record verified opt-in/);
  assert.match(ui, /Copy email draft/);
  assert.match(sales, /OUTREACH_OBSERVATION_REQUIRED/);
  assert.match(salesRoutes, /OUTREACH_OBSERVATION_REQUIRED/);
  assert.match(sales, /CONTACT_SUPPRESSED/);
  assert.match(sales, /CONTACT_SUPPRESSED/);
  assert.doesNotMatch(sales, /hasDocumentedMarketingConsent\(contact\)/);
});

test("first-touch outreach does not require scored intent evidence on the client or API", () => {
  assert.doesNotMatch(ui, /First-touch qualification/);
  assert.doesNotMatch(salesRoutes, /OUTREACH_QUALIFICATION_REQUIRED|qualification: z\.object/);
  assert.doesNotMatch(sales, /OUTREACH_QUALIFICATION_REQUIRED|evaluateOutreachQualification/);
});


test("bulk prospect deletion uses caller-authenticated soft delete and reports actual results", () => {
  const bulk = readFileSync("server/prospectFollowUps.ts", "utf8");
  assert.match(bulk, /actorDb\.rpc\("soft_delete_prospect"/);
  assert.doesNotMatch(bulk, /from\("prospects"\)\.delete\(/);
  assert.match(api, /registerProspectLifecycleRoutes\(/);
  assert.match(lifecycleRoutes, /bulkManageProspectFollowUps\(supabaseAdmin, body\.ids, body\.action, actorDb\)/);
  assert.match(ui, /result\.processedIds/);
});

test("bulk outreach drafts remain independently reviewable while dispatch enforces recipient eligibility", () => {
  for (const name of ["ManualBulkProspectFollowUps", "ManualBulkProspectIntros"]) {
    const modal = readFileSync("src/components/SuperAdmin/" + name + ".tsx", "utf8");
    assert.match(modal, /draftOnly: true/);
    if (name === "ManualBulkProspectIntros") {
      assert.match(modal, /const ready = prepared\.filter\(\(row\) => !row\.permissionReason \|\| Boolean\(externalRecords\[/);
      assert.match(modal, /recipientEvidence: externalRecords\[/);
      assert.match(modal, /CONTACT_PERMISSION_NOT_VERIFIED/);
    }
    assert.match(modal, /No emails submitted/);
  }
  assert.match(salesRoutes, /error\?\.code === "P0001" && error\?\.message === "prospect is not eligible for outreach"/);
});

test("follow-up bulk preflight separates prepared drafts from dispatch-ready recipients", () => {
  const modal = readFileSync("src/components/SuperAdmin/ManualBulkProspectFollowUps.tsx", "utf8");
  assert.match(modal, /const ready = prepared\.filter\(\(row\) => !row\.permissionReason \|\| Boolean\(externalRecords\[/);
  assert.match(modal, /awaiting recipient evidence/);
  assert.match(modal, /marketing_consent === false && payload\.prospect\.consent_timestamp/);
  assert.match(modal, /emails=\{prepared\.map/);
  assert.match(modal, /recipientEvidence: externalRecords\[/);
});
