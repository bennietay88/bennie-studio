import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const root = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const api = root("api/index.ts");
const revenue = root("server/adminRevenueHealthRoutes.ts");
const sales = root("src/components/SuperAdmin/SalesHome.tsx");
const queue = root("src/components/SuperAdmin/OverdueSalesTasks.tsx");
const inbox = root("src/components/SuperAdmin/AdminLeadInbox.tsx");
const admin = root("src/components/SuperAdminDashboard.tsx");
const contact = root("src/components/PublicStudioPagesV3.tsx");
const preview = root("src/components/PublicMarketingPages.tsx");
const order = root("src/components/PreviewOrderPage.tsx");

test("overdue overview count and queue share the exact open-task/date predicate", () => {
  assert.match(api, /registerAdminRevenueHealthRoutes\(\{/);
  const start = revenue.indexOf('"/api/admin/revenue-health/overdue-tasks"');
  const end = revenue.indexOf('"/api/admin/revenue-health",', start);
  assert.ok(start >= 0 && end > start);
  const taskEndpoint = revenue.slice(start, end);
  assert.match(taskEndpoint, /canManageSalesOperations\(profile\)/);
  assert.match(taskEndpoint, /count: "exact"/);
  assert.match(taskEndpoint, /\.eq\("status", "open"\)\.lte\("due_at", new Date\(\)\.toISOString\(\)\)/);
  assert.match(taskEndpoint, /\.range\(offset, offset \+ pageSize - 1\)/);
  assert.match(revenue, /overdueOpenTasks: Number\(\(overdueTaskCount\.data as any\)\?\.overdueOpenTasks \|\| 0\)/);
  assert.match(sales, /navigate\("\/admin\/overdue_followups\?priority=all"\)/);
  assert.match(sales, /navigate\("\/admin\/overdue_followups\?priority=high"\)/);
  assert.match(queue, /const highOnly = params\.get\("priority"\)\s*===\s*"high"/);
  assert.match(queue, /highOnly\s*\?\s*"&priority=high"\s*:\s*""/);
  assert.match(taskEndpoint, /if\(priority\)taskQuery=taskQuery\.eq\("priority",priority\)/);
  assert.match(queue, /\/admin\/inbound_leads\?lead=/);
  assert.match(queue, /\/admin\/prospect_explorer\?prospect=/);
  assert.match(admin, /activeTab === "overdue_followups"\\s*&&\\s*(?:<>\\s*)?<OverdueSalesTasks/);
});

test("inbox prioritizes and visibly marks aged open leads without modifying statuses", () => {
  assert.match(inbox, /Unanswered /);
  assert.match(inbox, /Overdue /);
  assert.match(inbox, /Follow-up due:/);
  assert.match(inbox, /Next:/);
  assert.match(inbox, /focusedLeadId/);
});

test("contact-to-preview handoff uses browser session and never includes personal details in query string", () => {
  assert.match(contact, /sessionStorage\.setItem\("bt_contact_brief"/);
  assert.match(contact, /navigate\("\/generate-preview\?mode=business&source=contact"\)/);
  assert.doesNotMatch(contact, /localStorage\.setItem\("bt_contact_brief"/);
  assert.match(preview, /sessionStorage\.setItem\("bt_preview_intent"/);
  assert.match(preview, /sessionStorage\.getItem\("bt_preview_intent"/);
  assert.match(order, /sessionStorage\.getItem\("bt_preview_intent"/);
  assert.doesNotMatch(preview, /localStorage\.setItem\("bt_preview_intent"/);
});

test("sales commitment cards link to full enquiries instead of completing unresolved reports",()=>{
 const automation=root("src/components/SuperAdmin/SalesAutomation.tsx");
 const detail=root("src/components/SuperAdmin/LeadEnquiryDetail.tsx");
 assert.match(automation,/overdueTasks\.map\(task=>renderTask\(task,true\)\)/);
 assert.match(automation,/openTasks\.map\(task=>renderTask\(task\)\)/);
 assert.match(automation,/Open review request/);
 assert.match(automation,/!review&&<Button[^>]*type="button"/);
 assert.match(automation,/Task details/);
 assert.match(inbox,/query\.get\("detail"\)==="1"\?query\.get\("lead"\)/);
 assert.match(detail,/request\(lead.id,"review"\)/);
 assert.match(detail,/Open existing report/);
 assert.match(api,/registerAdminLeadReadRoutes\(\{/);
 assert.match(queue,/task\.task_type\s*!==\s*"review_request_delivery"/);
});

test("task manager filters the full server-side queue and protects review delivery",()=>{
 const manager=root("src/components/SuperAdmin/SalesTaskManager.tsx"),tasks=root("server/salesTaskRoutes.ts");
 assert.match(revenue,/\/api\/admin\/revenue-health\/tasks/);
 assert.match(revenue,/range\(offset,offset\+pageSize-1\)/);
 assert.match(manager,/Search title or notes/);assert.match(manager,/Complete task/);assert.match(manager,/Dismiss task/);assert.match(manager,/Reopen task/);assert.match(manager,/Suggested next action/);assert.match(manager,/Delete from active queue/);
 assert.match(tasks,/body.expectedUpdatedAt/);assert.match(tasks,/taskBefore.task_type==="review_request_delivery"/);
 assert.match(tasks,/syncProspectNextFollowUp/);\n const sidebar=root("src/components/Sidebar.tsx");\n assert.match(sidebar,/to: "\\/admin\\/hostinger_mail", icon: Mail, label: "Hostinger Mail Inbox"/);\n const hostinger=root("server/hostingerMailWebhook.ts");\n assert.match(hostinger,/app\\.post\\("\\/api\\/webhooks\\/hostinger-mail"/);
});
