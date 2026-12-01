import type { Express } from "express";
import { z } from "zod";

type Dependencies = {
  app: Express;
  authenticate: any;
  superAdminOnly: any;
  supabaseAdmin: any;
  validateBody: any;
  UUID_SCHEMA: z.ZodTypeAny;
  safeErrorMessage: (error: unknown) => string;
  publishJobToQstash: (jobId: string) => Promise<any>;
  processQueuedJob: (jobId?: string) => Promise<any>;
  waitUntil?: (promise: Promise<unknown>) => void;
};

export function registerSeoAdminRoutes({
  app,
  authenticate,
  superAdminOnly,
  supabaseAdmin,
  validateBody,
  UUID_SCHEMA,
  safeErrorMessage,
  publishJobToQstash,
  processQueuedJob,
  waitUntil,
}: Dependencies) {
  app.get("/api/seo/admin", authenticate, superAdminOnly, async (_req: any, res: any) => {
    try {
      const [config, modules, entitlements, businesses, websites, businessAccess, projects, jobs, usage] = await Promise.all([
        supabaseAdmin.from("seo_product_config").select("*").eq("id", "default").single(),
        supabaseAdmin.from("seo_module_definitions").select("*").order("sort_order"),
        supabaseAdmin.from("seo_plan_entitlements").select("*").order("plan_key").order("module_key"),
        supabaseAdmin.from("businesses").select("id,name,plan,status,subscription_status,created_at").order("created_at", { ascending: false }),
        supabaseAdmin.from("websites").select("id,business_id,status,updated_at").order("updated_at", { ascending: false }),
        supabaseAdmin.from("seo_business_entitlements").select("*"),
        supabaseAdmin.from("seo_projects").select("*"),
        supabaseAdmin.from("async_jobs").select("id,job_type,status,attempts,max_attempts,business_id,last_error,created_at,updated_at,completed_at").like("job_type", "seo_%").order("created_at", { ascending: false }).limit(100),
        supabaseAdmin.from("seo_usage").select("*").order("usage_date", { ascending: false }).limit(500),
      ]);
      const firstError = [config.error, modules.error, entitlements.error, businesses.error, websites.error, businessAccess.error, projects.error, jobs.error, usage.error].find(Boolean);
      if (firstError) throw firstError;
      const accessByBusiness = new Map((businessAccess.data || []).map((item: any) => [item.business_id, item]));
      const projectByBusiness = new Map((projects.data || []).map((item: any) => [item.business_id, item]));
      const websiteByBusiness = new Map<string, any>();
      for (const website of websites.data || []) {
        if (!websiteByBusiness.has(website.business_id)) websiteByBusiness.set(website.business_id, website);
      }
      const customers = (businesses.data || []).map((business: any) => ({
        ...business,
        website: websiteByBusiness.get(business.id) || null,
        seoEntitlement: accessByBusiness.get(business.id) || null,
        seoProject: projectByBusiness.get(business.id) || null,
      }));
      return res.json({
        productConfig: config.data,
        modules: modules.data || [],
        entitlements: entitlements.data || [],
        customers,
        jobs: jobs.data || [],
        usage: usage.data || [],
      });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.patch("/api/seo/admin/config", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      is_enabled: z.boolean().optional(),
      emergency_stop: z.boolean().optional(),
      product_name: z.string().trim().min(1).max(80).optional(),
      addon_prices: z.record(z.string(), z.object({ amount: z.number().nonnegative(), currency: z.string().trim().min(3).max(3) })).optional(),
      included_plan_keys: z.array(z.string().trim().min(1).max(80)).optional(),
      default_limits: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
    }).strict(), req, res);
    if (!body) return;
    try {
      const { data, error } = await supabaseAdmin.from("seo_product_config").update({
        ...body,
        updated_by: req.user.id,
      }).eq("id", "default").select("*").single();
      if (error) throw error;
      await supabaseAdmin.from("seo_activity_logs").insert({
        user_id: req.user.id,
        event_type: "seo_product_config_updated",
        object_type: "seo_product_config",
        description: "SEO product configuration was updated.",
        metadata: { changedFields: Object.keys(body) },
      });
      return res.json({ productConfig: data });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.patch("/api/seo/admin/modules/:moduleKey", authenticate, superAdminOnly, async (req: any, res: any) => {
    const moduleKey = String(req.params.moduleKey || "");
    if (!/^[a-z][a-z0-9_]{1,60}$/.test(moduleKey)) return res.status(400).json({ error: "Invalid module key" });
    const body = validateBody(z.object({
      is_enabled: z.boolean().optional(),
      customer_visible: z.boolean().optional(),
      default_approval_level: z.enum(["automatic", "ai_human", "manual_only"]).optional(),
      default_config: z.record(z.string(), z.any()).optional(),
      description: z.string().trim().max(500).optional(),
    }).strict(), req, res);
    if (!body) return;
    try {
      const { data, error } = await supabaseAdmin.from("seo_module_definitions").update(body).eq("module_key", moduleKey).select("*").single();
      if (error) throw error;
      return res.json({ module: data });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.put("/api/seo/admin/entitlements/:planKey/:moduleKey", authenticate, superAdminOnly, async (req: any, res: any) => {
    const planKey = String(req.params.planKey || "");
    const moduleKey = String(req.params.moduleKey || "");
    if (!/^[a-z][a-z0-9_]{1,80}$/.test(planKey) || !/^[a-z][a-z0-9_]{1,60}$/.test(moduleKey)) {
      return res.status(400).json({ error: "Invalid plan or module key" });
    }
    const body = validateBody(z.object({
      access_mode: z.enum(["included", "addon", "unavailable"]),
      limits: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
      configuration: z.record(z.string(), z.any()).optional(),
    }).strict(), req, res);
    if (!body) return;
    try {
      const { data, error } = await supabaseAdmin.from("seo_plan_entitlements").upsert({
        plan_key: planKey,
        module_key: moduleKey,
        access_mode: body.access_mode,
        limits: body.limits || {},
        configuration: body.configuration || {},
      }, { onConflict: "plan_key,module_key" }).select("*").single();
      if (error) throw error;
      return res.json({ entitlement: data });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post("/api/seo/admin/projects/activate", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      businessId: UUID_SCHEMA,
      websiteId: UUID_SCHEMA,
      accessMode: z.enum(["included", "addon", "trial", "custom"]),
    }), req, res);
    if (!body) return;
    try {
      const [{ data: business, error: businessError }, { data: website, error: websiteError }] = await Promise.all([
        supabaseAdmin.from("businesses").select("id,name,custom_domain").eq("id", body.businessId).single(),
        supabaseAdmin.from("websites").select("id,business_id").eq("id", body.websiteId).eq("business_id", body.businessId).single(),
      ]);
      if (businessError || !business) return res.status(404).json({ error: "Business not found" });
      if (websiteError || !website) return res.status(404).json({ error: "Website not found for this business" });
      const { error: accessError } = await supabaseAdmin.from("seo_business_entitlements").upsert({
        business_id: body.businessId,
        status: "active",
        access_mode: body.accessMode,
        updated_by: req.user.id,
      }, { onConflict: "business_id" });
      if (accessError) throw accessError;
      const { data: project, error: projectError } = await supabaseAdmin.from("seo_projects").upsert({
        business_id: body.businessId,
        website_id: body.websiteId,
        name: `${business.name} SEO`,
        domain: business.custom_domain || null,
        adapter_type: "waas",
        status: "active",
        created_by: req.user.id,
      }, { onConflict: "website_id" }).select("*").single();
      if (projectError) throw projectError;
      await supabaseAdmin.from("seo_activity_logs").insert({
        business_id: body.businessId,
        project_id: project.id,
        user_id: req.user.id,
        event_type: "seo_project_activated",
        object_type: "seo_project",
        object_id: project.id,
        description: `SEO Growth was activated with ${body.accessMode} access.`,
      });
      return res.status(201).json({ project });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.patch("/api/seo/admin/customers/:businessId", authenticate, superAdminOnly, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.businessId).success) return res.status(400).json({ error: "Invalid business ID" });
    const body = validateBody(z.object({
      status: z.enum(["active", "disabled", "trial", "expired"]).optional(),
      access_mode: z.enum(["included", "addon", "trial", "custom"]).optional(),
      enabled_modules: z.array(z.string().trim().min(1).max(60)).nullable().optional(),
      limit_overrides: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
      expires_at: z.string().datetime().nullable().optional(),
      notes: z.string().trim().max(2000).nullable().optional(),
    }).strict(), req, res);
    if (!body) return;
    try {
      const { data, error } = await supabaseAdmin.from("seo_business_entitlements").upsert({
        business_id: req.params.businessId,
        ...body,
        updated_by: req.user.id,
      }, { onConflict: "business_id" }).select("*").single();
      if (error) throw error;
      if (body.status === "disabled" || body.status === "expired") {
        await supabaseAdmin.from("seo_projects").update({ status: "disabled" }).eq("business_id", req.params.businessId);
      } else if (body.status === "active" || body.status === "trial") {
        await supabaseAdmin.from("seo_projects").update({ status: "active" }).eq("business_id", req.params.businessId);
      }
      return res.json({ entitlement: data });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post("/api/seo/admin/jobs/:jobId/retry", authenticate, superAdminOnly, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.jobId).success) return res.status(400).json({ error: "Invalid job ID" });
    try {
      const { data: job, error: jobError } = await supabaseAdmin
        .from("async_jobs")
        .select("id,job_type,status,attempts,max_attempts,business_id,payload")
        .eq("id", req.params.jobId)
        .single();
      if (jobError || !job) return res.status(404).json({ error: "SEO job not found" });
      if (!String(job.job_type || "").startsWith("seo_")) return res.status(400).json({ error: "Only SEO jobs can be retried here" });
      if (job.status !== "failed") return res.status(409).json({ error: "Only failed SEO jobs can be retried" });
      const { data: queued, error: updateError } = await supabaseAdmin
        .from("async_jobs")
        .update({ status: "queued", attempts: 0, last_error: null, completed_at: null, updated_at: new Date().toISOString() })
        .eq("id", job.id).eq("status", "failed").eq("attempts", job.attempts)
        .select("id,job_type,status,attempts,max_attempts,business_id,created_at,updated_at,completed_at,last_error")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!queued) return res.status(409).json({ error: "Job status changed; refresh before retrying" });
      const dispatch = await publishJobToQstash(job.id).catch(() => ({ published: false }));
      if (!dispatch.published) {
        const workerPromise = processQueuedJob(job.id).catch((error) => {
          console.error(`[SEO:${job.id}] Background retry fallback failed:`, error?.message || error);
        });
        if (process.env.VERCEL === "1" && waitUntil) waitUntil(workerPromise);
        else await workerPromise;
      }
      return res.json({ job: queued, dispatch });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });


}
