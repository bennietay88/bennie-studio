import type { Express } from "express";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { decryptGoogleRefreshToken, encryptGoogleRefreshToken, exchangeGoogleAuthorizationCode, findMatchingSearchConsoleProperty, isoDateDaysAgo, listGoogleSearchConsoleProperties, queryGoogleSearchAnalytics, refreshGoogleAccessToken, signSeoOAuthState, verifySeoOAuthState } from "./googleSearchConsole.js";
import { getGoogleBusinessReviewSummary, isGoogleBusinessAccountName, isGoogleBusinessLocationName, listGoogleBusinessAccounts, listGoogleBusinessLocations, listGoogleBusinessReviews, safeGoogleBusinessLocation } from "./googleBusinessProfile.js";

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


  const googleSearchConsoleAppUrl = (process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").replace(/\/+$/, "");
  const googleSearchConsoleRedirectUri = () => process.env.GOOGLE_SEARCH_CONSOLE_REDIRECT_URI || googleSearchConsoleAppUrl + "/api/seo/integrations/google-search-console/callback";
  const googleConnectErrorUrl = (reason: string, projectId?: string) => googleSearchConsoleAppUrl + "/dashboard/seo/integrations?google=error&reason=" + encodeURIComponent(reason) + (projectId ? "&projectId=" + encodeURIComponent(projectId) : "");
  const loadGoogleProject = async (projectId: string) => {
    const { data, error } = await supabaseAdmin.from("seo_projects")
      .select("id,business_id,domain,website_id")
      .eq("id", projectId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("SEO_PROJECT_NOT_FOUND");
    return data;
  };

  app.get("/api/seo/integrations/google-search-console/connect", authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 5, keyPrefix: "seo-gsc-connect", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const businessId = String(req.query.businessId || "");
      const projectId = String(req.query.projectId || "");
      if (!UUID_SCHEMA.safeParse(businessId).success || !UUID_SCHEMA.safeParse(projectId).success) {
        return res.status(400).json({ error: "Valid business and SEO project IDs are required." });
      }
      try {
        await assertBusinessRoleAccess(req.user.id, businessId, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        const project = await loadGoogleProject(projectId);
        if (project.business_id !== businessId) return res.status(403).json({ error: "This SEO project does not belong to the selected business." });
        const googleClientId = process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_ID;
        if (!googleClientId || !process.env.SEO_OAUTH_STATE_SECRET || !process.env.SEO_TOKEN_ENCRYPTION_KEY) {
          return res.status(503).json({ error: "Google Search Console OAuth is not configured on this deployment." });
        }
        const nonce = randomBytes(18).toString("hex");
        const now = Date.now();
        const signedState = signSeoOAuthState({ nonce, businessId, projectId, userId: req.user.id, issuedAt: now });
        const { error: stateError } = await supabaseAdmin.from("seo_oauth_states").insert({
          nonce, business_id: businessId, project_id: projectId, user_id: req.user.id,
          provider: "google_search_console", expires_at: new Date(now + 10 * 60 * 1000).toISOString(),
        });
        if (stateError) throw stateError;
        const params = new URLSearchParams({
          client_id: googleClientId,
          redirect_uri: googleSearchConsoleRedirectUri(),
          response_type: "code",
          scope: "https://www.googleapis.com/auth/webmasters.readonly",
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
          state: signedState,
        });
        return res.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString() });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/seo/integrations/google-search-console/callback", async (req: any, res: any) => {
    const code = String(req.query.code || "");
    const stateValue = String(req.query.state || "");
    if (req.query.error) return res.redirect(302, googleConnectErrorUrl("google_authorization_denied"));
    let projectId: string | undefined;
    try {
      const state = verifySeoOAuthState(stateValue);
      projectId = state.projectId;
      const { data: stateRow, error: stateReadError } = await supabaseAdmin.from("seo_oauth_states")
        .select("nonce,business_id,project_id,user_id,expires_at,consumed_at")
        .eq("nonce", state.nonce)
        .eq("provider", "google_search_console")
        .gt("expires_at", new Date().toISOString())
        .is("consumed_at", null)
        .maybeSingle();
      if (stateReadError) throw stateReadError;
      if (!stateRow || stateRow.user_id !== state.userId || stateRow.business_id !== state.businessId || stateRow.project_id !== state.projectId) {
        return res.redirect(302, googleConnectErrorUrl("oauth_state_expired", projectId));
      }
      const { data: consumed, error: consumeError } = await supabaseAdmin.from("seo_oauth_states")
        .update({ consumed_at: new Date().toISOString() })
        .eq("nonce", state.nonce)
        .is("consumed_at", null)
        .select("id")
        .maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return res.redirect(302, googleConnectErrorUrl("oauth_state_replayed", projectId));
      await assertBusinessRoleAccess(state.userId, state.businessId, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
      const project = await loadGoogleProject(state.projectId);
      if (project.business_id !== state.businessId) return res.redirect(302, googleConnectErrorUrl("project_business_mismatch", projectId));
      const tokenResponse = await exchangeGoogleAuthorizationCode({ code, redirectUri: googleSearchConsoleRedirectUri() });
      let refreshToken = tokenResponse.refresh_token || "";
      if (!refreshToken) {
        const { data: existing } = await supabaseAdmin.from("seo_integration_credentials")
          .select("encrypted_payload")
          .eq("project_id", state.projectId)
          .eq("provider", "google_search_console")
          .maybeSingle();
        if (existing?.encrypted_payload) refreshToken = decryptGoogleRefreshToken(existing.encrypted_payload);
      }
      if (!refreshToken) return res.redirect(302, googleConnectErrorUrl("google_refresh_token_missing", projectId));
      const properties = await listGoogleSearchConsoleProperties(tokenResponse.access_token);
      const property = findMatchingSearchConsoleProperty(properties, String(project.domain || ""));
      if (!property?.siteUrl) return res.redirect(302, googleConnectErrorUrl("no_matching_search_console_property", projectId));
      const encryptedPayload = encryptGoogleRefreshToken(refreshToken);
      const { data: credential, error: credentialError } = await supabaseAdmin.from("seo_integration_credentials")
        .upsert({
          business_id: state.businessId, project_id: state.projectId,
          provider: "google_search_console", encrypted_payload: encryptedPayload,
          key_version: 1, updated_at: new Date().toISOString(),
        }, { onConflict: "project_id,provider" })
        .select("id")
        .single();
      if (credentialError) throw credentialError;
      const { error: integrationError } = await supabaseAdmin.from("seo_integrations")
        .upsert({
          business_id: state.businessId,
          project_id: state.projectId,
          provider: "google_search_console",
          status: "connected",
          credential_reference: credential.id,
          configuration: { siteUrl: property.siteUrl, permissionLevel: property.permissionLevel || "unknown", connectedAt: new Date().toISOString() },
          last_error: null,
          updated_at: new Date().toISOString(),
        }, { onConflict: "project_id,provider" });
      if (integrationError) throw integrationError;
      return res.redirect(302, googleSearchConsoleAppUrl + "/dashboard/seo/integrations?google=connected&projectId=" + encodeURIComponent(state.projectId));
    } catch {
      return res.redirect(302, googleConnectErrorUrl("google_connection_failed", projectId));
    }
  });

  app.get("/api/seo/integrations/google-search-console/status/:projectId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
    try {
      const project = await loadGoogleProject(req.params.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const { data, error } = await supabaseAdmin.from("seo_integrations")
        .select("id,status,configuration,last_synced_at,last_error,updated_at")
        .eq("project_id", project.id)
        .eq("provider", "google_search_console")
        .maybeSingle();
      if (error) throw error;
      return res.json({ success: true, integration: data || { status: "not_connected", configuration: {} } });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post("/api/seo/integrations/google-search-console/sync", authenticate,
    rateLimit({ windowMs: 15 * 60 * 1000, max: 4, keyPrefix: "seo-gsc-sync", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const projectId = String(req.body?.projectId || "");
      if (!UUID_SCHEMA.safeParse(projectId).success) return res.status(400).json({ error: "Valid SEO project ID is required." });
      try {
        const project = await loadGoogleProject(projectId);
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        const { data: integration, error: integrationError } = await supabaseAdmin.from("seo_integrations")
          .select("id,status,credential_reference,configuration")
          .eq("project_id", projectId)
          .eq("provider", "google_search_console")
          .maybeSingle();
        if (integrationError) throw integrationError;
        if (!integration || integration.status !== "connected" || !integration.credential_reference) {
          return res.status(409).json({ error: "Connect Google Search Console before syncing." });
        }
        const { data: credential, error: credentialError } = await supabaseAdmin.from("seo_integration_credentials")
          .select("encrypted_payload")
          .eq("id", integration.credential_reference)
          .eq("project_id", projectId)
          .eq("provider", "google_search_console")
          .maybeSingle();
        if (credentialError) throw credentialError;
        if (!credential?.encrypted_payload) return res.status(409).json({ error: "The Google credential is missing. Reconnect Google Search Console." });
        const refreshToken = decryptGoogleRefreshToken(credential.encrypted_payload);
        const accessToken = await refreshGoogleAccessToken(refreshToken);
        const siteUrl = String(integration.configuration?.siteUrl || "");
        if (!siteUrl) return res.status(409).json({ error: "The connected Search Console property is missing. Reconnect Google Search Console." });
        const startDate = isoDateDaysAgo(31);
        const endDate = isoDateDaysAgo(3);
        const rows = await queryGoogleSearchAnalytics({ accessToken, siteUrl, startDate, endDate });
        const records = rows.map((row: any) => {
          const keys = Array.isArray(row.keys) ? row.keys : [];
          return {
            business_id: project.business_id,
            project_id: projectId,
            metric_date: String(keys[0] || ""),
            query: String(keys[1] || ""),
            page: String(keys[2] || ""),
            country: String(keys[3] || ""),
            device: String(keys[4] || ""),
            search_type: "web",
            clicks: Number(row.clicks || 0),
            impressions: Number(row.impressions || 0),
            ctr: Number(row.ctr || 0),
            position: Number(row.position || 0),
            imported_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
        }).filter((row: any) => /^\\d{4}-\\d{2}-\\d{2}$/.test(row.metric_date));
        for (let offset = 0; offset < records.length; offset += 500) {
          const { error } = await supabaseAdmin.from("seo_search_console_daily")
            .upsert(records.slice(offset, offset + 500), { onConflict: "project_id,metric_date,query,page,country,device,search_type" });
          if (error) throw error;
        }
        const clicks = records.reduce((sum: number, row: any) => sum + row.clicks, 0);
        const impressions = records.reduce((sum: number, row: any) => sum + row.impressions, 0);
        const weightedPosition = impressions ? records.reduce((sum: number, row: any) => sum + row.position * row.impressions, 0) / impressions : 0;
        const configuration = {
          ...(integration.configuration || {}),
          latestClicks: clicks,
          latestImpressions: impressions,
          averagePosition: Number(weightedPosition.toFixed(2)),
          ctr: impressions ? Number((clicks / impressions).toFixed(4)) : 0,
          dateRange: { startDate, endDate },
          lastSyncRows: records.length,
        };
        const syncedAt = new Date().toISOString();
        const { error: updateError } = await supabaseAdmin.from("seo_integrations")
          .update({ configuration, last_synced_at: syncedAt, last_error: null, updated_at: syncedAt })
          .eq("id", integration.id);
        if (updateError) throw updateError;
        return res.json({ success: true, summary: { clicks, impressions, averagePosition: configuration.averagePosition, ctr: configuration.ctr, rows: records.length, startDate, endDate }, lastSyncedAt: syncedAt });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        if (error?.message === "GOOGLE_BUSINESS_PROFILE_NOT_CONNECTED") return res.status(409).json({ error: "Google Business Profile is not connected." });
        return res.status(502).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/seo/integrations/google-search-console/performance/:projectId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
    try {
      const project = await loadGoogleProject(req.params.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const { data, error } = await supabaseAdmin.from("seo_search_console_daily")
        .select("metric_date,query,page,clicks,impressions,position")
        .eq("project_id", project.id)
        .order("metric_date", { ascending: false })
        .limit(10_000);
      if (error) throw error;
      const rows = data || [];
      const aggregate = (key: "query" | "page") => {
        const groups = new Map<string, { label: string; clicks: number; impressions: number; weightedPosition: number }>();
        for (const row of rows) {
          const label = String(row[key] || "").trim();
          if (!label) continue;
          const item = groups.get(label) || { label, clicks: 0, impressions: 0, weightedPosition: 0 };
          const impressions = Number(row.impressions || 0);
          item.clicks += Number(row.clicks || 0);
          item.impressions += impressions;
          item.weightedPosition += Number(row.position || 0) * impressions;
          groups.set(label, item);
        }
        return [...groups.values()].map((item) => ({
          [key]: item.label,
          clicks: item.clicks,
          impressions: item.impressions,
          ctr: item.impressions ? item.clicks / item.impressions : 0,
          position: item.impressions ? Number((item.weightedPosition / item.impressions).toFixed(2)) : 0,
        })).sort((a, b) => b.clicks - a.clicks).slice(0, 10);
      };
      const days = new Map<string, { date: string; clicks: number; impressions: number }>();
      for (const row of rows) {
        const date = String(row.metric_date || "");
        const item = days.get(date) || { date, clicks: 0, impressions: 0 };
        item.clicks += Number(row.clicks || 0);
        item.impressions += Number(row.impressions || 0);
        days.set(date, item);
      }
      return res.json({
        success: true,
        topQueries: aggregate("query"),
        topPages: aggregate("page"),
        dailyTrend: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
      });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.delete("/api/seo/integrations/google-search-console/:projectId", authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 5, keyPrefix: "seo-gsc-disconnect", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
      try {
        const project = await loadGoogleProject(req.params.projectId);
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        const { data: integration, error } = await supabaseAdmin.from("seo_integrations")
          .select("id,credential_reference")
          .eq("project_id", project.id)
          .eq("provider", "google_search_console")
          .maybeSingle();
        if (error) throw error;
        if (integration?.credential_reference) {
          await supabaseAdmin.from("seo_integration_credentials").delete().eq("id", integration.credential_reference).eq("project_id", project.id);
        }
        if (integration?.id) {
          const { error: updateError } = await supabaseAdmin.from("seo_integrations")
            .update({ status: "not_connected", credential_reference: null, configuration: {}, last_error: null, updated_at: new Date().toISOString() })
            .eq("id", integration.id);
          if (updateError) throw updateError;
        }
        return res.json({ success: true });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );


  const googleBusinessProfileAppUrl = (process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").replace(/\/+$/, "");
  const googleBusinessProfileRedirectUri = () => process.env.GOOGLE_BUSINESS_PROFILE_REDIRECT_URI || googleBusinessProfileAppUrl + "/api/seo/integrations/google-business-profile/callback";
  const googleBusinessProfileProvider = "google_business_profile";
  const loadGoogleBusinessProfileIntegration = async (projectId: string) => {
    const { data, error } = await supabaseAdmin.from("seo_integrations")
      .select("id,business_id,project_id,status,credential_reference,configuration,last_synced_at,last_error")
      .eq("project_id", projectId).eq("provider", googleBusinessProfileProvider).maybeSingle();
    if (error) throw error;
    return data;
  };
  const loadGoogleBusinessProfileAccessToken = async (projectId: string) => {
    const { data: credential, error } = await supabaseAdmin.from("seo_integration_credentials")
      .select("encrypted_payload").eq("project_id", projectId).eq("provider", googleBusinessProfileProvider).maybeSingle();
    if (error) throw error;
    if (!credential?.encrypted_payload) throw new Error("GOOGLE_BUSINESS_PROFILE_NOT_CONNECTED");
    const refreshToken = decryptGoogleRefreshToken(credential.encrypted_payload);
    return refreshGoogleAccessToken(refreshToken);
  };

  app.get("/api/seo/integrations/google-business-profile/connect", authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 5, keyPrefix: "seo-gbp-connect", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const businessId = String(req.query.businessId || "");
      const projectId = String(req.query.projectId || "");
      if (!UUID_SCHEMA.safeParse(businessId).success || !UUID_SCHEMA.safeParse(projectId).success) {
        return res.status(400).json({ error: "Valid business and SEO project IDs are required." });
      }
      try {
        await assertBusinessRoleAccess(req.user.id, businessId, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        const project = await loadGoogleProject(projectId);
        if (project.business_id !== businessId) return res.status(403).json({ error: "This SEO project does not belong to the selected business." });
        if (!process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_ID || !process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET || !process.env.SEO_OAUTH_STATE_SECRET || !process.env.SEO_TOKEN_ENCRYPTION_KEY) {
          return res.status(503).json({ error: "Google OAuth is not configured on this deployment." });
        }
        const nonce = randomBytes(18).toString("hex");
        const now = Date.now();
        const signedState = signSeoOAuthState({ nonce, businessId, projectId, userId: req.user.id, issuedAt: now });
        const { error: stateError } = await supabaseAdmin.from("seo_oauth_states").insert({
          nonce, business_id: businessId, project_id: projectId, user_id: req.user.id,
          provider: googleBusinessProfileProvider, expires_at: new Date(now + 10 * 60 * 1000).toISOString(),
        });
        if (stateError) throw stateError;
        const params = new URLSearchParams({
          client_id: process.env.GOOGLE_SEARCH_CONSOLE_CLIENT_ID,
          redirect_uri: googleBusinessProfileRedirectUri(),
          response_type: "code",
          scope: "https://www.googleapis.com/auth/business.manage",
          access_type: "offline",
          prompt: "consent",
          include_granted_scopes: "true",
          state: signedState,
        });
        return res.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString() });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/seo/integrations/google-business-profile/callback", async (req: any, res: any) => {
    const code = String(req.query.code || "");
    const stateValue = String(req.query.state || "");
    if (req.query.error) return res.redirect(302, googleBusinessProfileAppUrl + "/dashboard/seo/integrations?googleBusiness=error&reason=authorization_denied");
    let projectId: string | undefined;
    try {
      const state = verifySeoOAuthState(stateValue);
      projectId = state.projectId;
      const { data: stateRow, error: stateReadError } = await supabaseAdmin.from("seo_oauth_states")
        .select("nonce,business_id,project_id,user_id,expires_at,consumed_at")
        .eq("nonce", state.nonce).eq("provider", googleBusinessProfileProvider)
        .gt("expires_at", new Date().toISOString()).is("consumed_at", null).maybeSingle();
      if (stateReadError) throw stateReadError;
      if (!stateRow || stateRow.user_id !== state.userId || stateRow.business_id !== state.businessId || stateRow.project_id !== state.projectId) {
        return res.redirect(302, googleBusinessProfileAppUrl + "/dashboard/seo/integrations?googleBusiness=error&reason=state_expired");
      }
      const { data: consumed, error: consumeError } = await supabaseAdmin.from("seo_oauth_states")
        .update({ consumed_at: new Date().toISOString() }).eq("nonce", state.nonce).is("consumed_at", null).select("id").maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return res.redirect(302, googleBusinessProfileAppUrl + "/dashboard/seo/integrations?googleBusiness=error&reason=state_replayed");
      await assertBusinessRoleAccess(state.userId, state.businessId, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
      const project = await loadGoogleProject(state.projectId);
      if (project.business_id !== state.businessId) throw new Error("GOOGLE_BUSINESS_PROFILE_PROJECT_MISMATCH");
      const tokenResponse = await exchangeGoogleAuthorizationCode({ code, redirectUri: googleBusinessProfileRedirectUri() });
      let refreshToken = tokenResponse.refresh_token || "";
      if (!refreshToken) {
        const { data: existing } = await supabaseAdmin.from("seo_integration_credentials")
          .select("encrypted_payload").eq("project_id", state.projectId).eq("provider", googleBusinessProfileProvider).maybeSingle();
        if (existing?.encrypted_payload) refreshToken = decryptGoogleRefreshToken(existing.encrypted_payload);
      }
      if (!refreshToken) throw new Error("GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN_MISSING");
      const accounts = await listGoogleBusinessAccounts(tokenResponse.access_token);
      if (!accounts.length) throw new Error("GOOGLE_BUSINESS_PROFILE_NO_ACCOUNTS");
      const { data: credential, error: credentialError } = await supabaseAdmin.from("seo_integration_credentials")
        .upsert({ business_id: state.businessId, project_id: state.projectId, provider: googleBusinessProfileProvider, encrypted_payload: encryptGoogleRefreshToken(refreshToken), key_version: 1, updated_at: new Date().toISOString() }, { onConflict: "project_id,provider" })
        .select("id").single();
      if (credentialError) throw credentialError;
      const { error: integrationError } = await supabaseAdmin.from("seo_integrations").upsert({
        business_id: state.businessId, project_id: state.projectId, provider: googleBusinessProfileProvider,
        status: "connected", credential_reference: credential.id,
        configuration: { connectedAt: new Date().toISOString(), selectedAccountName: null, selectedLocationName: null },
        last_error: null, updated_at: new Date().toISOString(),
      }, { onConflict: "project_id,provider" });
      if (integrationError) throw integrationError;
      return res.redirect(302, googleBusinessProfileAppUrl + "/dashboard/seo/integrations?googleBusiness=connected&projectId=" + encodeURIComponent(state.projectId));
    } catch {
      return res.redirect(302, googleBusinessProfileAppUrl + "/dashboard/seo/integrations?googleBusiness=error&reason=connection_failed" + (projectId ? "&projectId=" + encodeURIComponent(projectId) : ""));
    }
  });

  app.get("/api/seo/integrations/google-business-profile/status/:projectId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
    try {
      const project = await loadGoogleProject(req.params.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const integration = await loadGoogleBusinessProfileIntegration(project.id);
      return res.json({ success: true, integration: integration ? { status: integration.status, configuration: integration.configuration || {}, lastSyncedAt: integration.last_synced_at, lastError: integration.last_error } : null });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.get("/api/seo/integrations/google-business-profile/locations/:projectId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
    try {
      const project = await loadGoogleProject(req.params.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const accessToken = await loadGoogleBusinessProfileAccessToken(project.id);
      const accounts = await listGoogleBusinessAccounts(accessToken);
      const locations: any[] = [];
      for (const account of accounts.slice(0, 20)) {
        const accountName = String(account.name || "");
        if (!isGoogleBusinessAccountName(accountName)) continue;
        const rows = await listGoogleBusinessLocations(accessToken, accountName);
        for (const location of rows) {
          const safe = safeGoogleBusinessLocation(location);
          if (isGoogleBusinessLocationName(safe.name)) locations.push({ ...safe, accountName });
        }
      }
      return res.json({ success: true, locations });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      if (error?.message === "GOOGLE_BUSINESS_PROFILE_NOT_CONNECTED") return res.status(409).json({ error: "Google Business Profile is not connected." });
      return res.status(502).json({ error: safeErrorMessage(error) });
    }
  });

  app.post("/api/seo/integrations/google-business-profile/select-location", authenticate, async (req: any, res: any) => {
    const parsedBody = z.object({ projectId: z.string().uuid(), accountName: z.string().min(1).max(120), locationName: z.string().min(1).max(120) }).strict().safeParse(req.body);
    if (!parsedBody.success) return res.status(400).json({ error: "Invalid Google Business Profile location selection." });
    const body = parsedBody.data;
    if (!isGoogleBusinessAccountName(body.accountName) || !isGoogleBusinessLocationName(body.locationName)) return res.status(400).json({ error: "Invalid Google Business Profile resource name." });
    try {
      const project = await loadGoogleProject(body.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
      const accessToken = await loadGoogleBusinessProfileAccessToken(project.id);
      const accounts = await listGoogleBusinessAccounts(accessToken);
      if (!accounts.some((account: any) => account.name === body.accountName)) return res.status(403).json({ error: "The selected Google account is not accessible." });
      const locations = await listGoogleBusinessLocations(accessToken, body.accountName);
      if (!locations.some((location: any) => location.name === body.locationName)) return res.status(403).json({ error: "The selected location does not belong to this Google account." });
      const integration = await loadGoogleBusinessProfileIntegration(project.id);
      if (!integration) return res.status(409).json({ error: "Google Business Profile is not connected." });
      const configuration = { ...(integration.configuration || {}), selectedAccountName: body.accountName, selectedLocationName: body.locationName };
      const { error } = await supabaseAdmin.from("seo_integrations").update({ configuration, updated_at: new Date().toISOString() }).eq("id", integration.id);
      if (error) throw error;
      return res.json({ success: true, configuration });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      if (error?.message === "GOOGLE_BUSINESS_PROFILE_NOT_CONNECTED") return res.status(409).json({ error: "Google Business Profile is not connected." });
      return res.status(502).json({ error: safeErrorMessage(error) });
    }
  });

  app.get("/api/seo/integrations/google-business-profile/reviews/:projectId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
    try {
      const project = await loadGoogleProject(req.params.projectId);
      await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
      const integration = await loadGoogleBusinessProfileIntegration(project.id);
      const locationName = String(integration?.configuration?.selectedLocationName || "");
      if (!integration || integration.status !== "connected" || !isGoogleBusinessLocationName(locationName)) {
        return res.status(409).json({ error: "Connect Google Business Profile and select a verified location first." });
      }
      const accessToken = await loadGoogleBusinessProfileAccessToken(project.id);
      const [reviews, summary] = await Promise.all([
        listGoogleBusinessReviews(accessToken, locationName),
        getGoogleBusinessReviewSummary(accessToken, locationName),
      ]);
      // Google review content is returned live and deliberately not persisted.
      return res.json({ success: true, reviews, summary, retrievedAt: new Date().toISOString() });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      if (error?.message === "GOOGLE_BUSINESS_PROFILE_NOT_CONNECTED") return res.status(409).json({ error: "Google Business Profile is not connected." });
      return res.status(502).json({ error: safeErrorMessage(error) });
    }
  });

  app.delete("/api/seo/integrations/google-business-profile/:projectId", authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 5, keyPrefix: "seo-gbp-disconnect", key: (req) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
      try {
        const project = await loadGoogleProject(req.params.projectId);
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin"], platformPermissions: ["delivery"] });
        const { data: integration, error } = await supabaseAdmin.from("seo_integrations").select("id,credential_reference")
          .eq("project_id", project.id).eq("provider", googleBusinessProfileProvider).maybeSingle();
        if (error) throw error;
        if (integration?.credential_reference) {
          const { error: deleteError } = await supabaseAdmin.from("seo_integration_credentials").delete()
            .eq("id", integration.credential_reference).eq("project_id", project.id);
          if (deleteError) throw deleteError;
        }
        if (integration?.id) {
          const { error: updateError } = await supabaseAdmin.from("seo_integrations")
            .update({ status: "disabled", credential_reference: null, configuration: {}, last_error: null, updated_at: new Date().toISOString() })
            .eq("id", integration.id);
          if (updateError) throw updateError;
        }
        return res.json({ success: true });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

}
