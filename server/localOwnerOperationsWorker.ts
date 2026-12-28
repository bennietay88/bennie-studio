import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { executeOwnerOperationsJob } from "./ownerOperationsRoutes.js";

/** Owner-scoped local agent; public publishing and live pricing are cloud-only. */
export function createLocalOwnerOperationsWorker(db: SupabaseClient) {
  if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.CI) throw new Error("LOCAL_OWNER_OPERATIONS_RUNTIME_REQUIRED");
  const workerId = "local-owner-ops-" + randomUUID();
  let ownerUserId: string | null = null;
  let started = false, closed = false, busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let completed = 0, failed = 0, lastError = "";

  async function cycle() {
    if (closed || busy || !ownerUserId) {
      if (!closed) timer = setTimeout(() => void cycle(), 45_000);
      return;
    }
    busy = true;
    try {
      const { error: heartbeatError } = await db.from("owner_workspace_agents").upsert({
        agent_id: workerId, owner_user_id: ownerUserId,
        host_label: "Bennie Business OS · Local Mac",
        capabilities: ["workspace_snapshot", "catalogue_integrity_check", "content_integrity_check"],
        last_seen_at: new Date().toISOString(),
      }, { onConflict: "agent_id" });
      if (heartbeatError) throw new Error("LOCAL_OWNER_AGENT_HEARTBEAT_FAILED");
      const { error: dueError } = await db.rpc("enqueue_due_owner_workspace_schedules", { p_now: new Date().toISOString(), p_limit: 50 });
      if (dueError) throw new Error("LOCAL_OWNER_SCHEDULE_DISPATCH_FAILED");
      const { data, error } = await db.rpc("claim_owner_workspace_job", {
        p_plane: "local", p_worker_id: workerId, p_now: new Date().toISOString(),
        p_lease_seconds: 240, p_owner_user_id: ownerUserId,
      });
      if (error) throw new Error("LOCAL_OWNER_JOB_CLAIM_FAILED");
      const job = Array.isArray(data) ? data[0] : data;
      if (job) {
        try {
          if (!["workspace_snapshot", "catalogue_integrity_check", "content_integrity_check"].includes(String(job.job_type))) {
            throw new Error("LOCAL_WORKER_TASK_NOT_ALLOWED");
          }
          const result = await executeOwnerOperationsJob(db, job);
          const { data: done, error: doneError } = await db.from("owner_workspace_jobs").update({
            status: "completed", result, completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(), locked_at: null, locked_by: null, lease_until: null,
          }).eq("id", job.id).eq("status", "processing").eq("locked_by", workerId).select("id").maybeSingle();
          if (doneError || !done) throw new Error("LOCAL_OWNER_JOB_LEASE_LOST");
          if (job.schedule_id) await db.from("owner_workspace_schedules").update({
            last_status: "completed", last_error: null, updated_at: new Date().toISOString(),
          }).eq("id", job.schedule_id);
          completed += 1; lastError = "";
        } catch (reason) {
          const message = reason instanceof Error ? reason.message.slice(0, 400) : "LOCAL_OWNER_JOB_FAILED";
          const retry = Number(job.attempts || 0) < Number(job.max_attempts || 3);
          await db.from("owner_workspace_jobs").update({
            status: retry ? "queued" : "failed",
            run_after: retry ? new Date(Date.now() + Math.min(900, 30 * Number(job.attempts || 1)) * 1000).toISOString() : new Date().toISOString(),
            last_error: message, updated_at: new Date().toISOString(),
            locked_at: null, locked_by: null, lease_until: null,
          }).eq("id", job.id).eq("status", "processing").eq("locked_by", workerId);
          if (job.schedule_id) await db.from("owner_workspace_schedules").update({
            last_status: retry ? "retrying" : "failed", last_error: message, updated_at: new Date().toISOString(),
          }).eq("id", job.schedule_id);
          failed += 1; lastError = message;
        }
      }
    } catch (reason) {
      lastError = reason instanceof Error ? reason.message.slice(0, 400) : "LOCAL_OWNER_WORKER_UNAVAILABLE";
    } finally {
      busy = false;
      if (!closed) timer = setTimeout(() => void cycle(), 45_000);
    }
  }

  return {
    bindOwner(owner: string) {
      if (!/^[0-9a-f-]{36}$/i.test(owner)) throw new Error("INVALID_LOCAL_OWNER_ID");
      if (ownerUserId && ownerUserId !== owner) throw new Error("LOCAL_OWNER_ACCOUNT_CHANGE_RESTART_REQUIRED");
      ownerUserId = owner;
    },
    clearOwner(owner: string) {
      if (ownerUserId === owner) ownerUserId = null;
    },
    start() { if (started || closed) return; started = true; void cycle(); },
    status() { return { running: started && !closed, busy, completed, failed, lastError, pollSeconds: 45 }; },
    close() { closed = true; if (timer) clearTimeout(timer); },
  };
}
