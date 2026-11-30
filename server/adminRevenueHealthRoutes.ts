import type { Express } from "express";

type Dependencies = {
  app: Express;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  supabaseAdmin: any;
  structuredLog: (level: "info" | "warn" | "error", event: string, fields?: Record<string, unknown>) => void;
};

export function registerAdminRevenueHealthRoutes({
  app,
  authenticate,
  superAdminOnly,
  rateLimit,
  getClientIp,
  getProfileForUser,
  canManageSalesOperations,
  supabaseAdmin,
  structuredLog,
}: Dependencies) {
  // CRM-wide overdue task queue. Uses the identical open/due predicate as the
  // revenue-health headline, with exact count and pagination (not an arbitrary
  // latest-prospects-only subset). Read-only; never edits or sends on click.
  app.get(
    "/api/admin/revenue-health/overdue-tasks",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "admin-overdue-sales-tasks", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res: any) => {
      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales permission required." });
        const requested = Number(req.query.page ?? 1);
        if (!Number.isInteger(requested) || requested < 1 || requested > 10000) {
          return res.status(400).json({ error: "Invalid overdue task page" });
        }
        const pageSize = 50;
        const offset = (requested - 1) * pageSize;
        const priority = req.query.priority === "high" ? "high" : null;
        let taskQuery = supabaseAdmin.from("sales_tasks")
          .select("id,lead_id,prospect_id,title,task_type,priority,notes,status,due_at", { count: "exact" })
          .eq("status", "open").lte("due_at", new Date().toISOString());
        if(priority)taskQuery=taskQuery.eq("priority",priority);
        const {data,count,error}=await taskQuery.order("due_at", { ascending: true }).order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        const rows = data || [];
        const leadIds = [...new Set(rows.map((task: any) => task.lead_id).filter(Boolean))];
        const prospectIds = [...new Set(rows.map((task: any) => task.prospect_id).filter(Boolean))];
        const [leads, prospects] = await Promise.all([
          leadIds.length ? supabaseAdmin.from("leads").select("id,name,email,status,automation_next_action").in("id", leadIds) : Promise.resolve({ data: [], error: null }),
          prospectIds.length ? supabaseAdmin.from("prospects").select("id,name,contact_email,outreach_status").in("id", prospectIds) : Promise.resolve({ data: [], error: null }),
        ]);
        if (leads.error || prospects.error) throw leads.error || prospects.error;
        const leadLookup = new Map((leads.data || []).map((lead: any) => [lead.id, lead]));
        const prospectLookup = new Map((prospects.data || []).map((prospect: any) => [prospect.id, prospect]));
        res.setHeader("Cache-Control", "no-store");
        return res.json({
          page: requested, pageSize, total: count ?? 0,
          tasks: rows.map((task: any) => ({
            ...task,
            lead: task.lead_id ? leadLookup.get(task.lead_id) || null : null,
            prospect: task.prospect_id ? prospectLookup.get(task.prospect_id) || null : null,
          })),
        });
      } catch (error: any) {
        structuredLog("warn", "admin_overdue_tasks_unavailable", { reason: String(error?.code || "unknown").slice(0, 32) });
        return res.status(503).json({ error: "Could not load overdue sales tasks." });
      }
    },
  );

  app.get(
    "/api/admin/revenue-health",
    authenticate,
    superAdminOnly,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "admin-revenue-health", key: (req) => req.user?.id || getClientIp(req) }),
    async (_req: any, res: any) => {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      try {
        const [
          leads, trackedLeads, previewEvents, checkoutEvents, salesTasks,
          prospects, messages, calls, proposals, customerServices, checkouts, overdueTaskCount
        ] = await Promise.all([
          supabaseAdmin.from("leads").select("id,status,created_at,first_response_at,next_follow_up_at").order("created_at", { ascending: false }).limit(1000),
          supabaseAdmin.from("tracking_events").select("metadata").eq("event_type", "platform_lead_submitted").gte("created_at", since).limit(1000),
          supabaseAdmin.from("tracking_events").select("event_type,metadata").in("event_type", ["preview_generated", "preview_lead_captured"]).gte("created_at", since).limit(1000),
          supabaseAdmin.from("tracking_events").select("event_type,metadata").eq("event_type", "checkout_started").gte("created_at", since).limit(1000),
          supabaseAdmin.from("sales_tasks").select("id,lead_id,prospect_id,status,due_at,task_type").limit(2000),
          supabaseAdmin.from("prospects").select("id,outreach_status,converted_at").limit(2000),
          supabaseAdmin.from("sales_messages").select("direction,status,channel,delivery_state,provider_accepted_at,classification").gte("created_at", since).limit(2000),
          supabaseAdmin.from("sales_call_bookings").select("id,status,created_at").limit(1000),
          supabaseAdmin.from("proposals").select("id,status,created_at").limit(1000),
          supabaseAdmin.from("customer_services").select("id,status,stripe_subscription_id,product_slug").limit(1000),
          supabaseAdmin.from("stripe_webhook_events").select("event_type,status").gte("created_at", since).limit(1000),
          supabaseAdmin.rpc("admin_sales_follow_up_summary"),
        ]);
        const queries = [leads, trackedLeads, previewEvents, checkoutEvents, salesTasks, prospects, messages, calls, proposals, customerServices, checkouts, overdueTaskCount];
        const failed = queries.find((response) => response.error);
        if (failed?.error) throw failed.error;
        const leadRows = leads.data || [];
        const taskRows = salesTasks.data || [];
        const leadIds = new Set(leadRows.map((row: any) => row.id));
        const trackedIds = Array.from(new Set((trackedLeads.data || []).map((event: any) => String(event.metadata?.leadId || "")).filter(Boolean)));
        const taskLeadIds = new Set(taskRows.filter((task: any) => task.status === "open" || task.status === "completed").map((task: any) => task.lead_id).filter(Boolean));
        const now = Date.now();
        const openTasks = taskRows.filter((task: any) => task.status === "open");
        const recentLeads = leadRows.filter((lead: any) => lead.created_at >= since);
        const completedCheckoutWebhooks = (checkouts.data || []).filter((event: any) => event.event_type === "checkout.session.completed" && event.status === "completed").length;
        res.setHeader("Cache-Control", "no-store");
        return res.json({
          periodDays: 30,
          generatedAt: new Date().toISOString(),
          counts: {
            actualLeads30d: recentLeads.length,
            trackedLeadEvents30d: (trackedLeads.data || []).length,
            trackedLeadIdsNotInActiveCRM: trackedIds.filter((id) => !leadIds.has(id)).length,
            newLeadsWithoutFollowUpTask: recentLeads.filter((lead: any) => lead.status === "new" && !taskLeadIds.has(lead.id)).length,
            pendingLeadResponses: leadRows.filter((lead: any) => lead.status === "new" && !lead.first_response_at).length,
            previewsGenerated30d: (previewEvents.data || []).filter((event: any) => event.event_type === "preview_generated").length,
            checkoutStartedEvents30d: (checkoutEvents.data || []).length,
            overdueFollowUps: Number((overdueTaskCount.data as any)?.overdueFollowUps || 0),
            overdueOpenTasks: Number((overdueTaskCount.data as any)?.overdueOpenTasks || 0),
            openSalesTasks: openTasks.length,
            providerAcceptedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && Boolean(message.provider_accepted_at)).length,
            deliveryConfirmedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && message.delivery_state === "delivery_confirmed").length,
            deliveryUnconfirmedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && ["delivery_unconfirmed", "uncertain"].includes(message.delivery_state)).length,
            bouncedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && message.delivery_state === "bounced").length,
            recordedInboundReplies30d: (messages.data || []).filter((message: any) => message.direction === "inbound" && !["automatic_reply", "delivery_notification"].includes(message.classification)).length,
            automaticInboundReplies30d: (messages.data || []).filter((message: any) => message.direction === "inbound" && ["automatic_reply", "delivery_notification"].includes(message.classification)).length,
            bookedCalls: (calls.data || []).filter((call: any) => !["cancelled", "declined"].includes(call.status)).length,
            proposals: (proposals.data || []).length,
            convertedProspects: (prospects.data || []).filter((prospect: any) => Boolean(prospect.converted_at)).length,
            activeStripeLinkedServices: (customerServices.data || []).filter((service: any) => service.status === "active" && Boolean(service.stripe_subscription_id)).length,
            checkoutCompletedWebhookEvents30d: completedCheckoutWebhooks,
          },
          notes: [
            "Tracking events are not proof of a saved or qualified lead.",
            "A checkout webhook is not proof of a currently paying customer; test transactions can be recorded.",
            "Missing lead references may be test records that were deleted. Do not recreate them from events.",
            "Counts represent records in the connected studio database, not external email or payments.",
          ],
        });
      } catch (error: any) {
        console.error("Revenue health overview failed:", error?.message || error);
        return res.status(503).json({ error: "Revenue integrity checks temporarily unavailable" });
      }
    },
  );

  // Operator-invoked, idempotent repair for real saved enquiries only.
  // Missing tracking event IDs are deliberately never turned into CRM leads.
  app.post(
    "/api/admin/revenue-health/repair-follow-ups",
    authenticate,
    superAdminOnly,
    rateLimit({ windowMs: 60 * 60 * 1000, max: 3, keyPrefix: "repair-sales-followups", key: (req) => req.user?.id || getClientIp(req) }),
    async (_req: any, res: any) => {
      try {
        const [leads, tasks] = await Promise.all([
          supabaseAdmin.from("leads").select("id,status,next_follow_up_at,automation_next_action,created_at").eq("status","new").limit(1000),
          supabaseAdmin.from("sales_tasks").select("lead_id,status,task_type").not("lead_id","is",null).limit(2000),
        ]);
        if (leads.error || tasks.error) throw leads.error || tasks.error;
        const tasked = new Set((tasks.data || []).filter((task: any) =>
          ["open", "completed"].includes(String(task.status)) && task.task_type === "new_lead_response"
        ).map((task: any) => task.lead_id));
        const missing = (leads.data || []).filter((lead: any) => !tasked.has(lead.id));
        let created = 0;
        const failed: string[] = [];
        for (const lead of missing) {
          const { error } = await supabaseAdmin.from("sales_tasks").insert({
            lead_id: lead.id,
            title: "Respond to saved website enquiry",
            task_type: "new_lead_response",
            status: "open",
            priority: "high",
            due_at: lead.next_follow_up_at || new Date().toISOString(),
            notes: lead.automation_next_action || "Review this saved enquiry and respond personally. Task recovered by revenue integrity check.",
          });
          if (error) failed.push(lead.id);
          else created++;
        }
        res.setHeader("Cache-Control", "no-store");
        return res.json({ reviewedNewLeads: (leads.data || []).length, created, failedCount: failed.length, success: failed.length === 0 });
      } catch (error: any) {
        console.error("Lead follow-up recovery failed:", error?.message || error);
        return res.status(503).json({ error: "Could not repair follow-up tasks. No lead records were modified." });
      }
    },
  );

}
