import { queueProspectAssets } from "./prospectAssetJobs.js";
import type { Application } from "express";

type AsyncJobRouteDependencies = {
  supabaseAdmin: any;
  authenticate: any;
  rateLimit: any;
  validateBody: any;
  z: any;
  uuidSchema: any;
  safeErrorMessage: (error: unknown) => string;
  getJobWorkerSecret: () => string | undefined;
  processQueuedJob: (jobId?: string) => Promise<any>;
  getProfileForUser: (userId: string) => Promise<any>;
  getReadableAsyncJob: (...args: any[]) => Promise<any>;
  getAsyncJob: (...args: any[]) => Promise<any>;
  captureServerError: (...args: any[]) => void;
  recoverCustomerAiQueue: (...args: any[]) => Promise<any>;
  publishJobToQstash: (jobId: string) => Promise<any>;
  port: number;
  checkMonthlyEnquiryRoutes: (...args: any[]) => Promise<number>;
  refreshLaunchFlags: () => Promise<any>;
  shouldRunMonthlyReportSchedule: () => boolean;
  generateMonthlyGrowthReportDrafts: (...args: any[]) => Promise<any>;
};
type AsyncJobProcessRouteDependencies = Pick<AsyncJobRouteDependencies,
  "supabaseAdmin" | "authenticate" | "rateLimit" | "validateBody" | "z" | "uuidSchema" | "safeErrorMessage"
  | "getJobWorkerSecret" | "processQueuedJob" | "getProfileForUser" | "getReadableAsyncJob">;
type AsyncJobCronRouteDependencies = Pick<AsyncJobRouteDependencies,
  "supabaseAdmin" | "validateBody" | "z" | "uuidSchema" | "processQueuedJob" | "getAsyncJob"
  | "captureServerError" | "recoverCustomerAiQueue" | "publishJobToQstash" | "port"
  | "checkMonthlyEnquiryRoutes" | "refreshLaunchFlags" | "shouldRunMonthlyReportSchedule" | "generateMonthlyGrowthReportDrafts">;

export function registerAsyncJobProcessRoutes(
  app: Application,
  { supabaseAdmin, authenticate, rateLimit, validateBody, z, uuidSchema, safeErrorMessage, getJobWorkerSecret,
    processQueuedJob, getProfileForUser, getReadableAsyncJob }: AsyncJobProcessRouteDependencies,
) {
  app.post(
    "/api/jobs/process",
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "jobs-process" }),
    async (req, res) => {
      const workerSecret = getJobWorkerSecret();
      const provided = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (!workerSecret || provided !== workerSecret) {
        return res.status(401).json({ error: "Unauthorized job worker request" });
      }
      const body = validateBody(z.object({ jobId: uuidSchema.optional() }), req, res);
      if (!body) return;
      try {
        const outcome = await processQueuedJob(body.jobId);
        return res.json(outcome);
      } catch (error: any) {
        console.error("[AsyncJobs] Worker failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/jobs/:jobId", authenticate, async (req: any, res: any) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!uuidSchema.safeParse(req.params.jobId).success) {
      return res.status(400).json({ error: "Invalid job ID" });
    }
    try {
      const profile = await getProfileForUser(req.user.id);
      const access = await getReadableAsyncJob(supabaseAdmin, req.params.jobId, profile, req.user.id);
      if (access.forbidden) return res.status(403).json({ error: "Forbidden" });
      const job = access.job;
      if (!job) return res.status(404).json({ error: "Job not found" });
      return res.json({
        id: job.id,
        jobType: job.job_type,
        status: job.status,
        attempts: job.attempts,
        maxAttempts: job.max_attempts,
        result: job.status === "completed" ? job.result : null,
        error: job.status === "failed" ? job.last_error : null,
        createdAt: job.created_at,
        updatedAt: job.updated_at,
        completedAt: job.completed_at,
      });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });
}

export function registerAsyncJobCronRoutes(
  app: Application,
  { supabaseAdmin, validateBody, z, uuidSchema, processQueuedJob, getAsyncJob, captureServerError,
    recoverCustomerAiQueue, publishJobToQstash, port, checkMonthlyEnquiryRoutes, refreshLaunchFlags,
    shouldRunMonthlyReportSchedule, generateMonthlyGrowthReportDrafts }: AsyncJobCronRouteDependencies,
) {
  app.post("/api/cron/website-audit-worker", async (req: any, res: any) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorized" });
    const body = validateBody(z.object({ jobId: uuidSchema }).strict(), req, res);
    if (!body) return;
    try {
      const candidate = await getAsyncJob(supabaseAdmin, body.jobId);
      if (!candidate || candidate.job_type !== "website_audit") return res.status(404).json({ error: "Audit job not found" });
      const outcome = await processQueuedJob(body.jobId);
      res.setHeader("Cache-Control", "no-store");
      return res.json({ processed: outcome.processed, status: outcome.job?.status || "not_claimed" });
    } catch (error: any) {
      captureServerError(error, { phase: "website_audit_worker" });
      return res.status(503).json({ error: "Audit worker temporarily unavailable" });
    }
  });

  // Each audit gets its own invocation and deadline. The cron request only
  // recovers expired leases and orchestrates a small bounded batch.
  app.get("/api/cron/website-audits", async (req: any, res: any) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorized" });
    try {
      const now = new Date().toISOString();
      let customerAiRecovery: any = { available: false };
      try { customerAiRecovery = await recoverCustomerAiQueue(supabaseAdmin); }
      catch (error) { captureServerError(error, { phase: "customer_ai_queue_recovery" }); }
      const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: stale, error: staleError } = await supabaseAdmin.from("async_jobs")
        .select("id,job_type,business_id,payload,locked_at,attempts,max_attempts")
        .in("job_type", ["website_audit", "seo_audit"]).eq("execution_policy","online_only").eq("status", "processing").lt("locked_at", staleBefore)
        .order("locked_at", { ascending: true }).limit(12);
      if (staleError) throw staleError;
      let recoveredStaleJobs = 0;
      let exhaustedStaleJobs = 0;
      for (const staleJob of stale || []) {
        const exhausted = Number(staleJob.attempts) >= Number(staleJob.max_attempts);
        const { data, error } = await supabaseAdmin.from("async_jobs").update({
          status: exhausted ? "failed" : "queued",
          locked_at: null,
          locked_by: null,
          run_after: now,
          ...(exhausted ? { last_error: "Audit worker expired after its maximum attempts.", completed_at: now } : { completed_at: null }),
        }).eq("id", staleJob.id).eq("status", "processing")
          .eq("locked_at", staleJob.locked_at).eq("attempts", staleJob.attempts)
          .select("id").maybeSingle();
        if (error) throw error;
        if (data) {
          if (exhausted) exhaustedStaleJobs += 1;
          else recoveredStaleJobs += 1;
          if (staleJob.job_type === "seo_audit" && staleJob.payload?.auditRunId) {
            const { error: runSyncError } = await supabaseAdmin.from("seo_audit_runs").update({
              status: exhausted ? "failed" : "queued",
              error_message: exhausted ? "Audit worker expired after its maximum attempts." : null,
              completed_at: exhausted ? now : null,
            }).eq("id", staleJob.payload.auditRunId).eq("business_id", staleJob.business_id).eq("job_id", staleJob.id);
            if (runSyncError) captureServerError(runSyncError, { phase: "seo_stale_job_status_sync", jobId: staleJob.id });
          }
        }
      }

      const {data:localRouting,error:localRoutingError}=await supabaseAdmin.rpc("local_internal_jobs_enabled");
      if(localRoutingError)throw localRoutingError;
      const prospectAssets = localRouting===true?{deferredToLocal:true}:await queueProspectAssets(supabaseAdmin,process.env.APP_PUBLIC_URL||process.env.PUBLIC_APP_URL||"https://app.bennietay.com").catch(error=>{captureServerError(error,{phase:"prospect_asset_queue"});return {error:"Preparation deferred"};});
      const { data: queued, error: pendingError } = await supabaseAdmin.from("async_jobs")
        .select("id").eq("job_type", "website_audit").eq("execution_policy","online_only").eq("status", "queued")
        .lte("run_after", now).order("priority",{ascending:true}).order("created_at", { ascending: true }).limit(50);
      if (pendingError) throw pendingError;
      const { data: queuedSeo, error: queuedSeoError } = await supabaseAdmin.from("async_jobs")
        .select("id").eq("job_type", "seo_audit").eq("execution_policy","online_only").eq("status", "queued")
        .lte("run_after", now).order("created_at", { ascending: true }).limit(12);
      if (queuedSeoError) throw queuedSeoError;
      const seoDispatches = await Promise.allSettled((queuedSeo || []).map((job: any) => publishJobToQstash(job.id)));
      const dispatchedSeo = seoDispatches.filter((result) => result.status === "fulfilled" && result.value.published).length;
      const failedSeoDispatches = seoDispatches.length - dispatchedSeo;
      for (const result of seoDispatches) {
        if (result.status === "rejected") captureServerError(result.reason, { phase: "seo_queued_job_dispatch" });
      }
      const workerPath = "/api/cron/website-audit-worker";
      const workerUrl = process.env.VERCEL_ENV === "production"
        ? `https://app.bennietay.com${workerPath}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}${workerPath}`
          : `http://127.0.0.1:${port}${workerPath}`;
      // QStash dispatches each bounded job separately; fall back to the existing worker when unavailable.
      const dispatched = await Promise.allSettled((queued || []).map((job:any)=>publishJobToQstash(job.id)));
      const fallback = (queued || []).filter((_job:any,i:number)=>dispatched[i].status!=="fulfilled"||!(dispatched[i] as PromiseFulfilledResult<any>).value.published).slice(0,12);
      const outcomes = await Promise.allSettled(fallback.map(async (job: any) => {
        const response = await fetch(workerUrl, {
          method: "POST",
          headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id }),
          signal: AbortSignal.timeout(40_000),
        });
        if (!response.ok) throw new Error(`AUDIT_WORKER_HTTP_${response.status}`);
        return await response.json() as { processed: boolean; status: string };
      }));
      const completed = outcomes.filter((result) => result.status === "fulfilled" && result.value.status === "completed").length;
      const failedAttempts = outcomes.filter((result) => result.status === "fulfilled" && result.value.status === "failed").length;
      const unconfirmed = outcomes.filter((result) => result.status === "rejected").length;
      const { error: serviceReviewError } = await supabaseAdmin.rpc("queue_service_reviews");
      if (serviceReviewError) captureServerError(serviceReviewError, { phase: "service_review_queue" });
      let checkedEnquiryRoutes = 0;
      try { checkedEnquiryRoutes = await checkMonthlyEnquiryRoutes(supabaseAdmin); }
      catch (error) { captureServerError(error, { phase: "enquiry_route_checks" }); }
      let monthlyReportDrafts: any = { enabled: false };
      const flags = await refreshLaunchFlags();
      if (flags.monthly_reporting_workflow) {
        if (!shouldRunMonthlyReportSchedule()) {
          monthlyReportDrafts = { enabled: true, skipped: "outside_monthly_window" };
        } else {
          try { monthlyReportDrafts = { enabled: true, ...(await generateMonthlyGrowthReportDrafts(supabaseAdmin)) }; }
          catch (reportError: any) {
            monthlyReportDrafts = { enabled: true, error: "Draft generation failed" };
            captureServerError(reportError, { phase: "monthly_growth_report_cron" });
          }
        }
      }
      res.setHeader("Cache-Control", "no-store");
      return res.json({ prospectAssets, qstashAuditDispatches:dispatched.filter(r=>r.status==="fulfilled"&&r.value.published).length, customerAiRecovery, recoveredStaleJobs, exhaustedStaleJobs, dispatched: (queued || []).length, dispatchedSeo, failedSeoDispatches, completed, failedAttempts, unconfirmed, monthlyReportDrafts, checkedEnquiryRoutes });
    } catch (err: any) {
      captureServerError(err, { phase: "website_audit_cron" });
      return res.status(503).json({ error: "Website audit recovery temporarily unavailable." });
    }
  });
}
