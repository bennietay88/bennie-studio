import type { SupabaseClient } from "@supabase/supabase-js";

export type AsyncJobStatus = "queued" | "processing" | "completed" | "failed" | "cancelled";
// Only job types with registered handlers may enter the queue through this API.
export type AsyncJobType = "website_audit" | "seo_audit";

export interface AsyncJobRecord {
  id: string;
  job_type: AsyncJobType;
  execution_policy?: "online_only" | "local_only";
  status: AsyncJobStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_at: string | null;
  locked_by: string | null;
  business_id: string | null;
  user_id: string | null;
  payload: Record<string, any>;
  result: Record<string, any> | null;
  last_error: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface CreateAsyncJobInput {
  jobType: AsyncJobType;
  payload: Record<string, any>;
  businessId?: string | null;
  userId?: string | null;
  priority?: number;
  maxAttempts?: number;
  idempotencyKey?: string | null;
  runAfter?: string | null;
}

export function canReuseIdempotentJob(
  existing: Pick<AsyncJobRecord, "job_type" | "business_id" | "user_id" | "payload">,
  input: CreateAsyncJobInput,
): boolean {
  const businessId = input.businessId || null;
  const userId = input.userId || null;
  if (existing.job_type !== input.jobType || existing.user_id !== userId) return false;
  const sameRequest = input.jobType === "website_audit"
    ? existing.payload?.leadId === input.payload?.leadId
      && existing.payload?.leadEmail === input.payload?.leadEmail
      && existing.payload?.url === input.payload?.url
    : existing.payload?.auditRunId === input.payload?.auditRunId
      && existing.payload?.projectId === input.payload?.projectId
      && existing.payload?.businessId === input.payload?.businessId
      && existing.payload?.url === input.payload?.url;
  if (!sameRequest) return false;
  if (existing.business_id === businessId) return true;

  // Older public website audit rows were created before their verified lead's
  // tenant was attached to the job. Permit only the exact same lead/email/URL
  // request to reuse that legacy row during rollout.
  return input.jobType === "website_audit"
    && existing.business_id === null
    && Boolean(businessId)
    && sameRequest;
}

export function canReadAsyncJob(
  job: Pick<AsyncJobRecord, "job_type" | "business_id" | "user_id">,
  profile: { role?: string | null; status?: string | null; business_id?: string | null; staff_permissions?: unknown } | null | undefined,
  userId: string,
) {
  if (profile?.status !== "active" || !profile.role) return false;
  if (profile.role === "super_admin") return true;
  if (profile.role === "platform_staff") {
    const permission = job.job_type === "website_audit" && !job.business_id ? "sales" : "delivery";
    return Array.isArray(profile.staff_permissions) && profile.staff_permissions.includes(permission);
  }
  if (job.user_id === userId) return true;
  return Boolean(job.business_id && profile.business_id === job.business_id);
}

export const getJobWorkerSecret = () =>
  process.env.JOB_WORKER_SECRET || process.env.INTERNAL_JOB_SECRET || "";

export const getWorkerBaseUrl = () => {
  const explicit = process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "";
};

export async function createAsyncJob(
  supabaseAdmin: SupabaseClient,
  input: CreateAsyncJobInput,
) {
  const payload = {
    job_type: input.jobType,
    payload: input.payload || {},
    business_id: input.businessId || null,
    user_id: input.userId || null,
    priority: input.priority ?? 100,
    max_attempts: input.maxAttempts ?? 3,
    run_after: input.runAfter || new Date().toISOString(),
    idempotency_key: input.idempotencyKey || null,
  };

  const { data, error } = await supabaseAdmin
    .from("async_jobs")
    .insert(payload)
    .select("*")
    .single();

  if (!error) return { job: data as AsyncJobRecord, existing: false };

  if (input.idempotencyKey && error.code === "23505") {
    const { data: existing, error: existingError } = await supabaseAdmin
      .from("async_jobs")
      .select("*")
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing && canReuseIdempotentJob(existing as AsyncJobRecord, input)) {
      return { job: existing as AsyncJobRecord, existing: true };
    }
    if (existing) throw new Error("ASYNC_JOB_IDEMPOTENCY_SCOPE_MISMATCH");
  }

  throw error;
}

export async function getAsyncJob(
  supabaseAdmin: SupabaseClient,
  jobId: string,
) {
  const { data, error } = await supabaseAdmin
    .from("async_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();
  if (error) throw error;
  return data as AsyncJobRecord | null;
}

const CUSTOMER_JOB_RESULT_COLUMNS =
  "id,job_type,status,attempts,max_attempts,result,last_error,created_at,updated_at,completed_at,business_id,user_id";

/** Fetch job results only after a narrow, server-scoped ownership check. */
export async function getReadableAsyncJob(
  supabaseAdmin: SupabaseClient,
  jobId: string,
  profile: { role?: string | null; status?: string | null; business_id?: string | null; staff_permissions?: unknown } | null | undefined,
  userId: string,
) {
  if (profile?.status !== "active" || !profile.role) return { job: null, forbidden: true };

  const elevated = profile.role === "super_admin" || profile.role === "platform_staff";
  const scopeFilter = [
    `user_id.eq.${userId}`,
    ...(profile.business_id ? [`business_id.eq.${profile.business_id}`] : []),
  ].join(",");
  let metadataQuery = supabaseAdmin
    .from("async_jobs")
    .select("id,job_type,business_id,user_id")
    .eq("id", jobId);
  if (!elevated) metadataQuery = metadataQuery.or(scopeFilter);

  const { data: metadata, error: metadataError } = await metadataQuery.maybeSingle();
  if (metadataError) throw metadataError;
  if (!metadata) return { job: null, forbidden: false };
  if (!canReadAsyncJob(metadata, profile, userId)) return { job: null, forbidden: true };

  let resultQuery = supabaseAdmin
    .from("async_jobs")
    .select(CUSTOMER_JOB_RESULT_COLUMNS)
    .eq("id", jobId);
  if (!elevated) resultQuery = resultQuery.or(scopeFilter);

  const { data: job, error: resultError } = await resultQuery.maybeSingle();
  if (resultError) throw resultError;
  return { job: (job as AsyncJobRecord | null) || null, forbidden: false };
}

/** Failed jobs require an explicit administrative reset; scheduled retries remain queued. */
export function canClaimAsyncJob(job: Pick<AsyncJobRecord,"status"|"attempts"|"max_attempts"|"run_after">, now = Date.now()) {
  const due = Date.parse(job.run_after);
  return job.status === "queued" && job.attempts < job.max_attempts && Number.isFinite(due) && due <= now;
}

export async function claimAsyncJob(
  supabaseAdmin: SupabaseClient,
  jobId?: string,
  workerId = `worker-${Date.now()}`,
  executionPolicy: "online_only" | "local_only" = "online_only",
  payloadContains?: Record<string, unknown>,
) {
  let candidate: AsyncJobRecord | null = null;
  const now = new Date().toISOString();

  if (jobId) {
    candidate = await getAsyncJob(supabaseAdmin, jobId);
    if (!candidate || candidate.status !== "queued" || (candidate.execution_policy || "online_only") !== executionPolicy
      || (payloadContains && Object.entries(payloadContains).some(([key,value])=>candidate!.payload?.[key]!==value))) return null;
  } else {
    let query = supabaseAdmin
      .from("async_jobs")
      .select("*")
      .eq("status", "queued")
      .eq("execution_policy", executionPolicy)
      .lte("run_after", now)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1);
    if(payloadContains)query=query.contains("payload",payloadContains);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    candidate = data as AsyncJobRecord | null;
  }

  if (!candidate || !canClaimAsyncJob(candidate, Date.parse(now))) return null;

  const nextAttempt = candidate.attempts + 1;
  const { data: claimed, error } = await supabaseAdmin
    .from("async_jobs")
    .update({
      status: "processing",
      attempts: nextAttempt,
      locked_at: new Date().toISOString(),
      locked_by: workerId,
      last_error: null,
    })
    .eq("id", candidate.id)
    .eq("status", candidate.status)
    .eq("execution_policy", executionPolicy)
    // Compare-and-swap: another invocation must not claim the same queued attempt.
    .eq("attempts", candidate.attempts)
    .eq("run_after", candidate.run_after)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return claimed as AsyncJobRecord | null;
}

export async function completeAsyncJob(
  supabaseAdmin: SupabaseClient,
  jobId: string,
  result: Record<string, any>,
  workerId?: string | null,
) {
  let query = supabaseAdmin
    .from("async_jobs")
    .update({
      status: "completed",
      result,
      locked_at: null,
      locked_by: null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);
  // A timed-out invocation must never complete a job claimed by a newer worker.
  if (workerId) query = query.eq("status", "processing").eq("locked_by", workerId);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) throw error;
  if (workerId && !data) throw new Error("JOB_LEASE_LOST");
}

export function shouldRetryAsyncJobFailure(
  job: { job_type: string; attempts: number; max_attempts: number },
  errorStatusCode?: number,
): boolean {
  if (job.job_type !== "website_audit" && job.job_type !== "seo_audit") return false;
  // Blocked/invalid target websites are permanent audit failures. Retry only
  // transient transport, rate-limit, or server problems within the job budget.
  const terminalAuditCodes = new Set([400, 401, 403, 404, 410, 422]);
  return job.attempts < job.max_attempts
    && !(job.job_type === "website_audit" && terminalAuditCodes.has(errorStatusCode || 0));
}

export async function failAsyncJob(
  supabaseAdmin: SupabaseClient,
  job: AsyncJobRecord,
  errorMessage: string,
  errorStatusCode?: number,
) {
  const retry = shouldRetryAsyncJobFailure(job, errorStatusCode);
  const delayMs = Math.min(15 * 60 * 1000, 30_000 * 2 ** Math.max(job.attempts - 1, 0));
  const runAfter = retry ? new Date(Date.now() + delayMs).toISOString() : job.run_after;
  let query = supabaseAdmin
    .from("async_jobs")
    .update({
      status: retry ? "queued" : "failed",
      run_after: runAfter,
      locked_at: null,
      locked_by: null,
      last_error: errorMessage,
      completed_at: retry ? null : new Date().toISOString(),
    })
    .eq("id", job.id);
  // Do not requeue or fail an attempt after its lease has been replaced.
  if (job.locked_by) query = query.eq("status", "processing").eq("locked_by", job.locked_by).eq("attempts", job.attempts);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { status: retry ? "queued" as const : "failed" as const, run_after: runAfter };
}

export async function publishJobToQstash(jobId: string, delaySeconds = 0) {
  const token = process.env.QSTASH_TOKEN;
  const workerSecret = getJobWorkerSecret();
  const baseUrl = getWorkerBaseUrl();
  if (!token || !workerSecret || !baseUrl) {
    return { published: false, reason: "QStash is not configured" };
  }

  const callbackUrl = `${baseUrl}/api/jobs/process`;
  const response = await fetch(`https://qstash.upstash.io/v2/publish/${callbackUrl}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "Upstash-Forward-Authorization": `Bearer ${workerSecret}`,
      ...(delaySeconds > 0 ? { "Upstash-Delay": `${Math.ceil(delaySeconds)}s` } : {}),
    },
    body: JSON.stringify({ jobId }),
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`QSTASH_PUBLISH_FAILED:${response.status}:${details.slice(0, 160)}`);
  }

  return { published: true, response: await response.json().catch(() => ({})) };
}
