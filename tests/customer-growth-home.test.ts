import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

test("the legacy overview still links to the Website Studio workspace", () => {
  const dashboard = read("src/components/DashboardOverview.tsx");
  const website = read("src/components/MyWebsitePage.tsx");
  assert.match(dashboard, /label: "My Website"/);
  assert.match(dashboard, /navigate\("\/dashboard\/my-website"\)/);
  assert.match(dashboard, /Open Website Studio, preview your site and review launch progress/);
  assert.match(website, /Website Studio/);
  assert.match(website, /canEditWebsite/);
  assert.match(website, /Edit website/);
  assert.match(website, /Website Studio/);
});

test("recent enquiry and appointment panels display the saved API fields and link to full queues", () => {
  const dashboard = read("src/components/DashboardOverview.tsx");
  for (const field of [
    "lead.name", "lead.message", "lead.email", "lead.phone", "lead.created_at", "lead.status",
    "appointment.customer_name", "appointment.service", "appointment.date",
    "appointment.time", "appointment.status",
  ]) {
    assert.ok(dashboard.includes(field), `missing recent activity field: ${field}`);
  }
  assert.match(dashboard, /All enquiries/);
  assert.match(dashboard, /navigate\("\/dashboard\/leads"\)/);
  assert.match(dashboard, /All appointments/);
  assert.match(dashboard, /navigate\("\/dashboard\/appointments"\)/);
  assert.match(dashboard, /No enquiries have been received yet/);
  assert.match(dashboard, /No appointments have been booked yet/);
});

test("appointments use the canonical customer name and booking date/time, not unsupported aliases", () => {
  const dashboard = read("src/components/DashboardOverview.tsx");
  const summaryRoute = read("server/dashboardSummaryRoutes.ts");
  assert.ok(summaryRoute.includes('.select("id,customer_name,service,date,time,status,created_at")'));
  assert.match(dashboard, /appointment\.customer_name \|\| "Booking request"/);
  assert.match(dashboard, /appointment\.date \? new Date\(/);
  assert.doesNotMatch(dashboard, /appointment\.name \|\| appointment\.title/);
  assert.doesNotMatch(dashboard, /appointment\.scheduled_at/);
});
