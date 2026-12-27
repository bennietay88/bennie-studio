import type { Express } from "express";
import { z, type ZodTypeAny } from "zod";
import { salesRecordId } from "./salesOperations.js";
import { listCustomerWorkspace } from "./localCustomerWorkspace.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: any) => any;
  getClientIp: (req: any) => string;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageLeadInbox: (profile: any) => boolean;
  supabaseAdmin: any;
  UUID_SCHEMA: ZodTypeAny;
  validateBody: (schema: ZodTypeAny, req: any, res: any) => any;
  handleAccessError: (res: any, error: any) => any;
};

export function registerAdminLeadReadRoutes({
  app, authenticate, rateLimit, getClientIp, getProfileForUser,
  canManageLeadInbox, supabaseAdmin, UUID_SCHEMA, handleAccessError,
}: Dependencies) {
  app.get(
    "/api/admin/leads",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "admin-leads", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageLeadInbox(profile)) {
          return res.status(403).json({ error: "Forbidden: sales access required" });
        }

        const { data, error } = await supabaseAdmin
          .from("leads")
          .select("*")
          .is("business_id", null)
          .is("raw_fields->adminArchive->>archivedAt", null)
          .order("created_at", { ascending: false })
          .limit(250);

        if (error) throw error;
        // A CRM-wide overdue task can target an old lead outside the recent
        // 250-row inbox window. Include only the explicitly requested UUID.
        const focusedLeadId = String(req.query.lead || "");
        if (focusedLeadId && !UUID_SCHEMA.safeParse(focusedLeadId).success) {
          return res.status(400).json({ error: "Invalid lead ID" });
        }
        if (focusedLeadId && !(data || []).some((lead: any) => lead.id === focusedLeadId)) {
          const { data: focused, error: focusedError } = await supabaseAdmin.from("leads")
            .select("*").eq("id", focusedLeadId).is("business_id", null)
            .is("raw_fields->adminArchive->>archivedAt", null).maybeSingle();
          if (focusedError) throw focusedError;
          if (focused) return res.json({ leads: [focused, ...(data || [])] });
        }
        return res.json({ leads: data || [] });
      } catch (error: any) {
        if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Admin lead inbox load failed:", error);
        return res.status(500).json({ error: "Failed to load enquiries" });
      }
    },
  );

  app.get(
    "/api/admin/leads/:leadId/review",
    authenticate,
    rateLimit({ windowMs:60000,max:30,keyPrefix:"admin-lead-review-details",key:(req)=>req.user?.id||getClientIp(req) }),
    async(req:any,res)=>{
      res.setHeader("Cache-Control","no-store");
      try{
        if(!canManageLeadInbox(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Forbidden: sales access required"});
        if(!UUID_SCHEMA.safeParse(req.params.leadId).success)return res.status(400).json({error:"Invalid lead ID"});
        const {data:platformLead,error:platformLeadError}=await supabaseAdmin.from("leads").select("id")
          .eq("id",req.params.leadId).is("business_id",null).is("raw_fields->adminArchive->>archivedAt",null).maybeSingle();
        if(platformLeadError)throw platformLeadError;
        if(!platformLead)return res.status(404).json({error:"No active platform enquiry found"});
        const result=await listCustomerWorkspace(supabaseAdmin,{view:"all",page:1,q:"",lead:req.params.leadId});
        const row=result.rows.find(item=>item.id===req.params.leadId);
        if(!row||!row.review)return res.status(404).json({error:"No linked website review request found"});
        // Existing projection checks job type, exact lead, tenant and recipient
        // before exposing an existing report capability. No link issuance or send.
        return res.json({review:row.review});
      }catch(error:any){
        if(["PROFILE_NOT_FOUND","ACCOUNT_DISABLED"].includes(error?.message))return handleAccessError(res,error);
        return res.status(503).json({error:"Website review details could not be verified."});
      }
    }
  );

  app.get(
    "/api/admin/appointments",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "admin-appointments", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageLeadInbox(profile)) return res.status(403).json({ error: "Forbidden: operations access required" });
        const datePattern = /^\d{4}-\d{2}-\d{2}$/;
        const from = String(req.query.from || new Date().toISOString().slice(0, 10));
        const to = String(req.query.to || from);
        if (!datePattern.test(from) || !datePattern.test(to)) return res.status(400).json({ error: "Invalid appointment date range" });
        const { data, error } = await supabaseAdmin.from("appointments").select("id,customer_name,customer_email,service,date,time,status,business_id").gte("date", from).lte("date", to).order("date", { ascending: true }).order("time", { ascending: true }).limit(100);
        if (error) throw error;
        return res.json({ appointments: data || [], from, to });
      } catch (error: any) {
        if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        console.error("Admin appointments load failed:", error);
        return res.status(500).json({ error: "Failed to load appointments" });
      }
    },
  );
}

export function registerAdminLeadMutationRoutes({
  app, authenticate, rateLimit, getClientIp, getProfileForUser,
  canManageLeadInbox, supabaseAdmin, UUID_SCHEMA, validateBody, handleAccessError,
}: Dependencies) {
  app.patch(
    "/api/admin/leads/:leadId/status",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "admin-lead-status", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      if (!UUID_SCHEMA.safeParse(req.params.leadId).success) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }

      const body = validateBody(
        z.object({
          status: z.enum(["new", "contacted", "qualified", "meeting", "proposal", "won", "lost", "closed"]).optional(),
          nextAction: z.string().trim().max(500).optional().nullable(),
          nextFollowUpAt: z.string().datetime().optional().nullable(),
          channel: z.enum(["email", "whatsapp", "phone", "manual"]).optional(),
          note: z.string().trim().max(1000).optional().nullable(),
          lossReason: z.string().trim().min(2).max(500).optional(),
        })
          .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "At least one lead update is required" })
          .refine((value) => value.status !== "lost" || Boolean(value.lossReason), { message: "A lost reason is required", path: ["lossReason"] }),
        req,
        res,
      );
      if (!body) return;

      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageLeadInbox(profile)) {
          return res.status(403).json({ error: "Forbidden: sales access required" });
        }

        const { data: existingLead, error: existingLeadError } = body.channel || body.lossReason
          ? await supabaseAdmin.from("leads").select("first_response_at,raw_fields").eq("id", req.params.leadId)
              .is("business_id", null).is("raw_fields->adminArchive->>archivedAt", null).maybeSingle()
          : { data: null, error: null };
        if (existingLeadError) throw existingLeadError;
        const updatePayload: Record<string, any> = {};
        if (body.status !== undefined) updatePayload.status = body.status;
        if (body.nextAction !== undefined) updatePayload.automation_next_action = body.nextAction;
        if (body.nextFollowUpAt !== undefined) updatePayload.next_follow_up_at = body.nextFollowUpAt;
        if (body.lossReason) updatePayload.raw_fields = { ...(existingLead?.raw_fields || {}), lossReason: body.lossReason };
        if (body.channel) {
          const respondedAt = new Date().toISOString();
          updatePayload.last_follow_up_at = respondedAt;
          if (!existingLead?.first_response_at) updatePayload.first_response_at = respondedAt;
          updatePayload.response_channel = body.channel;
          updatePayload.response_owner = req.user.id;
        }

        const { data, error } = await supabaseAdmin
          .from("leads")
          .update(updatePayload)
          .eq("id", req.params.leadId)
          .is("business_id", null)
          .is("raw_fields->adminArchive->>archivedAt", null)
          .select("*")
          .maybeSingle();

        if (error) throw error;
        if (!data) return res.status(404).json({ error: "Lead not found" });
        if (body.channel) {
          const { error: taskError } = await supabaseAdmin.from("sales_tasks").update({ status: "completed", updated_at: new Date().toISOString() })
            .eq("lead_id", data.id).eq("task_type", "new_lead_response").eq("status", "open");
          if (taskError) throw taskError;
        }
        const followUpTaskId = salesRecordId(`lead-follow-up:${data.id}`);
        if (["won", "lost", "closed"].includes(data.status) || body.nextFollowUpAt === null) {
          const { error: taskError } = await supabaseAdmin.from("sales_tasks").update({ status: "dismissed", updated_at: new Date().toISOString() })
            .eq("id", followUpTaskId).eq("status", "open");
          if (taskError) throw taskError;
        } else if (body.nextFollowUpAt !== undefined && body.nextFollowUpAt) {
          const { error: taskError } = await supabaseAdmin.from("sales_tasks").upsert({
            id: followUpTaskId, lead_id: data.id, title: data.automation_next_action || "Follow up with the lead",
            task_type: "follow_up", priority: "medium", due_at: body.nextFollowUpAt,
            status: "open", updated_at: new Date().toISOString(), metadata: { actorId: req.user.id },
          }, { onConflict: "id" });
          if (taskError) throw taskError;
        }
        if (body.channel || body.note) {
          await supabaseAdmin.from("tracking_events").insert({
            event_type: body.channel ? "sales_follow_up_logged" : "sales_note_added",
            source_platform: "bennie_studio_admin",
            source_page: "/admin/inbound_leads",
            metadata: {
              leadId: req.params.leadId,
              channel: body.channel || "manual",
              note: body.note || null,
              nextAction: body.nextAction || null,
              nextFollowUpAt: body.nextFollowUpAt || null,
              actorId: req.user.id,
              lossReason: body.lossReason || null,
            },
          }).then(({ error: trackingError }) => {
            if (trackingError) console.warn("Sales activity tracking skipped:", trackingError.message);
          });
        }
        return res.json({ lead: data });
      } catch (error: any) {
        if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Admin lead status update failed:", error);
        return res.status(500).json({ error: "Failed to update lead status" });
      }
    },
  );

  app.patch(
    "/api/admin/leads/:leadId/archive",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "admin-lead-archive", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      if (!UUID_SCHEMA.safeParse(req.params.leadId).success) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }
      const body = validateBody(
        z.object({ reason: z.string().trim().max(500).optional() }).strict(),
        req,
        res,
      );
      if (!body) return;

      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageLeadInbox(profile)) {
          return res.status(403).json({ error: "Forbidden: sales access required" });
        }

        const { data: existingLead, error: lookupError } = await supabaseAdmin
          .from("leads")
          .select("id,status,raw_fields")
          .eq("id", req.params.leadId)
          .is("business_id", null)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (!existingLead) return res.status(404).json({ error: "Platform enquiry not found" });

        const priorArchive = existingLead.raw_fields?.adminArchive;
        if (priorArchive?.archivedAt) {
          return res.json({ success: true, archived: true, alreadyArchived: true, cleanupPending: false });
        }

        const archivedAt = new Date().toISOString();
        const reason = body.reason || "Archived from the platform lead inbox.";
        const rawFields = {
          ...(existingLead.raw_fields || {}),
          adminArchive: {
            archivedAt,
            archivedBy: req.user.id,
            previousStatus: existingLead.status || "new",
            reason,
          },
        };
        const { data: archivedLead, error: archiveError } = await supabaseAdmin
          .from("leads")
          .update({
            status: "closed",
            raw_fields: rawFields,
            next_follow_up_at: null,
            automation_next_action: null,
            updated_at: archivedAt,
          })
          .eq("id", req.params.leadId)
          .is("business_id", null)
          .select("id,status")
          .maybeSingle();
        if (archiveError) throw archiveError;
        if (!archivedLead) return res.status(404).json({ error: "Platform enquiry not found" });

        // Retire pending automation and reminders but never delete the lead,
        // customer communications, or append-only provider delivery evidence.
        const cleanup = await Promise.allSettled([
          supabaseAdmin.from("outreach_enrollments").update({
            status: "stopped",
            stop_reason: "Lead archived by platform administrator",
            next_run_at: null,
            updated_at: archivedAt,
          }).eq("lead_id", req.params.leadId).in("status", ["pending", "active", "paused"]),
          supabaseAdmin.from("sales_messages").update({
            status: "cancelled",
            error: "Lead archived by platform administrator; no further outreach will be sent.",
            updated_at: archivedAt,
          }).eq("lead_id", req.params.leadId).eq("direction", "outbound").in("status", ["draft", "approved", "queued"]),
          supabaseAdmin.from("sales_tasks").update({
            status: "dismissed",
            updated_at: archivedAt,
          }).eq("lead_id", req.params.leadId).eq("status", "open"),
        ]);
        const cleanupPending = cleanup.some((result: any) =>
          result.status === "rejected" || Boolean(result.value?.error)
        );
        if (cleanupPending) {
          console.error("Platform lead archived but follow-up cleanup needs review:", {
            leadId: req.params.leadId,
            actorId: req.user.id,
          });
        }
        return res.status(cleanupPending ? 202 : 200).json({
          success: true,
          archived: true,
          cleanupPending,
        });
      } catch (error: any) {
        if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Admin lead archival failed:", error);
        return res.status(500).json({ error: "Failed to archive enquiry" });
      }
    },
  );
}
