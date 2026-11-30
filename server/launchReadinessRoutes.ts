type Dependencies = {
  app: any;
  authenticate: any;
  uuidSchema: any;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<any>;
  supabaseAdmin: any;
  handleAccessError: (res: any, error: any) => any;
  normalizeDomainInput: (domain: string) => string;
  publicAppUrl: () => string;
  fetchAuditResource: (url: string, method?: "GET" | "HEAD") => Promise<{ response: any; finalUrl: string }>;
  runFinalLaunchCrawler: (input: any) => Promise<any>;
};

const ACCESS_ERRORS = ["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"];

export function registerLaunchReadinessRoutes(deps: Dependencies) {
  const { app, authenticate, assertBusinessRoleAccess, supabaseAdmin, handleAccessError, normalizeDomainInput, publicAppUrl, fetchAuditResource, runFinalLaunchCrawler } = deps;
  const UUID_SCHEMA = deps.uuidSchema;

  app.get("/api/admin/businesses/:businessId/launch-readiness", authenticate, async (req: any, res: any) => {
    const businessId = String(req.params.businessId || "");
    const preflight = String(req.query.preflight || "").toLowerCase() === "true";
    if (!UUID_SCHEMA.safeParse(businessId).success) {
      return res.status(400).json({ error: "Invalid business reference." });
    }
    try {
      await assertBusinessRoleAccess(req.user.id, businessId, {
        customerRoles: [],
        platformPermissions: ["delivery", "customer_health", "approvals"],
      });

      const [businessResult, websiteResult, projectResult, approvalResult, onboardingResult] = await Promise.all([
        supabaseAdmin.from("businesses").select("id,name,custom_domain,custom_domain_status,ssl_status,lifecycle_stage,onboarding_completed_at,ga_measurement_id,meta_pixel_id,tracking_scripts_header,tracking_scripts_footer").eq("id", businessId).maybeSingle(),
        supabaseAdmin.from("websites").select("id,status,pages,theme,seo,button_health,validation_report,updated_at").eq("business_id", businessId).eq("is_primary",true).maybeSingle(),
        supabaseAdmin.from("projects").select("id,status,launch_blocker,delivery_checklist,target_launch_date,updated_at").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        supabaseAdmin.from("customer_approvals").select("id,status,responded_at,updated_at").eq("business_id", businessId).order("requested_at", { ascending: false }).limit(1).maybeSingle(),
        supabaseAdmin.from("onboarding_sessions").select("id,status,progress,current_step,updated_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (businessResult.error) throw businessResult.error;
      if (!businessResult.data) return res.status(404).json({ error: "Business not found." });
      if (websiteResult.error) throw websiteResult.error;
      if (projectResult.error) console.warn("Launch project lookup failed:", projectResult.error.message);
      if (approvalResult.error) console.warn("Launch approval lookup failed:", approvalResult.error.message);
      if (onboardingResult.error) console.warn("Launch onboarding lookup failed:", onboardingResult.error.message);

      const business: any = businessResult.data;
      const website: any = websiteResult.data;
      const project: any = projectResult.data;
      const approval: any = approvalResult.data;
      const onboarding: any = onboardingResult.data;
      const pages = Array.isArray(website?.pages) ? website.pages : [];
      const visibleSections = pages.flatMap((page: any) =>
        Array.isArray(page?.sections) ? page.sections.filter((section: any) => section?.isVisible !== false) : [],
      );
      const seo = website?.seo && typeof website.seo === "object" ? website.seo : {};
      const storedButtonHealth =
        website?.button_health && typeof website.button_health === "object"
          ? website.button_health
          : seo.buttonHealth && typeof seo.buttonHealth === "object"
            ? seo.buttonHealth
            : {};
      const criticalBroken = Number(storedButtonHealth.criticalBroken ?? storedButtonHealth.critical ?? 0);
      const brokenButtons = Number(storedButtonHealth.broken ?? criticalBroken ?? 0);
      const hasEnquiryPath = visibleSections.some((section: any) =>
        ["contact", "appointment", "lead_form", "enquiry"].includes(String(section?.type || "")),
      );
      const serializedPages = JSON.stringify(pages);
      const hasWhatsapp = /wa\.me|whatsapp/i.test(serializedPages);
      const hasEmail = /mailto:|"email"\s*:/i.test(serializedPages);
      const hasBooking = /calendly|booking|appointment|book[-_ ]?(?:now|call|appointment)/i.test(serializedPages);
      const deliveryQuality = seo.deliveryQuality && typeof seo.deliveryQuality === "object" ? seo.deliveryQuality : {};
      const validationReport = website?.validation_report && typeof website.validation_report === "object" ? website.validation_report : {};
      const brokenImages = Number(validationReport.brokenImages ?? validationReport.broken_images ?? 0);
      const mobileQaRecorded = deliveryQuality.responsiveQaApproved === true || validationReport.mobileReady === true || validationReport.responsive === true;
      const faviconReady = Boolean(String(seo.favicon || seo.faviconUrl || website?.theme?.favicon || website?.theme?.faviconUrl || "").trim());
      const pageLabels = pages.map((page: any) => `${page?.title || ""} ${page?.slug || ""}`.toLowerCase());
      const hasPrivacyPage = pageLabels.some((label: string) => /privacy/.test(label));
      const hasTermsPage = pageLabels.some((label: string) => /terms|legal/.test(label));
      const analyticsReady = Boolean(String(business.ga_measurement_id || business.meta_pixel_id || business.tracking_scripts_header || business.tracking_scripts_footer || "").trim());
      const hasCustomDomain = Boolean(String(business.custom_domain || "").trim());
      const domainReady = !hasCustomDomain || (
        String(business.custom_domain_status || "").toLowerCase() === "connected"
        && String(business.ssl_status || "").toLowerCase() === "issued"
      );
      const onboardingReady =
        Boolean(business.onboarding_completed_at)
        || String(onboarding?.status || "").toLowerCase() === "completed"
        || Number(onboarding?.progress || 0) >= 100;

      const publicUrl = hasCustomDomain && String(business.custom_domain_status || "").toLowerCase() === "connected"
        ? `https://${normalizeDomainInput(String(business.custom_domain || ""))}`
        : `${publicAppUrl()}/w/${businessId}`;
      let reachable = false;
      let liveHtmlReady = false;
      let httpStatus: number | null = null;
      let latencyMs: number | null = null;
      if (!preflight) {
        const startedAt = Date.now();
        try {
          const response = await fetch(publicUrl, {
            method: "GET",
            redirect: "follow",
            signal: AbortSignal.timeout(6000),
            headers: { "user-agent": "BennieStudio-LaunchQA/1.0" },
          });
          httpStatus = response.status;
          reachable = response.status >= 200 && response.status < 400;
          liveHtmlReady = reachable && String(response.headers.get("content-type") || "").toLowerCase().includes("text/html");
          latencyMs = Date.now() - startedAt;
          await response.body?.cancel().catch(() => undefined);
        } catch {
          latencyMs = Date.now() - startedAt;
        }
      }

      const liveCrawler = await runFinalLaunchCrawler({
        pages,
        theme: website?.theme || {},
        seo,
        maxResources: 60,
        fetchResource: async (url, method) => {
          const { response, finalUrl } = await fetchAuditResource(url, method);
          const result = {
            status: response.status,
            contentType: response.headers.get("content-type"),
            finalUrl,
          };
          await response.body?.cancel().catch(() => undefined);
          return result;
        },
      });

      const checks = [
        { id: "onboarding", label: "Customer onboarding complete", pass: onboardingReady, severity: "blocker" },
        { id: "website", label: "Website draft exists", pass: Boolean(website?.id && pages.length), severity: "blocker" },
        { id: "mobile", label: "Mobile/responsive QA approved", pass: mobileQaRecorded, severity: "blocker" },
        { id: "seo", label: "SEO title and description present", pass: Boolean(String(seo.title || "").trim() && String(seo.description || "").trim()), severity: "blocker" },
        { id: "favicon", label: "Favicon configured", pass: faviconReady, severity: "warning" },
        { id: "forms", label: "Lead/contact form path exists", pass: hasEnquiryPath, severity: "blocker" },
        { id: "whatsapp", label: hasWhatsapp ? "WhatsApp CTA detected" : "WhatsApp CTA not configured", pass: hasWhatsapp, severity: "warning" },
        { id: "email", label: hasEmail ? "Email contact path detected" : "Email contact path not configured", pass: hasEmail, severity: "warning" },
        { id: "booking", label: hasBooking ? "Booking/appointment path detected" : "Booking link not configured", pass: hasBooking, severity: "warning" },
        { id: "buttons", label: "No broken website buttons/links", pass: brokenButtons === 0 && criticalBroken === 0 && liveCrawler.brokenLinks.length === 0, severity: "blocker" },
        { id: "images", label: "No broken images reported", pass: brokenImages === 0 && liveCrawler.brokenImages.length === 0, severity: "blocker" },
        { id: "fresh_crawl", label: `Fresh crawl: ${liveCrawler.pageCount} pages · ${liveCrawler.resourceCount} live targets checked`, pass: liveCrawler.pass, severity: "blocker" },
        { id: "crawler_complete", label: liveCrawler.truncated ? `Crawler limit reached: ${liveCrawler.resourceCount}/${liveCrawler.discoveredResourceCount} targets verified` : `All ${liveCrawler.discoveredResourceCount} discovered targets verified`, pass: !liveCrawler.truncated, severity: "blocker" },
        { id: "internal_navigation", label: liveCrawler.navigationIssues.length ? `${liveCrawler.navigationIssues.length} internal navigation target(s) are invalid` : "Internal page and section targets are valid", pass: liveCrawler.navigationIssues.length === 0, severity: "blocker" },
        { id: "crawler_review", label: liveCrawler.uncertainResources.length ? `${liveCrawler.uncertainResources.length} remote target(s) need manual review` : "All remote targets verified automatically", pass: liveCrawler.uncertainResources.length === 0, severity: "warning" },
        { id: "legal_privacy", label: "Privacy page present", pass: hasPrivacyPage, severity: "warning" },
        { id: "legal_terms", label: "Terms/legal page present", pass: hasTermsPage, severity: "warning" },
        { id: "analytics", label: "Analytics/tracking configured", pass: analyticsReady, severity: "warning" },
        { id: "approval", label: "Customer approved current version", pass: approval?.status === "approved", severity: "blocker" },
        { id: "project", label: "No delivery launch blocker", pass: !String(project?.launch_blocker || "").trim(), severity: "blocker" },
        { id: "domain", label: hasCustomDomain ? "DNS, custom domain and SSL ready" : "Bennie hosted URL available", pass: domainReady, severity: "blocker" },
        { id: "reachability", label: preflight ? "Live URL reachability check runs after publication" : "Public website returns a successful HTML page", pass: preflight || reachable && liveHtmlReady, severity: preflight ? "info" : "blocker" },
        { id: "publication", label: preflight ? "Ready for initial publication" : `Publication status: ${String(website?.status || "not_created")}`, pass: preflight || ["published", "active"].includes(String(website?.status || "").toLowerCase()), severity: "blocker" },
      ];
      const blockers = checks.filter((check) => !check.pass && check.severity === "blocker");
      const warnings = checks.filter((check) => !check.pass && check.severity === "warning");
      return res.json({
        businessId,
        mode: preflight ? "preflight" : "live",
        websiteId: website?.id || null,
        ready: blockers.length === 0,
        checks,
        blockers,
        warnings,
        publicUrl,
        reachable,
        liveHtmlReady,
        crawler: liveCrawler,
        httpStatus,
        latencyMs,
        project: project || null,
        approval: approval || null,
        onboarding: onboarding || null,
        checkedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("[Launch Readiness] Failed:", error?.message || error);
      return res.status(503).json({ error: "Launch readiness could not be checked." });
    }
  });

}
