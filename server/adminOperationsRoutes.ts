import type { Application } from "express";

type Dependencies = {
  authenticate: any;
  superAdminOnly: any;
  validateBody: any;
  z: any;
  supabaseAdmin: any;
  refreshLaunchFlags: (forceRefresh?: boolean) => Promise<any>;
  normalizeLaunchFlags: (flags: Record<string, boolean>) => any;
  cacheLaunchFlags: (flags: any, loadedAt: number) => void;
};

export function registerAdminLaunchFlagRoutes(app: Application, dependencies: Dependencies) {
  const { authenticate, superAdminOnly, validateBody, z, supabaseAdmin, refreshLaunchFlags,
    normalizeLaunchFlags, cacheLaunchFlags } = dependencies;

  app.get("/api/admin/launch-flags", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const flags = await refreshLaunchFlags(true);
    return res.json({ flags });
  });

  app.patch("/api/admin/launch-flags", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      otcMrcCatalogue: z.boolean().optional(),
      internalAiContentEngine: z.boolean().optional(),
      analyticsV2: z.boolean().optional(),
      customerAiControls: z.boolean().optional(),
      aiCreditTopupsEnabled: z.boolean().optional(),
      monthlyReportingWorkflow: z.boolean().optional(),
    }), req, res);
    if (!body) return;
    const current = await refreshLaunchFlags(true);
    const next = normalizeLaunchFlags({
      otc_mrc_catalogue: body.otcMrcCatalogue ?? current.otc_mrc_catalogue,
      internal_ai_content_engine: body.internalAiContentEngine ?? current.internal_ai_content_engine,
      analytics_v2: body.analyticsV2 ?? current.analytics_v2,
      customer_ai_controls: body.customerAiControls ?? current.customer_ai_controls,
      ai_credit_topups_enabled: body.aiCreditTopupsEnabled ?? current.ai_credit_topups_enabled,
      monthly_reporting_workflow: body.monthlyReportingWorkflow ?? current.monthly_reporting_workflow,
    });
    const { error } = await supabaseAdmin.from("settings").upsert({
      id: "launch_flags", content: next, updated_at: new Date().toISOString(),
    });
    if (error) return res.status(400).json({ error: "Launch flags could not be saved" });
    cacheLaunchFlags(next, Date.now());
    return res.json({ flags: next });
  });
}

export function registerDeliveryBusinessMetricsRoute(app: Application, dependencies: Pick<Dependencies,
  "authenticate" | "superAdminOnly" | "supabaseAdmin">) {
  const { authenticate, superAdminOnly, supabaseAdmin } = dependencies;
  app.get("/api/admin/delivery-business-metrics", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const [business, pilot] = await Promise.all([
      supabaseAdmin.rpc("delivery_business_metrics"), supabaseAdmin.rpc("delivery_pilot_metrics"),
    ]);
    if (business.error || pilot.error) return res.status(503).json({ error: "Delivery metrics unavailable." });
    return res.json({ ...business.data, pilot: pilot.data });
  });
}
