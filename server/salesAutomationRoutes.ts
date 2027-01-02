import {customerLifecycle} from "./customerLifecycle.js";
import {readLocalCampaignPolicy} from "./localCampaignPolicy.js";
import {hasWebsiteProof} from "../src/lib/outreachSegmentation.js";
import {safeContactGreeting} from "../src/lib/previewLedOutreach.js";
import {verifiedStageAsset} from "./salesOperations.js";
import {createAsyncJob} from "./jobQueue.js";
import {randomUUID} from "node:crypto";
import {EVIDENCE_REPLY_TEMPLATES,EVIDENCE_PACK_VERSION} from "../src/lib/evidenceReplyTemplates.js";
import {salesExecutionMode,enqueueLocalOutreach,localQueueSummary} from "./localOutreachQueue.js";
import type { Express, RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeDomainInput } from "../src/lib/tenantDomains.js";
import { structuredLog } from "./observability.js";
import { recoverHostingerInboundBodies } from "./hostingerMailRecovery.js";
import { archiveDueNoReplyProspects } from "./prospectLifecycle.js";
import { reconcileSalesReply, exactEmailPattern, canManageSalesOperations, isSalesSuppressed, normalizeSalesEmail, renderProspectFollowUpStage, renderProspectInitialEmail, resolveProspectFollowUpAsset, saveManualOutreach, saveSalesCallOutcome, sendDirectProspectOutreach } from "./salesOperations.js";
import { manualRecipientEvidenceSchema } from "../src/lib/manualRecipientEvidence.js";
import { PREVIEW_LED_POLICY, PREVIEW_LED_TEMPLATES, REVIEW_FIRST_POLICY, REVIEW_FIRST_OFFSETS, validReviewFirstOffsets } from "../src/lib/previewLedOutreach.js";
import { PROSPECT_TEMPLATE_KEYS, validateProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.js";
import type { ProspectEmailTemplateKey, ProspectEmailOverrides } from "../src/lib/prospectOutreachTemplates.js";
import {isStudioNurture} from "../src/lib/studioNurture.js";
import {salesEmailPermissionBlockReason} from "../src/lib/salesAutomation.js";
import {recoverStudioEnquiries,studioMonetisationSnapshot,recordStudioMonetisationDay} from "./studioMonetisation.js";
import { studioGrowthSnapshot,refreshStudioProspectScores } from "./studioGrowth.js";
import { processDueFunnelWorkflowRuns } from "./funnelAutomation.js";
import { processFunnelTriggerQueue } from "./funnelTriggerQueue.js";
type Deps={app:Express;supabaseAdmin:SupabaseClient;authenticate:RequestHandler;UUID_SCHEMA:z.ZodType<string>;EMAIL_SCHEMA:z.ZodType<string>;rateLimit:(options:{windowMs:number;max:number;keyPrefix:string;key?:(req:any)=>string})=>RequestHandler;validateBody:<T extends z.ZodTypeAny>(schema:T,req:any,res:any)=>z.infer<T>|null;getClientIp:(req:any)=>string;getProfileForUser:(id:string)=>Promise<any>;publicAppUrl:()=>string;processDueSalesMessages:(limit?:number,messageIds?:string[])=>Promise<any>;sendDirectSalesEmail:(message:any)=>Promise<any>;sendFunnelEmail:(input:{to:string;subject:string;html:string})=>Promise<void>;UNIFIED_FUNNEL_TIERS_ENABLED:boolean;localDirectExecution?:boolean;resolveHostingerApiToken?:()=>Promise<string|undefined>};
import { registerPreviewManager, cleanupUnused } from "./previewManager.js";
export function registerSalesExecutionRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,rateLimit,validateBody,getProfileForUser,publicAppUrl,processDueSalesMessages,sendDirectSalesEmail,sendFunnelEmail,UNIFIED_FUNNEL_TIERS_ENABLED,localDirectExecution=false,resolveHostingerApiToken}:Deps){
  registerPreviewManager(app,authenticate,getProfileForUser,supabaseAdmin);
  app.post("/api/admin/prospects/:prospectId/preview/generate",authenticate,rateLimit({windowMs:60000,max:20,keyPrefix:"prospect-preview-generate",key:(req:any)=>req.user?.id||"unknown"}),async(req:any,res:any)=>{
    res.setHeader("Cache-Control","private, no-store");
    const prospectId=String(req.params.prospectId||"");
    if(!UUID_SCHEMA.safeParse(prospectId).success)return res.status(400).json({error:"Invalid prospect ID"});
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const {data:p,error}=await supabaseAdmin.from("prospects").select("id,name,domain,industry,location,website_status,outreach_status,outreach_exhausted_at,deleted_at,archived_at,converted_business_id,design_preview_url").eq("id",prospectId).maybeSingle();
      if(error)throw error;
      if(!p||p.deleted_at||p.archived_at||p.converted_business_id||p.outreach_exhausted_at||["won","lost","closed","converted","paid","meeting","call_booked","appointment_booked","replied","suppressed","unsubscribed","bounced"].includes(String(p.outreach_status||"")))return res.status(409).json({error:"This prospect is no longer eligible for a preview."});
      const saved=await verifiedStageAsset(supabaseAdmin,p,"design");
      if(saved)return res.json({ready:true,previewUrl:saved.url});
      const {data:pendingJobs,error:jobsError}=await supabaseAdmin.from("async_jobs").select("id,status,execution_policy,payload").eq("job_type","website_audit").contains("payload",{prospectId,explicitPreviewInstruction:true}).in("status",["queued","processing"]).order("created_at",{ascending:false}).limit(10);
      if(jobsError)throw jobsError;
      const existing=(pendingJobs||[]).find((job:any)=>job.payload?.requestedBy===req.user.id);
      if(existing)return res.json({ready:false,jobId:existing.id,status:existing.status,executionPolicy:existing.execution_policy||"online_only"});
      let url="";
      try{const raw=String(p.domain||"").trim();if(raw){const parsed=new URL(/^https?:\/\//i.test(raw)?raw:"https://"+raw);if(["http:","https:"].includes(parsed.protocol)&&!parsed.username&&!parsed.password)url=parsed.toString();}}catch{/* Missing or invalid domains produce a generic industry preview. */}
      const instructionId=randomUUID();
      const {job}=await createAsyncJob(supabaseAdmin,{jobType:"website_audit",userId:req.user.id,priority:15,maxAttempts:3,idempotencyKey:"explicit-prospect-preview:"+prospectId+":"+instructionId,payload:{prospectId,url,businessName:String(p.name||"").slice(0,160),industry:String(p.industry||"").slice(0,120),websiteStatus:p.website_status||null,outreachAssetKind:"design",explicitPreviewInstruction:true,requestedBy:req.user.id,instructionId}});
      return res.status(202).json({ready:false,jobId:job.id,status:job.status,executionPolicy:job.execution_policy||"online_only"});
    }catch(error){structuredLog("warn","prospect_preview_instruction_failed",{prospectId});return res.status(503).json({error:"Preview could not be queued. Refresh and try again."});}
  });
  app.get("/api/admin/sales-automation/local-worker",authenticate,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const mode=await salesExecutionMode(supabaseAdmin);
      if(mode==="cloud")return res.json({mode,queue:null});
      return res.json({mode,queue:await localQueueSummary(supabaseAdmin)});
    }catch{return res.status(503).json({error:"Local outreach queue unavailable"});}
  });
  // Store operator-reported bulk outcomes separately from provider receipts and outreach status.
  app.post("/api/admin/prospects/bulk-outreach-remarks", authenticate, rateLimit({windowMs:60000,max:20,keyPrefix:"bulk-outreach-remarks",key:req=>req.user?.id||"unknown"}), async (req:any,res) => {
    try {
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const body=validateBody(z.object({records:z.array(z.object({prospectId:UUID_SCHEMA,requestId:UUID_SCHEMA,status:z.enum(["submitted","failed","skipped"]),remark:z.string().trim().min(1).max(800),code:z.string().regex(/^[A-Z0-9_]{1,80}$/).nullable()})).min(1).max(25)}),req,res);
      if(!body)return;
      if(new Set(body.records.map(r=>r.prospectId)).size!==body.records.length)return res.status(400).json({error:"Duplicate prospect in batch results"});
      let saved=0;
      const now=new Date().toISOString();
      for(let offset=0;offset<body.records.length;offset+=5){
        await Promise.all(body.records.slice(offset,offset+5).map(async record=>{
          try{
            const {data,error}=await supabaseAdmin.from("prospects").update({outreach_last_bulk_remark:record.remark,outreach_last_bulk_status:record.status,outreach_last_bulk_remark_at:now}).eq("id",record.prospectId).is("deleted_at",null).is("archived_at",null).select("id").maybeSingle();
            if(!error&&data)saved++;
          }catch{/* Continue recording other rows; no message status is modified. */}
        }));
      }
      return res.status(saved===body.records.length?200:207).json({saved,total:body.records.length});
    }catch{return res.status(503).json({error:"Batch remarks could not be saved."});}
  });
  app.post("/api/admin/prospects/:prospectId/outreach", authenticate, async (req: any, res) => {
    if (!UUID_SCHEMA.safeParse(req.params.prospectId).success) {
      return res.status(400).json({ error: "Invalid prospect ID" });
    }

    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required", code:"SALES_ACCESS_REQUIRED" });
      }

      const body = validateBody(
        z.object({
          action: z.enum(["prepare", "contacted", "send"]),
          channel: z.enum(["email", "whatsapp"]),
          observation: z.string().trim().max(1000).optional(),
          templateId: z.string().trim().max(80).regex(/^[a-z][a-z0-9_-]*$/i).optional(),
          experimentId: UUID_SCHEMA.optional().nullable(),
          subject: z.string().trim().max(160).optional(),
          bodyText: z.string().trim().min(1).max(10000),
          reviewUrl: z.string().trim().url().max(2000).nullable().optional(),
          replyToMessageId: UUID_SCHEMA.optional().nullable(),
          recipientPermissionConfirmed: z.boolean().optional(),
          recipientEvidence: manualRecipientEvidenceSchema.optional(),
          requestId: UUID_SCHEMA,
          requireLocalExecution:z.boolean().optional(),
        }),
        req,
        res,
      );
      if (!body) return;

      if (body.recipientEvidence !== undefined && (profile?.role !== "super_admin" || body.action !== "send" || body.channel !== "email" || body.replyToMessageId)) {
        return res.status(403).json({ error: "External recipient evidence is available only for super-admin direct marketing email sends.", code:"OUTREACH_EXTERNAL_EVIDENCE_FORBIDDEN" });
      }
      if (body.action === "send") {
        if (body.channel !== "email") {
          return res.status(400).json({
            error: "Direct WhatsApp is not enabled. Use the WhatsApp button to open wa.me.",
          });
        }
        const executionMode=await salesExecutionMode(supabaseAdmin);
        if(body.requireLocalExecution&&executionMode!=="local"&&!localDirectExecution)return res.status(409).json({code:"LOCAL_EXECUTION_NOT_ENABLED",error:"Local execution has not been activated. No email was attempted."});
        if(executionMode==="local"&&!localDirectExecution){
          const queued=await enqueueLocalOutreach(supabaseAdmin,{...body,channel:"email",prospectId:req.params.prospectId,actorId:req.user.id});
          return res.status(202).json({success:true,...queued});
        }
        const policy=await readLocalCampaignPolicy(supabaseAdmin);
        const localAutoPolicyId=policy?.state==="active"?policy.id:undefined;
        const result = await sendDirectProspectOutreach(
          supabaseAdmin,
          {
            ...body,
            channel: "email",
            prospectId: req.params.prospectId,
            actorId: req.user.id,
            localAutoPolicyId,
            deliver: sendDirectSalesEmail,
          },
          new Date().toISOString(),
        );
        return res.json({ success: true, ...result });
      }

      if (!body.observation || body.observation.length < 10) {
        return res.status(400).json({
          error: "Add a short outreach observation before saving manual outreach.",
        });
      }

      return res.json(
        await saveManualOutreach(
          supabaseAdmin,
          {
            action: body.action,
            channel: body.channel,
            observation: body.observation,
            bodyText: body.bodyText,
            requestId: body.requestId,
            prospectId: req.params.prospectId,
            actorId: req.user.id,
          },
          new Date().toISOString(),
        ),
      );
    } catch (error: any) {
      const errors: Record<string, { status: number; message: string }> = {
        LOCAL_AUTOMATIC_FOLLOWUP_OWNS_SEQUENCE:{status:409,message:"Automatic follow-up owns this sequence. Reconcile pending or uncertain delivery before manual follow-up."},
        LOCAL_OUTREACH_ALREADY_PENDING: {status:409,message:"This prospect or recipient already has a local outreach request awaiting execution. Review the queue."},
        LOCAL_OUTREACH_ALREADY_FINISHED: {status:409,message:"This request already finished. Review the queue and provider records before retrying."},
        LOCAL_QUEUE_UNAVAILABLE: {status:503,message:"Local queue unavailable. No email was submitted by this request."},
        SALES_EXECUTION_MODE_UNAVAILABLE: {status:503,message:"Execution mode unavailable. No email was submitted by this request."},
        OUTREACH_PREVIEW_OR_IMPROVEMENT_REQUIRED: { status: 409, message: "Draft blocked before sending. Refresh the draft and verify the preview or website observation. No email attempted." },
        OUTREACH_PREVIEW_IMPROVEMENT_MISMATCH: { status: 409, message: "Draft blocked before sending. Refresh the draft and verify the preview or website observation. No email attempted." },
        OUTREACH_SEGMENT_FINDING_MISMATCH: { status: 409, message: "Draft blocked before sending. Refresh the draft and verify the preview or website observation. No email attempted." },
        CONTACT_NOT_FOUND: { status: 404, message: "Prospect not found" },
        CONTACT_CLOSED: {
          status: 409,
          message: "This prospect is closed; do not restart outreach automatically.",
        },
        CONTACT_SUPPRESSED: {
          status: 409,
          message: "This contact has opted out or is suppressed.",
        },
        CONTACT_PERMISSION_NOT_VERIFIED: {
          status: 409,
          message: "Email contact is blocked until exact-address consent, jurisdiction, recipient type, and lawful basis are verified from CRM or an external recipient record.",
        },
        CONTACT_PERMISSION_CONFIRMATION_REQUIRED: {
          status: 409,
          message: "Confirm the independently recorded permission details before sending.",
        },
        CONTACT_CHANNEL_MISSING: {
          status: 409,
          message: "Add a valid contact for this channel.",
        },
        OUTREACH_OBSERVATION_REQUIRED: {
          status: 400,
          message: "Prepare a website review or add one specific verified observation before sending this follow-up.",
        },
        OUTREACH_PLACEHOLDER_UNRESOLVED: {
          status: 400,
          message: "Complete every bracketed detail before sending.",
        },
        OUTREACH_REQUEST_CONFLICT: {
          status: 409,
          message: "This outreach request belongs to another prospect.",
        },
        OUTREACH_REPLY_CONFLICT: {
          status: 409,
          message: "The selected reply no longer belongs to this prospect.",
        },
        OUTREACH_TOO_SOON: {
          status: 409,
          message: "This address was contacted within 72 hours. Wait before sending another cold email.",
        },
        OUTREACH_SEND_IN_PROGRESS: {
          status: 409,
          message: "This message is already being sent. Wait before retrying.",
        },
        OUTREACH_SEND_UNCERTAIN: {
          status: 409,
          message: "The previous delivery attempt is uncertain. Verify the provider delivery record before retrying; do not create a new request to bypass reconciliation.",
        },
        RESEND_CONFIG_ERROR: {
          status: 503,
          message: "Direct email is not configured. Set up Resend in Super Admin → Email Providers.",
        },
        RESEND_AUTH_REJECTED: { status: 503, message: "Resend rejected authentication. Check the configured provider account and API key permissions." },
        RESEND_SENDER_REJECTED: { status: 503, message: "Resend rejected the sender or sending permission. Check verified sender domain and account status." },
        EMAIL_RECIPIENT_REJECTED: { status: 502, message: "The email provider rejected the recipient address. Verify the address before a new send." },
        EMAIL_DELIVERY_FAILED: {
          status: 502,
          message: "The email provider could not accept the message. Check provider logs before retrying.",
        },
        EMAIL_QUOTA_TRACKER_UNAVAILABLE: {
          status: 503,
          message: "Hostinger quota tracker is unavailable. No SMTP message was attempted.",
        },
        EMAIL_RATE_LIMITED: {
          status: 429,
          message: "Email sending limit reached. Stop this batch and wait for the provider quota to reset.",
        },
        HOSTINGER_CONFIG_ERROR: { status: 503, message: "Hostinger SMTP is not configured correctly." },
        HOSTINGER_AUTH_ERROR: { status: 503, message: "Hostinger SMTP authentication failed. Check configured credentials." },
        HOSTINGER_DELIVERY_UNCERTAIN: { status: 502, message: "Hostinger SMTP delivery is uncertain. Verify the mailbox logs before retrying." },
        HOSTINGER_ACCEPTANCE_UNCERTAIN: { status: 502, message: "Hostinger did not confirm the recipient. Verify delivery before retrying." },
      };
      const known = errors[error?.message];
      if (known) {
        const permissionDetails: Record<string, string> = {
          recipient_consent_missing_or_not_bound_to_address: "Import the existing recipient-specific consent record for this exact email address using Prospect Explorer → Import consent records.",
          jurisdiction_unknown: "Review and record the recipient jurisdiction.",
          recipient_type_unknown: "Record whether the recipient is a business or an individual.",
          lawful_basis_not_reviewed: "Review the documented lawful basis for this recipient.",
        };
        const reason = error.message === "CONTACT_PERMISSION_NOT_VERIFIED" ? String(error.permissionBlockReason || "") : "";
        const detail = permissionDetails[reason];
        return res.status(known.status).json({ error: detail || known.message, code: error.message, ...(detail ? { permissionBlockReason: reason } : {}) });
      }

      // The eligibility trigger rejects the write before the provider is called.
      if (error?.code === "P0001" && error?.message === "prospect is not eligible for outreach") {
        return res.status(409).json({ error: "Prospect is not eligible for outreach: verify recorded marketing consent and active record status.", code: "CONTACT_PERMISSION_NOT_VERIFIED" });
      }
      if (error?.code === "P0001" && error?.message === "recipient is suppressed") {
        return res.status(409).json({ error: "This recipient is suppressed.", code: "CONTACT_SUPPRESSED" });
      }
      console.error("[Direct Prospect Outreach] Failed:", error);
      return res.status(503).json({
        error: "Outreach could not be sent. No successful delivery was recorded.",
      });
    }
  });

  app.patch("/api/admin/sales-automation/bookings/:bookingId", authenticate, async (req: any, res) => {
    if (!UUID_SCHEMA.safeParse(req.params.bookingId).success) return res.status(400).json({ error: "Invalid booking ID" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({
        status: z.enum(["booked", "completed", "no_show", "cancelled"]).optional(),
        outcome: z.string().trim().max(5000).optional(), nextAction: z.string().trim().max(1000).optional(),
      }).refine((value) => Object.values(value).some((item) => item !== undefined)), req, res);
      if (!body) return;
      return res.json({ booking: await saveSalesCallOutcome(supabaseAdmin, req.params.bookingId, body, new Date().toISOString()) });
    } catch (error: any) {
      return res.status(error?.message === "BOOKING_NOT_FOUND" ? 404 : 503).json({ error: "Call outcome could not be saved. Please retry." });
    }
  });

  app.get("/api/cron/sales-automation", async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: "Unauthorized" });
    try {
      await cleanupUnused(supabaseAdmin).catch(()=>console.warn("Unable to clean expired previews"));
      let hostingerInboundRecovery = {
        status: "not_configured" as "completed" | "partial" | "not_configured",
        scanned: 0, attempted: 0, recovered: 0, pending: 0, skipped: 0, failed: 0, manualReview: 0,
      };
      if (resolveHostingerApiToken) {
        try {
          hostingerInboundRecovery = await recoverHostingerInboundBodies({
            db: supabaseAdmin,
            resolveApiToken: resolveHostingerApiToken,
            limit: 10,
          });
        } catch (error) {
          structuredLog("warn", "hostinger_inbound_recovery_batch_failed", {
            reason: String((error as any)?.code || (error as any)?.message || "HOSTINGER_RECOVERY_BATCH_FAILED")
              .replace(/[^A-Z0-9_:.-]/gi, "_").slice(0, 100),
          });
          hostingerInboundRecovery = {
            status: "partial", scanned: 0, attempted: 0, recovered: 0, pending: 0, skipped: 0, failed: 1, manualReview: 0,
          };
        }
      }
      const sales = await processDueSalesMessages();
      await archiveDueNoReplyProspects(supabaseAdmin, new Date().toISOString());
      const funnelRuns = await processDueFunnelWorkflowRuns({ db: supabaseAdmin, sendEmail: sendFunnelEmail, limit: 50 });
      const funnelQueue = UNIFIED_FUNNEL_TIERS_ENABLED
        ? await processFunnelTriggerQueue({ db: supabaseAdmin, sendEmail: sendFunnelEmail, limit: 50 })
        : null;

      // Reuse the existing daily cron invocation for lightweight customer-site health
      // monitoring instead of adding another Vercel cron/deployment cost. Keep the
      // batch deliberately small; a later run will cover additional published sites.
      const { data: publishedSites, error: sitesError } = await supabaseAdmin
        .from("websites")
        .select("id,business_id")
        .eq("status", "published")
        .order("updated_at", { ascending: false })
        .limit(20);
      if (sitesError) throw sitesError;

      const businessIds = Array.from(new Set((publishedSites || []).map((site: any) => site.business_id).filter(Boolean)));
      const { data: healthBusinesses, error: businessError } = businessIds.length
        ? await supabaseAdmin
            .from("businesses")
            .select("id,custom_domain,custom_domain_status,automation_mode")
            .in("id", businessIds)
        : { data: [], error: null };
      if (businessError) throw businessError;

      const businessById = new Map((healthBusinesses || []).map((business: any) => [business.id, business]));
      const healthResults = await Promise.all((publishedSites || []).map(async (site: any) => {
        const business: any = businessById.get(site.business_id);
        if (!business || !["full","assisted"].includes(business.automation_mode)) return null;
        const connectedDomain =
          String(business.custom_domain_status || "").toLowerCase() === "connected"
            ? normalizeDomainInput(String(business.custom_domain || ""))
            : "";
        const publicUrl = connectedDomain
          ? `https://${connectedDomain}`
          : `${publicAppUrl()}/w/${site.business_id}`;

        const startedAt = Date.now();
        let reachable = false;
        let httpStatus: number | null = null;
        let issue = "";
        try {
          const response = await fetch(publicUrl, {
            method: "GET",
            redirect: "follow",
            signal: AbortSignal.timeout(6000),
            headers: { "user-agent": "BennieStudio-HealthMonitor/1.0" },
          });
          httpStatus = response.status;
          reachable = response.status >= 200 && response.status < 500;
          if (!reachable) issue = `Public website returned HTTP ${response.status}`;
          await response.body?.cancel().catch(() => undefined);
        } catch {
          issue = "Public website could not be reached";
        }

        const latencyMs = Date.now() - startedAt;
        const healthStatus =
          !reachable || (httpStatus !== null && httpStatus >= 500)
            ? "critical"
            : httpStatus !== null && httpStatus >= 400
              ? "warning"
              : "healthy";

        const { error: healthInsertError } = await supabaseAdmin
          .from("website_health_checks")
          .insert({
            website_id: site.id,
            business_id: site.business_id,
            health_status: healthStatus,
            issues: issue ? [issue] : [],
            checks: {
              reachable,
              httpStatus,
              latencyMs,
              publicUrl,
              source: "daily_cron",
            },
          });
        if (healthInsertError) {
          structuredLog("warn", "website_health_check_store_failed", {
            businessId: site.business_id,
            websiteId: site.id,
          });
        }

        return { businessId: site.business_id, websiteId: site.id, healthStatus, reachable, httpStatus, latencyMs };
      }));

      const completedHealth = healthResults.filter(Boolean);
      if(process.env.VERCEL_ENV==="production"){
        await customerLifecycle(supabaseAdmin,true).catch(()=>console.warn("Customer health refresh failed"));
      }
      // Independent of delivery/payment execution; no discovery spend or emails.
      let growth:unknown={status:"unavailable"};
      let dailyGrowthSnapshot:Awaited<ReturnType<typeof studioGrowthSnapshot>>|undefined;
      try {
        const scoring=await refreshStudioProspectScores(supabaseAdmin);
        const snapshot=await studioGrowthSnapshot(supabaseAdmin);
        if(!snapshot.partial)dailyGrowthSnapshot=snapshot;
        growth={status:scoring.failed||snapshot.partial?"partial":"completed",scoring,generatedAt:snapshot.generatedAt};
        structuredLog("info","studio_growth_daily",{scoring,counts:snapshot.counts,generatedAt:snapshot.generatedAt,partial:snapshot.partial});
      } catch {
        structuredLog("warn","studio_growth_daily_unavailable",{});
      }
      // Production-only internal work; no emails, provider calls or spend from this branch.
      let monetisation:unknown={status:"not_production"};
      if(process.env.VERCEL_ENV==="production"){
        try{
          const recovery=await recoverStudioEnquiries(supabaseAdmin);
          const monetisationAt=dailyGrowthSnapshot?new Date(dailyGrowthSnapshot.generatedAt):new Date();
          const snapshot=await studioMonetisationSnapshot(supabaseAdmin,monetisationAt,dailyGrowthSnapshot);
          const history=await recordStudioMonetisationDay(supabaseAdmin,snapshot);
          monetisation={status:recovery.failed||snapshot.partial?"partial":"completed",recovery,history};
          structuredLog("info","studio_monetisation_daily",{recovery,history,partial:snapshot.partial});
        }catch{monetisation={status:"unavailable"};structuredLog("warn","studio_monetisation_daily_unavailable",{});}
      }
      return res.json({
        success: true,
        ...sales,
        hostingerInboundRecovery,
        growth,
        monetisation,
        funnelWorkflowRuns: funnelRuns.length,
        funnelTriggerQueue: funnelQueue,
        websiteHealthChecks: {
          checked: completedHealth.length,
          critical: completedHealth.filter((item: any) => item.healthStatus === "critical").length,
          warning: completedHealth.filter((item: any) => item.healthStatus === "warning").length,
        },
      });
    } catch (error) {
      console.error("Sales/funnel/health automation cron failed:", error);
      return res.status(500).json({ error: "Automation run failed" });
    }
  });

}
export function registerSalesAdministrationRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,validateBody,getProfileForUser,publicAppUrl,processDueSalesMessages}:Deps){
  app.get("/api/admin/sales-automation/replies/unmatched",authenticate,async(req:any,res)=>{
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const {data,error}=await supabaseAdmin.from("sales_messages").select("id,recipient,subject,sent_at,classification,provider_message_id").eq("direction","inbound").eq("channel","email").is("reply_to_message_id",null).order("sent_at",{ascending:false}).limit(100);
      if(error)throw error;return res.json({items:data||[]});
    }catch{return res.status(503).json({error:"Reply review unavailable"});}
  });
  app.get("/api/admin/sales-automation/replies/:id/candidates",authenticate,async(req:any,res)=>{
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      if(!UUID_SCHEMA.safeParse(req.params.id).success)return res.status(400).json({error:"Invalid reply ID"});
      const {data:inbound,error}=await supabaseAdmin.from("sales_messages").select("id,recipient,sent_at,body_text,provider_message_id").eq("id",req.params.id).eq("direction","inbound").eq("channel","email").is("reply_to_message_id",null).maybeSingle();
      if(error)throw error;
      const sender=normalizeSalesEmail(inbound?.recipient);
      if(!inbound?.sent_at||!sender||!inbound.provider_message_id)return res.status(409).json({error:"Reply lacks verifiable provider identity or timestamp"});
      const result=await supabaseAdmin.from("sales_messages").select("id,subject,sent_at,prospect_id,lead_id").eq("direction","outbound").eq("channel","email").ilike("recipient",exactEmailPattern(sender)).not("sent_at","is",null).lte("sent_at",inbound.sent_at).order("sent_at",{ascending:false}).limit(50);
      if(result.error)throw result.error;
      return res.json({body:String(inbound.body_text||"").slice(0,8000),items:(result.data||[]).filter(m=>m.prospect_id||m.lead_id)});
    }catch{return res.status(503).json({error:"Candidate review unavailable"});}
  });
  app.post("/api/admin/sales-automation/replies/:id/reconcile",authenticate,async(req:any,res)=>{
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      if(!UUID_SCHEMA.safeParse(req.params.id).success)return res.status(400).json({error:"Invalid reply ID"});
      const body=validateBody(z.object({outboundId:UUID_SCHEMA,evidence:z.string().trim().min(12).max(1000),confirm:z.literal(true)}),req,res);
      if(!body)return;
      return res.json(await reconcileSalesReply(supabaseAdmin,req.params.id,body.outboundId,req.user.id,body.evidence,new Date().toISOString()));
    }catch{return res.status(409).json({error:"Unable to verify the selected reply link. Refresh and review the evidence."});}
  });
  app.get("/api/admin/sales-automation/template-prospects",authenticate,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const query=z.string().trim().min(2).max(60).safeParse(req.query.q);
      if(!query.success)return res.status(400).json({error:"Enter at least two characters of a business name."});
      const {data,error}=await supabaseAdmin.from("prospects").select("id,name,industry").ilike("name","%"+exactEmailPattern(query.data)+"%").is("deleted_at",null).is("archived_at",null).order("name").limit(20);
      if(error)throw error;
      return res.json({prospects:data||[]});
    }catch{return res.status(503).json({error:"Prospect search unavailable."});}
  });
  app.get("/api/admin/sales-automation/template-context/:prospectId",authenticate,async(req:any,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    if(!UUID_SCHEMA.safeParse(req.params.prospectId).success)return res.status(400).json({error:"Invalid prospect ID"});
    try{
      if(!canManageSalesOperations(await getProfileForUser(req.user.id)))return res.status(403).json({error:"Sales access required"});
      const {data:p,error}=await supabaseAdmin.from("prospects").select("*").eq("id",req.params.prospectId).maybeSingle();
      if(error)throw error;
      if(!p||p.deleted_at||p.archived_at)return res.status(404).json({error:"Active prospect not found."});
      const proof=hasWebsiteProof(p),name=String(p.name||"your business"),email=normalizeSalesEmail(p.contact_email);
      const [audit,design,suppressed]=await Promise.all([verifiedStageAsset(supabaseAdmin,p,"audit"),verifiedStageAsset(supabaseAdmin,p,"design"),email?isSalesSuppressed(supabaseAdmin,email):Promise.resolve(false)]);
      return res.json({context:{first_name:safeContactGreeting(p.contact_first_name||p.contact_name,name),business_name:name,industry:p.industry,specific_observation:proof?String(p.website_finding||"").trim():"",source_url:proof?p.website_evidence_source_url:null},assets:{audit:audit?.url||null,design:design?.url||null},eligibility:!email?"No valid email":suppressed?"Suppressed recipient":salesEmailPermissionBlockReason(p,new Date())||"Permission recorded; final send checks still required",verifiedWebsite:proof});
    }catch{return res.status(503).json({error:"Verified prospect context unavailable."});}
  });
  app.get("/api/admin/sales-automation/templates", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data, error } = await supabaseAdmin.from("outreach_sequences")
        .select("id,name,status,settings,updated_at").eq("name", "Permissioned website review").maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Prospect sequence not found" });
      return res.json({
        sequenceId: data.id, status: data.status,
        updatedAt: data.updated_at,
        overrides: data.settings?.emailTemplateOverrides || {},
        evidencePackVersion:data.settings?.evidencePackVersion||null,
        evidencePackBackup:data.settings?.evidencePackBackup||null,
        outreachPolicy: data.settings?.outreachPolicy || null,
        reviewFirstOffsets: validReviewFirstOffsets(data.settings?.reviewFirstOffsets)?data.settings.reviewFirstOffsets:REVIEW_FIRST_OFFSETS,
      });
    } catch (error) {
      return res.status(503).json({ error: "Sales templates could not be loaded." });
    }
  });

  app.patch("/api/admin/sales-automation/templates", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({
        expectedUpdatedAt: z.string().min(10).max(100),
        activatePreviewLed: z.boolean().optional(),
        activateEvidencePack:z.boolean().optional(),
        reviewFirstOffsets: z.array(z.number().int().min(1).max(30)).length(3).optional(),
        activateReviewFirst: z.boolean().optional(),
        overrides: z.record(z.string(), z.object({
          subject: z.string().min(1).max(160),
          body: z.string().min(1).max(8000),
        }).strict()),
      }).strict(), req, res);
      if (!body) return;
      if(body.activatePreviewLed||body.activateReviewFirst)return res.status(409).json({error:"Superseded template packs are retired. Edit the active evidence-first templates instead."});
      if((body.reviewFirstOffsets&&!validReviewFirstOffsets(body.reviewFirstOffsets))||(Number(!!body.activateReviewFirst)+Number(!!body.activatePreviewLed)+Number(!!body.activateEvidencePack)>1)||(body.activateEvidencePack&&!!body.reviewFirstOffsets))return res.status(422).json({error:"Choose three strictly increasing follow-up days, and only one policy."});
      const next: ProspectEmailOverrides = {};
      for (const [id, template] of Object.entries(body.activateEvidencePack ? EVIDENCE_REPLY_TEMPLATES : body.activatePreviewLed ? PREVIEW_LED_TEMPLATES : body.overrides)) {
        if (!PROSPECT_TEMPLATE_KEYS.includes(id as ProspectEmailTemplateKey)) {
          return res.status(422).json({ error: "Unknown email template: " + id });
        }
        const problem = validateProspectEmailTemplate(id as ProspectEmailTemplateKey, template);
        if (problem) return res.status(422).json({ error: id + ": " + problem });
        next[id as ProspectEmailTemplateKey] = template;
      }
      const { data: existing, error: readError } = await supabaseAdmin.from("outreach_sequences")
        .select("id,status,settings,updated_at").eq("name", "Permissioned website review").maybeSingle();
      if (readError) throw readError;
      if (!existing) return res.status(404).json({ error: "Prospect sequence not found" });
      if (existing.updated_at !== body.expectedUpdatedAt) return res.status(409).json({
        error: "Templates have changed since you opened the editor. Reload before saving."
      });
      if(body.activateEvidencePack&&profile.role!=="super_admin")return res.status(403).json({error:"Owner access required to replace all custom templates."});
      if(body.activateEvidencePack&&existing.settings?.evidencePackBackup)return res.status(409).json({error:"Evidence pack has already been backed up and applied. Edit individual templates instead."});
      if((body.activatePreviewLed||body.activateReviewFirst||body.activateEvidencePack) && !["paused","draft"].includes(existing.status)) return res.status(409).json({error:"Pause the prospect sequence before applying the new pack."});
      if(body.activatePreviewLed||body.activateReviewFirst||body.activateEvidencePack){
        const {data:active,error:activeError}=await supabaseAdmin.from("outreach_enrollments").select("id").eq("sequence_id",existing.id).in("status",["pending","active","paused"]).limit(1).maybeSingle();
        if(activeError)throw activeError;
        if(active)return res.status(409).json({error:"Resolve existing managed enrollments before changing the outreach policy."});
      }
      const updatedAt = new Date().toISOString();
      const { data: saved, error: saveError } = await supabaseAdmin.from("outreach_sequences").update({
        settings: { ...(existing.settings || {}), ...(body.activateEvidencePack ? {
          evidencePackVersion:EVIDENCE_PACK_VERSION,
          evidencePackBackup:{createdAt:updatedAt,actorId:req.user.id,previousUpdatedAt:existing.updated_at,overrides:existing.settings?.emailTemplateOverrides||{},outreachPolicy:existing.settings?.outreachPolicy||null,reviewFirstOffsets:existing.settings?.reviewFirstOffsets||null},
          outreachPolicy:PREVIEW_LED_POLICY
        }:{}), ...(body.activatePreviewLed ? {outreachPolicy:PREVIEW_LED_POLICY, previousEmailTemplateOverrides:existing.settings?.previousEmailTemplateOverrides||existing.settings?.emailTemplateOverrides||{},previewLedActivatedAt:updatedAt}:{}), ...(body.activateReviewFirst?{outreachPolicy:REVIEW_FIRST_POLICY}:{}), ...(body.reviewFirstOffsets?{reviewFirstOffsets:body.reviewFirstOffsets}:{}), emailTemplateOverrides: next, templateUpdatedAt: updatedAt, templateUpdatedBy: req.user.id },
        updated_at: updatedAt,
      }).eq("id", existing.id).eq("updated_at", existing.updated_at).select("updated_at,settings").maybeSingle();
      if (saveError) throw saveError;
      if (!saved) return res.status(409).json({ error: "Templates changed during save. Reload and try again." });
      return res.json({ success: true, updatedAt: saved.updated_at,
        overrides: saved.settings?.emailTemplateOverrides || {}, evidencePackVersion:saved.settings?.evidencePackVersion||null,evidencePackBackup:saved.settings?.evidencePackBackup||null,outreachPolicy:saved.settings?.outreachPolicy||null,reviewFirstOffsets:validReviewFirstOffsets(saved.settings?.reviewFirstOffsets)?saved.settings.reviewFirstOffsets:REVIEW_FIRST_OFFSETS });
    } catch (error) {
      return res.status(503).json({ error: "Could not save email templates." });
    }
  });

  app.post("/api/admin/sales-automation/run", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      return res.json({ success: true, ...(await processDueSalesMessages()) });
    } catch (error) {
      return res.status(503).json({ error: "Sales operation could not be completed. Please retry." });
    }
  });

  app.post("/api/admin/sales-automation/messages/:messageId/approve", authenticate, async (req: any, res) => {
    if (!UUID_SCHEMA.safeParse(req.params.messageId).success) return res.status(400).json({ error: "Invalid message ID" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({ subject: z.string().trim().max(160).optional(), bodyText: z.string().trim().min(1).max(10000).optional(), sendNow: z.boolean().optional() }), req, res);
      if (!body) return;
      const updates: Record<string, any> = { status: "approved", updated_at: new Date().toISOString() };
      if (body.subject !== undefined) updates.subject = body.subject;
      if (body.bodyText !== undefined) updates.body_text = body.bodyText;
      const { data: candidate, error: candidateError } = await supabaseAdmin.from("sales_messages").select("recipient,subject,body_text,status,scheduled_at,provider_payload,prospect_id,reply_to_message_id").eq("id", req.params.messageId).maybeSingle();
      if (candidateError) throw candidateError;
      if (!candidate || candidate.status !== "draft") return res.status(409).json({ error: "Only draft messages can be approved" });
      if(candidate.prospect_id&&!candidate.reply_to_message_id&&!candidate.provider_payload?.localAutoFollowUp&&(candidate.provider_payload?.evidencePackVersion!=="evidence-reply-v1"||!candidate.provider_payload?.templateRevision))return res.status(409).json({error:"Historical prospect draft: regenerate and review using the current template in Prospect Outreach. No email was sent."});
      if(candidate.provider_payload?.localAutoFollowUp===true)return res.status(409).json({error:"This stage belongs to the local automatic campaign. Use its owner controls rather than overriding its pinned copy or timing."});
      const finalText = `${updates.subject ?? candidate.subject ?? ""}\n${updates.body_text ?? candidate.body_text ?? ""}`;
      if (/\[[^\]\n]{3,}\]|\{\{[^}]+\}\}/.test(finalText)) return res.status(422).json({ error: "Resolve all email placeholders before approval." });
      if (await isSalesSuppressed(supabaseAdmin, normalizeSalesEmail(candidate.recipient))) return res.status(409).json({ error: "This recipient has opted out or bounced. Approval blocked." });
      const futureAuditFollowUp = candidate.provider_payload?.directAuditFollowUp && candidate.scheduled_at && new Date(candidate.scheduled_at) > new Date();
      if (body.sendNow && !futureAuditFollowUp) updates.scheduled_at = new Date().toISOString();
      const { data, error } = await supabaseAdmin.from("sales_messages").update(updates).eq("id", req.params.messageId).eq("status", "draft").select("*").maybeSingle();
      if (error) throw error;
      if (!data) return res.status(409).json({ error: "Only draft messages can be approved" });
      return res.json({ message: data });
    } catch (error) {
      return res.status(503).json({ error: "Sales operation could not be completed. Please retry." });
    }
  });

  app.post("/api/admin/sales-automation/enroll", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({
        sequenceId: UUID_SCHEMA,
        leadId: UUID_SCHEMA.optional(),
        prospectId: UUID_SCHEMA.optional(),
        observation: z.string().trim().max(1000).optional(),
        recommendation: z.string().trim().min(10).max(500).optional(),
      }).refine((value) => Boolean(value.leadId) !== Boolean(value.prospectId), { message: "Choose one lead or prospect" }), req, res);
      if (!body) return;
      const { data: sequence, error: sequenceError } = await supabaseAdmin.from("outreach_sequences").select("*, outreach_sequence_steps(*)").eq("id", body.sequenceId).single();
      if (sequenceError || !sequence) return res.status(404).json({ error: "Sequence not found" });
      if (sequence.name==="Permissioned website review" && sequence.settings?.outreachPolicy===PREVIEW_LED_POLICY) return res.status(409).json({error:"Preview-led outreach uses the direct approval-first workflow in Prospect Explorer. Managed cold enrollments are disabled for this policy."});
      if (sequence.status !== "active") return res.status(409).json({ error: "Activate the sequence before enrolling contacts" });
      const enrollmentFilter = body.leadId ? { lead_id: body.leadId } : { prospect_id: body.prospectId };
      const { data: existingEnrollment, error: existingEnrollmentError } = await supabaseAdmin.from("outreach_enrollments").select("id,sequence_id").match(enrollmentFilter).in("status", ["pending", "active", "paused"]).limit(1).maybeSingle();
      if (existingEnrollmentError) throw existingEnrollmentError;
      if (existingEnrollment) return res.status(409).json({ error: "This contact already has an active outreach sequence" });
      const table = body.leadId ? "leads" : "prospects";
      const entityId = body.leadId || body.prospectId;
      const { data: entity, error: entityError } = await supabaseAdmin.from(table).select("*").eq("id", entityId).single();
      if (entityError || !entity) return res.status(404).json({ error: "Contact not found" });
      const recipient = normalizeSalesEmail(entity.email || entity.contact_email);
      if (!EMAIL_SCHEMA.safeParse(recipient).success) return res.status(400).json({ error: "Contact has no valid email" });
      if (await isSalesSuppressed(supabaseAdmin, recipient)) return res.status(409).json({ error: "This contact is suppressed" });
      if (entity.outreach_exhausted_at || [entity.status, entity.outreach_status].some((status) => ["won", "lost", "closed", "converted", "paid", "meeting", "call_booked", "appointment_booked", "replied"].includes(String(status).toLowerCase()))) {
        return res.status(409).json({ error: "This contact has replied, is closed or has a booked call. Use a personal follow-up." });
      }
      const steps = [...(sequence.outreach_sequence_steps || [])].sort((a: any, b: any) => a.step_order - b.step_order);
      if (!steps.length || steps.some((step: any) => step.channel !== "email" || !String(step.body_template || "").trim())) {
        return res.status(409).json({ error: "The sequence needs valid email steps before enrolment. WhatsApp remains manual." });
      }
      if (steps.some((step: any) => String(step.body_template || "").includes("{{observation}}")) && String(body.observation || "").trim().length < 10) {
        return res.status(400).json({ error: "Add one specific verified observation for this sequence." });
      }
      if (sequence.name === "Permissioned website review" &&
        (steps.length !== 4 || steps.some((step: any, i: number) =>
          step.step_order !== i + 1 || Number(step.delay_hours) !== [0,72,120,168][i]))) {
        return res.status(409).json({ error: "The prospect follow-up sequence must contain intro + day 3/8/15 steps." });
      }
      if(isStudioNurture(sequence)){
        if(!body.leadId||entity.business_id!==null||salesEmailPermissionBlockReason(entity,new Date()))return res.status(409).json({error:"Studio nurture requires a platform lead with verified recipient-specific marketing permission."});
        if(steps.some((step:any)=>step.requires_approval!==true||step.stop_on_reply!==true))return res.status(409).json({error:"Every Studio nurture step requires explicit approval and reply-stop protection."});
      }
      const startAt = new Date();
      const { data: enrollment, error: enrollmentError } = await supabaseAdmin.from("outreach_enrollments").insert({ sequence_id: sequence.id, lead_id: body.leadId || null, prospect_id: body.prospectId || null, status: "pending", current_step: 0, next_run_at: startAt.toISOString(), metadata: { observation: body.observation || null, createdBy: req.user.id } }).select("*").single();
      if (enrollmentError?.code === "23505") return res.status(409).json({ error: "Contact already has an active or pending sequence." });
      if (enrollmentError) throw enrollmentError;
      const rawFields = entity.raw_fields || {};
      const businessName = entity.business_name || entity.company_name || rawFields.businessName || rawFields.companyName || entity.name || "your business";
      const firstName = String(entity.contact_first_name || entity.contact_name || rawFields.contactFirstName || rawFields.contactName || "").trim().split(/\s+/)[0] || `${businessName} team`;
      const savedReview = String(entity.audit_report_url || (
        typeof entity.preview_url === "string" && /\/website-audit\?/.test(entity.preview_url)
          ? entity.preview_url : "")).trim();
      let safeSavedReview = "";
      try {
        const reviewUrl = new URL(savedReview, publicAppUrl());
        if (reviewUrl.origin === new URL(publicAppUrl()).origin && reviewUrl.pathname === "/website-audit" &&
          reviewUrl.searchParams.get("report") && reviewUrl.searchParams.get("key")) safeSavedReview = reviewUrl.toString();
      } catch { /* Keep invalid or external report links out of scheduled email. */ }
      if (steps.some((step: any) => String(step.body_template || "").includes("{{review_url}}")) && !safeSavedReview) {
        return res.status(409).json({ error: "Prepare the recipient's website review before enrolling them in this sequence." });
      }
      const values: Record<string, string> = {
        business_name: businessName, first_name: firstName, observation: body.observation || "",
        recommendation: body.recommendation || "Place a clear quote or contact action beside the relevant service and make it easy to use on mobile",
        review_url: safeSavedReview,
      };
      const isManagedProspectFollowUp = sequence.name === "Permissioned website review";
      const recipientAsset = isManagedProspectFollowUp ? resolveProspectFollowUpAsset(entity) : null;
      let elapsedHours = 0;
      const rows = steps.map((step: any, index: number) => {
        elapsedHours += Number(step.delay_hours || 0);
        const render = (template: string) => template.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (_m: string, key: string) => values[key] || "");
        // Make the persisted draft match the actual stage sent; re-render at
        // delivery to account for a newer verified design/review or website status.
        const templateOverrides = (sequence.settings?.emailTemplateOverrides || {}) as ProspectEmailOverrides;
        const followUpDraft = isManagedProspectFollowUp
          ? index === 0
            ? renderProspectInitialEmail({ ...entity, name: businessName }, templateOverrides)
            : renderProspectFollowUpStage({ ...entity, name: businessName }, index as 1 | 2 | 3, recipientAsset, templateOverrides)
          : null;
        return {
          enrollment_id: enrollment.id,
          lead_id: body.leadId || null,
          prospect_id: body.prospectId || null,
          recipient,
          channel: step.channel,
          subject: followUpDraft?.subject || render(step.subject_template || "A note from Bennie Studio"),
          body_text: followUpDraft?.body_text || render(step.body_template),
          status: step.requires_approval || index === 0 ? "draft" : "queued",
          scheduled_at: new Date(startAt.getTime() + elapsedHours * 3600000).toISOString(),
          provider_payload: { sequenceId: sequence.id, stepId: step.id, stepOrder: step.step_order, delayHours: step.delay_hours,
            stopOnReply: true, templateId: `${sequence.name} / Step ${step.step_order}`,
            followUpStage: sequence.name === "Permissioned website review" ? (index === 0 ? "INTRO" : `FOLLOW_UP_${index}_OF_3`) : null,
            observation: body.observation || null, reviewUrl: safeSavedReview || null,
            reviewAssetKind: isManagedProspectFollowUp && index === 1 ? recipientAsset?.kind || "portfolio" : null },
        };
      });
      const { data: messages, error: messageError } = await supabaseAdmin.from("sales_messages").insert(rows).select("*");
      if (messageError) {
        await supabaseAdmin.from("outreach_enrollments").update({ status: "stopped", stop_reason: "Draft creation failed; safe to enrol again", next_run_at: null }).eq("id", enrollment.id).eq("status", "pending");
        throw messageError;
      }
      const { error: activationError } = await supabaseAdmin.from("outreach_enrollments").update({ status: "active" }).eq("id", enrollment.id).eq("status", "pending");
      if (activationError) throw activationError;
      await supabaseAdmin.from("deal_stage_events").insert({ lead_id: body.leadId || null, prospect_id: body.prospectId || null, to_stage: "sequence_enrolled", event_type: "automation_enrolled", metadata: { sequenceId: sequence.id } });
      return res.json({ enrollment: { ...enrollment, status: "active" }, messages: messages || [] });
    } catch (error) {
      return res.status(503).json({ error: "Sales operation could not be completed. Please retry." });
    }
  });

}
