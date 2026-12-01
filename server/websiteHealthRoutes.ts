type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  getClientIp: (req: any) => string;
  uuidSchema: any;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<any>;
  supabaseAdmin: any;
  handleAccessError: (res: any, error: any) => any;
  normalizeDomainInput: (domain: string) => string;
  publicAppUrl: () => string;
  fetchAuditResource: (url: string, method?: "GET" | "HEAD", budgetMs?: number) => Promise<{ response: any; finalUrl: string }>;
  safeErrorMessage: (error: unknown) => string;
};

const ACCESS_ERRORS = ["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"];

export function registerWebsiteHealthRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, getClientIp, assertBusinessRoleAccess, supabaseAdmin, handleAccessError, normalizeDomainInput, publicAppUrl, fetchAuditResource, safeErrorMessage } = deps;
  const UUID_SCHEMA = deps.uuidSchema;

  app.get(
    "/api/website-health",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "website-health", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      const businessId = String(req.query.businessId || "");
      if (!UUID_SCHEMA.safeParse(businessId).success) {
        return res.status(400).json({ error: "Invalid business reference." });
      }
      try {
        await assertBusinessRoleAccess(req.user.id, businessId, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery", "customer_health"] });
        const [
          { data: business, error: businessError },
          { data: website, error: websiteError },
          { data: deliveryProject, error: deliveryError },
        ] = await Promise.all([
          supabaseAdmin
            .from("businesses")
            .select("id,name,custom_domain,custom_domain_status,subdomain")
            .eq("id", businessId)
            .single(),
          supabaseAdmin
            .from("websites")
            .select("id,status,seo,updated_at")
            .eq("business_id", businessId)
            .eq("is_primary",true)
            .maybeSingle(),
          supabaseAdmin
            .from("projects")
            .select("id,status,priority,target_launch_date,updated_at")
            .eq("business_id", businessId)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (businessError || !business) return res.status(404).json({ error: "Business not found." });
        if (websiteError) throw websiteError;
        if (deliveryError) console.warn("Website health delivery status unavailable:", deliveryError.message);

        const connectedDomain =
          String((business as any).custom_domain_status || "").toLowerCase() === "connected"
            ? normalizeDomainInput(String((business as any).custom_domain || ""))
            : "";
        const publicUrl = connectedDomain
          ? `https://${connectedDomain}`
          : `${publicAppUrl()}/w/${businessId}`;

        const startedAt = Date.now();
        let reachable = false;
        let httpStatus: number | null = null;
        let finalUrl = publicUrl;
        let fetchError: string | null = null;
        try {
          const { response, finalUrl: fetchedUrl } = await fetchAuditResource(publicUrl, "GET", 8000);
          httpStatus = response.status;
          finalUrl = fetchedUrl;
          reachable = response.status >= 200 && response.status < 500;
          await response.body?.cancel().catch(() => undefined);
        } catch (error: any) {
          fetchError = safeErrorMessage(error);
        }

        const seo: any = website?.seo || {};
        const buttonHealth = seo.buttonHealth || {};
        const release = seo.publishedVersion || null;
        return res.json({
          businessId,
          websiteId: website?.id || null,
          websiteStatus: website?.status || "not_created",
          url: publicUrl,
          finalUrl,
          reachable,
          httpStatus,
          latencyMs: Date.now() - startedAt,
          checkedAt: new Date().toISOString(),
          buttonHealth: {
            total: Number(buttonHealth.total || 0),
            broken: Number(buttonHealth.broken || 0),
            criticalBroken: Number(buttonHealth.criticalBroken ?? buttonHealth.critical ?? 0),
            checkedAt: buttonHealth.checkedAt || buttonHealth.updatedAt || null,
          },
          release,
          launchGateReady: seo.launchGate?.ready === true,
          deliveryStandardVersion: seo.deliveryStandardVersion || null,
          websiteUpdatedAt: website?.updated_at || null,
          delivery: deliveryProject
            ? {
                projectId: deliveryProject.id,
                status: deliveryProject.status || null,
                priority: deliveryProject.priority || null,
                targetLaunchDate: deliveryProject.target_launch_date || null,
                updatedAt: deliveryProject.updated_at || null,
              }
            : null,
          error: fetchError,
        });
      } catch (error: any) {
        if (ACCESS_ERRORS.includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Website health check failed:", error);
        return res.status(500).json({ error: "Website health could not be checked." });
      }
    },
  );

}
