import type { Express } from "express";
import type { z } from "zod";
import { handleProfileAccessError } from "./businessAccess.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  uuidSchema: z.ZodTypeAny;
};

export function registerSalesInboxRoutes({ app, authenticate, supabaseAdmin, getProfileForUser, canManageSalesOperations, uuidSchema }: Dependencies) {
  app.get("/api/admin/sales-inbox", authenticate, async (req: any, res: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: inbound, error: inboundError } = await supabaseAdmin
        .from("sales_messages")
        .select("id,prospect_id,direction,channel,recipient,subject,body_text,status,sent_at,created_at,classification,reply_to_message_id,provider_message_id")
        .eq("direction", "inbound").not("prospect_id", "is", null)
        .order("created_at", { ascending: false }).limit(200);
      if (inboundError) throw inboundError;
      const prospectIds = Array.from(new Set((inbound || []).map((message: any) => message.prospect_id).filter(Boolean)));
      if (!prospectIds.length) {
        res.setHeader("Cache-Control", "no-store");
        return res.json({ conversations: [] });
      }
      const [prospectsResult, tasksResult, outboundResult] = await Promise.all([
        supabaseAdmin.from("prospects").select("id,name,contact_email,outreach_status,next_follow_up_at,preview_url").in("id", prospectIds),
        supabaseAdmin.from("sales_tasks").select("id,prospect_id,task_type,status,due_at,metadata").in("prospect_id", prospectIds).eq("status", "open"),
        supabaseAdmin.from("sales_messages").select("id,prospect_id,status,subject,sent_at,created_at").in("prospect_id", prospectIds).eq("direction", "outbound").order("created_at", { ascending: false }).limit(500),
      ]);
      if (prospectsResult.error) throw prospectsResult.error;
      if (tasksResult.error) throw tasksResult.error;
      if (outboundResult.error) throw outboundResult.error;
      const prospectById = new Map((prospectsResult.data || []).map((prospect: any) => [prospect.id, prospect]));
      const tasksByProspect = new Map<string, any[]>();
      for (const task of tasksResult.data || []) {
        const rows = tasksByProspect.get(task.prospect_id) || [];
        rows.push(task);
        tasksByProspect.set(task.prospect_id, rows);
      }
      const latestOutboundByProspect = new Map<string, any>();
      for (const message of outboundResult.data || []) if (!latestOutboundByProspect.has(message.prospect_id)) latestOutboundByProspect.set(message.prospect_id, message);
      const latestInboundByProspect = new Map<string, any>();
      for (const message of inbound || []) if (!latestInboundByProspect.has(message.prospect_id)) latestInboundByProspect.set(message.prospect_id, message);
      const conversations = Array.from(latestInboundByProspect.values()).map((message: any) => {
        const openTasks = tasksByProspect.get(message.prospect_id) || [];
        const replyTask = openTasks.find((task: any) => task.task_type === "reply" && (!task.metadata?.messageId || task.metadata.messageId === message.provider_message_id));
        return {
          prospect: prospectById.get(message.prospect_id) || null,
          latestReply: { ...message, preview: String(message.body_text || "").replace(/\s+/g, " ").trim().slice(0, 180) },
          latestOutbound: latestOutboundByProspect.get(message.prospect_id) || null,
          unread: Boolean(replyTask),
          replyTaskId: replyTask?.id || null,
          openTasks,
        };
      });
      res.setHeader("Cache-Control", "no-store");
      return res.json({ conversations });
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      console.error("[Sales Inbox] Failed:", error?.message || error);
      return res.status(503).json({ error: "Sales inbox could not be loaded." });
    }
  });

  app.get("/api/admin/prospects/:prospectId/engagement", authenticate, async (req: any, res: any) => {
    const prospectId = String(req.params.prospectId || "");
    if (!uuidSchema.safeParse(prospectId).success) {
      return res.status(400).json({ error: "Invalid prospect ID" });
    }
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required" });
      }
      const [prospectResult, messagesResult, tasksResult, eventsResult, activityResult] = await Promise.all([
        supabaseAdmin.from("prospects").select("*").eq("id", prospectId).maybeSingle(),
        supabaseAdmin.from("sales_messages").select("id,prospect_id,direction,channel,recipient,subject,body_text,status,sent_at,created_at,classification,reply_to_message_id,provider_message_id,provider_payload").eq("prospect_id", prospectId).order("created_at", { ascending: true }).limit(100),
        supabaseAdmin.from("sales_tasks").select("id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at").eq("prospect_id", prospectId).order("created_at", { ascending: false }).limit(50),
        supabaseAdmin.from("deal_stage_events").select("id,from_stage,to_stage,event_type,metadata,created_at").eq("prospect_id", prospectId).order("created_at", { ascending: false }).limit(50),
        supabaseAdmin.from("prospect_activity_events").select("id,actor_id,event_type,entity_type,entity_id,details,created_at").eq("prospect_id", prospectId).order("created_at", { ascending: false }).limit(100),
      ]);
      if (prospectResult.error) throw prospectResult.error;
      if (!prospectResult.data) return res.status(404).json({ error: "Prospect not found" });
      if (messagesResult.error) throw messagesResult.error;
      if (tasksResult.error) throw tasksResult.error;
      if (eventsResult.error) throw eventsResult.error;
      if (activityResult.error) throw activityResult.error;
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        prospect: prospectResult.data,
        messages: messagesResult.data || [],
        tasks: tasksResult.data || [],
        events: eventsResult.data || [],
        activity: activityResult.data || [],
      });
    } catch (error: any) {
      const accessError = handleProfileAccessError(res, error); if (accessError) return accessError;
      console.error("[Prospect Engagement] Failed:", error?.message || error);
      return res.status(503).json({ error: "Prospect conversation could not be loaded." });
    }
  });
}
