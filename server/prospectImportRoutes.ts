import type { Express } from "express";
import crypto from "node:crypto";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  uuidSchema: any;
  publicUrlSchema: any;
  parseProspectCsv: (csv: string) => { prospects: any[]; duplicates: number };
  attachUploaderOutreachDeclaration: (row: any, importedAt: string) => any;
  scoreProspect: (prospect: any, now?: Date) => any;
  publishJobToQstash: (jobId: string) => Promise<any>;
  getJobWorkerSecret: () => string | null;
  qstashConfigured: boolean;
  processQueuedJob: (jobId: string) => Promise<any>;
  publicAppUrl: () => string;
  processRateLimit: any;
  waitUntil: (promise: Promise<unknown>) => void;
  queueWebsiteAudits?: boolean;
  localQueueOnly?: boolean;
};

export function registerProspectImportRoutes({
  app,
  authenticate,
  supabaseAdmin,
  getProfileForUser,
  canManageSalesOperations,
  validateBody,
  z,
  uuidSchema,
  publicUrlSchema,
  parseProspectCsv,
  attachUploaderOutreachDeclaration,
  scoreProspect,
  publishJobToQstash,
  getJobWorkerSecret,
  qstashConfigured,
  processQueuedJob,
  publicAppUrl,
  processRateLimit,
  waitUntil,
  queueWebsiteAudits = false,
  localQueueOnly = false,
}: Dependencies) {
  app.post("/api/admin/prospects/:prospectId/recalculate-score", authenticate, async (req: any, res: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: prospect, error } = await supabaseAdmin.from("prospects").select("*").eq("id", req.params.prospectId).maybeSingle();
      if (error) throw error;
      if (!prospect) return res.status(404).json({ error: "Prospect not found" });
      const score = scoreProspect(prospect, new Date());
      const { data, error: updateError } = await supabaseAdmin.from("prospects").update({
        qualification_score: score.score, qualification_category: score.category,
        score_factors: score.factors, qualification_component_scores: score.componentScores,
        recommended_next_action: score.recommendedNextAction, scoring_version: score.version,
        qualification_score_version: score.version, scored_at: score.calculatedAt,
        qualification_calculated_at: score.calculatedAt, updated_at: new Date().toISOString(),
      }).eq("id", prospect.id).select("*").single();
      if (updateError) throw updateError;
      return res.json({ prospect: data, score });
    } catch {
      return res.status(500).json({ error: "Prospect score could not be recalculated" });
    }
  });

  app.post("/api/admin/prospects/import", authenticate, async (req: any, res: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({ csv: z.string().min(1).max(500000) }), req, res);
      if (!body) return;
      let parsed;
      try { parsed = parseProspectCsv(body.csv); }
      catch (error: any) { return res.status(400).json({ error: error.message }); }
      const domains = new Set<string>(); const emails = new Set<string>(); const names = new Set<string>();
      const domainKey = (value: string) => String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
      // Read every page rather than silently checking only PostgREST's first 1,000 records.
      for (let offset = 0; ; offset += 1000) {
        if (offset >= 20000) return res.status(409).json({ error: "Large-list import needs a dedicated duplicate review before adding more prospects." });
        const { data, error } = await supabaseAdmin.from("prospects").select("id,name,location,domain,contact_email").order("id").range(offset, offset + 999);
        if (error) throw error;
        for (const row of data || []) {
          if (row.domain) domains.add(domainKey(row.domain));
          if (row.contact_email) emails.add(row.contact_email.trim().toLowerCase());
          names.add(`${String(row.name || "").trim().toLowerCase()}|${String(row.location || "").trim().toLowerCase()}`);
        }
        if ((data || []).length < 1000) break;
      }
      const skippedReasons = { withinFile: parsed.duplicates, existingEmail: 0, existingDomain: 0, existingBusiness: 0 };
      const rows = parsed.prospects.filter((row) => {
        const businessKey = `${row.name.toLowerCase()}|${(row.location || "").toLowerCase()}`;
        if (row.contact_email && emails.has(row.contact_email)) { skippedReasons.existingEmail++; return false; }
        if (row.domain && domains.has(row.domain)) { skippedReasons.existingDomain++; return false; }
        if (names.has(businessKey)) { skippedReasons.existingBusiness++; return false; }
        if (row.domain) domains.add(row.domain);
        if (row.contact_email) emails.add(row.contact_email);
        names.add(businessKey);
        return true;
      });
      const duplicates = Object.values(skippedReasons).reduce((total, count) => total + count, 0);
      if (!rows.length) return res.json({ prospects: [], imported: 0, duplicates, skippedReasons, submitted: parsed.prospects.length + parsed.duplicates });

      // CSV upload declares authority for manual outreach but does not invent opt-in.
      const importedAt = new Date().toISOString();
      const { data, error } = await supabaseAdmin.from("prospects").insert(
        rows.map((row) => {
          const imported = { ...attachUploaderOutreachDeclaration(row, importedAt), created_by: req.user.id };
          const score = scoreProspect(imported, new Date(importedAt));
          return { ...imported, qualification_score: score.score, qualification_category: score.category,
            qualification_component_scores: score.componentScores, qualification_score_version: score.version,
            qualification_calculated_at: score.calculatedAt, recommended_next_action: score.recommendedNextAction };
        }),
      ).select("*");
      if (error) throw error;

      const imported = data || [];
      if(!queueWebsiteAudits){
        res.setHeader("Cache-Control","private, no-store");
        return res.status(201).json({prospects:imported,imported:imported.length,duplicates,skippedReasons,submitted:parsed.prospects.length+parsed.duplicates,auditsQueued:0,auditSkipped:[],auditsDeferred:true});
      }
      const importBatchId = crypto.randomUUID();
      const auditCandidates: Array<{ prospect: any; url: string }> = [];
      const auditSkipped: Array<{ prospectId: string; name: string; domain: string; status: string; reason: string }> = [];
      for (const prospect of imported) {
        const domain = String(prospect.domain || "").trim();
        if (!domain) {
          auditSkipped.push({ prospectId: prospect.id, name: prospect.name, domain: "", status: "unknown", reason: "No website URL supplied; research is required" });
          continue;
        }
        const url = /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
        const parsedUrl = publicUrlSchema.safeParse(url);
        if (!parsedUrl.success || new URL(url).username || new URL(url).password) {
          auditSkipped.push({ prospectId: prospect.id, name: prospect.name, domain, status: "invalid_url", reason: "Invalid public website URL" });
          continue;
        }
        auditCandidates.push({ prospect, url: parsedUrl.data });
      }

      let auditJobs: any[] = [];
      let auditQueueError: string | null = null;
      if (auditCandidates.length) {
        const jobs = auditCandidates.map(({ prospect, url }) => ({
          job_type: "website_audit", status: "queued", ...(localQueueOnly?{execution_policy:"local_only"}:{}), user_id: req.user.id, priority: 80, max_attempts: 3,
          idempotency_key: `prospect-import-website-audit:${prospect.id}`,
          payload: {
            importBatchId, prospectId: prospect.id, url,
            businessName: String(prospect.name || "").slice(0, 160),
            industry: String(prospect.industry || "").slice(0, 160),
            reportAccessKey: crypto.randomBytes(32).toString("hex"),
          },
        }));
        const created = await supabaseAdmin.from("async_jobs").insert(jobs).select("id,status,payload");
        if (created.error) {
          auditQueueError = "Audit queue could not be created. The prospects were imported but their audits need retry.";
          console.warn("[ProspectImportAudits] Queue failed:", created.error.message);
        } else {
          auditJobs = created.data || [];
          const dispatchJobs = async () => {
            let next = 0;
            const workers = Array.from({ length: Math.min(12, auditJobs.length) }, async () => {
              while (next < auditJobs.length) {
                const job = auditJobs[next++];
                try { await publishJobToQstash(job.id); }
                catch (dispatchError: any) { console.warn("[ProspectImportAudits] Dispatch deferred to recovery:", job.id, dispatchError?.message); }
              }
            });
            await Promise.all(workers);
          };
          const background = localQueueOnly ? Promise.resolve() : qstashConfigured && getJobWorkerSecret()
            ? dispatchJobs()
            : Promise.all(auditJobs.slice(0, 4).map(async (job) => {
                try { await processQueuedJob(job.id); }
                catch (processError: any) { console.warn("[ProspectImportAudits] Initial processing deferred:", job.id, processError?.message); }
              }));
          if (process.env.VERCEL === "1") waitUntil(background);
          else void background;
        }
      }
      res.setHeader("Cache-Control", "private, no-store");
      return res.status(201).json({
        prospects: imported, imported: imported.length, duplicates, skippedReasons,
        submitted: parsed.prospects.length + parsed.duplicates, importBatchId,
        auditsQueued: auditJobs.length, auditSkipped, auditQueueError,
      });
    } catch {
      return res.status(503).json({ error: "Prospect import could not be completed. Please retry; existing records will be checked again." });
    }
  });

  app.get("/api/admin/prospects/import-audits/:batchId", authenticate, async (req: any, res: any) => {
    if (!uuidSchema.safeParse(req.params.batchId).success) return res.status(400).json({ error: "Invalid import batch" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data, error } = await supabaseAdmin.from("async_jobs")
        .select("id,status,payload,result,last_error,created_at,updated_at,completed_at")
        .eq("job_type", "website_audit").eq("user_id", req.user.id)
        .contains("payload", { importBatchId: req.params.batchId })
        .order("created_at", { ascending: true }).limit(500);
      if (error) throw error;
      const audits = (data || []).map((job: any) => {
        const report = job.status === "completed" ? job.result?.report : null;
        const findings = Array.isArray(report?.findings) ? report.findings : [];
        const reportKey = String(job.payload?.reportAccessKey || "");
        return {
          id: job.id, prospectId: job.payload?.prospectId || null,
          name: job.payload?.businessName || "Prospect", domain: job.payload?.url || "",
          status: job.status, findingsCount: report ? findings.length : null,
          highPriorityCount: report ? findings.filter((finding: any) => finding.priority === "high").length : null,
          summary: report ? String(report.summary || "") : null, topFinding: findings[0]?.title || null,
          reportUrl: report && reportKey ? `${publicAppUrl()}/website-audit?report=${encodeURIComponent(job.id)}&key=${encodeURIComponent(reportKey)}` : null,
          error: job.status === "failed" ? String(job.last_error || "The audit could not be completed.") : null,
          completedAt: job.completed_at,
        };
      });
      res.setHeader("Cache-Control", "private, no-store");
      return res.json({ importBatchId: req.params.batchId, audits });
    } catch {
      return res.status(503).json({ error: "Import audit results are temporarily unavailable." });
    }
  });

  app.post("/api/admin/prospects/import-audits/:batchId/process", authenticate, processRateLimit, async (req: any, res: any) => {
    if (!uuidSchema.safeParse(req.params.batchId).success) return res.status(400).json({ error: "Invalid import batch" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data, error } = await supabaseAdmin.from("async_jobs")
        .select("id").eq("job_type", "website_audit").eq("user_id", req.user.id)
        .contains("payload", { importBatchId: req.params.batchId }).eq("status", "queued")
        .lte("run_after", new Date().toISOString()).order("created_at", { ascending: true }).limit(4);
      if (error) throw error;
      const results = await Promise.all((data || []).map((job: any) => processQueuedJob(job.id)));
      res.setHeader("Cache-Control", "private, no-store");
      return res.json({
        processed: results.filter((item) => item.processed).length,
        completed: results.filter((item) => item.job?.status === "completed").length,
        queuedForRetry: results.filter((item) => item.job?.status === "failed").length,
      });
    } catch (error: any) {
      console.warn("[ProspectImportAudits] Batch processing failed:", error?.message || error);
      return res.status(503).json({ error: "Automatic audit processing is temporarily unavailable." });
    }
  });
}
