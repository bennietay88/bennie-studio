import { z } from "zod";
import { salesEmailPermissionBlockReason } from "../src/lib/salesAutomation.js";

type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: any;
  getClientIp: (req: any) => string;
  validateBody: (schema: any, req: any, res: any) => any;
  getProfileForUser: (userId: string) => Promise<any>;
  parseRecipientConsentCsv: (csv: string) => any[];
  supabaseAdmin: any;
  exactEmailPattern: (email: string) => string;
  isSalesSuppressed: (db: any, email: string) => Promise<boolean>;
};

export function registerProspectConsentImportRoutes({
  app,
  authenticate,
  rateLimit,
  getClientIp,
  validateBody,
  getProfileForUser,
  parseRecipientConsentCsv,
  supabaseAdmin,
  exactEmailPattern,
  isSalesSuppressed,
}: Dependencies) {
  app.post(
    "/api/admin/prospects/consent-import",
    authenticate,
    rateLimit({
      windowMs: 60_000,
      max: 10,
      keyPrefix: "prospect-consent-import",
      key: (req: any) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        csv: z.string().min(1).max(100000),
        dryRun: z.boolean().default(true),
      }).strict(), req, res);
      if (!body) return;

      try {
        const profile = await getProfileForUser(req.user.id);
        if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });

        let rows;
        try {
          rows = parseRecipientConsentCsv(body.csv);
        } catch (error: any) {
          return res.status(400).json({ error: error.message });
        }

        const results: Array<{ row: number; status: string }> = [];
        for (const [index, evidence] of rows.entries()) {
          const row = index + 2;
          try {
            const { data: matches, error: lookupError } = await supabaseAdmin
              .from("prospects")
              .select("id,contact_email,name,marketing_consent,consent_timestamp,consent_email,consent_source,consent_text,contact_jurisdiction,contact_recipient_type,contact_lawful_basis,raw_fields,status,outreach_status")
              .ilike("contact_email", exactEmailPattern(evidence.consent_email))
              .limit(2);
            if (lookupError) throw lookupError;
            if (matches?.length !== 1) {
              results.push({ row, status: matches?.length ? "ambiguous" : "not_found" });
              continue;
            }

            const prospect = matches[0];
            if (
              await isSalesSuppressed(supabaseAdmin, evidence.consent_email) ||
              [prospect.status, prospect.outreach_status].some((status) =>
                ["unsubscribed", "suppressed", "closed", "lost"].includes(String(status || "").toLowerCase()),
              )
            ) {
              results.push({ row, status: "suppressed_or_closed" });
              continue;
            }
            if (prospect.consent_timestamp) {
              const storedTime = Date.parse(prospect.consent_timestamp);
              const incomingTime = Date.parse(evidence.consent_timestamp);
              // Never overwrite a known withdrawal or a newer record. A genuine
              // record at the original timestamp may repair an incomplete
              // already-opted-in row (missing address, source or review fields).
              if (!Number.isFinite(storedTime) || storedTime > incomingTime ||
                  (storedTime === incomingTime && (prospect.marketing_consent !== true || !salesEmailPermissionBlockReason(prospect)))) {
                results.push({ row, status: "existing_or_newer_evidence" });
                continue;
              }
            }
            if (body.dryRun) {
              results.push({ row, status: "ready" });
              continue;
            }

            const { error: auditError } = await supabaseAdmin.from("admin_action_audit_logs").insert({
              actor_user_id: req.user.id,
              actor_email: req.user.email || null,
              action_type: "prospect.consent_import_requested",
              target_type: "prospect",
              target_id: prospect.id,
              target_label: prospect.name || null,
              metadata: {
                consent_timestamp: evidence.consent_timestamp,
                evidence_reference: evidence.consent_source,
                jurisdiction: evidence.contact_jurisdiction,
                recipient_type: evidence.contact_recipient_type,
              },
            });
            if (auditError) throw auditError;

            // Recheck suppression; never clear a suppression or opt-out in this importer.
            if (await isSalesSuppressed(supabaseAdmin, evidence.consent_email)) {
              results.push({ row, status: "suppressed_or_closed" });
              continue;
            }
            let update = supabaseAdmin.from("prospects").update({ ...evidence, updated_at: new Date().toISOString() })
              .eq("id", prospect.id)
              .eq("contact_email", prospect.contact_email);
            update = prospect.consent_timestamp
              ? update.eq("consent_timestamp", prospect.consent_timestamp)
              : update.is("consent_timestamp", null);
            update = prospect.marketing_consent == null
              ? update.is("marketing_consent", null)
              : update.eq("marketing_consent", prospect.marketing_consent);
            const { data: saved, error: writeError } = await update.select("id").maybeSingle();
            if (writeError) throw writeError;
            results.push({ row, status: saved ? "imported" : "changed_since_lookup" });
          } catch {
            results.push({ row, status: "error" });
          }
        }
        return res.json({ dryRun: body.dryRun, results });
      } catch {
        return res.status(503).json({ error: "Consent import could not be completed." });
      }
    },
  );
}
