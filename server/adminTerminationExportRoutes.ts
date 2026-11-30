import { fetchAllExportRows } from "./paginatedExportRows.js";

type Dependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  uuidSchema: any;
  supabaseAdmin: any;
  sanitizeFileName: (value: string) => string;
  buildWebsiteHtmlSnapshot: (website: any, business: any) => string;
  safeErrorMessage: (error: any) => string;
};

export function registerAdminTerminationExportRoutes({
  app,
  authenticate,
  superAdminOnly,
  uuidSchema,
  supabaseAdmin,
  sanitizeFileName,
  buildWebsiteHtmlSnapshot,
  safeErrorMessage,
}: Dependencies) {
  app.post(
    "/api/admin/businesses/:businessId/termination-export",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const businessId = req.params.businessId;
      if (!uuidSchema.safeParse(businessId).success) {
        return res.status(400).json({ error: "Invalid business ID" });
      }

      try {
        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("*")
          .eq("id", businessId)
          .maybeSingle();

        if (businessError) throw businessError;
        if (!business) return res.status(404).json({ error: "Business not found" });

        const readTableByBusiness = async (table: string) => {
          try {
            const orderColumn = table === "appointment_settings" ? "business_id" : "id";
            const rows = await fetchAllExportRows(() =>
              supabaseAdmin
                .from(table)
                .select("*")
                .eq("business_id", businessId)
                .order(orderColumn, { ascending: true }),
            );
            return { rows, error: null };
          } catch (error: any) {
            console.warn(`[Termination Export] Skipping ${table}: ${error?.message || error}`);
            return { rows: [], error: error?.message || "Unable to read table" };
          }
        };

        const readNamedTable = async (key: string, table: string) => {
          const result = await readTableByBusiness(table);
          return [key, result] as const;
        };

        const ownerProfilePromise = business.owner_id
          ? supabaseAdmin
              .from("profiles")
              .select("*")
              .eq("id", business.owner_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any);

        const businessProfilesPromise = fetchAllExportRows(() =>
          supabaseAdmin
            .from("profiles")
            .select("*")
            .eq("business_id", businessId)
            .order("id", { ascending: true }),
        ).then(
          (data) => ({ data, error: null }),
          (error) => ({ data: null, error }),
        );

        const [
          ownerProfileRes,
          businessProfilesRes,
          websitesResult,
          leadsResult,
          eventsResult,
          trackingResult,
          appointmentsResult,
          appointmentSettingsResult,
          postsResult,
          productsResult,
          ordersResult,
          localSeoResult,
          updateRequestsResult,
          supportResult,
          syncLogsResult,
          notificationsResult,
          campaignsResult,
          projectsResult,
          apiKeysResult,
        ] = await Promise.all([
          ownerProfilePromise,
          businessProfilesPromise,
          readNamedTable("websites", "websites"),
          readNamedTable("leads", "leads"),
          readNamedTable("analytics_events", "analytics_events"),
          readNamedTable("tracking_events", "tracking_events"),
          readNamedTable("appointments", "appointments"),
          readNamedTable("appointment_settings", "appointment_settings"),
          readNamedTable("posts", "posts"),
          readNamedTable("products", "products"),
          readNamedTable("orders", "orders"),
          readNamedTable("local_seo_pages", "local_seo_pages"),
          readNamedTable("monthly_update_requests", "monthly_update_requests"),
          readNamedTable("support_messages", "support_messages"),
          readNamedTable("sync_logs", "sync_logs"),
          readNamedTable("notifications", "notifications"),
          readNamedTable("campaigns", "campaigns"),
          readNamedTable("projects", "projects"),
          readNamedTable("api_keys", "api_keys"),
        ]);

        const tableResults = Object.fromEntries([
          websitesResult,
          leadsResult,
          eventsResult,
          trackingResult,
          appointmentsResult,
          appointmentSettingsResult,
          postsResult,
          productsResult,
          ordersResult,
          localSeoResult,
          updateRequestsResult,
          supportResult,
          syncLogsResult,
          notificationsResult,
          campaignsResult,
          projectsResult,
          apiKeysResult,
        ]);

        const ownerAuthUser = business.owner_id
          ? await supabaseAdmin.auth.admin
              .getUserById(business.owner_id)
              .then(({ data, error }: any) =>
                error
                  ? { error: error.message, user: null }
                  : {
                      error: null,
                      user: data.user
                        ? {
                            id: data.user.id,
                            email: data.user.email,
                            created_at: data.user.created_at,
                            last_sign_in_at: data.user.last_sign_in_at,
                            app_metadata: data.user.app_metadata,
                            user_metadata: data.user.user_metadata,
                          }
                        : null,
                    },
              )
              .catch((error: any) => ({ error: error.message, user: null }))
          : { error: null, user: null };

        const websites = tableResults.websites?.rows || [];
        const websiteSnapshots = websites.map((website: any) => ({
          websiteId: website.id,
          status: website.status,
          fileName: `${sanitizeFileName(business.name)}-${sanitizeFileName(website.slug || website.id)}.html`,
          html: buildWebsiteHtmlSnapshot(website, business),
        }));

        const exportedAt = new Date().toISOString();
        const exportPackage = {
          exportMeta: {
            type: "paid_service_termination_export",
            exportedAt,
            exportedByUserId: req.user.id,
            exportedByEmail: req.user.email,
            businessId,
            businessName: business.name,
            version: "2026-06-21",
            notes: [
              "Generated by superadmin only.",
              "Use for paid service termination handover.",
              "Secrets such as API key hashes are included only as stored records; raw secret values cannot be recovered.",
              "Review personal data and legal obligations before sharing this package externally.",
            ],
          },
          business,
          owner: {
            profile: ownerProfileRes.data || null,
            authUser: ownerAuthUser,
          },
          profiles: {
            ownerProfileError: ownerProfileRes.error?.message || null,
            businessProfiles: businessProfilesRes.data || [],
            businessProfilesError: businessProfilesRes.error?.message || null,
          },
          data: Object.fromEntries(
            Object.entries(tableResults).map(([key, result]: any) => [key, result.rows]),
          ),
          readWarnings: Object.fromEntries(
            Object.entries(tableResults)
              .filter(([, result]: any) => result.error)
              .map(([key, result]: any) => [key, result.error]),
          ),
          websiteSnapshots,
          deployment: {
            subdomain: business.subdomain || null,
            customDomain: business.custom_domain || null,
            customDomainStatus: business.custom_domain_status || null,
            sslStatus: business.ssl_status || null,
            siteUrl: business.site_url || null,
          },
        };

        await supabaseAdmin
          .from("sync_logs")
          .insert({
            business_id: businessId,
            direction: "export",
            event_type: "termination_export_generated",
            status: "completed",
            message: `Termination export generated by ${req.user.email || req.user.id}`,
            payload: {
              exportedAt,
              exportedByUserId: req.user.id,
              dataSections: Object.keys(exportPackage.data),
              websiteCount: websites.length,
            },
          })
          .then(({ error }: any) => {
            if (error) console.warn("[Termination Export] Audit log skipped:", error.message);
          });

        const filename = `${sanitizeFileName(business.name)}-termination-export-${exportedAt.slice(0, 10)}.json`;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.status(200).send(JSON.stringify(exportPackage, null, 2));
      } catch (error: any) {
        console.error("[Termination Export] Failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );
}
