import type { Express } from "express";
import { z } from "zod";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  UUID_SCHEMA: z.ZodTypeAny;
  supabaseAdmin: any;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<any>;
  handleAccessError: (res: any, error: unknown) => any;
  safeErrorMessage: (error: unknown) => string;
  loadSeoWorkspace: (...args: any[]) => Promise<any>;
  resolveSeoAccess: (...args: any[]) => Promise<any>;
  createAsyncJob: (...args: any[]) => Promise<any>;
  publishJobToQstash: (jobId: string) => Promise<any>;
  processQueuedJob: (jobId?: string) => Promise<any>;
  waitUntil?: (promise: Promise<unknown>) => void;
};

export function registerSeoCustomerRoutes({
  app,
  authenticate,
  rateLimit,
  UUID_SCHEMA,
  supabaseAdmin,
  assertBusinessRoleAccess,
  handleAccessError,
  safeErrorMessage,
  loadSeoWorkspace,
  resolveSeoAccess,
  createAsyncJob,
  publishJobToQstash,
  processQueuedJob,
  waitUntil,
}: Dependencies) {
  app.get("/api/seo/workspace/:businessId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.businessId).success) {
      return res.status(400).json({ error: "Invalid business ID" });
    }
    try {
      await assertBusinessRoleAccess(req.user.id, req.params.businessId, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const workspace = await loadSeoWorkspace(supabaseAdmin, { businessId: req.params.businessId });
      return res.json(workspace);
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post(
    "/api/seo/projects/:projectId/audit",
    authenticate,
    rateLimit({
      windowMs: 60 * 1000,
      max: 6,
      keyPrefix: "seo-audit",
      key: (req) => req.user?.id || "anonymous",
    }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.projectId).success) {
        return res.status(400).json({ error: "Invalid SEO project ID" });
      }
      try {
        const { data: project, error: projectError } = await supabaseAdmin
          .from("seo_projects")
          .select("id,business_id,website_id,domain,status")
          .eq("id", req.params.projectId)
          .single();
        if (projectError || !project) return res.status(404).json({ error: "SEO project not found" });
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("plan")
          .eq("id", project.business_id)
          .single();
        if (businessError || !business) throw businessError || new Error("BUSINESS_NOT_FOUND");
        const access = await resolveSeoAccess(supabaseAdmin, {
          businessId: project.business_id,
          websiteId: project.website_id,
          planKey: String(business.plan || "starter"),
        });
        const auditModules = access.modules.filter((module) =>
          ["audit", "technical"].includes(module.module_key) && module.enabled,
        );
        const auditEnabled = auditModules.length > 0;
        if (!access.activated || !auditEnabled) {
          return res.status(403).json({ error: access.reason || "SEO auditing is not enabled for this website." });
        }
        if (access.emergencyStop) {
          return res.status(503).json({ error: "SEO processing is temporarily paused." });
        }

        const monthlyAuditLimit = auditModules.reduce((current, module) => {
          const configured = Number(module.limits?.auditsPerMonth || 0);
          return configured > 0 && (current === 0 || configured < current) ? configured : current;
        }, 0);
        if (monthlyAuditLimit > 0) {
          const monthStartedAt = new Date();
          monthStartedAt.setUTCDate(1);
          monthStartedAt.setUTCHours(0, 0, 0, 0);
          const { count, error: usageError } = await supabaseAdmin
            .from("seo_audit_runs")
            .select("id", { count: "exact", head: true })
            .eq("project_id", project.id)
            .gte("created_at", monthStartedAt.toISOString());
          if (usageError) throw usageError;
          if (Number(count || 0) >= monthlyAuditLimit) {
            return res.status(429).json({
              error: `This website has used its ${monthlyAuditLimit} scheduled SEO audits for the current month.`,
              limit: monthlyAuditLimit,
            });
          }
        }

        const { data: runningAudit } = await supabaseAdmin
          .from("seo_audit_runs")
          .select("id,status,created_at")
          .eq("project_id", project.id)
          .in("status", ["queued", "running"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (runningAudit) {
          return res.status(409).json({ error: "An SEO audit is already in progress.", auditRun: runningAudit });
        }

        const { data: auditRun, error: auditError } = await supabaseAdmin.from("seo_audit_runs").insert({
          business_id: project.business_id,
          project_id: project.id,
          run_type: "technical",
          status: "queued",
          source_url: project.domain,
          requested_by: req.user.id,
        }).select("*").single();
        if (auditError) throw auditError;

        await supabaseAdmin.from("seo_activity_logs").insert({
          business_id: project.business_id,
          project_id: project.id,
          user_id: req.user.id,
          event_type: "seo_audit_started",
          object_type: "seo_audit_run",
          object_id: auditRun.id,
          description: "A technical SEO audit was requested.",
          metadata: { sourceUrl: project.domain, monthlyAuditLimit: monthlyAuditLimit || null },
        });

        const { job } = await createAsyncJob(supabaseAdmin, {
          jobType: "seo_audit",
          businessId: project.business_id,
          userId: req.user.id,
          payload: {
            auditRunId: auditRun.id,
            projectId: project.id,
            businessId: project.business_id,
            url: project.domain,
          },
          idempotencyKey: `seo_audit:${project.id}:${auditRun.id}`,
          maxAttempts: 3,
        });
        await supabaseAdmin.from("seo_audit_runs").update({ job_id: job.id }).eq("id", auditRun.id);
        const dispatch = await publishJobToQstash(job.id).catch((error) => {
          console.warn(`[SEO:${job.id}] QStash dispatch skipped:`, error?.message || error);
          return { published: false, reason: "QStash dispatch failed" };
        });
        if (!dispatch.published) {
          const workerPromise = processQueuedJob(job.id).catch((error) => {
            console.error(`[SEO:${job.id}] Background fallback failed:`, error?.message || error);
          });
          if (process.env.VERCEL === "1" && waitUntil) waitUntil(workerPromise);
          else await workerPromise;
        }
        const { data: refreshedRun } = await supabaseAdmin.from("seo_audit_runs").select("*").eq("id", auditRun.id).single();
        return res.status(dispatch.published || process.env.VERCEL === "1" ? 202 : 200).json({ auditRun: refreshedRun || auditRun, job, dispatch });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.post("/api/seo/opportunities/:opportunityId/tasks", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.opportunityId).success) {
      return res.status(400).json({ error: "Invalid opportunity ID" });
    }
    try {
      const { data: opportunity, error } = await supabaseAdmin
        .from("seo_opportunities")
        .select("id,business_id")
        .eq("id", req.params.opportunityId)
        .single();
      if (error || !opportunity) return res.status(404).json({ error: "SEO opportunity not found" });
      await assertBusinessRoleAccess(req.user.id, opportunity.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const { data: authorizedOpportunity, error: authorizedOpportunityError } = await supabaseAdmin
        .from("seo_opportunities")
        .select("*")
        .eq("id", opportunity.id)
        .eq("business_id", opportunity.business_id)
        .single();
      if (authorizedOpportunityError || !authorizedOpportunity) return res.status(404).json({ error: "SEO opportunity not found" });
      const { data: existingTask } = await supabaseAdmin.from("seo_tasks")
        .select("*")
        .eq("opportunity_id", authorizedOpportunity.id)
        .eq("business_id", authorizedOpportunity.business_id)
        .not("status", "in", "(completed,cancelled)")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existingTask) return res.json({ task: existingTask, existing: true });

      const { data: project } = await supabaseAdmin.from("seo_projects").select("approval_level").eq("id", authorizedOpportunity.project_id).eq("business_id", authorizedOpportunity.business_id).single();
      const { data: task, error: taskError } = await supabaseAdmin.from("seo_tasks").insert({
        business_id: authorizedOpportunity.business_id,
        project_id: authorizedOpportunity.project_id,
        opportunity_id: authorizedOpportunity.id,
        issue_id: authorizedOpportunity.source_issue_id,
        module_key: authorizedOpportunity.module_key,
        task_type: "recommended_improvement",
        priority: authorizedOpportunity.priority,
        title: authorizedOpportunity.title,
        description: authorizedOpportunity.why_it_matters,
        recommended_action: authorizedOpportunity.recommended_action,
        fulfillment_type: authorizedOpportunity.automation_available ? "hybrid" : "human",
        status: "planned",
        approval_state: project?.approval_level === "automatic" ? "not_required" : "pending",
        created_by: req.user.id,
      }).select("*").single();
      if (taskError) throw taskError;
      await supabaseAdmin.from("seo_opportunities").update({ status: "planned" }).eq("id", authorizedOpportunity.id).eq("business_id", authorizedOpportunity.business_id);
      await supabaseAdmin.from("seo_activity_logs").insert({
        business_id: authorizedOpportunity.business_id,
        project_id: authorizedOpportunity.project_id,
        user_id: req.user.id,
        event_type: "seo_improvement_requested",
        object_type: "seo_task",
        object_id: task.id,
        description: `Improvement requested: ${authorizedOpportunity.title}`,
        metadata: { opportunityId: authorizedOpportunity.id, moduleKey: authorizedOpportunity.module_key },
      });
      return res.status(201).json({ task });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });


  app.post(
    "/api/seo/local-pages/:pageId/publish",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 10, keyPrefix: "seo-local-page-publish", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.pageId).success) return res.status(400).json({ error: "Invalid local SEO page ID" });
      try {
        const { data: page, error: pageError } = await supabaseAdmin
          .from("local_seo_pages").select("*").eq("id", req.params.pageId).maybeSingle();
        if (pageError) throw pageError;
        if (!page) return res.status(404).json({ error: "Local SEO page not found" });
        await assertBusinessRoleAccess(req.user.id, page.business_id, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        if (page.status === "published" && page.published_at) return res.json({ success: true, alreadyPublished: true, publishedAt: page.published_at });
        const suggestions = Array.isArray(page.suggestions) ? page.suggestions : [];
        if (page.duplicate_risk === "high" || suggestions.length > 0) {
          return res.status(422).json({ error: "This page has outstanding quality checks and cannot be published yet.", suggestions });
        }
        const slug = String(page.slug || "").trim().toLowerCase().replace(/^\/+|\/+$/g, "");
        if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return res.status(422).json({ error: "The page slug is invalid." });
        const { data: website, error: websiteError } = await supabaseAdmin
          .from("websites")
          .select("id,business_id,status,pages,seo,updated_at,is_primary,is_internal_pilot,archived_at")
          .eq("business_id", page.business_id)
          .eq("status", "published")
          .is("archived_at", null)
          .eq("is_internal_pilot", false)
          .order("is_primary", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (websiteError) throw websiteError;
        if (!website) return res.status(409).json({ error: "No customer website is connected to this business." });
        if (website.status !== "published") {
          return res.status(409).json({ error: "The customer website must be published before a local page can be published." });
        }
        const pages = Array.isArray(website.pages) ? website.pages : [];
        const pageId = `local-seo-${page.id}`;
        const collision = pages.find((item: any) => item?.slug === slug && item?.id !== pageId);
        if (collision) return res.status(409).json({ error: "A website page already uses this URL slug. Change the local page slug before publishing." });
        const sourceSections = Array.isArray(page.sections) ? page.sections : [];
        const contentSections = sourceSections.filter((section: any) => section?.heading && section?.content);
        if (!contentSections.length) return res.status(422).json({ error: "The local page has no publishable content sections." });
        const title = String(page.h1 || page.city || "Local service").slice(0, 180);
        const sections: any[] = [
          {
            id: "local-seo-" + page.id + "-hero",
            type: "hero",
            settings: { variant: "page_masthead" },
            content: {
              headline: title,
              subheadline: String(page.meta_description || "").slice(0, 320),
            },
            isVisible: true,
          },
          ...contentSections.map((section: any, index: number) => ({
            id: "local-seo-" + page.id + "-section-" + (index + 1),
            type: "text_content",
            content: { title: String(section.heading).slice(0, 180), body: String(section.content).slice(0, 12000) },
            isVisible: true,
          })),
        ];
        const faqItems = Array.isArray(page.faqs) ? page.faqs.filter((item: any) => item?.question && item?.answer) : [];
        if (faqItems.length) sections.push({
          id: `local-seo-${page.id}-faq`,
          type: "faq",
          settings: { variant: "source_faq" },
          content: { title: "Frequently asked questions", items: faqItems.slice(0, 20).map((item: any) => ({ question: String(item.question).slice(0, 300), answer: String(item.answer).slice(0, 2000) })) },
          isVisible: true,
        });
        const websitePage = {
          id: pageId,
          title,
          slug,
          sections,
          seo: {
            title: String(page.seo_title || title).slice(0, 180),
            description: String(page.meta_description || "").slice(0, 320),
            keywords: [page.focus_keyword, ...(Array.isArray(page.supporting_keywords) ? page.supporting_keywords : [])].filter(Boolean).slice(0, 30),
            region: page.state_region || page.country || undefined,
            placename: page.city || undefined,
            structuredData: page.schema_json && typeof page.schema_json === "object" && !Array.isArray(page.schema_json) ? page.schema_json : undefined,
          },
        };
        const nextPages = [...pages.filter((item: any) => item?.id !== pageId), websitePage];
        let updateQuery = supabaseAdmin.from("websites").update({ pages: nextPages, updated_at: new Date().toISOString() }).eq("id", website.id).eq("business_id", page.business_id);
        if (website.updated_at) updateQuery = updateQuery.eq("updated_at", website.updated_at);
        const { data: updatedWebsite, error: updateError } = await updateQuery.select("id,updated_at").maybeSingle();
        if (updateError) throw updateError;
        if (!updatedWebsite) return res.status(409).json({ error: "The website changed during publishing. Refresh and try again." });
        const publishedAt = new Date().toISOString();
        const { error: pageUpdateError } = await supabaseAdmin.from("local_seo_pages").update({
          status: "published", website_id: website.id, published_at: publishedAt, updated_at: publishedAt,
        }).eq("id", page.id).eq("business_id", page.business_id);
        if (pageUpdateError) throw pageUpdateError;
        await supabaseAdmin.from("seo_activity_logs").insert({
          business_id: page.business_id,
          event_type: "local_seo_page_published",
          object_type: "local_seo_page",
          object_id: page.id,
          description: `Published local SEO page /${slug} to the customer website.`,
          metadata: { websiteId: website.id, slug },
        });
        return res.json({ success: true, websiteId: website.id, slug, url: `/${slug}`, publishedAt });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

}
