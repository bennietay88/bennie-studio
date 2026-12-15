import assert from "node:assert/strict";
import test from "node:test";
import { formatCurrentReport, formatPublishedReport } from "../src/lib/customerReportDownload.ts";

test("current report distinguishes zero from unavailable measurements", () => {
  const report = formatCurrentReport("Example Dental", {enquiries:0, whatsAppClicks:2, callClicks:0, bookings:0, pageViews:10, topEnquiryPage:null, mostUsedEnquiryPath:null, opportunity:null}, [{id:"work", title:"Updated contact page"}], "Review the contact form");
  assert.match(report, /Business: Example Dental/);
  assert.match(report, /Enquiries received: 0/);
  assert.match(report, /Top enquiry page: Not enough data yet/);
  assert.match(report, /Updated contact page/);
  assert.match(report, /Review the contact form/);
});

test("published download preserves reviewed period, evidence and recommendation", () => {
  const report = formatPublishedReport("Example Dental", {report_month:"2026-10", summary:"Reviewed results", payload:{measured:{pageViews:12, enquiries:0},completedWork:[{title:"Contact page",details:"Form verified"}]},recommendations:["Monitor enquiries"]});
  assert.match(report, /Report period: 2026-10/);
  assert.match(report, /Enquiries: 0/);
  assert.match(report, /Contact page: Form verified/);
  assert.match(report, /Reviewed next action: Monitor enquiries/);
});
