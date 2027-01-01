import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("shared admin metric card is an accessible full-surface button", () => {
  const source = read("src/components/SuperAdmin/ClickableMetricCard.tsx");
  assert.match(source, /<button/);
  assert.match(source, /type="button"/);
  assert.match(source, /onClick=\{onClick\}/);
  assert.match(source, /focus-visible:ring/);
  assert.match(source, /aria-label=/);
});

test("daily operations cards open leads, delivery, SLA and appointment details", () => {
  const source = read("src/components/SuperAdmin/DailyOperations.tsx");
  assert.match(source, /label="New enquiries"[\s\S]*?\/admin\/inbound_leads\?filter=new/);
  assert.match(source, /label="Delivery active"[\s\S]*?\/admin\/projects/);
  assert.match(source, /label="Delivery SLA"[\s\S]*?\/admin\/projects/);
  assert.match(source, /label="Today's appointments"[\s\S]*?setShowAppointments/);
  assert.match(source, /aria-label="Today's appointments"/);
});

test("revenue cards open their corresponding enquiry, follow-up, engagement and proposal views", () => {
  const source = read("src/components/SuperAdmin/RevenueCommand.tsx");
  for (const route of [
    "/admin/inbound_leads?filter=new",
    "/admin/inbound_leads?filter=all",
    "/admin/overdue_followups?priority=all",
    "/admin/sales_automation?tab=insights",
    "/admin/proposals_deals",
  ]) assert.ok(source.includes(route), `Missing destination ${route}`);
  assert.match(source, /<ClickableMetricCard/);
});

test("operations control metric cards switch to matching detail tabs", () => {
  const source = read("src/components/SuperAdmin/OperationsControlCenter.tsx");
  for (const tab of ["health", "delivery", "approvals", "billing"]) {
    assert.ok(source.includes(`"${tab}"`), `Missing operations detail tab ${tab}`);
  }
  assert.match(source, /onClick=\{\(\) => setActiveOpsTab\(tab\)\}/);
  assert.match(source, /<Tabs value=\{activeOpsTab\}/);
});

test("finance metric cards reveal matching ledger rows", () => {
  const source = read("src/components/SuperAdmin/FinanceDashboard.tsx");
  for (const view of ["income", "expenses", "all", "fx", "unreconciled", "review"]) {
    assert.ok(source.includes(`setSelectedFinanceView("${view}")`), `Missing finance view ${view}`);
  }
  assert.match(source, /transactions\.filter/);
  assert.match(source, /tx\.transaction_type === "refund"/);
  assert.match(source, /fee\/i\.test\(tx\.transaction_type\)/);
  assert.match(source, /aria-label="Selected finance details"/);
});

test("sales automation metric cards open their corresponding tabs", () => {
  const source = read("src/components/SuperAdmin/SalesAutomation.tsx");
  for (const tab of ["control", "queue", "insights", "calls", "tasks"]) {
    assert.ok(source.includes(`setActiveTab("${tab}")`), `Missing sales automation tab ${tab}`);
  }
  assert.match(source, /function Metric\([\s\S]*?onClick: \(\) => void/);
});

test("studio growth and monetisation metrics use actionable buttons", () => {
  const growth = read("src/components/SuperAdmin/StudioGrowthPanel.tsx");
  const monetisation = read("src/components/SuperAdmin/StudioMonetisationPanel.tsx");
  assert.match(growth, /return <button[\s\S]*?navigate\(destination\)/);
  assert.match(monetisation, /return <button[\s\S]*?navigate\(destination\)/);
});

test("proposal status KPI cards filter the proposal pipeline", () => {
  const source = read("src/components/SuperAdmin/ProposalsDeals.tsx");
  for (const view of ["active", "accepted", "paid"]) {
    assert.ok(source.includes(`setProposalView("${view}")`), `Missing proposal filter ${view}`);
  }
  assert.match(source, /visibleProposals\.map/);
  assert.match(source, /aria-pressed=\{active\}/);
});

test("campaign performance metrics open the matching operational records", () => {
  const source = read("src/components/SuperAdmin/LocalCampaignPerformancePanel.tsx");
  for (const route of ["/admin/prospect_explorer", "/admin/sales_automation?tab=calls", "/admin/proposals_deals", "/admin/finance"]) {
    assert.ok(source.includes(route), `Missing campaign metric destination ${route}`);
  }
  assert.match(source, /onClick=\{\(\)\s*=>\s*navigate\(String\(to\)\)\}/);
});

test("local worker status cards filter their recent queue records", () => {
  const outreach = read("src/components/SuperAdmin/LocalOutreachWorkerPanel.tsx");
  const preview = read("src/components/SuperAdmin/LocalOperationsCenter.tsx");
  assert.match(outreach, /queueFilter===key/);
  assert.match(outreach, /status\.queue\.recent\.filter/);
  assert.match(preview, /queueFilter===k/);
  assert.match(preview, /state\?\.recent\|\|\[\]\)\.filter/);
});

test("custom production metric tiles open the project records", () => {
  const source = read("src/components/SuperAdmin/CustomProductionMetrics.tsx");
  assert.match(source, /<Link[^>]+to="\/admin\/projects"/);
  assert.match(source, /Open project details/);
});

test("commercial readiness report counters open relevant workspaces", () => {
  const source = read("src/components/SuperAdmin/CommercialExecutionPanel.tsx");
  assert.match(source, /reportDestination\(key\)/);
  assert.match(source, /onClick=\{\(\)\s*=>\s*navigate\(reportDestination\(key\)\)\}/);
});

test("owner overview KPI tiles open Studio and Resources detail views", () => {
  const source = read("src/components/SuperAdmin/LocalBusinessOverview.tsx");
  for (const route of [
    "/admin/studio/prospects",
    "/admin/studio/customers",
    "/admin/projects",
    "/admin/studio/followups",
    "/admin/resources",
    "/admin/resources?tab=campaigns",
    "/admin/resources?tab=tasks",
    "/admin/resources?tab=search",
  ]) assert.ok(source.includes(route), `Missing owner overview destination ${route}`);
});

test("lead inbox filter URLs accept all card-supported statuses", () => {
  const source = read("src/components/SuperAdmin/AdminLeadInbox.tsx");
  assert.match(source, /"all","new","contacted","qualified","meeting","proposal","won","lost","closed","overdue","reviews"/);
});
