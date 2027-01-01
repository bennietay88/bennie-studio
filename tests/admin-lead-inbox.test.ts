import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { isLeadFollowUpOverdue } from "../src/lib/adminLeadInbox.js";

test("overdue lead classification uses the follow-up deadline and excludes completed leads", () => {
  const now = Date.parse("2027-01-01T12:00:00.000Z");
  assert.equal(isLeadFollowUpOverdue({ status: "new", nextFollowUpAt: "2027-01-01T11:59:59.000Z" }, now), true);
  assert.equal(isLeadFollowUpOverdue({ status: "contacted", nextFollowUpAt: "2027-01-01T12:00:00.000Z" }, now), true);
  assert.equal(isLeadFollowUpOverdue({ status: "new", nextFollowUpAt: "2027-01-01T12:00:01.000Z" }, now), false);
  assert.equal(isLeadFollowUpOverdue({ status: "new" }, now), false);
  assert.equal(isLeadFollowUpOverdue({ status: "won", nextFollowUpAt: "2027-01-01T11:00:00.000Z" }, now), false);
  assert.equal(isLeadFollowUpOverdue({ status: "lost", nextFollowUpAt: "2027-01-01T11:00:00.000Z" }, now), false);
  assert.equal(isLeadFollowUpOverdue({ status: "closed", nextFollowUpAt: "2027-01-01T11:00:00.000Z" }, now), false);
  assert.equal(isLeadFollowUpOverdue({ status: "new", nextFollowUpAt: "not-a-date" }, now), false);
});

test("lead inbox summary cards open their corresponding enquiry views", () => {
  const source = readFileSync("src/components/SuperAdmin/AdminLeadInbox.tsx", "utf8");
  assert.match(source, /onClick=\{\(\) => setStatus\("new"\)\}/);
  assert.match(source, /onClick=\{\(\) => setStatus\("overdue"\)\}/);
  assert.match(source, /onClick=\{\(\) => setStatus\("all"\)\}/);
  assert.match(source, /aria-pressed=\{status === "new"\}/);
  assert.match(source, /aria-pressed=\{status === "overdue"\}/);
  assert.match(source, /aria-pressed=\{status === "all"\}/);
  assert.match(source, /status === "overdue" \? isLeadFollowUpOverdue\(lead\)/);
  assert.doesNotMatch(source, /&& \(!focusedLeadId \|\| lead\.id === focusedLeadId\)/);
});
