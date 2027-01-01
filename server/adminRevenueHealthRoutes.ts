import {registerStudioMonetisationRoutes} from "./studioMonetisationRoutes.js";
import {studioGrowthSnapshot,refreshStudioProspectScores} from "./studioGrowth.js";
import {customAcquisitionMetrics,nativeConfigurationReadiness} from "./customAcquisitionReadiness.js";
import {createHash} from "node:crypto";
import {completeRevenueRows,exactRevenueCount,missingResponseLeads,replyReviewCounts} from "./revenueIntegrity.js";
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
  registerStudioMonetisationRoutes({app,authenticate,superAdminOnly,rateLimit,supabaseAdmin,getClientIp});
  app.get("/api/admin/growth/snapshot",authenticate,superAdminOnly,rateLimit({windowMs:60000,max:12,keyPrefix:"studio-growth-snapshot",key:req=>req.user?.id||getClientIp(req)}),async(_req:any,res:any)=>{
    res.setHeader("Cache-Control","no-store");
    try{return res.json(await studioGrowthSnapshot(supabaseAdmin));}
    catch{return res.status(503).json({error:"Growth reporting unavailable"});}
  });
  app.post("/api/admin/growth/refresh-scores",authenticate,superAdminOnly,rateLimit({windowMs:3600000,max:3,keyPrefix:"studio-growth-scores",key:req=>req.user?.id||getClientIp(req)}),async(req:any,res:any)=>{
    res.setHeader("Cache-Control","no-store");
    if(req.body?.confirm!==true)return res.status(400).json({error:"Confirm bounded evidence-based score refresh"});
    try{return res.json(await refreshStudioProspectScores(supabaseAdmin));}
    catch{return res.status(503).json({error:"Score refresh unavailable; no new evidence or permission was created"});}
  });
  // CRM-wide overdue task queue. Uses the identical open/due predicate as the
  // revenue-health headline, with exact count and pagination (not an arbitrary
  // latest-prospects-only subset). Read-only; never edits or sends on click.
  app.get("/api/admin/revenue-health/tasks", authenticate,
    rateLimit({windowMs:60000,max:60,keyPrefix:"admin-sales-task-manager",key:(req)=>req.user?.id||getClientIp(req)}),
    async(req:any,res:any)=>{
      try{
        if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales permission required."});
        const page=Number(req.query.page??1),status=String(req.query.status||"open"),priority=String(req.query.priority||"all"),type=String(req.query.type||"all"),due=String(req.query.due||"all"),taskId=String(req.query.task||"");
        const search=String(req.query.q||"").trim().slice(0,100);
        if(!Number.isInteger(page)||page<1||page>10000||!["all","open","completed","dismissed"].includes(status)||!["all","high","medium","low"].includes(priority)||!/^[a-z_]{1,60}$/.test(type)||!["all","overdue","upcoming","unscheduled"].includes(due)||(taskId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)))return res.status(400).json({error:"Invalid task filters"});
        const needle=search.replace(/[^\p{L}\p{N}\s@.+-]/gu," ").trim().replace(/\s+/g," ");
        if(search&&!needle)return res.status(400).json({error:"Enter a searchable task title or note."});
        const pageSize=25,offset=(page-1)*pageSize,now=new Date().toISOString();
        let query=supabaseAdmin.from("sales_tasks").select("id,lead_id,prospect_id,title,task_type,priority,notes,status,due_at,updated_at,metadata",{count:"exact"});
        if(taskId)query=query.eq("id",taskId);
        else{
          if(status!=="all")query=query.eq("status",status);
          if(priority!=="all")query=query.eq("priority",priority);
          if(type!=="all")query=query.eq("task_type",type);
          if(due==="overdue")query=query.eq("status","open").lte("due_at",now);
          if(due==="upcoming")query=query.eq("status","open").gt("due_at",now);
          if(due==="unscheduled")query=query.is("due_at",null);
          if(needle)query=query.or("title.ilike.%"+needle+"%,notes.ilike.%"+needle+"%");
        }
        const closed=status==="completed"||status==="dismissed";
        const {data,count,error}=await query.order(closed?"updated_at":"due_at",{ascending:!closed,nullsFirst:false}).order("id",{ascending:true}).range(offset,offset+pageSize-1);
        if(error)throw error;
        const rows=data||[];
        const leadIds=[...new Set(rows.map((t:any)=>t.lead_id).filter(Boolean))],prospectIds=[...new Set(rows.map((t:any)=>t.prospect_id).filter(Boolean))];
        const [leads,prospects]=await Promise.all([
          leadIds.length?supabaseAdmin.from("leads").select("id,name,email,status").in("id",leadIds):Promise.resolve({data:[],error:null}),
          prospectIds.length?supabaseAdmin.from("prospects").select("id,name,contact_email,outreach_status").in("id",prospectIds):Promise.resolve({data:[],error:null}),
        ]);
        if(leads.error||prospects.error)throw leads.error||prospects.error;
        const lm=new Map((leads.data||[]).map((r:any)=>[r.id,r])),pm=new Map((prospects.data||[]).map((r:any)=>[r.id,r]));
        res.setHeader("Cache-Control","no-store");
        return res.json({page,pageSize,total:count??0,tasks:rows.map((t:any)=>({...t,lead:lm.get(t.lead_id)||null,prospect:pm.get(t.prospect_id)||null}))});
      }catch{return res.status(503).json({error:"Task manager could not load records."});}
    });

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
          .select("id,lead_id,prospect_id,title,task_type,priority,notes,status,due_at,updated_at,metadata", { count: "exact" })
          .eq("status", "open").lte("due_at", new Date().toISOString());
        if(priority)taskQuery=taskQuery.eq("priority",priority);
        const {data,count,error}=await taskQuery.order("due_at", { ascending: true }).order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        const rows = data || [];
        const leadIds = [...new Set(rows.map((task: any) => task.lead_id).filter(Boolean))];
        const prospectIds = [...new Set(rows.map((task: any) => task.prospect_id).filter(Boolean))];
        const [leads, prospects] = await Promise.all([
          leadIds.length ? supabaseAdmin.from("leads").select("id,name,email,status,automation_next_action,next_follow_up_at").in("id", leadIds) : Promise.resolve({ data: [], error: null }),
          prospectIds.length ? supabaseAdmin.from("prospects").select("id,name,contact_email,outreach_status,recommended_next_action,next_follow_up_at").in("id", prospectIds) : Promise.resolve({ data: [], error: null }),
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
          prospects, messages, calls, proposals, customerServices, checkouts, overdueTaskCount, operationalCounts, guard, vaultKey
        ] = await Promise.all([
          completeRevenueRows<any>(count=>supabaseAdmin.from("leads").select("id,status,created_at,first_response_at,next_follow_up_at,raw_fields",count?{count:"exact"}:undefined)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("tracking_events").select("id,metadata",count?{count:"exact"}:undefined).eq("event_type","platform_lead_submitted").gte("created_at",since)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("tracking_events").select("id,event_type,metadata",count?{count:"exact"}:undefined).in("event_type",["preview_generated","preview_lead_captured"]).gte("created_at",since)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("tracking_events").select("id",count?{count:"exact"}:undefined).eq("event_type","checkout_started").gte("created_at",since)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("sales_tasks").select("id,lead_id,prospect_id,status,due_at,task_type,priority",count?{count:"exact"}:undefined)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("prospects").select("id,outreach_status,converted_at,qualification_category,website_verified_at,contact_eligibility_reviewed_at",count?{count:"exact"}:undefined).is("deleted_at",null).is("archived_at",null)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("sales_messages").select("id,direction,status,channel,delivery_state,provider_accepted_at,classification",count?{count:"exact"}:undefined).gte("created_at",since)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("sales_call_bookings").select("id,status,created_at",count?{count:"exact"}:undefined)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("proposals").select("id,status,created_at,config",count?{count:"exact"}:undefined)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("customer_services").select("id,status,stripe_subscription_id,product_slug",count?{count:"exact"}:undefined)),
          completeRevenueRows<any>(count=>supabaseAdmin.from("stripe_webhook_events").select("id,event_type,status",count?{count:"exact"}:undefined).gte("created_at",since)),
          supabaseAdmin.rpc("admin_sales_follow_up_summary"),
          Promise.all([
            exactRevenueCount(supabaseAdmin.from("projects").select("id",{count:"exact",head:true}).not("status","in",'("completed","cancelled","canceled","archived","closed","live")')),
            exactRevenueCount(supabaseAdmin.from("delivery_tasks").select("id",{count:"exact",head:true}).not("status","in",'("completed","cancelled","canceled","closed","dismissed")')),
            exactRevenueCount(supabaseAdmin.from("customer_approvals").select("id",{count:"exact",head:true}).in("status",["pending","changes_requested"])),
            exactRevenueCount(supabaseAdmin.from("support_tickets").select("id",{count:"exact",head:true}).in("status",["open","in_progress"])),
            exactRevenueCount(supabaseAdmin.from("support_tickets").select("id",{count:"exact",head:true}).in("status",["open","in_progress"]).eq("priority","high")),
            exactRevenueCount(supabaseAdmin.from("monthly_update_requests").select("id",{count:"exact",head:true}).not("status","in",'("completed","declined","cancelled","canceled","closed")')),
            exactRevenueCount(supabaseAdmin.from("finance_transactions").select("id",{count:"exact",head:true}).eq("transaction_type","income").eq("status","posted")),
            exactRevenueCount(supabaseAdmin.from("finance_transactions").select("id",{count:"exact",head:true}).eq("status","posted").in("reconciliation_status",["UNRECONCILED","REVIEW_REQUIRED"])),
            exactRevenueCount(supabaseAdmin.from("stripe_webhook_events").select("id",{count:"exact",head:true}).eq("status","failed")),
          ]),
          supabaseAdmin.rpc("native_project_guard_ready"),
          supabaseAdmin.rpc("native_wordpress_recovery_key_ready"),
        ]);
        const queries = [leads, trackedLeads, previewEvents, checkoutEvents, salesTasks, prospects, messages, calls, proposals, customerServices, checkouts, overdueTaskCount];
        const failed = queries.find((response) => response.error);
        if (failed?.error) throw failed.error;
        const leadRows = leads.data || [];
        const taskRows = salesTasks.data || [];
        const leadIds = new Set(leadRows.map((row: any) => row.id));
        const trackedIds = Array.from(new Set((trackedLeads.data || []).map((event: any) => String(event.metadata?.leadId || "")).filter(Boolean)));
        const missingResponses=missingResponseLeads(leadRows,taskRows);
        const replies=replyReviewCounts(messages.data || []);
        const [activeProjects,openDeliveryTasks,pendingApprovals,openSupportTickets,urgentSupportTickets,openUpdateRequests,postedIncomeRecords,unreconciledFinanceRecords,failedStripeWebhooks]=operationalCounts;
        const openTasks = taskRows.filter((task: any) => task.status === "open");
        const recentLeads = leadRows.filter((lead: any) => lead.created_at >= since);
        const completedCheckoutWebhooks = (checkouts.data || []).filter((event: any) => event.event_type === "checkout.session.completed" && event.status === "completed").length;
        res.setHeader("Cache-Control", "no-store");
        return res.json({
          customAcquisition:customAcquisitionMetrics(leadRows,prospects.data||[],proposals.data||[]),
          nativeConfiguration:nativeConfigurationReadiness(process.env,guard.error?null:guard.data===true,!vaultKey.error&&vaultKey.data===true),
          periodDays: 30,
          generatedAt: new Date().toISOString(),
          counts: {
            actualLeads30d: recentLeads.length,
            totalLeads:leadRows.length,
            trackedLeadEvents30d: (trackedLeads.data || []).length,
            trackedLeadIdsNotInActiveCRM: trackedIds.filter((id) => !leadIds.has(id)).length,
            newLeadsWithoutFollowUpTask: missingResponses.length,
            pendingLeadResponses: leadRows.filter((lead: any) => lead.status === "new" && !lead.first_response_at).length,
            previewsGenerated30d: (previewEvents.data || []).filter((event: any) => event.event_type === "preview_generated").length,
            checkoutStartedEvents30d: (checkoutEvents.data || []).length,
            overdueFollowUps: Number((overdueTaskCount.data as any)?.overdueFollowUps || 0),
            overdueOpenTasks: Number((overdueTaskCount.data as any)?.overdueOpenTasks || 0),
            openSalesTasks: openTasks.length,
            highPriorityOverdueTasks: openTasks.filter(t=>t.priority==="high"&&t.due_at&&Date.parse(t.due_at)<=Date.now()).length,
            activeProspects:prospects.data.length,
            engagedProspects:prospects.data.filter(p=>["replied","call_booked","won"].includes(p.outreach_status)).length,
            openProposals:proposals.data.filter(p=>["Draft","Sent"].includes(p.status)).length,
            acceptedProposals:proposals.data.filter(p=>p.status==="Accepted").length,
            activeProjects,openDeliveryTasks,pendingApprovals,openSupportTickets,urgentSupportTickets,openUpdateRequests,postedIncomeRecords,unreconciledFinanceRecords,failedStripeWebhooks,
            providerAcceptedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && Boolean(message.provider_accepted_at)).length,
            deliveryConfirmedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && message.delivery_state === "delivery_confirmed").length,
            deliveryUnconfirmedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && ["delivery_unconfirmed", "uncertain"].includes(message.delivery_state)).length,
            bouncedOutreach30d: (messages.data || []).filter((message: any) => message.direction === "outbound" && message.delivery_state === "bounced").length,
            recordedInboundReplies30d: replies.recordedInboundReplies,
            automaticInboundReplies30d: replies.automaticInboundReplies,
            unclassifiedInboundReplies30d: replies.unclassifiedInboundReplies,
            complainedOutreach30d:messages.data.filter(m=>m.direction==="outbound"&&m.delivery_state==="complained").length,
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
            "Full bounded scans fail rather than report truncated totals; counts are not a transactional snapshot.",
            "Reply records requiring review are not verified human replies. Posted income records are not necessarily reconciled live revenue.",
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
          completeRevenueRows<any>(count=>supabaseAdmin.from("leads").select("id,status,first_response_at,next_follow_up_at,automation_next_action,created_at",count?{count:"exact"}:undefined).eq("status","new")),
          completeRevenueRows<any>(count=>supabaseAdmin.from("sales_tasks").select("id,lead_id,status,task_type",count?{count:"exact"}:undefined).not("lead_id","is",null).eq("task_type","new_lead_response")),
        ]);
        if (leads.error || tasks.error) throw leads.error || tasks.error;
        const missing = missingResponseLeads(leads.data,tasks.data);
        let created = 0;
        const failed: string[] = [];
        for (const lead of missing) {
          // Stable repair ID prevents concurrent recovery calls from duplicating the same task.
          const h=createHash("md5").update("native-crm-response:"+lead.id).digest("hex");
          const id=h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
          const { error } = await supabaseAdmin.from("sales_tasks").insert({
            id,lead_id: lead.id,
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
