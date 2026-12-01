import assert from "node:assert/strict";
import test from "node:test";
import { canReuseIdempotentJob } from "../server/jobQueue.ts";

const baseInput = {
  jobType: "seo_audit" as const,
  businessId: "business-a",
  userId: "user-a",
  payload: { auditRunId: "run-a", projectId: "project-a" },
  idempotencyKey: "seo:run-a",
};
const baseJob = {
  job_type: "seo_audit" as const,
  business_id: "business-a",
  user_id: "user-a",
  payload: baseInput.payload,
};

test("an idempotency retry reuses a job only for the same tenant and actor", () => {
  assert.equal(canReuseIdempotentJob(baseJob, baseInput), true);
  assert.equal(canReuseIdempotentJob({ ...baseJob, business_id: "business-b" }, baseInput), false);
  assert.equal(canReuseIdempotentJob({ ...baseJob, user_id: "user-b" }, baseInput), false);
  assert.equal(canReuseIdempotentJob({ ...baseJob, job_type: "website_audit" }, baseInput), false);
  assert.equal(canReuseIdempotentJob({ ...baseJob, payload: { ...baseJob.payload, auditRunId: "run-b" } }, baseInput), false);
});

test("legacy public audit jobs are reusable only for the exact verified lead request", () => {
  const input = {
    jobType: "website_audit" as const,
    businessId: "business-a",
    payload: { leadId: "lead-a", leadEmail: "owner@example.com", url: "https://example.com" },
  };
  const legacyJob = {
    job_type: "website_audit" as const,
    business_id: null,
    user_id: null,
    payload: input.payload,
  };
  assert.equal(canReuseIdempotentJob(legacyJob, input), true);
  assert.equal(canReuseIdempotentJob({ ...legacyJob, payload: { ...input.payload, leadId: "lead-b" } }, input), false);
  assert.equal(canReuseIdempotentJob({ ...legacyJob, payload: { ...input.payload, url: "https://other.example" } }, input), false);
});
