import {registerDuplicateReview} from "./prospectMerge.js";
import { z } from "zod";
import { canManageSalesOperations, isSalesSuppressed, normalizeSalesEmail } from "./salesOperations.js";
import {
  buildProspectFollowUpPlan,
  bulkManageProspectFollowUps,
  scheduleProspectFollowUpPlan,
} from "./prospectFollowUps.js";
import { reactivateArchivedProspect } from "./prospectLifecycle.js";
import { handleProfileAccessError } from "./businessAccess.js";

type Dependencies = {
  app: any;
  authenticate: any;
  UUID_SCHEMA: any;
  validateBody: (schema: any, req: any, res: any) => any;
  getProfileForUser: (userId: string) => Promise<any>;
  supabaseAdmin: any;
  createActorClient: (authorization: string) => any;
};

export function registerProspectLifecycleRoutes({
  app,
  authenticate,
  UUID_SCHEMA,
  validateBody,
  getProfileForUser,
  supabaseAdmin,
  createActorClient,
}: Dependencies) {
  registerDuplicateReview(app,authenticate,getProfileForUser,supabaseAdmin);
  // Scheduled reminders are distinct from marketing emails and never send mail.
  app.post("/api/admin/prospects/:prospectId/follow-up-plan", authenticate, async (req: any, res: any) => {
    const id = String(req.params.prospectId || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid prospect ID" });
    const body = validateBody(z.object({
      days: z.array(z.number().int().min(1).max(365)).min(1).max(12),
      startAt: z.string().datetime({ offset: true }),
    }).strict(), req, res);
    if (!body) return;

    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: prospect, error } = await supabaseAdmin.from("prospects")
        .select("id,name,contact_email,status,outreach_status,outreach_exhausted_at,converted_business_id")
        .eq("id", id).maybeSingle();
      if (error) throw error;
      if (!prospect) return res.status(404).json({ error: "Prospect not found" });
      if (prospect.outreach_exhausted_at || prospect.converted_business_id || ["won", "lost"].includes(prospect.outreach_status)
        || ["lost", "converted"].includes(prospect.status)) {
        return res.status(409).json({ error: "Closed or converted prospects cannot receive a new follow-up plan." });
      }
      if (prospect.contact_email && await isSalesSuppressed(supabaseAdmin, normalizeSalesEmail(prospect.contact_email))) {
        return res.status(409).json({ error: "Recipient is suppressed. Follow-up scheduling is blocked." });
      }
      buildProspectFollowUpPlan(body.startAt, body.days);
      const result = await scheduleProspectFollowUpPlan(supabaseAdmin, prospect, req.user.id, body.startAt, body.days);
      return res.json(result);
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      if (/follow-up date|follow-ups|start date|future/i.test(String(error?.message || ""))) {
        return res.status(400).json({ error: error.message });
      }
      console.error("[Prospect Follow-up Plan] Failed:", error?.message || error);
      return res.status(503).json({ error: "Follow-up plan could not be saved." });
    }
  });

  app.post("/api/admin/prospects/:prospectId/reactivate", authenticate, async (req: any, res: any) => {
    const id = String(req.params.prospectId || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid prospect ID" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const prospect = await reactivateArchivedProspect(supabaseAdmin, id, new Date().toISOString());
      return res.json({ prospect, sequenceRestarted: false, emailSent: false });
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      const reason = String(error?.message || "");
      if (reason === "PROSPECT_NOT_FOUND") return res.status(404).json({ error: "Prospect not found." });
      if (["PROSPECT_NOT_ARCHIVED", "REACTIVATION_NOT_ALLOWED", "OUTREACH_SEND_IN_PROGRESS",
        "OUTREACH_SEQUENCE_ACTIVE", "CONTACT_SUPPRESSED"].includes(reason)) {
        return res.status(409).json({ error: reason.replaceAll("_", " ").toLowerCase() + ". Review the contact before reactivating." });
      }
      console.error("[Prospect Reactivation] Failed:", reason);
      return res.status(503).json({ error: "Could not reactivate this prospect. No email was sent." });
    }
  });

  app.post("/api/admin/prospects/bulk", authenticate, async (req: any, res: any) => {
    const body = validateBody(z.object({
      ids: z.array(UUID_SCHEMA).min(1).max(100),
      action: z.enum(["stop_follow_up", "delete"]),
    }).strict(), req, res);
    if (!body) return;
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const actorDb = createActorClient(String(req.headers.authorization || ""));
      return res.json(await bulkManageProspectFollowUps(supabaseAdmin, body.ids, body.action, actorDb));
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      const message = String(error?.message || "");
      if (/Some selected prospects|Converted customer|currently sending|Some prospects|Select 1 to 100/.test(message)) {
        return res.status(409).json({ error: message });
      }
      console.error("[Prospect Bulk Action] Failed:", message);
      return res.status(503).json({ error: "Bulk action could not be completed. Refresh the list before retrying." });
    }
  });
}
