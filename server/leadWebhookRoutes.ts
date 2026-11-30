import { hashIntegrationApiKey, isValidIntegrationApiKey, matchesIntegrationApiKey } from "./integrationApiKey.js";

type Dependencies = {
  app: any;
  rateLimit: (options: any) => any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  TEXT_SCHEMA: any;
  EMAIL_SCHEMA: any;
  OPTIONAL_TEXT_SCHEMA: any;
  supabaseAdmin: any;
};

export function registerLeadWebhookRoutes(deps: Dependencies) {
  const { app, rateLimit, validateBody, z, TEXT_SCHEMA, EMAIL_SCHEMA, OPTIONAL_TEXT_SCHEMA, supabaseAdmin } = deps;
  app.post(
    "/api/webhooks/leads",
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "lead-webhook" }),
    async (req: any, res: any) => {
      const apiKey = req.headers["x-api-key"];
      if (typeof apiKey !== "string" || !apiKey) return res.status(401).json({ error: "Invalid or inactive API key" });
      if (!isValidIntegrationApiKey(apiKey)) return res.status(401).json({ error: "Invalid or inactive API key" });

      const webhookLeadSchema = z.object({
        name: TEXT_SCHEMA,
        email: EMAIL_SCHEMA,
        phone: z.string().trim().max(80).optional().nullable(),
        message: OPTIONAL_TEXT_SCHEMA,
        source: z.string().trim().max(80).optional().nullable(),
        metadata: z.record(z.string(), z.any()).optional(),
      });
      const body = validateBody(webhookLeadSchema, req, res);
      if (!body) return;

      try {
        const prefix = apiKey.slice(0, apiKey.indexOf("."));
        const { data: keyRecord, error: keyError } = await supabaseAdmin
          .from("api_keys")
          .select("business_id,key_hash,is_active")
          .eq("key_prefix", prefix)
          .eq("is_active", true)
          .single();
        if (keyError || !keyRecord || !matchesIntegrationApiKey(apiKey, keyRecord.key_hash)) {
          return res.status(401).json({ error: "Invalid or inactive API key" });
        }

        const { name, email, phone, message, source, metadata } = body;
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .insert({
            business_id: keyRecord.business_id,
            full_name: name,
            email,
            phone_number: phone || null,
            message: message || "Lead from external integration",
            source: source || "External Webhook",
            status: "new",
            metadata: { ...(metadata || {}), webhook_received_at: new Date().toISOString(), user_agent: req.headers["user-agent"] || null },
          })
          .select()
          .single();
        if (leadError) throw leadError;

        const { error: updateError } = await supabaseAdmin
          .from("api_keys")
          .update({ last_used_at: new Date().toISOString() })
          .eq("key_prefix", prefix)
          .eq("business_id", keyRecord.business_id)
          .eq("key_hash", keyRecord.key_hash);
        if (updateError) console.warn("Lead webhook API key usage timestamp was not updated.");

        return res.status(201).json({ success: true, message: "Lead synchronized successfully", lead_id: lead.id });
      } catch (error) {
        console.error("Lead Webhook Error:", error);
        return res.status(500).json({ error: "Failed to process lead synchronization" });
      }
    },
  );
}
