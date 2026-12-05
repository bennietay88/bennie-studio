import test from "node:test";
import assert from "node:assert/strict";
import { applyProspectEmailEvidence, matchesProspectEmailIssue, readMatchingProspectPage, readProspectSuppressions } from "../src/lib/prospectEmailHealth.ts";

test("email issue filter includes normalized suppression matches and provider history", () => {
  const blocked = new Set(["bad@example.com"]);
  assert.equal(matchesProspectEmailIssue({ contact_email: " BAD@example.com " }, blocked, "suppressed"), true);
  assert.equal(matchesProspectEmailIssue({ contact_email: "other@example.com", emailIssue: [{}] }, blocked, "suppressed"), false);
  assert.equal(matchesProspectEmailIssue({ contact_email: "other@example.com", emailIssue: [{}] }, blocked, "issues"), true);
  assert.equal(matchesProspectEmailIssue({ contact_email: null, emailIssue: [] }, blocked, "issues"), false);
});
test("email issue matching is applied before page selection, including beyond the first database batch", async () => {
  const rows = Array.from({length: 490}, (_, id) => ({ id }));
  const result = await readMatchingProspectPage((start, end) => Promise.resolve({data: rows.slice(start, end + 1), error: null}), row => row.id >= 210 && row.id % 2 === 0, 25, 25, () => false);
  assert.equal(result.count, 140);
  assert.deepEqual(result.data.map(row => row.id), Array.from({length: 25}, (_, i) => 260 + i * 2));
});
test("suppression reads paginate past the API row cap and fail closed on errors", async () => {
  const rows = Array.from({length: 420}, (_, id) => ({ email: "CONTACT" + id + "@example.com" }));
  const query: any = { select: () => query, not: () => query, order: () => query, range: (start: number, end: number) => Promise.resolve({ data: rows.slice(start, end + 1), error: null }) };
  const result = await readProspectSuppressions({ from: () => query });
  assert.equal(result.emails.size, 420);
  assert.equal(result.emails.has("contact419@example.com"), true);
  query.range = () => Promise.resolve({ data: [], error: new Error("denied") });
  assert.ok((await readProspectSuppressions({ from: () => query })).error);
});
test("delivery filters query both provider delivery_state and legacy status, before pagination", () => {
  const calls: unknown[][] = [];
  const query: any = {};
  for (const method of ["eq", "or", "limit", "not"]) query[method] = (...args: unknown[]) => { calls.push([method, ...args]); return query; };
  applyProspectEmailEvidence(query, "bounced");
  assert.ok(calls.some(call => call[0] === "or" && String(call[1]).includes("delivery_state.in.(bounced)")));
  assert.deepEqual(calls.at(-1), ["not", "emailIssue", "is", null]);
  calls.length = 0;
  applyProspectEmailEvidence(query, "issues");
  assert.equal(calls.some(call => call[0] === "not"), false);
});
