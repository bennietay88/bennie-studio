import { createHash } from "node:crypto";
import { isValidIntegrationApiKey, matchesIntegrationApiKey } from "./integrationApiKey.js";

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

/** JSON object key order is not part of a delivery's semantic identity. */
export function canonicalWebhookPayload(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalWebhookPayload).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return "{" + Object.keys(record).filter(key => record[key] !== undefined).sort()
      .map(key => JSON.stringify(key) + ":" + canonicalWebhookPayload(record[key])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}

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
      const idempotencyKey = req.headers["idempotency-key"];
      if (idempotencyKey !== undefined && (typeof idempotencyKey !== "string" ||
        !/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey))) {
        return res.status(400).json({ error: "Invalid Idempotency-Key" });
      }

      try {
        const prefix = apiKey.slice(0, apiKey.indexOf("."));
        const { data: keyRecord, error: keyError } = await supabaseAdmin
          .from("api_keys")
          .select("business_id,key_hash,is_active,expires_at")
          .eq("key_prefix", prefix)
          .eq("is_active", true)
          .single();
        if (keyError || !keyRecord || !matchesIntegrationApiKey(apiKey, keyRecord.key_hash) ||
          (keyRecord.expires_at != null && (!Number.isFinite(Date.parse(keyRecord.expires_at)) || Date.parse(keyRecord.expires_at) <= Date.now()))) {
          return res.status(401).json({ error: "Invalid or inactive API key" });
        }

        const { name, email, phone, message, source, metadata } = body;
        // Optional for legacy integrations; callers that retry must send the
        // same key and payload. Persist only opaque digests, scoped to the API key.
        const digest = idempotencyKey ? createHash("sha256")
          .update(JSON.stringify([prefix, idempotencyKey])).digest("hex") : null;
        const payloadDigest = digest ? createHash("sha256").update(canonicalWebhookPayload(body)).digest("hex") : null;
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .insert({
            business_id: keyRecord.business_id,
            name,
            email,
            phone: phone || null,
            message: message || "Lead from external integration",
            // Use actual live schema columns; caller-supplied attribution must
            // never impersonate an internal sales-preview or checkout workflow.
            source: "external_webhook",
            source_platform: "integration",
            status: "new",
            raw_fields: {
              integration_metadata: metadata || {},
              integration_source: source || null,
              webhook_received_at: new Date().toISOString(),
              user_agent: String(req.headers["user-agent"] || "").slice(0, 500) || null,
            },
            ...(digest ? { integration_request_digest: digest, integration_payload_digest: payloadDigest } : {}),
          })
          .select("id")
          .single();
        if (leadError && digest && leadError.code === "23505") {
          const { data: prior, error: priorError } = await supabaseAdmin.from("leads")
            .select("id,integration_payload_digest")
            .eq("business_id", keyRecord.business_id)
            .eq("integration_request_digest", digest).maybeSingle();
          if (priorError) throw priorError;
          if (prior) {
            if (prior.integration_payload_digest !== payloadDigest) {
              return res.status(409).json({ error: "Idempotency-Key already used with a different payload" });
            }
            return res.status(200).json({ success: true, duplicate: true, lead_id: prior.id });
          }
        }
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
        console.error("Lead webhook processing failed");
        return res.status(500).json({ error: "Failed to process lead synchronization" });
      }
    },
  );
}
