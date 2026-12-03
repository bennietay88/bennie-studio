type Dependencies = {
  app: any;
  rateLimit: (options: any) => any;
  supabaseAdmin: any;
  publicAppUrl: () => string;
};

export function registerPublicProspectPreviewRoutes({ app, rateLimit, supabaseAdmin, publicAppUrl }: Dependencies) {
  app.get(
    "/api/public/prospect-preview/:previewId",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 120, keyPrefix: "prospect-preview-read" }),
    async (req: any, res: any) => {
      const requestedId = String(req.params.previewId || "").trim();
      const isShortShareToken = /^s_[A-Za-z0-9_-]{20}$/.test(requestedId);
      if ((!isShortShareToken && (requestedId.length < 8 || requestedId.length > 160))) {
        return res.status(404).json({ error: "Preview not found." });
      }
      try {
        let leadQuery = supabaseAdmin.from("leads")
          .select("id,name,business_id,preview_id,raw_fields,source")
          .eq("source", "sales_preview");
        leadQuery = isShortShareToken
          ? leadQuery.contains("raw_fields", { previewShareToken: requestedId })
          : leadQuery.eq("preview_id", requestedId);
        const { data: lead, error: leadError } = await leadQuery.maybeSingle();
        if (leadError) throw leadError;
        if (!lead?.business_id) return res.status(404).json({ error: "Preview not found." });
        const previewId = String(lead.preview_id || requestedId);

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        // When a capability token exists, the internal preview identifier is
        // not an alternative credential. Only genuine pre-token legacy rows
        // can still resolve using the original identifier.
        if (raw.previewShareToken && (!isShortShareToken || raw.previewShareToken !== requestedId)) {
          return res.status(404).json({ error: "Preview not found." });
        }
        const summary = raw.salesPreviewSummary && typeof raw.salesPreviewSummary === "object" ? raw.salesPreviewSummary : null;
        if (!summary || typeof raw.previewWebsiteId !== "string" || !raw.previewWebsiteId
          || raw.previewBusinessId !== lead.business_id) {
          return res.status(404).json({ error: "Preview not found." });
        }
        // Newly issued share links have a bounded lifetime. An explicit revocation
        // or invalid expiry must never fall through to the legacy path.
        if (raw.previewShareRevokedAt || (raw.previewShareExpiresAt != null &&
          (!Number.isFinite(Date.parse(String(raw.previewShareExpiresAt))) ||
          Date.parse(String(raw.previewShareExpiresAt)) <= Date.now()))) {
          return res.status(404).json({ error: "Preview not found." });
        }
        const { data: business, error: businessError } = await supabaseAdmin.from("businesses")
          .select("id,owner_id").eq("id", lead.business_id).maybeSingle();
        if (businessError) throw businessError;
        // A sales preview is not an access grant to a converted customer's site.
        if (!business || business.owner_id) return res.status(404).json({ error: "Preview not found." });
        const { data: website, error: websiteError } = await supabaseAdmin.from("websites")
          .select("id,business_id,theme,pages,seo,status,updated_at")
          .eq("business_id", lead.business_id).eq("id", raw.previewWebsiteId)
          .eq("status", "published").maybeSingle();
        if (websiteError) throw websiteError;
        if (!website || website.business_id !== lead.business_id || website.id !== raw.previewWebsiteId
          || website.status !== "published") return res.status(404).json({ error: "Preview not found." });

        return res.json({
          preview: {
            previewId,
            businessName: String(raw.previewProfile?.businessName || raw.businessName || lead.name || "Your business").slice(0, 160),
            businessType: String(raw.industry || raw.businessTypeId || "").slice(0, 160),
            sourceUrl: String(raw.previewProfile?.sourceUrl || raw.websiteUrl || "").slice(0, 500),
            websiteOnlyUrl: `${publicAppUrl()}/w/${lead.business_id}`,
            headline: String(summary.headline || "").slice(0, 220),
            opportunitySummary: String(summary.opportunitySummary || "").slice(0, 700),
            proposedStructure: Array.isArray(summary.proposedStructure) ? summary.proposedStructure.slice(0, 5) : [],
            proofSignals: Array.isArray(summary.proofSignals) ? summary.proofSignals.slice(0, 8) : [],
            primaryConversionPath: String(summary.primaryConversionPath || "").slice(0, 160),
            recommendedProduct: summary.recommendedProduct || null,
            website: {
              id: website.id,
              businessId: website.business_id,
              theme: website.theme || {},
              pages: Array.isArray(website.pages) ? website.pages.slice(0, 5) : [],
              seo: website.seo || {},
              status: website.status || "draft",
              updatedAt: website.updated_at ? new Date(website.updated_at).getTime() : Date.now(),
            },
          },
        });
      } catch (error: any) {
        console.error("Prospect preview read failed");
        return res.status(500).json({ error: "Preview could not be loaded." });
      }
    },
  );
}
