import { z } from "zod";
import { captureServerError } from "./observability.js";
import { getClosedReportPeriod } from "../src/lib/monthlyGrowthReportWorkflow.js";
import { generateMonthlyGrowthReportDrafts } from "./monthlyGrowthReports.js";

type Dependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  supabaseAdmin: any;
  refreshLaunchFlags: () => Promise<{ monthly_reporting_workflow: boolean }>;
  validateBody: (schema: any, req: any, res: any) => any;
  uuidSchema: z.ZodTypeAny;
};

export function registerMonthlyGrowthReportRoutes({
  app,
  authenticate,
  superAdminOnly,
  supabaseAdmin,
  refreshLaunchFlags,
  validateBody,
  uuidSchema,
}: Dependencies) {
  app.post("/api/admin/monthly-growth-reports/generate", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({ month: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }), req, res);
    if (!body) return;
    const flags = await refreshLaunchFlags();
    if (!flags.monthly_reporting_workflow) return res.status(409).json({ error: "Monthly report workflow is disabled." });
    try {
      const period = getClosedReportPeriod(body.month);
      const result = await generateMonthlyGrowthReportDrafts(supabaseAdmin, period.month);
      return res.json({ success: true, ...result });
    } catch (error: any) {
      captureServerError(error, { phase: "monthly_growth_report_manual_generation" });
      return res.status(503).json({ error: "Monthly report drafts could not be generated." });
    }
  });

  app.post("/api/admin/monthly-growth-reports/:reportId/publish", authenticate, superAdminOnly, async (req: any, res: any) => {
    if (!uuidSchema.safeParse(req.params.reportId).success) return res.status(400).json({ error: "Invalid report ID." });
    const flags = await refreshLaunchFlags();
    if (!flags.monthly_reporting_workflow) return res.status(409).json({ error: "Monthly report workflow is disabled." });
    const parsed = z.object({ action: z.string().trim().max(500).optional() }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: "Review action must be 500 characters or fewer." });
    const action = parsed.data.action;
    const { data, error } = await supabaseAdmin.rpc(action === undefined ? "publish_monthly_growth_report" : "publish_reviewed_action", {
      ...(action === undefined ? {} : { p_action: action }),
      p_report_id: req.params.reportId,
      p_reviewer: req.user.id,
    });
    if (error) {
      captureServerError(error, { phase: "monthly_growth_report_publish" });
      return res.status(503).json({ error: "Report review could not be recorded." });
    }
    const report = Array.isArray(data) ? data[0] : data;
    if (!report) return res.status(409).json({ error: "Only an unpublished scheduled draft can be published." });
    return res.json({ success: true, report, delivery: "customer dashboard only; no email sent" });
  });
}
