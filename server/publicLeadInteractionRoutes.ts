import { createHash } from "node:crypto";

type Dependencies = {
  app: any;
  rateLimit: (options: any) => any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  UUID_SCHEMA: any;
  OPTIONAL_TEXT_SCHEMA: any;
  supabaseAdmin: any;
  choosePrimaryWebsite: (sites: any[]) => any;
};

const LEAD_INTENT_EVENTS = new Set([
  "lead_form_submit",
  "whatsapp_click",
  "call_click",
  "email_click",
  "booking_click",
  "appointment_requested",
  "appointment_request_submitted",
  "appointment_booked",
  "quote_button_click",
  "checkout_click",
]);

export function registerPublicLeadInteractionRoutes(deps: Dependencies) {
  const { app, rateLimit, validateBody, z, UUID_SCHEMA, OPTIONAL_TEXT_SCHEMA, supabaseAdmin, choosePrimaryWebsite } = deps;
  app.post(
    "/api/leads/interaction",
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "public-lead-interactions" }),
    async (req, res) => {
      const interactionBody = validateBody(
        z.object({
          businessId: UUID_SCHEMA,
          websiteId: UUID_SCHEMA.optional(),
          visitorId: z.string().trim().max(120).optional().nullable(),
          sessionId: z.string().trim().max(120).optional().nullable(),
          eventType: z.string().trim().min(1).max(80),
          label: z.string().trim().max(240).optional().nullable(),
          target: z.string().trim().max(500).optional().nullable(),
          pagePath: z.string().trim().max(500).optional().nullable(),
          name: z.string().trim().max(500).optional().nullable(),
          email: z.string().email().max(254).optional().nullable(),
          phone: z.string().trim().max(80).optional().nullable(),
          message: OPTIONAL_TEXT_SCHEMA,
          metadata: z.record(z.string(), z.any()).optional(),
        }),
        req,
        res,
      );
      if (!interactionBody) return;

      const {
        businessId,
        websiteId,
        visitorId,
        sessionId,
        eventType,
        label,
        target,
        pagePath,
        name,
        email,
        phone,
        message,
        metadata,
      } = interactionBody;

      try {
        let siteQuery = supabaseAdmin
          .from("websites")
          .select("id,status,is_primary")
          .eq("business_id", businessId)
          .eq("is_internal_pilot", false);
        if (websiteId) siteQuery = siteQuery.eq("id", websiteId);
        const { data: siteRows, error: siteError } = await siteQuery.order("is_primary", { ascending: false }).limit(2);
        if (siteError) throw siteError;
        const selectedSite = websiteId ? siteRows?.[0] : choosePrimaryWebsite(siteRows || []);
        const publishedSite = selectedSite?.status === "published" ? selectedSite : null;

        if (!publishedSite) {
          return res.status(404).json({ error: "Published website not found" });
        }

        const normalizedVisitorId =
          visitorId ||
          createHash("sha256")
            .update(`${businessId}:${req.ip}:${req.headers["user-agent"] || "unknown"}`)
            .digest("hex")
            .slice(0, 32);
        const actionLabel = label || eventType.replace(/_/g, " ");
        const interactionMessage =
          message ||
          `Visitor action: ${actionLabel}${target ? ` (${target})` : ""}${pagePath ? ` on ${pagePath}` : ""}.`;
        const shouldCreateLead =
          LEAD_INTENT_EVENTS.has(eventType) ||
          Boolean(metadata?.leadIntent) ||
          Boolean(name || email || phone);

        let leadId: string | null = null;

        if (shouldCreateLead) {
          const { data: existingLead } = await supabaseAdmin
            .from("leads")
            .select("id")
            .eq("business_id", businessId)
            .eq("visitor_id", normalizedVisitorId)
            .eq("website_id", publishedSite.id)
            .limit(1)
            .maybeSingle();

          leadId = existingLead?.id || null;

          if (!leadId) {
            const visitorHash = createHash("sha256")
              .update(normalizedVisitorId)
              .digest("hex")
              .slice(0, 16);

            const { data: lead, error: leadError } = await supabaseAdmin
              .from("leads")
              .insert({
                business_id: businessId,
                website_id: publishedSite.id,
                name: name || "Anonymous Website Visitor",
                email: email || `visitor-${visitorHash}@bennietay.local`,
                phone,
                message: interactionMessage,
                visitor_id: normalizedVisitorId,
                source: eventType,
                status: "new",
              })
              .select("id")
              .single();

            if (leadError) throw leadError;
            leadId = lead.id;
          }
        }

        await supabaseAdmin
          .from("page_views")
          .insert({
            business_id: businessId,
            website_id: publishedSite.id,
            visitor_id: normalizedVisitorId,
            session_id: sessionId || normalizedVisitorId,
            page_path: `${eventType}:${pagePath || "/"}`,
            referrer: target || req.get("referer") || null,
            user_agent: req.get("user-agent") || null,
          })
          .then(({ error }) => {
            if (error) console.warn("Interaction page view tracking failed:", error.message);
          });

        await supabaseAdmin
          .from("tracking_events")
          .insert({
            business_id: businessId,
            website_id: publishedSite.id,
            event_type: eventType,
            source_platform: "website",
            source_page: pagePath,
            metadata: {
              ...metadata,
              websiteId: publishedSite.id,
              leadId,
              visitorId: normalizedVisitorId,
              label: actionLabel,
              target,
            },
          })
          .then(({ error }) => {
            if (error) console.warn("Interaction event tracking failed:", error.message);
          });

        res.json({ success: true, leadId });
      } catch (error: any) {
        console.error("Lead interaction error:", error);
        res.status(500).json({ error: "Failed to record interaction" });
      }
    },
  );
}
