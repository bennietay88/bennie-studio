import { z } from "zod";
import { buildSeoMonthlyReport } from "./monthlyReport.js";

const reportMonthSchema = z.string().regex(/^\d{4}-\d{2}-01$/, "Report month must be the first day of a month (YYYY-MM-01).");

function previousCompletedMonth() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
}

async function generateAndSaveMonthlyReport(supabaseAdmin: any, project: { id: string; business_id: string }, monthStart: Date, userId?: string | null) {
  const nextMonth = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
  const startDate = monthStart.toISOString().slice(0, 10);
  const endDate = nextMonth.toISOString().slice(0, 10);
  const rangeStart = monthStart.toISOString();
  const rangeEnd = nextMonth.toISOString();

  const { data: existing, error: existingError } = await supabaseAdmin.from("seo_reports").select("*")
    .eq("project_id", project.id).eq("report_month", startDate).maybeSingle();
  if (existingError) throw existingError;
  if (existing && ["review", "published"].includes(existing.status)) return existing;

  const results = await Promise.all([
    supabaseAdmin.from("seo_audit_runs").select("id,summary,health_score,metrics,pages_crawled,completed_at")
      .eq("project_id", project.id).eq("status", "completed").gte("completed_at", rangeStart).lt("completed_at", rangeEnd)
      .order("completed_at", { ascending: false }).limit(1).maybeSingle(),
    supabaseAdmin.from("seo_issues").select("id,severity,title,recommended_action,status,module_key")
      .eq("project_id", project.id).neq("status", "dismissed").order("last_detected_at", { ascending: false }).limit(200),
    supabaseAdmin.from("seo_tasks").select("id,title,module_key,completed_at,priority")
      .eq("project_id", project.id).eq("status", "completed").gte("completed_at", rangeStart).lt("completed_at", rangeEnd).order("completed_at", { ascending: false }).limit(200),
    supabaseAdmin.from("local_seo_pages").select("id,slug,city,main_service,published_at")
      .eq("business_id", project.business_id).eq("status", "published").gte("published_at", rangeStart).lt("published_at", rangeEnd).order("published_at", { ascending: false }).limit(200),
    supabaseAdmin.from("seo_search_console_daily").select("metric_date,query,clicks,impressions,ctr,position")
      .eq("project_id", project.id).gte("metric_date", startDate).lt("metric_date", endDate).limit(10000),
    supabaseAdmin.from("seo_keywords").select("id").eq("project_id", project.id).eq("status", "tracked").limit(1000),
    supabaseAdmin.from("seo_ai_visibility").select("provider,query,observed_at,observation_type,brand_mentioned,cited_urls")
      .eq("project_id", project.id).gte("observed_at", rangeStart).lt("observed_at", rangeEnd).order("observed_at", { ascending: false }).limit(100),
    supabaseAdmin.from("seo_integrations").select("provider,status").eq("project_id", project.id),
  ]);
  const firstError = results.find((result: any) => result.error)?.error;
  if (firstError) throw firstError;
  const [audit, issues, tasks, localPages, searchRows, keywords, visibility, integrations] = results.map((result: any) => result.data);
  const gscConnected = (integrations || []).some((item: any) => item.provider === "google_search_console" && item.status === "connected");
  const report = buildSeoMonthlyReport({
    businessId: project.business_id,
    projectId: project.id,
    reportMonth: startDate,
    dateRange: { startDate, endDate: new Date(nextMonth.getTime() - 86_400_000).toISOString().slice(0, 10) },
    latestAudit: audit || null,
    issues: issues || [],
    completedTasks: tasks || [],
    publishedLocalPages: localPages || [],
    searchConsoleRows: searchRows || [],
    searchConsoleConnected: gscConnected,
    trackedKeywords: (keywords || []).length,
    aiVisibility: visibility || [],
  });
  const { data: saved, error: saveError } = await supabaseAdmin.from("seo_reports")
    .upsert(report, { onConflict: "project_id,report_month" }).select("*").single();
  if (saveError) throw saveError;
  await supabaseAdmin.from("seo_activity_logs").insert({
    business_id: project.business_id,
    project_id: project.id,
    user_id: userId || null,
    event_type: "seo_monthly_report_generated",
    object_type: "seo_report",
    object_id: saved.id,
    description: "Generated monthly organic growth report draft.",
    metadata: { reportMonth: startDate, searchConsoleRows: (searchRows || []).length, source: userId ? "customer" : "monthly_cron" },
  });
  return saved;
}

export function registerSeoReportRoutes(deps: {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  supabaseAdmin: any;
  assertBusinessRoleAccess: (...args: any[]) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  safeErrorMessage: (error: any) => string;
}) {
  const { app, authenticate, rateLimit, supabaseAdmin, assertBusinessRoleAccess, handleAccessError, safeErrorMessage } = deps;

  app.post("/api/seo/reports/generate", authenticate,
    rateLimit({ windowMs: 60_000, max: 4, keyPrefix: "seo-monthly-report-generate", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const bodySchema = z.object({ projectId: z.string().uuid(), reportMonth: reportMonthSchema.optional() }).strict();
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "A valid SEO project ID and optional YYYY-MM-01 report month are required." });
      try {
        const { data: project, error: projectError } = await supabaseAdmin.from("seo_projects")
          .select("id,business_id").eq("id", parsed.data.projectId).maybeSingle();
        if (projectError) throw projectError;
        if (!project) return res.status(404).json({ error: "SEO project not found." });
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
        const monthStart = parsed.data.reportMonth ? new Date(parsed.data.reportMonth + "T00:00:00.000Z") : previousCompletedMonth();
        if (!Number.isFinite(monthStart.getTime()) || monthStart.getTime() >= Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)) {
          return res.status(400).json({ error: "Reports can only be generated for a completed month." });
        }
        const report = await generateAndSaveMonthlyReport(supabaseAdmin, project, monthStart, req.user.id);
        return res.status(201).json({ success: true, report });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/cron/seo-monthly-reports", async (req: any, res: any) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== "Bearer " + secret) return res.status(401).json({ error: "Unauthorized." });
    const monthStart = previousCompletedMonth();
    const reportMonth = monthStart.toISOString().slice(0, 10);
    try {
      let offset = 0;
      let processed = 0;
      const failures: Array<{ projectId: string; error: string }> = [];
      while (true) {
        const { data: projects, error } = await supabaseAdmin.from("seo_projects").select("id,business_id")
          .eq("status", "active").order("created_at", { ascending: true }).range(offset, offset + 49);
        if (error) throw error;
        if (!projects?.length) break;
        for (let index = 0; index < projects.length; index += 5) {
          const batch = projects.slice(index, index + 5);
          const results = await Promise.all(batch.map(async (project: any) => {
            try {
              await generateAndSaveMonthlyReport(supabaseAdmin, project, monthStart, null);
              return { ok: true, projectId: project.id };
            } catch (error: any) {
              return { ok: false, projectId: project.id, error: safeErrorMessage(error) };
            }
          }));
          for (const result of results) {
            if (result.ok) processed += 1;
            else failures.push({ projectId: result.projectId, error: result.error || "Report generation failed." });
          }
        }
        offset += projects.length;
        if (projects.length < 50) break;
      }
      return res.json({ success: true, reportMonth, processed, failed: failures.length, failures });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });
}
