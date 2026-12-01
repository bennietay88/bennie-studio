import crypto from "node:crypto";
import type { Express } from "express";
import type { z } from "zod";
import { captureServerError } from "./observability.js";
import { isAuditShareCode } from "./auditShareLinks.js";

type Dependencies = {
  app: Express;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string }) => any;
  UUID_SCHEMA: z.ZodTypeAny;
  EMAIL_SCHEMA: z.ZodTypeAny;
  supabaseAdmin: any;
  getAsyncJob: (supabaseAdmin: any, jobId: string) => Promise<any>;
  normalizeWebsiteAuditResult: (result: any) => any;
  safeErrorMessage: (error: any) => string;
};

export function registerPublicWebsiteAuditRoutes({ app, rateLimit, UUID_SCHEMA, EMAIL_SCHEMA, supabaseAdmin, getAsyncJob, normalizeWebsiteAuditResult, safeErrorMessage }: Dependencies) {
  app.get("/api/public/website-audit/shares/:code",
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "public-website-audit-share" }),
    async (req: any, res: any) => {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      const code = String(req.params.code || "");
      if (!isAuditShareCode(code)) return res.status(404).json({ error: "Review not found." });
      try {
        const { data: job, error } = await supabaseAdmin.from("async_jobs")
          .select("id,job_type,payload,status,result,last_error,updated_at,completed_at")
          .eq("job_type", "website_audit")
          .contains("payload", { shareCode: code })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (!job) return res.status(404).json({ error: "Review not found." });
        return res.json({
          id: job.id,
          businessName: job.payload?.businessName || "",
          status: job.status,
          deliveryStatus: job.status === "completed" ? job.result?.deliveryStatus || "unknown" : "pending",
          report: job.status === "completed" && job.result?.report ? normalizeWebsiteAuditResult(job.result.report) : null,
          error: job.status === "failed" ? "The automatic review could not be completed." : null,
          updatedAt: job.updated_at,
          completedAt: job.completed_at,
        });
      } catch (error: any) {
        captureServerError(error, { phase: "website_audit_share_lookup" });
        return res.status(503).json({ error: "This review is temporarily unavailable." });
      }
    },
  );

  app.get("/api/public/website-audit/jobs/:jobId",
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "public-website-audit-status" }),
    async (req: any, res: any) => {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      if (!UUID_SCHEMA.safeParse(req.params.jobId).success) return res.status(400).json({ error: "Invalid job ID" });
      const accessKey = String(req.query.key || "");
      const leadId = String(req.query.leadId || "");
      const leadEmail = String(req.query.leadEmail || "");
      if (!accessKey && (!UUID_SCHEMA.safeParse(leadId).success || !EMAIL_SCHEMA.safeParse(leadEmail).success)) {
        return res.status(400).json({ error: "Valid report access is required." });
      }
      try {
        const job = await getAsyncJob(supabaseAdmin, req.params.jobId);
        if (!job || job.job_type !== "website_audit") return res.status(404).json({ error: "Audit job not found" });
        const jobKey = String(job.payload?.reportAccessKey || "");
        const secureKeyMatch = accessKey.length === jobKey.length && accessKey.length >= 48 &&
          crypto.timingSafeEqual(Buffer.from(accessKey), Buffer.from(jobKey));
        const legacyMatch = !accessKey && job.payload?.leadId === leadId && job.payload?.leadEmail === leadEmail;
        if (!secureKeyMatch && !legacyMatch) return res.status(403).json({ error: "Report link is invalid." });
        return res.json({
          id: job.id,
          businessName: job.payload?.businessName || "",
          status: job.status,
          deliveryStatus: job.status === "completed" ? job.result?.deliveryStatus || "unknown" : "pending",
          report: job.status === "completed" && job.result?.report ? normalizeWebsiteAuditResult(job.result.report) : null,
          error: job.status === "failed" ? job.last_error : null,
          updatedAt: job.updated_at,
          completedAt: job.completed_at,
        });
      } catch (error: any) {
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );
}
