import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("super-admin home is the unified Command Centre while specialist sales routes remain available", () => {
  const dashboard = read("src/components/SuperAdminDashboard.tsx");
  const sidebar = read("src/components/Sidebar.tsx");
  assert.match(dashboard, /const CommandCentre = React\.lazy\(\(\) => import\("\.\/SuperAdmin\/CommandCentre"\)\)/);
  assert.match(dashboard, /isSuperAdmin \? <CommandCentre \/> : <DailyOperations \/>/);
  assert.match(dashboard, /activeTab === "sales_home" && <SalesHome \/>/);
  assert.match(sidebar, /to: "\/admin", icon: LayoutDashboard, label: "Command Centre"/);
  assert.match(sidebar, /label: "Command Centre"/);
});

test("Command Centre reads authoritative operational health and open sales tasks", () => {
  const component = read("src/components/SuperAdmin/CommandCentre.tsx");
  assert.match(component, /fetch\("\/api\/admin\/revenue-health"/);
  assert.match(component, /fetch\("\/api\/admin\/revenue-health\/tasks\?status=open&page=1"/);
  for (const field of [
    "pendingLeadResponses", "overdueFollowUps", "activeProspects", "acceptedProposals",
    "activeProjects", "openDeliveryTasks", "pendingApprovals", "openSupportTickets",
    "urgentSupportTickets", "openUpdateRequests", "postedIncomeRecords",
    "unreconciledFinanceRecords", "failedStripeWebhooks",
  ]) assert.ok(component.includes(field), `missing operational measure: ${field}`);
  assert.match(component, /posted records are not necessarily reconciled cash/i);
  assert.ok(component.includes("const OperationalCommandQueue = React.lazy"));
  assert.match(component, /OperationalCommandQueue compact/);
  assert.match(component, /Customer and delivery priorities/);
  assert.match(component, /Sales and outreach follow-ups/);
  assert.match(component, /accepted proposals; acceptance is not proof of payment/i);
});

test("priority actions deep-link to existing specialist workspaces without executing actions", () => {
  const component = read("src/components/SuperAdmin/CommandCentre.tsx");
  for (const route of [
    "/admin/inbound_leads", "/admin/prospect_explorer", "/admin/projects",
    "/admin/hostinger_mail", "/admin/operations_control", "/admin/status",
    "/admin/daily_operations", "/admin/overdue_followups",
  ]) assert.ok(component.includes(route), `missing quick action route: ${route}`);
  assert.match(component, /onClick=\{\(\) => open\(taskDestination\(task\)\)\}/);
  assert.match(component, /taskDestination\(task: QueueTask\)/);
});


test("customer lifecycle priorities are visible on first load instead of hidden behind a disclosure", () => {
  const component = read("src/components/SuperAdmin/CommandCentre.tsx");
  assert.doesNotMatch(component, /showLifecycleQueue/);
  assert.match(component, /<section aria-label="Customer and delivery priorities"/);
  assert.match(component, /<OperationalCommandQueue compact \/>/);
  assert.match(component, /Full operations workspace/);
  assert.doesNotMatch(component, /Customer and delivery priorities · open shared lifecycle queue/);
});
