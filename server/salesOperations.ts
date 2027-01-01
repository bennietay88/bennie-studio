import {LOCAL_AUTO_VERSION,autoFollowUpCopy,autoCopyHash} from "./localCampaignPolicy.js";
import {EVIDENCE_PACK_VERSION} from "../src/lib/evidenceReplyTemplates.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { resolveManualRecipientEvidence, type ManualRecipientEvidence } from "../src/lib/manualRecipientEvidence.js";
import { z } from "zod";
import {isStudioNurture} from "../src/lib/studioNurture.js";
import { classifyReply, salesEmailPermissionBlockReason, saveOutreachObservation } from "../src/lib/salesAutomation.js";
import { inboundThreadReferences, safeContactGreeting, previewPreparationPath, previewLedProfile, PREVIEW_LED_POLICY, REVIEW_FIRST_POLICY, outreachOffsets as configuredOutreachOffsets, outreachGaps } from "../src/lib/previewLedOutreach.js";
import { PORTFOLIO_URL, renderProspectEmailTemplate, getEditableProspectTemplate, chooseProspectIntroTemplate, renderProspectIntroduction } from "../src/lib/prospectOutreachTemplates.js";
import type { ProspectEmailOverrides, ProspectEmailTemplateKey } from "../src/lib/prospectOutreachTemplates.js";
import { chooseProspectFollowUp, chooseProspectFollowUpTemplate, FOLLOW_UP_TEMPLATE_STAGES, requiredFollowUpAssetKind } from "../src/lib/prospectFollowUpComposer.js";
import { scheduleNoReplyArchive } from "./prospectLifecycle.js";
import { segmentIntroEvidenceError, previewIntroContentError, hasWebsiteProof } from "../src/lib/outreachSegmentation.js";
import { salesPreviewActive } from "../src/lib/prospectPreviewLifetime.js";
import { prepareExperimentCopy } from "../src/lib/outreachExperiments.js";

type Db = Pick<SupabaseClient, "from">;
type Row = Record<string, any>;
const PENDING = ["draft", "approved", "queued"];
const SENT = ["sent", "delivered", "opened", "clicked"];
const STOPPED_CONTACT = ["won", "lost", "closed", "converted", "paid", "meeting", "call_booked", "appointment_booked", "replied"];

export const canManageSalesOperations = (profile: Row | null | undefined) =>
  profile?.status === "active" && (profile.role === "super_admin" || (profile.role === "platform_staff"
    && Array.isArray(profile.staff_permissions) && profile.staff_permissions.includes("sales")));

function checked<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}

export function normalizeSalesEmail(value: unknown): string {
  const text = String(value || "").trim();
  const email = (text.match(/^[^<>]*<([^<>]+)>$/)?.[1] || text).trim().toLowerCase();
  return z.string().email().max(254).safeParse(email).success ? email : "";
}

function safeAuditReviewUrl(value: unknown): string {
  try {
    const url = new URL(String(value || ""));
    const appUrl = new URL(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com");
    const legacy = url.pathname === "/website-audit" && Boolean(url.searchParams.get("report") && url.searchParams.get("key"));
    const shortReview = /^\/review\/[A-Za-z0-9_-]{22}$/.test(url.pathname);
    if (url.protocol !== "https:" || url.origin !== appUrl.origin || (!legacy && !shortReview)) return "";
    return url.toString();
  } catch { return ""; }
}

/** Prefer a persisted, prospect-specific design concept; fall back to an authenticated review.
 * Generic /preview/template links are deliberately excluded: they are not a checked redesign.
 */
export function resolveProspectFollowUpAsset(contact: Row | null | undefined, preferred?: "audit" | "design"): { kind: "design" | "audit"; url: string } | null {
  if (!contact) return null;
  let appOrigin: string;
  try { appOrigin = new URL(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").origin; }
  catch { return null; }
  const check = (raw: unknown, kind: "design" | "audit") => {
    try {
      const url = new URL(String(raw || ""));
      if (url.protocol !== "https:" || url.origin !== appOrigin || url.username || url.password || url.hash) return null;
      if (kind === "design" && !(/^\/preview\/prospect\/[a-zA-Z0-9_-]{8,160}$/.test(url.pathname)
        || /^\/p\/s_[a-zA-Z0-9_-]{20}$/.test(url.pathname))) return null;
      if (kind === "audit" && !((url.pathname === "/website-audit" && url.searchParams.get("report") && url.searchParams.get("key")) || /^\/review\/[A-Za-z0-9_-]{22}$/.test(url.pathname))) return null;
      return { kind, url: url.toString() };
    } catch { return null; }
  };
  const design=check(contact.design_preview_url,"design");
  const audit=check(contact.audit_report_url,"audit")||check(contact.preview_url,"audit");
  return preferred==="audit"?audit:preferred==="design"?design:design||audit;
}

/** Verify the selected report/preview against its persisted, prospect-bound record. */
export async function verifiedStageAsset(db:Db,contact:Row,kind:"audit"|"design",now=Date.now()):Promise<ProspectReviewAsset|null>{
  const asset=resolveProspectFollowUpAsset(contact,kind);
  if(!asset||!contact.id)return null;
  const uri=new URL(asset.url);
  if(kind==="design"){
    const token=uri.pathname.split("/").pop()||"";
    let query=db.from("leads").select("business_id,raw_fields").eq("source","sales_preview");
    query=/^s_[A-Za-z0-9_-]{20}$/.test(token)?query.contains("raw_fields",{previewShareToken:token}):query.eq("preview_id",token);
    const {data:lead}=checked(await query.maybeSingle());
    const raw=lead?.raw_fields||{};
    if(!lead||raw.prospectId!==contact.id||raw.previewBusinessId!==lead.business_id||!raw.previewWebsiteId
      ||(raw.previewShareToken&&raw.previewShareToken!==token)||!salesPreviewActive(raw,now))return null;
    const {data:owner}=checked(await db.from("businesses").select("id,owner_id").eq("id",lead.business_id).maybeSingle());
    if(!owner||owner.owner_id)return null;
    const {data:site}=checked(await db.from("websites").select("id,status,business_id,preview_status").eq("id",raw.previewWebsiteId).eq("business_id",lead.business_id).maybeSingle());
    return site&&["published","draft"].includes(site.status)&&site.preview_status==="ready"?asset:null;
  }
  let q=db.from("async_jobs").select("status,payload,result").eq("job_type","website_audit");
  if(uri.pathname.startsWith("/review/"))q=q.contains("payload",{shareCode:uri.pathname.split("/").pop(),prospectId:contact.id});
  else q=q.eq("id",uri.searchParams.get("report")||"").contains("payload",{reportAccessKey:uri.searchParams.get("key"),prospectId:contact.id});
  const {data:job}=checked(await q.maybeSingle());
  return job?.status==="completed"&&job.result?.report?asset:null;
}
export const BENNIE_STUDIO_PORTFOLIO_URL = PORTFOLIO_URL;

function prospectEmailIdentity(contact: Row) {
  const company = String(contact.name || contact.business_name || "your business").trim();
  const firstName = safeContactGreeting(contact.contact_first_name || contact.contact_name,company);
  const verifiedWebsite = Boolean(contact.website_evidence_source_url && contact.website_verified_at
    && contact.website_verification_method && contact.website_finding && contact.website_verified_by);
  const status = String(contact.website_status || "").toLowerCase().trim();
  const websiteStatus: boolean | "unknown" = !verifiedWebsite ? "unknown"
    : status === "no_website" ? false : ["weak", "average", "strong"].includes(status) ? true : "unknown";
  return { company, firstName, websiteStatus };
}

export type ProspectReviewAsset = { kind: "design" | "audit"; url: string };

/** One editable source of truth for admin previews, queued drafts and actual delivery. */
export function renderProspectFollowUpStage(
  contact: Row, stage: 1 | 2 | 3, asset: ProspectReviewAsset | null = null,
  overrides: ProspectEmailOverrides = {}, policy?: string,
) {
  const { company, firstName, websiteStatus } = prospectEmailIdentity(contact);
  const specificObservation = hasWebsiteProof(contact) ? String(contact.website_finding || "").trim() : "";
  const id = chooseProspectFollowUpTemplate(stage, websiteStatus, policy===REVIEW_FIRST_POLICY?asset?.kind:asset?.kind === "audit" && !specificObservation ? null : asset?.kind, policy) as ProspectEmailTemplateKey;
  const isClose = id === "preview_existing_close" || id === "preview_no_site_close";
  return renderProspectEmailTemplate(id, {
    first_name: firstName, business_name: company, industry: contact.industry,
    asset_url: isClose && asset?.kind !== "design" ? undefined : asset?.url, portfolio_url: PORTFOLIO_URL, specific_observation: specificObservation,
  }, overrides);
}

export function renderProspectInitialEmail(contact: Row, overrides: ProspectEmailOverrides = {}) {
  const { subject, body_text } = renderProspectIntroduction(contact, overrides);
  return { subject, body_text };
}

export function renderProspectFollowUpOne(contact: Row, asset: ProspectReviewAsset | null = null,
  overrides: ProspectEmailOverrides = {}) {
  return renderProspectFollowUpStage(contact, 1, asset, overrides);
}

/** Always read current templates before a due email; edits must affect real delivery. */
export async function loadProspectEmailOverrides(db: Db): Promise<ProspectEmailOverrides> {
  const { data } = checked(await db.from("outreach_sequences").select("settings")
    .eq("name", "Permissioned website review").limit(1).maybeSingle());
  return (data?.settings?.emailTemplateOverrides || {}) as ProspectEmailOverrides;
}

// PostgREST's ilike treats '_' and '%' as wildcards, even in a valid email.
export const exactEmailPattern = (email: string) => email.replace(/[\\%_]/g, "\\$&");

export function salesRecordId(key: string): string {
  const hash = createHash("sha256").update(key).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function isSalesSuppressed(db: Db, email: string): Promise<boolean> {
  const { data } = checked(await db.from("sales_suppressions").select("id")
    .ilike("email", exactEmailPattern(email)).limit(1).maybeSingle());
  return Boolean(data);
}

export async function stopSalesEnrollment(db: Db, id: string, reason: string, now: string) {
  checked(await db.from("outreach_enrollments").update({ status: "stopped", stop_reason: reason, next_run_at: null, updated_at: now })
    .eq("id", id).in("status", ["pending", "active", "paused"]));
  checked(await db.from("sales_messages").update({ status: "cancelled", updated_at: now })
    .eq("enrollment_id", id).in("status", PENDING));
}

export async function suppressSalesRecipient(db: Db, recipient: string, reason: string, source: string, now: string) {
  const email = normalizeSalesEmail(recipient);
  if (!email) throw new Error("INVALID_SALES_RECIPIENT");
  // Do not use onConflict: email: the existing email index is partial.
  // A deterministic primary key makes repeated unsubscribe callbacks idempotent.
  if (!await isSalesSuppressed(db, email)) {
    checked(await db.from("sales_suppressions").upsert({ id: salesRecordId(`suppression:${email}`), email, reason, source }, { onConflict: "id", ignoreDuplicates: true }));
  }
  checked(await db.from("sales_messages").update({ status: "suppressed", updated_at: now })
    .ilike("recipient", exactEmailPattern(email)).eq("direction", "outbound").in("status", PENDING));
  // A suppressed prospect must never remain in the contact-due queue.
  checked(await db.from("prospects").update({ next_follow_up_at: null, updated_at: now })
    .ilike("contact_email", exactEmailPattern(email)));
  const { data } = checked(await db.from("sales_messages").select("enrollment_id,lead_id,prospect_id")
    .ilike("recipient", exactEmailPattern(email)));
  for (const id of new Set((data || []).map((row) => row.enrollment_id).filter(Boolean))) {
    await stopSalesEnrollment(db, id, "Recipient suppressed", now);
  }
  // Do not leave a manual sales reminder asking the operator to contact an opt-out.
  for (const field of ["lead_id", "prospect_id"]) {
    const ids = [...new Set((data || []).map((row) => row[field]).filter(Boolean))];
    if (ids.length) checked(await db.from("sales_tasks").update({ status: "dismissed", updated_at: now })
      .in(field, ids).eq("status", "open").in("task_type", ["follow_up", "reply", "new_lead_response", "call_follow_up"]));
  }
}

/** Late approval must shift later messages relative to the previous actual send. */
export function nextSalesStepAt(message: Row, siblings: Row[], steps: Row[]): number | null {
  const stepFor = (row: Row) => steps.find((step) => step.id === row.provider_payload?.stepId)
    || steps.find((step) => step.step_order === row.provider_payload?.stepOrder);
  const current = stepFor(message);
  if (!current) return null; // Old overwritten metadata needs human review, never guess.
  const earlierSteps = steps.filter((step) => step.step_order < current.step_order);
  if (!earlierSteps.length) return new Date(message.scheduled_at).getTime();
  const earlier = earlierSteps.map((step) => siblings.find((row) => stepFor(row)?.id === step.id));
  if (earlier.some((row) => !row || !SENT.includes(row.status) || !row.sent_at)) return null;
  const latestSend = Math.max(...earlier.map((row) => new Date(row!.sent_at).getTime()));
  const delay = Number(message.provider_payload?.delayHours ?? current.delay_hours);
  if (!Number.isFinite(latestSend) || !Number.isFinite(delay) || delay < 0) return null;
  return Math.max(new Date(message.scheduled_at).getTime(), latestSend + Math.max(1, delay) * 3_600_000);
}

export async function runSalesDelivery(input: {
  db: Db;
  send: (message: Row) => Promise<{ id: string; provider?: string; mailbox?: string; fromAddress?: string; replyToAddress?: string; templateVersion?: string; campaignId?: string }>;
  limit?: number;
  now?: Date;
  messageIds?: string[];
  scope?: "all"|"prospects"|"non-prospects";
  stopOnSharedProviderFailure?: boolean;
  excludeLocalAutomatic?: boolean;
  automaticFollowUpGuard?: (message:Row)=>Promise<{decision:"send"|"defer"|"cancel";reason:string;threadId?:string}>;
}) {
  const { db, send } = input;
  const now = (input.now || new Date()).toISOString();
  const limit = Math.min(100, Math.max(1, input.limit || 40));
  // Inner filters exclude paused sequences before LIMIT, so they cannot starve bookings.
  // Explicit message IDs only scope server-initiated immediate welcome delivery.
  const due = (query: any) => {
    let result = query.in("status", ["approved", "queued"]).eq("direction", "outbound")
      .eq("channel", "email").lte("scheduled_at", now);
    if(input.automaticFollowUpGuard)result=result.contains("provider_payload",{localAutoFollowUp:true}).is("enrollment_id",null);
    if(input.scope==="prospects")result=result.not("prospect_id","is",null).is("lead_id",null);
    if(!input.automaticFollowUpGuard&&(input.excludeLocalAutomatic||input.scope==="prospects"))result=result.not("provider_payload","cs",JSON.stringify({localAutoFollowUp:true}));
    if(input.scope==="non-prospects")result=result.or("prospect_id.is.null,lead_id.not.is.null");
    if (input.messageIds?.length) result = result.in("id", input.messageIds);
    return result.order("scheduled_at").limit(limit);
  };
  const [sequenceResult, standaloneResult] = await Promise.all([
    due(db.from("sales_messages").select("*, outreach_enrollments!inner(status, outreach_sequences!inner(status))")
      .eq("outreach_enrollments.status", "active").eq("outreach_enrollments.outreach_sequences.status", "active")),
    due(db.from("sales_messages").select("*").is("enrollment_id", null)),
  ]);
  const candidates: Row[] = [...(checked(sequenceResult).data || []), ...(checked(standaloneResult).data || [])]
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)).slice(0, limit);
  const result = { processed: candidates.length, sent: 0, suppressed: 0, failed: 0, deliveryBlocked: 0, deferred: 0 };
  for (const candidate of candidates) {
    if(candidate.provider_payload?.localAutoFollowUp===true&&!input.automaticFollowUpGuard)continue;
    if(input.automaticFollowUpGuard&&candidate.provider_payload?.localAutoFollowUp!==true)continue;
    // UPDATE + returned row is the claim. An unsuccessful claim must never send.
    // A database eligibility trigger can reject stale prospect rows before the
    // normal per-message checks run. Retire only these explicit safety rejections
    // so one blocked record cannot abort the whole scheduled sales/funnel cron.
    let message: Row | null = null;
    try {
      const claim = checked(await db.from("sales_messages").update({ status: "sending", attempted_at: now, updated_at: now })
        .eq("id", candidate.id).in("status", ["approved", "queued"]).select("*").maybeSingle());
      message = claim.data;
    } catch (error: any) {
      const code = String(error?.code || "");
      const reason = String(error?.message || "");
      if (code === "P0001" && ["prospect is not eligible for outreach", "recipient is suppressed"].includes(reason)) {
        const suppressed = reason === "recipient is suppressed";
        checked(await db.from("sales_messages").update({
          status: suppressed ? "suppressed" : "draft",
          error: suppressed
            ? "Recipient is suppressed; delivery skipped."
            : "Prospect is no longer eligible; review contact details and recipient permission before any further send.",
          updated_at: now,
        }).eq("id", candidate.id).in("status", ["approved", "queued"]));
        if (suppressed) result.suppressed++;
        else result.deliveryBlocked++;
        continue;
      }
      throw error;
    }
    if (!message) continue;
    const release = async (updates: Row) => checked(await db.from("sales_messages")
      .update({ ...updates, updated_at: now }).eq("id", message.id).eq("status", "sending"));
    let deliveryAttempted = false;
    try {
      // Direct prospect follow-ups are manual-only. Never let a legacy queued
      // message (or an approved draft) be dispatched by the scheduled worker.
      if (message.provider_payload?.directProspectFollowUp && !(input.automaticFollowUpGuard&&message.provider_payload?.localAutoFollowUp===true)) {
        await release({ status: "draft", error: "Manual review and send required; automatic follow-ups are disabled." });
        result.deferred++;
        continue;
      }
      const email = normalizeSalesEmail(message.recipient);
      if (!email) throw new Error("INVALID_SALES_RECIPIENT");
      if (!message.prospect_id && !message.lead_id) {
        await release({ status: "draft", error: "Missing prospect or lead attribution; manual reconciliation required." });
        result.deliveryBlocked++;
        continue;
      }
      if (await isSalesSuppressed(db, email)) {
        await release({ status: "suppressed", error: "Recipient is on the suppression list" });
        result.suppressed++;
        continue;
      }
      if (!message.enrollment_id && (message.prospect_id || message.lead_id)) {
        const table = message.prospect_id ? "prospects" : "leads";
        const id = message.prospect_id || message.lead_id;
        const { data: contact } = checked(await db.from(table).select("*").eq("id", id).maybeSingle());
        if (!contact || contact.deleted_at || contact.archived_at || (input.automaticFollowUpGuard&&normalizeSalesEmail(contact.contact_email)!==email) || contact.outreach_exhausted_at || [contact.status, contact.outreach_status].some((state) =>
          ["won", "lost", "closed", "converted", "paid", "unsubscribed", "replied", "call_booked"].includes(String(state || "").toLowerCase()))) {
          await release({ status: "cancelled", error: "Contact is closed or unavailable" });
          result.deferred++;
          continue;
        }
        const permissionBlockReason = message.channel === "email" && !message.reply_to_message_id
          ? salesEmailPermissionBlockReason(contact, new Date(now)) : null;
        if (permissionBlockReason) {
          await release({ status: "draft", error: `Recipient permission review required: ${permissionBlockReason}` });
          result.deliveryBlocked++;
          continue;
        }
        if ((message.provider_payload?.directProspectFollowUp || message.provider_payload?.directAuditFollowUp)
          && message.prospect_id) {
          const { data: activeEnrollment } = checked(await db.from("outreach_enrollments").select("id")
            .eq("prospect_id", message.prospect_id).in("status", ["pending", "active", "paused"])
            .limit(1).maybeSingle());
          if (activeEnrollment) {
            await release({ status: "cancelled", error: "Replaced by managed prospect follow-up sequence" });
            result.deferred++;
            continue;
          }
          const { data: reply } = checked(await db.from("sales_messages").select("id")
            .eq("prospect_id", message.prospect_id).eq("direction", "inbound")
            .limit(1).maybeSingle());
          if (reply) {
            await release({ status: "cancelled", error: "Prospect replied before the scheduled follow-up" });
            result.deferred++;
            continue;
          }
          const stage = Number(message.provider_payload?.directStage || 1);
          if (!Number.isInteger(stage) || stage < 1 || stage > outreachGaps(message.provider_payload?.outreachPolicy,message.provider_payload?.outreachOffsets).length) {
            await release({ status: "cancelled", error: "Invalid direct follow-up stage" });
            result.deferred++;
            continue;
          }
          if (stage > 1) {
            const { data: siblings } = checked(await db.from("sales_messages").select("*")
              .eq("prospect_id", message.prospect_id).eq("direction", "outbound"));
            const preceding = (siblings || []).find((row: Row) =>
              row.provider_payload?.directCampaignId === message.provider_payload?.directCampaignId
              && Number(row.provider_payload?.directStage) === stage - 1);
            if (!preceding || !SENT.includes(preceding.status) || !preceding.sent_at) {
              await release({ status: "draft", error: "The previous direct follow-up must be successfully sent first." });
              result.deliveryBlocked++;
              continue;
            }
            const nextAt = new Date(preceding.sent_at).getTime() + outreachGaps(message.provider_payload?.outreachPolicy,message.provider_payload?.outreachOffsets)[stage-1] * 86_400_000;
            if (nextAt > new Date(now).getTime()) {
              await release({ status: candidate.status, scheduled_at: new Date(nextAt).toISOString() });
              result.deferred++;
              continue;
            }
          }
          // Prepare stage-specific copy at the moment of delivery: a later saved
          // concept/review replaces the portfolio fallback without inventing audit findings.
          if(message.provider_payload?.localAutoFollowUp!==true){
          const directPolicy=message.provider_payload?.outreachPolicy;
          const required=requiredFollowUpAssetKind(directPolicy,stage as 1|2|3);
          const asset=required?await verifiedStageAsset(db,contact,required,new Date(now).getTime()):directPolicy===REVIEW_FIRST_POLICY?null:resolveProspectFollowUpAsset(contact);
          if(required&&!asset){await release({status:"draft",error:"Required "+required+" is missing, expired or unverified. Prepare it before approving this follow-up."});result.deliveryBlocked++;continue;}
          const overrides = await loadProspectEmailOverrides(db);
          const prepared = renderProspectFollowUpStage(contact, stage as 1 | 2 | 3, asset, overrides,directPolicy);
          if(required&&asset&&!prepared.body_text.includes(asset.url)){await release({status:"draft",error:"Required asset link missing from template."});result.deliveryBlocked++;continue;}
          checked(await db.from("sales_messages").update({
            ...prepared,
            provider_payload: { ...message.provider_payload, reviewAssetKind: asset?.kind || (stage === 1 && directPolicy!==REVIEW_FIRST_POLICY ? "portfolio" : null),
              reviewAssetUrl: asset?.url || (stage === 1 && directPolicy!==REVIEW_FIRST_POLICY ? previewLedProfile(contact.industry).portfolioUrl : null) }, updated_at: now,
          }).eq("id", message.id).eq("status", "sending"));
          Object.assign(message, prepared, { provider_payload: {
            ...message.provider_payload, reviewAssetKind: asset?.kind || (stage === 1 && directPolicy!==REVIEW_FIRST_POLICY ? "portfolio" : null),
            reviewAssetUrl: asset?.url || (stage === 1 && directPolicy!==REVIEW_FIRST_POLICY ? BENNIE_STUDIO_PORTFOLIO_URL : null),
          } });
          }
        }
      }
      if (message.enrollment_id) {
        const { data: enrollment } = checked(await db.from("outreach_enrollments").select("*, outreach_sequences(status,audience_type,name,settings)")
          .eq("id", message.enrollment_id).maybeSingle());
        if (!enrollment || enrollment.status !== "active" || enrollment.outreach_sequences?.status !== "active") {
          await release({ status: candidate.status });
          result.deferred++;
          continue;
        }
        const table = enrollment.lead_id ? "leads" : "prospects";
        const { data: contact } = checked(await db.from(table).select("*")
          .eq("id", enrollment.lead_id || enrollment.prospect_id).maybeSingle());
        const { data: siblings } = checked(await db.from("sales_messages").select("*").eq("enrollment_id", enrollment.id));
        const sequence = enrollment.outreach_sequences || {};
        if(isStudioNurture({...sequence,id:enrollment.sequence_id})){
          // No queued send, cross-tenant recipient, changed address or withdrawn consent.
          if(!enrollment.lead_id||message.lead_id!==enrollment.lead_id||!contact||contact.business_id!==null||normalizeSalesEmail(contact.email)!==email||candidate.status!=="approved"||salesEmailPermissionBlockReason(contact,new Date(now))){
            await release({status:"draft",error:"Studio nurture requires current bound permission and individual approval."});result.deliveryBlocked++;continue;
          }
        }
        const isColdSales = sequence.audience_type === "cold" || sequence.name === "Permissioned website review";
        const permissionBlockReason = isColdSales && message.channel === "email" && !message.reply_to_message_id && contact
          ? salesEmailPermissionBlockReason(contact, new Date(now)) : null;
        if (permissionBlockReason) {
          await release({ status: "draft", error: `Recipient permission review required: ${permissionBlockReason}` });
          result.deliveryBlocked++;
          continue;
        }
        const replied = (siblings || []).some((row) => row.direction === "inbound" || row.status === "replied");
        if (!contact || contact.outreach_exhausted_at || replied || [contact.status, contact.outreach_status].some((status) => STOPPED_CONTACT.includes(String(status).toLowerCase()))) {
          await stopSalesEnrollment(db, enrollment.id, replied ? "Reply received" : "Contact no longer needs automated outreach", now);
          await release({ status: "cancelled" });
          result.deferred++;
          continue;
        }
        const { data: steps } = checked(await db.from("outreach_sequence_steps").select("*").eq("sequence_id", enrollment.sequence_id));
        const next = nextSalesStepAt(message, (siblings || []).filter((row) => row.direction === "outbound"), steps || []);
        if (next === null || next > new Date(now).getTime()) {
          await release({ status: candidate.status, ...(next !== null ? { scheduled_at: new Date(next).toISOString() } : {}) });
          result.deferred++;
          continue;
        }
        if (enrollment.outreach_sequences?.name === "Permissioned website review") {
          const step = Number(message.provider_payload?.stepOrder);
          if (step >= 2 && step <= 4) {
            // Keep managed cold-sequence follow-ups available for review only.
            // All prospect follow-up sends now require an explicit operator action.
            await release({ status: "draft", error: "Manual review and send required; automatic follow-ups are disabled." });
            result.deferred++;
            continue;
          }
          if (step < 1 || step > 4 || !Number.isInteger(step)) {
            await stopSalesEnrollment(db, enrollment.id, "Unexpected prospect follow-up stage", now);
            await release({ status: "cancelled", error: "Unexpected prospect follow-up stage" });
            result.deferred++;
            continue;
          }
          if (step >= 2) {
            const asset = resolveProspectFollowUpAsset(contact);
            const prepared = renderProspectFollowUpStage(contact, (step - 1) as 1 | 2 | 3, asset,
              (enrollment.outreach_sequences?.settings?.emailTemplateOverrides || {}) as ProspectEmailOverrides);
            checked(await db.from("sales_messages").update({
              ...prepared, provider_payload: { ...message.provider_payload,
                reviewAssetKind: step === 2 ? asset?.kind || "portfolio" : null,
                reviewAssetUrl: step === 2 ? asset?.url || BENNIE_STUDIO_PORTFOLIO_URL : null }, updated_at: now,
            }).eq("id", message.id).eq("status", "sending"));
            Object.assign(message, prepared, { provider_payload: {
              ...message.provider_payload, reviewAssetKind: step === 2 ? asset?.kind || "portfolio" : null,
              reviewAssetUrl: step === 2 ? asset?.url || BENNIE_STUDIO_PORTFOLIO_URL : null,
            } });
          }
        }
      }
      // Retire unversioned prospect copy only when the current library is active.
      // Run suppression, contact closure and sequence checks first.
      if(message.prospect_id&&!message.lead_id&&!message.reply_to_message_id&&!message.provider_payload?.localAutoFollowUp&&(message.provider_payload?.evidencePackVersion!==EVIDENCE_PACK_VERSION||!message.provider_payload?.templateRevision)){
        const {data:activeLibrary}=checked(await db.from("outreach_sequences").select("settings").eq("name","Permissioned website review").limit(1).maybeSingle());
        if(activeLibrary?.settings?.evidencePackVersion===EVIDENCE_PACK_VERSION){
          await release({status:"draft",error:"Historical prospect draft requires regeneration and review using the current template."});result.deliveryBlocked++;continue;
        }
      }
      // Re-rendered templates may require evidence or a manual recommendation.
      // Never submit unresolved placeholders, even for a previously approved message.
      if (/\{\{|\}\}|\[[^\]\n]{3,}\]/.test(String(message.subject||"")+"\n"+String(message.body_text||""))) {
        await release({status:"draft",error:"Complete unresolved template fields before approving delivery."});
        result.deliveryBlocked++;
        continue;
      }
      if(input.automaticFollowUpGuard){
        const gate=await input.automaticFollowUpGuard(message);
        if(gate.decision!=="send"||!gate.threadId){
          await release({status:gate.decision==="cancel"?"cancelled":candidate.status,error:gate.reason});result.deferred++;
          if(gate.decision==="cancel")checked(await db.from("sales_messages").update({status:"cancelled",error:gate.reason,updated_at:now}).eq("prospect_id",message.prospect_id).contains("provider_payload",{localAutoFollowUp:true,directCampaignId:message.provider_payload.directCampaignId,localAutoPolicyId:message.provider_payload.localAutoPolicyId}).in("status",PENDING));
          if(gate.decision==="defer")break;
          continue;
        }
        message.provider_payload={...message.provider_payload,localThreadId:gate.threadId};
      }
      let receipt: { id: string; provider?: string; mailbox?: string; fromAddress?: string; replyToAddress?: string; templateVersion?: string; campaignId?: string };
      try {
        deliveryAttempted = true;
        receipt = await send({ ...message, recipient: email });
        if (!receipt.id) throw new Error("MISSING_DELIVERY_RECEIPT");
      } catch (error: any) {
        const code = String(error?.message || "EMAIL_DELIVERY_FAILED");
        const blocked = code === "RESEND_CONFIG_ERROR";
        const rejected = ["RESEND_AUTH_REJECTED", "RESEND_SENDER_REJECTED"].includes(code);
        await release({ status: blocked ? candidate.status : "failed", delivery_state: blocked ? "unknown" : rejected ? "failed" : "uncertain",
          delivery_uncertainty_reason: blocked || rejected ? null : "The provider outcome could not be confirmed. Check provider logs before any retry.",
          error: ["RESEND_CONFIG_ERROR", "RESEND_AUTH_REJECTED", "RESEND_SENDER_REJECTED", "EMAIL_RATE_LIMITED", "EMAIL_DELIVERY_FAILED"].includes(code)
            ? code : "EMAIL_DELIVERY_UNCERTAIN" });
        blocked ? result.deliveryBlocked++ : result.failed++;
        // Do not consume unattempted local jobs during a shared outage or uncertain receipt.
        if(input.stopOnSharedProviderFailure && !["EMAIL_RECIPIENT_REJECTED","CONTACT_SUPPRESSED","LOCAL_RECIPIENT_CHANGED"].includes(code)) break;
        continue;
      }
      // A provider success followed by a database failure stays 'sending'. Never
      // automatically retry an uncertain send beyond the provider's 24h window.
      await release({ status: "sent", sent_at: now, provider_message_id: receipt.id,
        provider_name: receipt.provider || "resend", provider_mailbox: receipt.mailbox || null,
        from_address: receipt.fromAddress || null, reply_to_address: receipt.replyToAddress || null,
        provider_accepted_at: now, delivery_state: "delivery_unconfirmed",
        delivery_uncertainty_reason: "Provider accepted the message; no receiving-server confirmation has been recorded.",
        template_version: receipt.templateVersion || message.template_version || null,
        campaign_id: receipt.campaignId || message.campaign_id || null, error: null });
      result.sent++;
      if (message.prospect_id && message.provider_payload?.directProspectFollowUp) {
        const stage = Number(message.provider_payload.directStage);
        const campaign = String(message.provider_payload.directCampaignId || "");
        const { data: siblings } = checked(await db.from("sales_messages").select("*")
          .eq("prospect_id", message.prospect_id).eq("direction", "outbound"));
        const gaps=outreachGaps(message.provider_payload?.outreachPolicy,message.provider_payload?.outreachOffsets);
        if (stage < gaps.length) {
          const following = (siblings || []).find((row: Row) => row.provider_payload?.directCampaignId === campaign
            && Number(row.provider_payload?.directStage) === stage + 1);
          if (following && following.status === "draft") {
            const gapDays = gaps[stage];
            checked(await db.from("sales_messages").update({
              status: "queued", scheduled_at: new Date(new Date(now).getTime() + gapDays * 86_400_000).toISOString(),
              error: null, updated_at: now,
            }).eq("id", following.id).eq("status", "draft"));
          }
          checked(await db.from("prospects").update({
            outreach_status: "contacted",
            next_follow_up_at: new Date(new Date(now).getTime() + gaps[stage] * 86_400_000).toISOString(),
            updated_at: now,
          }).eq("id", message.prospect_id).in("outreach_status", ["not_started", "queued", "contacted"]));
        } else {
          const { data: reply } = checked(await db.from("sales_messages").select("id")
            .eq("prospect_id", message.prospect_id).eq("direction", "inbound").limit(1).maybeSingle());
          if (!reply) await scheduleNoReplyArchive(db, message.prospect_id, now);
        }
      }
      if (message.enrollment_id) {
        const { data: remaining } = checked(await db.from("sales_messages").select("id,scheduled_at")
          .eq("enrollment_id", message.enrollment_id).eq("direction", "outbound")
          .in("status", [...PENDING, "sending", "failed"]).order("scheduled_at").limit(1));
        const completed = !remaining?.length;
        checked(await db.from("outreach_enrollments").update({
          current_step: Number(message.provider_payload?.stepOrder || 0),
          next_run_at: remaining?.[0]?.scheduled_at || null,
          ...(completed ? { status: "completed" } : {}), updated_at: now,
        }).eq("id", message.enrollment_id).eq("status", "active"));
        if (message.prospect_id && String(message.provider_payload?.sequenceId || "")) {
          const isFinalFollowUp = completed && Number(message.provider_payload?.stepOrder) === 4
            && message.provider_payload?.followUpStage === "FOLLOW_UP_3_OF_3";
          if (isFinalFollowUp) {
            const { data: reply } = checked(await db.from("sales_messages").select("id")
              .eq("prospect_id", message.prospect_id).eq("direction", "inbound").limit(1).maybeSingle());
            if (!reply) {
              await scheduleNoReplyArchive(db, message.prospect_id, now);
              checked(await db.from("sales_messages").update({ status: "cancelled", updated_at: now,
                error: "Prospect sequence exhausted without reply" })
                .eq("prospect_id", message.prospect_id).is("enrollment_id", null)
                .in("status", PENDING));
            }
          } else if (!completed) {
            checked(await db.from("prospects").update({
              outreach_status: "contacted", next_follow_up_at: remaining?.[0]?.scheduled_at || null, updated_at: now,
            }).eq("id", message.prospect_id).in("outreach_status", ["not_started", "queued", "contacted"]));
          }
        }
      }
    } catch {
      // Read errors fail closed but may safely retry before any provider acceptance.
      if (!deliveryAttempted) {
        await release({ status: candidate.status, error: "Safety checks unavailable; no email was sent." }).catch(() => undefined);
      }
      // Leave an accepted/uncertain send for operational review.
      result.deliveryBlocked++;
      if(input.stopOnSharedProviderFailure)break;
    }
  }
  return result;
}

export function deliveryStatus(current: string, incoming: string): string {
  const terminal = ["cancelled", "suppressed", "complained", "bounced", "failed", "replied"];
  if (terminal.includes(current)) return current;
  if (terminal.includes(incoming)) return incoming;
  const ranks = ["draft", "approved", "queued", "sending", "sent", "delivered", "opened", "clicked"];
  return ranks.indexOf(incoming) > ranks.indexOf(current) ? incoming : current;
}

export async function recordSalesDeliveryEvent(db: Db, event: Row, now: string) {
  const states: Record<string, string> = { "email.sent": "provider_accepted", "email.delivered": "delivery_confirmed", "email.opened": "engagement_only", "email.clicked": "engagement_only", "email.bounced": "bounced", "email.complained": "complained", "email.suppressed": "rejected", "email.failed": "failed" };
  const state = states[event.type];
  if (!state || !event.data?.email_id) return;
  const { data: matchedMessage } = checked(await db.from("sales_messages").select("*")
    .eq("provider_message_id", event.data.email_id).eq("direction", "outbound").maybeSingle());
  let message = matchedMessage;
  const tags = event.data.tags;
  const taggedId = Array.isArray(tags) ? tags.find((tag: Row) => tag.name === "sales_message_id")?.value : tags?.sales_message_id;
  if (!message && typeof taggedId === "string" && /^[0-9a-f-]{36}$/i.test(taggedId)) {
    const { data: tagged } = checked(await db.from("sales_messages").select("*").eq("id", taggedId).eq("direction", "outbound").maybeSingle());
    const recipients = (Array.isArray(event.data.to) ? event.data.to : [event.data.to]).map(normalizeSalesEmail);
    if (tagged && recipients.includes(normalizeSalesEmail(tagged.recipient)) && (!tagged.provider_message_id || tagged.provider_message_id === event.data.email_id)) message = tagged;
  }
  const provider = String(event.type || "").startsWith("email.") ? "resend" : "unknown";
  const providerEventId = String(event.id || event.event_id || "");
  const eventKey = providerEventId || `${event.type}:${event.data.email_id}:${event.created_at || now}:${JSON.stringify(event.data).slice(0, 500)}`;
  checked(await db.from("sales_email_provider_events").upsert({
    provider, event_key: eventKey, provider_event_id: providerEventId || null,
    event_type: event.type, provider_message_id: event.data.email_id,
    message_id: message?.id || null, prospect_id: message?.prospect_id || null,
    lead_id: message?.lead_id || null, occurred_at: event.created_at || now,
    match_method: message ? (matchedMessage ? "provider_message_id" : "verified_message_tag") : "unmatched",
    event_payload: event.data || {},
  }, { onConflict: "provider,event_key", ignoreDuplicates: true }));

  // A signed provider event is direct evidence about the actual recipient even
  // when its message ID/tag cannot be reconciled to a CRM row. Never let a
  // correlation failure make a permanent bounce or complaint contactable again.
  // Transient and undetermined bounces are recorded but are not global opt-outs.
  const bounceType = String(event.data?.bounce?.type || "").toLowerCase();
  const suppressionReason = state === "complained" || state === "rejected"
    ? (state === "complained" ? "complained" : "bounced")
    : state === "bounced" && bounceType === "permanent" ? "bounced" : null;
  if (suppressionReason) {
    const eventRecipients: string[] = (Array.isArray(event.data?.to) ? event.data.to : [event.data?.to])
      .map((recipient: unknown) => normalizeSalesEmail(recipient)).filter((recipient: string) => Boolean(recipient));
    const recipients: string[] = eventRecipients.length
      ? [...new Set<string>(eventRecipients)]
      : (message?.recipient ? [normalizeSalesEmail(message.recipient)] : []);
    for (const recipient of recipients) {
      if (recipient) await suppressSalesRecipient(db, recipient, suppressionReason, "resend_webhook", now);
    }
  }
  if (!message) return;
  const rfcMessageId = String(event.data.message_id || "").replace(/[<>]/g, "").trim();
  if (rfcMessageId && !/[\r\n\s]/.test(rfcMessageId)) {
    checked(await db.from("sales_messages").update({ provider_payload: { ...(message.provider_payload || {}), rfcMessageId }, updated_at: now }).eq("id", message.id));
  }
  if (state === "engagement_only") return;
  // Opens and clicks are engagement signals, never proof of recipient-server acceptance.
  // Keep engagement status separate from provider delivery evidence.
  const rank: Record<string, number> = { unknown: 0, provider_accepted: 1, delivery_unconfirmed: 1, delivery_confirmed: 2, bounced: 3, complained: 4, rejected: 3, failed: 3, uncertain: 1 };
  const current = String(message.delivery_state || "unknown");
  const terminal = ["bounced", "complained", "rejected", "failed"];
  const nextState = terminal.includes(current) ? current
    : terminal.includes(state) ? state : (rank[state] || 0) >= (rank[current] || 0) ? state : current;
  const eventAt = event.created_at || now;
  const fields: Row = { delivery_state: nextState, last_provider_event: event.type, updated_at: now };
  if (state === "provider_accepted") fields.provider_accepted_at = message.provider_accepted_at || eventAt;
  if (state === "delivery_confirmed") fields.delivery_confirmed_at = message.delivery_confirmed_at || eventAt;
  if (state === "bounced") fields.bounced_at = eventAt;
  if (state === "complained") fields.complained_at = eventAt;
  // Late acceptance events must never erase established delivery or terminal evidence.
  if (nextState === "delivery_confirmed" || terminal.includes(nextState)) fields.delivery_uncertainty_reason = null;
  else if (nextState === "provider_accepted") fields.delivery_uncertainty_reason = "Provider accepted the message; downstream delivery is not confirmed.";
  checked(await db.from("sales_messages").update(fields).eq("id", message.id));
  if (["bounced", "complained", "rejected"].includes(state)) {
    // Preserve the provider outcome for support diagnostics without exposing it in an email.
    const reason = String(event.data?.bounce?.message || event.data?.bounce?.reason || event.data?.reason || "").slice(0, 500);
    if (reason) checked(await db.from("sales_messages").update({ error: reason, updated_at: now }).eq("id", message.id));
  }
}

export async function reconcileSalesReply(db:Db,inboundId:string,outboundId:string,actorId:string,evidence:string,now:string) {
  const {data: inbound}=checked(await db.from("sales_messages").select("*").eq("id",inboundId).eq("direction","inbound").eq("channel","email").maybeSingle());
  if(!inbound?.provider_message_id || !inbound.sent_at || !normalizeSalesEmail(inbound.recipient)) throw new Error("RECONCILIATION_INVALID_INBOUND");
  return recordSalesReply(db,{provider:inbound.provider_payload?.provider||inbound.provider_name||"resend",created_at:inbound.sent_at,data:{email_id:inbound.provider_message_id,from:inbound.recipient,subject:inbound.subject}},async()=>String(inbound.body_text||""),now,{inboundId,outboundId,actorId,evidence});
}

export async function recordSalesReply(db: Db, event: Row, getBody: () => Promise<string>, now: string, manual?: {inboundId:string;outboundId:string;actorId:string;evidence:string}) {
  const sender = normalizeSalesEmail(event.data?.from);
  if (!sender || !event.data?.email_id) throw new Error("INVALID_REPLY_EVENT");
  // Match only with provider thread identifiers. Sender recency is not identity evidence.
  const references = inboundThreadReferences(event.data || {});
  let prior: Row | null = null;
  for (const referenceId of references) {
    const { data } = checked(await db.from("sales_messages").select("*")
      .eq("provider_message_id", referenceId).eq("direction", "outbound").ilike("recipient", exactEmailPattern(sender)).limit(2));
    if (data?.length === 1 && normalizeSalesEmail(data[0].recipient) === sender) { prior = data[0]; break; }
    const { data: rfcMatches } = checked(await db.from("sales_messages").select("*").eq("direction", "outbound").contains("provider_payload", { rfcMessageId: referenceId }).ilike("recipient", exactEmailPattern(sender)).limit(2));
    if (rfcMatches?.length === 1) { prior = rfcMatches[0]; break; }
  }
  // Hostinger receives RFC Message-ID values while Resend may expose a different API ID.
  // A unique exact sender + original subject match with an explicit reply reference is
  // a candidate for operator review, not automatic thread attribution.
  const key = `${String(event.provider || "resend")}:inbound:${event.data.email_id}`;
  const { data: existing } = checked(await db.from("sales_messages").select("*")
    .eq(manual ? "id" : "idempotency_key", manual?.inboundId || key).maybeSingle());
  if (manual) {
    if(!existing || existing.direction!=="inbound" || existing.channel!=="email" || normalizeSalesEmail(existing.recipient)!==sender || existing.provider_message_id!==event.data.email_id || (existing.reply_to_message_id && existing.reply_to_message_id!==manual.outboundId) || manual.evidence.trim().length<12) throw new Error("RECONCILIATION_CONFLICT");
    const {data: selected}=checked(await db.from("sales_messages").select("*").eq("id",manual.outboundId).eq("direction","outbound").maybeSingle());
    if(!selected || selected.channel!=="email" || normalizeSalesEmail(selected.recipient)!==sender || !selected.sent_at || !(Date.parse(selected.sent_at)<=Date.parse(existing.sent_at)) || !(selected.prospect_id||selected.lead_id)) throw new Error("RECONCILIATION_INVALID_CANDIDATE");
    prior=selected;
  }
  // Repeated callbacks can omit headers; retain a previously verified link.
  if (existing?.reply_to_message_id) {
    const { data: linked } = checked(await db.from("sales_messages").select("*").eq("id",existing.reply_to_message_id).eq("direction","outbound").maybeSingle());
    if(linked && normalizeSalesEmail(linked.recipient)===sender)prior=linked;
  }
  let text = existing?.body_text || "";
  const missingBody = !text || /^\[(?:Hostinger email received|Reply received but body retrieval failed|Reply body unavailable)/i.test(text.trim());
  if (missingBody) {
    try { text = (await getBody()).slice(0, 50_000); }
    catch { text = "[Reply received but body retrieval failed. Review this message in the provider inbox before responding.]"; }
  }
  const replyText = text.split(/\n(?:On [\s\S]{0,500}?wrote:|[- ]*Original Message[- ]*|>)/i)[0].trim();
  // The quoted subject is not the recipient's buying intent. Only automated
  // notification subjects are allowed to override classification of new text.
  const subjectIntent=classifyReply(String(event.data.subject || ""));
  const unavailable=!replyText || /^\[(?:Hostinger email received|Reply received but body retrieval failed|Reply body unavailable)/i.test(replyText);
  const classification = missingBody || !existing?.classification || ["unknown","manual_review"].includes(existing.classification)
    ? (["automatic_reply","delivery_notification"].includes(subjectIntent) ? subjectIntent : unavailable ? "manual_review" : classifyReply(replyText))
    : existing.classification;
  const automatic = ["automatic_reply", "delivery_notification"].includes(classification);
  const attribution = prior ? (manual || existing?.provider_payload?.attribution==="operator_confirmed" ? "operator_confirmed" : "provider_thread_reference") : "unmatched";
  const replyMetadata={...existing?.provider_payload,...(event.data?.provider_payload&&typeof event.data.provider_payload==="object"?event.data.provider_payload:{}),attribution,references:references.length?references:existing?.provider_payload?.references||[],provider:event.provider||"resend",...(manual?{reconciledBy:manual.actorId,reconciliationEvidence:manual.evidence,reconciledAt:now}:{})};
  if (!existing) checked(await db.from("sales_messages").upsert({
    id: salesRecordId(key), idempotency_key: key, enrollment_id: prior?.enrollment_id || null,
    prospect_id: prior?.prospect_id || null, lead_id: prior?.lead_id || null,
    direction: "inbound", channel: "email", recipient: sender,
    subject: String(event.data.subject || "Inbound email").slice(0, 500), body_text: text,
    status: "replied", sent_at: event.created_at || now, provider_message_id: event.data.email_id,
    reply_to_message_id: prior?.id || null, classification,
    provider_payload: replyMetadata,
  }, { onConflict: "idempotency_key", ignoreDuplicates: true }));
  if (existing && (missingBody || prior)) {
    const update=db.from("sales_messages").update({ body_text: text, classification,
      ...(prior ? { prospect_id: prior.prospect_id || null, lead_id: prior.lead_id || null, enrollment_id: prior.enrollment_id || null, reply_to_message_id: prior.id, provider_payload: replyMetadata } : {}), updated_at: now }).eq("id", existing.id);
    const result=checked(await (existing.reply_to_message_id ? update.eq("reply_to_message_id",existing.reply_to_message_id) : update.is("reply_to_message_id",null)).select("id").maybeSingle());
    if(!result.data)throw new Error("RECONCILIATION_CONFLICT");
  }

  // A clear opt-out is actionable even without thread correlation. Never wait
  // for an operator to identify which campaign the sender originally received.
  if (classification === "unsubscribe" || classification === "not_interested") {
    await suppressSalesRecipient(db, sender, classification === "unsubscribe" ? "opt_out" : "manual", "reply_classification", now);
  }

  if (!prior) {
    const originalSubject = String(event.data.subject || "").replace(/^\s*re:\s*/i, "").trim();
    const candidateIds: string[] = [];
    if (/^\s*re:/i.test(String(event.data.subject || "")) && originalSubject) {
      const { data: candidates } = checked(await db.from("sales_messages").select("id,subject,recipient").eq("direction", "outbound").eq("channel", "email").ilike("recipient", exactEmailPattern(sender)).eq("subject", originalSubject).not("sent_at", "is", null).limit(5));
      candidateIds.push(...(candidates || []).map((row: Row) => String(row.id)));
    }
    const { data: senderMessages } = checked(await db.from("sales_messages").select("enrollment_id")
      .ilike("recipient", exactEmailPattern(sender)).not("enrollment_id", "is", null));
    for (const id of new Set((senderMessages || []).map((row) => row.enrollment_id))) {
      await stopSalesEnrollment(db, id, automatic ? "Unmatched automated reply requires review" : "Unmatched human reply requires reconciliation", now);
    }
    // The inbound address is known even though its thread is not. Cancel pending
    // sends to that exact address to avoid sending over an unresolved response.
    checked(await db.from("sales_messages").update({ status: "cancelled", error: "Inbound message requires manual thread reconciliation.", updated_at: now })
      .ilike("recipient", exactEmailPattern(sender)).eq("direction", "outbound").in("status", PENDING));
    checked(await db.from("sales_tasks").upsert({
      id: salesRecordId(`reply-reconcile:${event.data.email_id}`),
      title: "Reconcile unmatched inbound email", task_type: "reply_reconciliation", priority: "high", due_at: now,
      metadata: { messageId: event.data.email_id, sender, classification, provider: event.provider || "resend", candidateMessageIds: candidateIds },
    }, { onConflict: "id", ignoreDuplicates: true }));
    return { matched: false, classification };
  }

  if(manual) checked(await db.from("sales_tasks").update({status:"dismissed",updated_at:now}).eq("task_type","reply_reconciliation").eq("status","open").contains("metadata",{messageId:event.data.email_id}));
  // Any linked inbound message pauses that contact's pending outreach. Automated
  // provider notifications are retained for review but never count as positive replies.
  if (prior.enrollment_id) await stopSalesEnrollment(db, prior.enrollment_id, automatic ? "Automated response received" : "Reply received", now);
  if (!automatic) {
    const { data: related } = checked(await db.from("sales_messages").select("enrollment_id")
      .ilike("recipient", exactEmailPattern(sender)).not("enrollment_id", "is", null));
    for (const id of new Set((related || []).map((row) => row.enrollment_id))) await stopSalesEnrollment(db, id, "Reply received", now);
  }
  if (prior.prospect_id) {
    checked(await db.from("sales_messages").update({ status: "cancelled", updated_at: now })
      .eq("prospect_id", prior.prospect_id).contains("provider_payload", { followUpForMessageId: prior.id }).in("status", PENDING));
    checked(await db.from("sales_messages").update({ status: "cancelled", updated_at: now })
      .eq("prospect_id", prior.prospect_id).contains("provider_payload", { directProspectFollowUp: true }).in("status", PENDING));
    checked(await db.from("sales_tasks").update({ status: "dismissed", updated_at: now })
      .eq("prospect_id", prior.prospect_id).eq("status", "open").eq("task_type", "follow_up"));
    if (classification === "unsubscribe" || classification === "not_interested") {
      checked(await db.from("prospects").update({ outreach_status: "lost", next_follow_up_at: null, outreach_exhausted_at: now, updated_at: now }).eq("id", prior.prospect_id).in("outreach_status", ["not_started", "queued", "contacted", "replied"]));
    } else if (!automatic) {
      const { data: prospect } = checked(await db.from("prospects").select("id,outreach_exhausted_at").eq("id", prior.prospect_id).maybeSingle());
      checked(await db.from("prospects").update({ outreach_status: "replied", next_follow_up_at:null, updated_at: now,
        ...(prospect?.outreach_exhausted_at ? { status: "qualified", outreach_exhausted_at: null } : {}) })
        .eq("id", prior.prospect_id).in("outreach_status", ["not_started", "queued", "contacted", ...(prospect?.outreach_exhausted_at ? ["lost"] : [])]));
    }
  }
  if (classification === "unsubscribe" || classification === "not_interested") {
    return { matched: true, classification };
  }
  const positive = classification === "interested" && Boolean(prior.prospect_id);
  let previewPath: string | null = null;
  if (positive) {
    const {data: contact} = checked(await db.from("prospects").select("id,name,industry,location").eq("id",prior.prospect_id).maybeSingle());
    if(contact) previewPath=previewPreparationPath({id:String(contact.id),name:contact.name,industry:contact.industry,location:contact.location});
  }
  checked(await db.from("sales_tasks").upsert({
    id: salesRecordId(`reply-task:${event.data.email_id}`), lead_id: prior.lead_id, prospect_id: prior.prospect_id,
    title: positive ? "Review interest and prepare a personalised website preview" : automatic ? "Review automated reply" : classification === "not_now" ? "Record the prospect's preferred follow-up timing" : "Respond personally to the prospect's reply",
    task_type: automatic ? "reply_review" : "reply", priority: automatic ? "medium" : classification === "not_now" ? "medium" : "high", due_at: now,
    metadata: { classification, messageId: event.data.email_id, requiresOperatorReview:true, nextAction:positive?"prepare_preview":automatic?"review_automated_reply":classification==="not_now"?"agree_follow_up_date":classification==="objection"?"resolve_objection":classification==="question"?"answer_question":"review_reply", ...(positive ? {previewPath} : {}) },
  }, { onConflict: "id", ignoreDuplicates: true }));
  return { matched: true, classification };
}

export async function saveManualOutreach(db: Db, input: {
  prospectId: string; action: "prepare" | "contacted"; channel: "email" | "whatsapp";
  observation: string; bodyText: string; requestId: string; actorId: string;
}, now: string) {
  const { data: prospect } = checked(await db.from("prospects").select("*").eq("id", input.prospectId).maybeSingle());
  if (!prospect) throw new Error("CONTACT_NOT_FOUND");
  if (prospect.outreach_exhausted_at || [prospect.status, prospect.outreach_status].some((status) => ["won", "lost", "closed", "converted", "paid"].includes(String(status).toLowerCase()))) throw new Error("CONTACT_CLOSED");
  const email = normalizeSalesEmail(prospect.contact_email);
  const phone = String(prospect.contact_whatsapp || prospect.contact_phone || "").replace(/\D/g, "");
  if (email && await isSalesSuppressed(db, email)) throw new Error("CONTACT_SUPPRESSED");
  if (phone) {
    const { data } = checked(await db.from("sales_suppressions").select("id").eq("phone", phone).limit(1).maybeSingle());
    if (data) throw new Error("CONTACT_SUPPRESSED");
  }
  if (input.channel === "email" ? !email : !/^\d{7,15}$/.test(phone)) throw new Error("CONTACT_CHANNEL_MISSING");
  const notes = saveOutreachObservation(prospect.notes, input.observation);
  const updates: Row = { notes, updated_at: now };
  if (input.action === "contacted") {
    const key = `manual-outreach:${input.requestId}`;
    const { data: prior } = checked(await db.from("sales_messages").select("id,prospect_id").eq("idempotency_key", key).maybeSingle());
    if (prior && prior.prospect_id !== prospect.id) throw new Error("OUTREACH_REQUEST_CONFLICT");
    // This event means the operator confirmed an external send, not that a composer opened.
    checked(await db.from("sales_messages").upsert({
      id: salesRecordId(key), idempotency_key: key, prospect_id: prospect.id, direction: "outbound",
      channel: input.channel, recipient: input.channel === "email" ? email : phone,
      subject: "Manual outreach confirmed", body_text: input.bodyText, status: "sent", sent_at: now,
      provider_payload: { manuallyConfirmed: true, actorId: input.actorId },
    }, { onConflict: "idempotency_key", ignoreDuplicates: true }));
    const followUp = new Date(new Date(now).getTime() + 3 * 86400000).toISOString();
    const existingFollowUp = prospect.next_follow_up_at && new Date(prospect.next_follow_up_at).getTime() > new Date(now).getTime()
      ? prospect.next_follow_up_at : null;
    // A future commitment already promised to the prospect must not be overwritten.
    if (!prior && !["replied", "call_booked"].includes(prospect.outreach_status)) {
      updates.outreach_status = "contacted";
      updates.next_follow_up_at = existingFollowUp || followUp;
    }
    if (!["replied", "call_booked"].includes(prospect.outreach_status)) {
      checked(await db.from("sales_tasks").upsert({
        id: salesRecordId(`manual-follow-up:${input.requestId}`), prospect_id: prospect.id,
        title: `Follow up with ${prospect.name}`, task_type: "follow_up", priority: "medium",
        due_at: existingFollowUp || followUp, metadata: { manualOutreachId: input.requestId, actorId: input.actorId },
      }, { onConflict: "id", ignoreDuplicates: true }));
    }
  }
  const { data } = checked(await db.from("prospects").update(updates).eq("id", prospect.id).select("*").single());
  return { prospect: data, recipient: input.channel === "email" ? email : phone };
}

export async function sendDirectProspectOutreach(
  db: Db,
  input: {
    prospectId: string;
    channel: "email" | "whatsapp";
    subject?: string;
    bodyText: string;
    observation?: string;
    templateId?: string;
    experimentId?: string | null;
    reviewUrl?: string | null;
    replyToMessageId?: string | null;
    recipientPermissionConfirmed?: boolean;
    recipientEvidence?: ManualRecipientEvidence;
    requestId: string;
    actorId: string;
    expectedRecipient?: string;
    localAutoPolicyId?: string;
    deliver: (message: Row) => Promise<{ id: string }>;
  },
  now: string,
) {
  const { data: prospect } = checked(
    await db.from("prospects").select("*").eq("id", input.prospectId).maybeSingle(),
  );
  if (!prospect) throw new Error("CONTACT_NOT_FOUND");
  const segmentBlock = segmentIntroEvidenceError(input.templateId, prospect, input.observation, input.bodyText, new Date(now));
  if (segmentBlock) throw new Error(segmentBlock);

  const reviewUrl = safeAuditReviewUrl(input.reviewUrl);
  const followUpStage = FOLLOW_UP_TEMPLATE_STAGES[String(input.templateId || "")] || null;
  const bulkIntro = input.templateId === "bulk-introduction";
  // Only authenticated, manually selected introduction and staged follow-up sends.
  let outreachPolicy: string | undefined;
  let campaignOffsets: number[] | undefined;
  let evidencePackActive=false;
  if(input.channel==="email" && !input.replyToMessageId){
    // All new manual prospect outreach uses the supported curiosity → preview → close flow.
    outreachPolicy=PREVIEW_LED_POLICY;
    const {data: configuration}=checked(await db.from("outreach_sequences").select("settings").eq("name","Permissioned website review").limit(1).maybeSingle());
    evidencePackActive=configuration?.settings?.evidencePackVersion===EVIDENCE_PACK_VERSION;
  }
  const manualProspectEmail = input.channel === "email" && !input.replyToMessageId && !input.experimentId && (bulkIntro || Boolean(followUpStage) || ["intro","introduction","general-introduction","preview_existing_intro","preview_no_site_intro","verified_no_site_intro","verified_existing_site_intro","social_first_intro","recent_launch_intro","booking_friction_intro"].includes(String(input.templateId || "")));
  const isDesignFollowUp = ["day3_design", "preview_existing_design", "preview_no_site_design"].includes(String(input.templateId));
  const isFirstPreviewEmail = !input.replyToMessageId && !followUpStage
    && ["intro", "introduction", "general-introduction", "bulk-introduction", "preview_existing_intro", "preview_no_site_intro",
      "verified_no_site_intro", "verified_existing_site_intro", "social_first_intro", "recent_launch_intro", "booking_friction_intro"]
      .includes(String(input.templateId || ""));
  if(input.templateId==="day3_audit" || isDesignFollowUp){
    const savedAsset=resolveProspectFollowUpAsset(prospect,input.templateId==="day3_audit"?"audit":"design");
    if(input.templateId==="day3_audit" && (!savedAsset || savedAsset.kind!=="audit" || !hasWebsiteProof(prospect,new Date(now))
      || !input.bodyText.includes(savedAsset.url) || !input.bodyText.includes(String(prospect.website_finding||"").trim())))throw new Error("OUTREACH_AUDIT_FINDING_REQUIRED");
    if(isDesignFollowUp && (!savedAsset || savedAsset.kind!=="design" || !input.bodyText.includes(savedAsset.url)))throw new Error("OUTREACH_DESIGN_ASSET_REQUIRED");
  }
  if (["preview_existing_design", "preview_no_site_design", "preview_existing_close", "preview_no_site_close"].includes(String(input.templateId))) {
    const {websiteStatus} = prospectEmailIdentity(prospect);
    if (websiteStatus === "unknown" || websiteStatus !== String(input.templateId).includes("_existing_")) throw new Error("OUTREACH_SEGMENT_EVIDENCE_REQUIRED");
    if (String(input.templateId).endsWith("_close") && /sketch (?:link|is still available)/i.test(input.bodyText)) {
      const savedAsset=resolveProspectFollowUpAsset(prospect);
      if (!savedAsset || savedAsset.kind !== "design" || !input.bodyText.includes(savedAsset.url)) throw new Error("OUTREACH_DESIGN_ASSET_REQUIRED");
    }
  }
  if (!input.replyToMessageId && !input.experimentId && !["general-introduction", "introduction", "preview_existing_intro", "preview_no_site_intro"].includes(String(input.templateId || "")) && !bulkIntro && !followUpStage && String(input.observation || "").trim().length < 10 && !reviewUrl) {
    throw new Error("OUTREACH_OBSERVATION_REQUIRED");
  }
  if (/\[[^\]\n]{3,}\]|\{\{[^}]+\}\}/.test(`${input.subject || ""}\n${input.bodyText}`)) {
    throw new Error("OUTREACH_PLACEHOLDER_UNRESOLVED");
  }

  if (
    prospect.outreach_exhausted_at ||
    [prospect.status, prospect.outreach_status].some((status) =>
      ["won", "lost", "closed", "converted", "paid", "unsubscribed"].includes(
        String(status || "").toLowerCase(),
      ),
    )
  ) {
    throw new Error("CONTACT_CLOSED");
  }

  const email = normalizeSalesEmail(prospect.contact_email);
  if(input.expectedRecipient!==undefined&&email!==input.expectedRecipient)throw Error("LOCAL_RECIPIENT_CHANGED");
  const phone = String(
    prospect.contact_whatsapp || prospect.contact_phone || "",
  ).replace(/\D/g, "");

  let externalEvidence: ReturnType<typeof resolveManualRecipientEvidence> = null;
  if (input.channel === "email") {
    if (!email) throw new Error("CONTACT_CHANNEL_MISSING");
    // Match the database eligibility guard before creating a sending record.
    if (prospect.deleted_at || prospect.archived_at) throw new Error("CONTACT_CLOSED");
    if (await isSalesSuppressed(db, email)) {
      throw new Error("CONTACT_SUPPRESSED");
    }
    // Check existing recipient evidence server-side, not a repeated UI attestation.
    if (!input.replyToMessageId && input.recipientEvidence !== undefined) {
      externalEvidence = resolveManualRecipientEvidence(input.recipientEvidence, prospect, new Date(now));
      if (!externalEvidence) throw new Error("CONTACT_PERMISSION_NOT_VERIFIED");
    }
    // A missing CRM flag is not itself an opt-out for manually reviewed sends.
    // Preserve known withdrawals and leave automated/campaign eligibility intact.
    if (prospect.marketing_consent === false && prospect.consent_timestamp) throw new Error("CONTACT_SUPPRESSED");
    if (!input.replyToMessageId && !manualProspectEmail && !externalEvidence && prospect.marketing_consent !== true) throw Object.assign(new Error("CONTACT_PERMISSION_NOT_VERIFIED"), { permissionBlockReason: "recipient_consent_missing_or_not_bound_to_address" });
    const permissionBlockReason = !input.replyToMessageId && (!manualProspectEmail || externalEvidence) ? (externalEvidence
      ? salesEmailPermissionBlockReason({ ...prospect, ...externalEvidence }, new Date(now))
      : salesEmailPermissionBlockReason(prospect, new Date(now))) : null;
    if (permissionBlockReason) {
      throw Object.assign(new Error("CONTACT_PERMISSION_NOT_VERIFIED"), { permissionBlockReason });
    }
    if(evidencePackActive && !input.replyToMessageId){
      const kind=String(input.templateId||"");
      const requiredAsset=kind==="day3_audit"||kind==="preview_review_first_report"?"audit":
        ["day3_design","preview_existing_design","preview_no_site_design","preview_review_first_design"].includes(kind)?"design":null;
      if(requiredAsset){
        const bound=await verifiedStageAsset(db,prospect,requiredAsset,new Date(now).getTime());
        if(!bound||!input.bodyText.includes(bound.url))throw Error(requiredAsset==="audit"?"OUTREACH_AUDIT_FINDING_REQUIRED":"OUTREACH_DESIGN_ASSET_REQUIRED");
      }
      if(["preview_existing_close","preview_no_site_close"].includes(kind)&&/https?:\/\//i.test(input.bodyText)){
        const bound=await verifiedStageAsset(db,prospect,"design",new Date(now).getTime());
        if(!bound||!input.bodyText.includes(bound.url))throw Error("OUTREACH_DESIGN_ASSET_REQUIRED");
      }
    }
    // Research evidence and permission management are separate. Preserve the historical explicitly reviewed manual lane; no inferred opt-in.
  } else {
    if (!/^\d{7,15}$/.test(phone)) throw new Error("CONTACT_CHANNEL_MISSING");
    const { data: suppression } = checked(
      await db
        .from("sales_suppressions")
        .select("id")
        .eq("phone", phone)
        .limit(1)
        .maybeSingle(),
    );
    if (suppression) throw new Error("CONTACT_SUPPRESSED");
  }

  const recipient = input.channel === "email" ? email : phone;
  const isColdIntroduction = input.channel === "email" && !input.replyToMessageId && !input.experimentId
    && !followUpStage && ["intro", "introduction", "general-introduction", "bulk-introduction",
      "preview_existing_intro", "preview_no_site_intro", "verified_no_site_intro", "verified_existing_site_intro",
      "social_first_intro", "recent_launch_intro", "booking_friction_intro"].includes(String(input.templateId || ""));
  // One immutable idempotency key per prospect-stage prevents a refreshed client,
  // regenerated request UUID, or concurrent batch from sending the same stage twice.
  const key = followUpStage
    ? `direct-prospect-stage:${prospect.id}:${followUpStage}`
    : isColdIntroduction ? `direct-prospect-intro:${prospect.id}`
      : `direct-outreach:${input.channel}:${input.requestId}`;
  const { data: prior } = checked(await db.from("sales_messages").select("*").eq("idempotency_key", key).maybeSingle());
  if (prior && prior.prospect_id !== prospect.id) throw new Error("OUTREACH_REQUEST_CONFLICT");

  // Explicit manual outreach is distinct from consent-gated automated outreach.
  // A manual follow-up is allowed only after confirmed prior sends and its
  // recorded campaign interval; never accept a guessed CRM status as send authority.
  if (followUpStage) {
    if (input.channel !== "email" || input.replyToMessageId) throw new Error("OUTREACH_FOLLOW_UP_INVALID");
    // A replay of an accepted stage is already complete even though the sent
    // message now makes the next stage eligible. Resolve the original stage
    // before the planner evaluates campaign advancement.
    if (prior && SENT.includes(String(prior.status || ""))) {
      return { prospect, recipient, message: prior, providerMessageId: prior.provider_message_id || null, alreadySent: true, followUp: null };
    }
    const { data: history } = checked(await db.from("sales_messages")
      .select("id,direction,channel,status,delivery_state,sent_at,created_at,reply_to_message_id,provider_payload")
      .eq("prospect_id", prospect.id).order("created_at", { ascending: true }).limit(100));
    const { data: automaticPending }=checked(await db.from("sales_messages").select("id")
      .eq("prospect_id",prospect.id).contains("provider_payload",{localAutoFollowUp:true})
      .in("status",["draft","queued","approved","sending","failed"]).limit(1).maybeSingle());
    if(automaticPending)throw Error("LOCAL_AUTOMATIC_FOLLOWUP_OWNS_SEQUENCE");
    const next = chooseProspectFollowUp(prospect, history || [], new Date(now));
    if (next.kind !== "follow_up" || next.stage !== followUpStage) throw new Error("OUTREACH_FOLLOW_UP_STAGE_NOT_DUE");
    outreachPolicy=next.policy;campaignOffsets=next.offsets;
    if(outreachPolicy===REVIEW_FIRST_POLICY){
      const expected=chooseProspectFollowUpTemplate(followUpStage,"unknown",null,outreachPolicy);
      if(input.templateId!==expected)throw new Error("OUTREACH_FOLLOW_UP_INVALID");
      const required=requiredFollowUpAssetKind(outreachPolicy,followUpStage);
      if(required){const asset=await verifiedStageAsset(db,prospect,required,new Date(now).getTime());if(!asset||!input.bodyText.includes(asset.url))throw new Error(required==="audit"?"OUTREACH_AUDIT_FINDING_REQUIRED":"OUTREACH_DESIGN_ASSET_REQUIRED");}
    }else if(String(input.templateId).startsWith("preview_review_first_"))throw new Error("OUTREACH_FOLLOW_UP_INVALID");
    // A due manual follow-up retains the historical eligibility; cadence is not consent.
    const { data: enrollment } = checked(await db.from("outreach_enrollments").select("id")
      .eq("prospect_id", prospect.id).in("status", ["pending", "active", "paused"])
      .limit(1).maybeSingle());
    if (enrollment) throw new Error("OUTREACH_ACTIVE_SEQUENCE");
  }

  // Experiment assignment is resolved server-side; callers cannot choose a variant or forge attribution.
  let experimentIdentity: {id:string;variant:"A"|"B"|"C";revision:string} | null = null;
  if (input.experimentId) {
    if (input.channel !== "email" || input.replyToMessageId || followUpStage)
      throw new Error("OUTREACH_EXPERIMENT_FIRST_EMAIL_ONLY");
    const { data: experiment } = checked(await db.from("outreach_experiments")
      .select("id,name,status,segment,variant_a,variant_b,variant_c").eq("id", input.experimentId).maybeSingle());
    const { data: assignment } = checked(await db.from("outreach_experiment_assignments")
      .select("variant").eq("experiment_id", input.experimentId).eq("prospect_id", prospect.id).maybeSingle());
    if (!experiment || !assignment || !["A","B",...(experiment?.variant_c?["C"]:[])].includes(String(assignment.variant)))
      throw new Error("OUTREACH_EXPERIMENT_ASSIGNMENT_MISSING");
    const variant = assignment.variant as "A"|"B"|"C";
    const copy = prepareExperimentCopy(experiment, variant, prospect);
    if (String(input.subject || "").trim() !== copy.subject ||
        String(input.bodyText || "").trim() !== copy.body ||
        String(input.observation || "").trim() !== copy.observation)
      throw new Error("OUTREACH_EXPERIMENT_COPY_CHANGED");
    const rawVariant=variant==="A"?experiment.variant_a:variant==="B"?experiment.variant_b:experiment.variant_c;
    experimentIdentity = { id: experiment.id, variant,revision:createHash("sha256").update(rawVariant.subject+"\n"+rawVariant.body).digest("hex").slice(0,16) };
  }

  // Direct prospect emails use the same three-stage policy as automated enrolments.
  // Follow-up 2/3 stay dormant until the preceding stage is confirmed sent.
  const scheduleAuditFollowUp = async (firstMessage: Row, contact: Row) => {
    if (followUpStage || input.channel !== "email" || input.replyToMessageId ||
      ["replied", "call_booked", "won", "lost"].includes(String(contact.outreach_status || ""))) return null;
    const { data: enrolled } = checked(await db.from("outreach_enrollments").select("id")
      .eq("prospect_id", contact.id).in("status", ["pending", "active", "paused"]).limit(1).maybeSingle());
    if (enrolled) return null;
    const startMs = new Date(firstMessage.sent_at || now).getTime();
    const asset = resolveProspectFollowUpAsset(contact);
    const overrides = await loadProspectEmailOverrides(db);
    const policy=firstMessage.provider_payload?.outreachPolicy;
    const savedOffsets=firstMessage.provider_payload?.outreachOffsets;
    const offsets=configuredOutreachOffsets(policy,savedOffsets);
    const gaps=outreachGaps(policy,savedOffsets);
    const automatic=Boolean(input.localAutoPolicyId && evidencePackActive && policy===PREVIEW_LED_POLICY && gaps.length===2 && firstMessage.provider_name==="resend" && firstMessage.provider_accepted_at && !salesEmailPermissionBlockReason(contact,new Date(now)) && !input.experimentId);
    const stages = offsets.map((day, i) => ({
      day,
      delayHours: gaps[i]*24,
      ...renderProspectFollowUpStage(contact, (i + 1) as 1 | 2 | 3, policy===REVIEW_FIRST_POLICY?resolveProspectFollowUpAsset(contact,requiredFollowUpAssetKind(policy,(i+1) as 1|2|3)):asset, overrides, policy),
    }));
    // A confirmed first message is the campaign identity. A browser retry may
    // carry a fresh request UUID, so never use that transient ID to recreate its
    // two follow-up drafts.
    const { data: existingFollowUps } = checked(await db.from("sales_messages").select("provider_payload")
      .eq("prospect_id", contact.id)
      .contains("provider_payload", { directProspectFollowUp: true, followUpForMessageId: firstMessage.id })
      .limit(10));
    const existingStages = new Set((existingFollowUps || []).map((row: Row) => Number(row.provider_payload?.directStage)));
    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      if (existingStages.has(i + 1)) continue;
      const auto=automatic?autoFollowUpCopy((i+1) as 1|2,String(firstMessage.subject||"Website enquiry"),{greeting:safeContactGreeting(contact.contact_first_name||contact.contact_name,contact.name),industryAngle:previewLedProfile(contact.industry).angle}):null;
      const followUpKey = "direct-prospect-follow-up:" + firstMessage.id + ":" + (i + 1);
      const { error } = await db.from("sales_messages").upsert({
        id: salesRecordId(followUpKey), idempotency_key: followUpKey,
        prospect_id: contact.id, direction: "outbound", channel: "email",
        recipient: normalizeSalesEmail(contact.contact_email),
        subject: (auto?.subject||stage.subject).slice(0, 500), body_text: auto?.body_text||stage.body_text,
        status: automatic&&i===0?"queued":"draft",
        ...(auto&&firstMessage.campaign_id?{campaign_id:firstMessage.campaign_id}:{}),
        scheduled_at: new Date(startMs + stage.day * 86_400_000).toISOString(),
        provider_payload: {
          directProspectFollowUp: true,
          directAuditFollowUp: i === 0 && Boolean(asset?.kind === "audit"),
          followUpForMessageId: firstMessage.id, directCampaignId: firstMessage.id,
          directStage: i + 1, followUpStage: "FOLLOW_UP_" + (i + 1) + "_OF_" + gaps.length,
          ...(policy ? {outreachPolicy:policy}:{}),
          ...(policy===REVIEW_FIRST_POLICY||Array.isArray(savedOffsets)?{outreachOffsets:[...offsets]}:{}),
          delayHours: stage.delayHours, reviewUrl: reviewUrl || null,
          reviewAssetKind: i === 0 ? asset?.kind || "portfolio" : null,
          autoSendEligible: automatic, awaitingPriorStage: i > 0,
          ...(auto?{localAutoFollowUp:true,localAutoVersion:LOCAL_AUTO_VERSION,localAutoPolicyId:input.localAutoPolicyId,approvedCopyHash:autoCopyHash(auto.subject,auto.body_text),templateFamily:LOCAL_AUTO_VERSION+":"+String(i+1),templateRevision:auto.revision}:{}),
        }, updated_at: now,
      }, { onConflict: "idempotency_key", ignoreDuplicates: true });
      if (error) throw error;
    }
    return { scheduledAt: new Date(startMs + offsets[0] * 86_400_000).toISOString(),
      status: automatic?"queued":"draft", stages: gaps.length };
  };
  // Manual bulk introductions are first-contact only. The preview is advisory;
  // history, replies and ongoing campaigns must be checked again at send time.
  // An already-sent request ID remains idempotent so uncertain client retries
  // cannot result in a second provider delivery.
  if (isColdIntroduction && !prior) {
    if (input.channel !== "email" || input.replyToMessageId) throw new Error("OUTREACH_INTRO_INVALID");
    if (String(prospect.outreach_status || "") !== "not_started") throw new Error("OUTREACH_INTRO_NOT_NEW");
    const { data: previous } = checked(await db.from("sales_messages").select("id")
      .eq("direction", "outbound").eq("channel", "email")
      .ilike("recipient", exactEmailPattern(email)).limit(1).maybeSingle());
    if (previous) throw new Error("OUTREACH_INTRO_ALREADY_ATTEMPTED");
    const { data: inbound } = checked(await db.from("sales_messages").select("id")
      .eq("prospect_id", prospect.id).eq("direction", "inbound").limit(1).maybeSingle());
    if (inbound) throw new Error("OUTREACH_INTRO_ALREADY_REPLIED");
    const { data: enrolled } = checked(await db.from("outreach_enrollments").select("id")
      .eq("prospect_id", prospect.id).in("status", ["pending", "active", "paused"])
      .limit(1).maybeSingle());
    if (enrolled) throw new Error("OUTREACH_ACTIVE_SEQUENCE");
  }
  if (prior && SENT.includes(prior.status)) {
    const followUp = await scheduleAuditFollowUp(prior, prospect);
    return {
      prospect,
      recipient,
      message: prior,
      providerMessageId: prior.provider_message_id || null,
      alreadySent: true,
      followUp,
    };
  }
  // Standard introductions may be neutral. When the caller supplies a website
  // observation, still require a current, matching, source-backed finding.
  // Keep the existing research requirement for all other research-led emails.
  const firstIntroBlock = previewIntroContentError(input.templateId, prospect, input.observation, input.bodyText, new Date(now));
  if (firstIntroBlock) throw new Error(firstIntroBlock);
  const standardIntro = bulkIntro || ["introduction", "general-introduction"].includes(String(input.templateId || ""));
  const previewIntro = ["intro", "preview_existing_intro", "preview_no_site_intro", "introduction", "general-introduction", "bulk-introduction"].includes(String(input.templateId || ""));
  const claimedObservation = String(input.observation || "").trim();
  if (input.channel === "email" && !input.replyToMessageId && !followUpStage && !input.experimentId) {
    const verifiedFinding = String(prospect.website_finding || "").trim();
    if (!previewIntro && (!standardIntro || claimedObservation) && (!hasWebsiteProof(prospect, new Date(now))
      || !input.bodyText.includes(verifiedFinding) || (standardIntro && claimedObservation !== verifiedFinding))) {
      throw new Error("OUTREACH_VERIFIED_FINDING_REQUIRED");
    }
  }
  if (!prior && !input.replyToMessageId && input.channel === "email" && !followUpStage) {
    const earliest = new Date(new Date(now).getTime() - 72 * 3_600_000).toISOString();
    const { data: recent } = checked(await db.from("sales_messages").select("id")
      .eq("direction", "outbound").eq("channel", "email")
      .ilike("recipient", exactEmailPattern(email)).gte("sent_at", earliest).limit(1).maybeSingle());
    if (recent) throw new Error("OUTREACH_TOO_SOON");
  }
  if (prior?.status === "sending") throw new Error("OUTREACH_SEND_IN_PROGRESS");
  if (prior?.status === "failed" && prior.delivery_state !== "failed") throw new Error("OUTREACH_SEND_UNCERTAIN");

  // Verify the prospect-specific preview after recipient, suppression, duplicate,
  // and sequence checks so those safeguards keep their established precedence.
  const previewFirstCopy = isFirstPreviewEmail && input.templateId !== "bulk-introduction"
    && /I’ve built a website preview/i.test(input.bodyText);
  if (previewFirstCopy) {
    const savedPreview = resolveProspectFollowUpAsset(prospect, "design");
    if (!savedPreview || !input.bodyText.includes(savedPreview.url)) throw new Error("OUTREACH_DESIGN_ASSET_REQUIRED");
  }

  let replyToMessageId: string | null = null;
  if (input.replyToMessageId) {
    const { data: parent } = checked(
      await db
        .from("sales_messages")
        .select("id,prospect_id,direction,channel,recipient,classification")
        .eq("id", input.replyToMessageId)
        .maybeSingle(),
    );
    // A reply exemption only applies to a genuine inbound message from this prospect.
    if (!parent || parent.prospect_id !== prospect.id || parent.direction !== "inbound" || parent.channel !== "email" || input.channel !== "email" || normalizeSalesEmail(parent.recipient) !== email || ["unsubscribe","not_interested","automatic_reply","delivery_notification"].includes(String(parent.classification))) {
      throw new Error("OUTREACH_REPLY_CONFLICT");
    }
    replyToMessageId = parent.id;
  }

  // Keep operator-initiated outreach distinct from documented recipient consent.

  const messageId = prior?.id || salesRecordId(key);
  // Stable unrendered template fingerprint is separate from the provider's
  // exact rendered message hash. Edited messages are not credited to a preset.
  let templateRevision: string | null=null;
  if((outreachPolicy===PREVIEW_LED_POLICY||outreachPolicy===REVIEW_FIRST_POLICY) && !input.replyToMessageId && !input.experimentId){
    const overrides=await loadProspectEmailOverrides(db);
    const isIntroduction=["intro","introduction","general-introduction","bulk-introduction"].includes(String(input.templateId));
    const templateKey=(isIntroduction ? chooseProspectIntroTemplate(prospect, hasWebsiteProof(prospect), overrides) : input.templateId) as ProspectEmailTemplateKey;
    try{
      const raw=getEditableProspectTemplate(templateKey,overrides);
      const expected=followUpStage ? renderProspectFollowUpStage(prospect,followUpStage,resolveProspectFollowUpAsset(prospect,requiredFollowUpAssetKind(outreachPolicy,followUpStage)),overrides,outreachPolicy)
        : isIntroduction ? renderProspectInitialEmail(prospect,overrides) : null;
      templateRevision=expected && expected.subject===input.subject && expected.body_text===input.bodyText
        ? createHash("sha256").update(raw.subject+"\n"+raw.body).digest("hex").slice(0,16) : "operator-edited";
    }catch{templateRevision="operator-edited";}
  }
  const previewAsset=resolveProspectFollowUpAsset(prospect);
  const previewShared=Boolean(input.channel==="email" && (replyToMessageId || ["day3_design","preview_existing_design","preview_no_site_design","preview_review_first_design"].includes(String(input.templateId))) && previewAsset?.kind==="design" && input.bodyText.includes(previewAsset.url));
  const messagePayload = {
    prospect_id: prospect.id,
    direction: "outbound",
    channel: input.channel,
    recipient,
    subject:
      input.channel === "email"
        ? String(input.subject || `A quick website idea for ${prospect.name}`).slice(0, 500)
        : null,
    body_text: input.bodyText,
    outreach_experiment_id: experimentIdentity?.id || null,
    outreach_experiment_variant: experimentIdentity?.variant || null,
    campaign_id: experimentIdentity ? "experiment:" + experimentIdentity.id : input.localAutoPolicyId&&templateRevision?"local:"+input.localAutoPolicyId+":"+templateRevision:null,
    reply_to_message_id: replyToMessageId,
    status: "sending",
    attempted_at: now,
    scheduled_at: now,
    error: null,
    updated_at: now,
    provider_payload: {
      previewShared,
      ...(evidencePackActive?{evidencePackVersion:EVIDENCE_PACK_VERSION}:{}),
      directSend: true,
      actorId: input.actorId,
      // Server verification is separate from the original recipient consent record.
      manualProspectEmail,
      recipientPermissionVerified: input.channel === "email" && !replyToMessageId && (!manualProspectEmail || Boolean(externalEvidence)) && (externalEvidence
        ? !salesEmailPermissionBlockReason({ ...prospect, ...externalEvidence }, new Date(now))
        : !salesEmailPermissionBlockReason(prospect, new Date(now))),
      ...(externalEvidence ? { permissionSource: "external_record", permissionRecipient: externalEvidence.consent_email, permissionConsentTimestamp: externalEvidence.consent_timestamp,
        permissionEvidenceHash: createHash("sha256").update(JSON.stringify(externalEvidence)).digest("hex") } : {}),
      permissionVerifiedAt: input.channel === "email" && !replyToMessageId && (!manualProspectEmail || externalEvidence) ? now : null,
      observation: replyToMessageId ? null : input.observation || null,
      templateId: input.templateId || null,
      experimentId: experimentIdentity?.id || null,
      experimentVariant: experimentIdentity?.variant || null,
      ...(experimentIdentity?{templateFamily:"experiment:"+experimentIdentity.id+":"+experimentIdentity.variant,templateRevision:experimentIdentity.revision}:{}),
      ...(campaignOffsets?{outreachOffsets:campaignOffsets}:{}),
      ...(outreachPolicy ? {outreachPolicy,templateFamily:outreachPolicy+":"+String(input.templateId||"intro"),templateRevision} : {}),
      ...(followUpStage ? { directStage: followUpStage, followUpStage: "FOLLOW_UP_" + followUpStage + "_OF_" + outreachGaps(outreachPolicy,campaignOffsets).length } : {}),
      reviewUrl: reviewUrl || null,
      replyToMessageId,
    },
  };

  let message: Row;
  if (prior) {
    // Compare-and-swap the claim so two operators cannot both take a saved draft
    // or a definitively rejected attempt and call the provider concurrently.
    const { data, error } = await db
      .from("sales_messages")
      .update(messagePayload)
      .eq("id", prior.id)
      .eq("status", prior.status)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("OUTREACH_SEND_IN_PROGRESS");
    message = data;
  } else {
    const { data, error } = await db
      .from("sales_messages")
      .insert({
        id: messageId,
        idempotency_key: key,
        ...messagePayload,
      })
      .select("*")
      .maybeSingle();
    if (error) {
      // The unique idempotency constraint is the final arbiter for simultaneous
      // claims. Re-read the winner and report its state instead of retrying send.
      const { data: claimed } = checked(await db.from("sales_messages").select("*").eq("idempotency_key", key).maybeSingle());
      if (claimed && claimed.prospect_id === prospect.id) {
        if (SENT.includes(String(claimed.status || ""))) {
          const followUp = await scheduleAuditFollowUp(claimed, prospect);
          return { prospect, recipient, message: claimed, providerMessageId: claimed.provider_message_id || null, alreadySent: true, followUp };
        }
        throw new Error(claimed.status === "failed" ? "OUTREACH_SEND_UNCERTAIN" : "OUTREACH_SEND_IN_PROGRESS");
      }
      throw error;
    }
    if (!data) throw new Error("OUTREACH_SEND_IN_PROGRESS");
    message = data;
  }

  let receipt: { id: string; provider?: string; mailbox?: string; fromAddress?: string; replyToAddress?: string; templateVersion?: string; campaignId?: string };
  try {
    if(evidencePackActive&&!replyToMessageId&&input.channel==="email"){
      const {data:current}=checked(await db.from("prospects").select("*").eq("id",prospect.id).maybeSingle());
      if(!current||current.deleted_at||current.archived_at||current.outreach_exhausted_at||normalizeSalesEmail(current.contact_email)!==recipient||await isSalesSuppressed(db,recipient)||(current.marketing_consent===false&&current.consent_timestamp)||[current.status,current.outreach_status].some(v=>STOPPED_CONTACT.includes(String(v||"").toLowerCase())))throw Error("CONTACT_SUPPRESSED");
      const liveEvidence=input.recipientEvidence===undefined?null:resolveManualRecipientEvidence(input.recipientEvidence,current,new Date());
      if((!manualProspectEmail||input.recipientEvidence!==undefined)&&(!liveEvidence&&input.recipientEvidence!==undefined||salesEmailPermissionBlockReason(liveEvidence?{...current,...liveEvidence}:current,new Date())))throw Error("CONTACT_PERMISSION_NOT_VERIFIED");
    }
    receipt = await input.deliver(message);
    if (!receipt?.id) throw new Error("MISSING_DELIVERY_RECEIPT");
  } catch (error: any) {
    checked(
      await db
        .from("sales_messages")
        .update({
          status: "failed",
          delivery_state: ["RESEND_AUTH_REJECTED", "RESEND_SENDER_REJECTED", "RESEND_CONFIG_ERROR", "HOSTINGER_CONFIG_ERROR", "HOSTINGER_AUTH_ERROR", "EMAIL_QUOTA_TRACKER_UNAVAILABLE", "EMAIL_RECIPIENT_REJECTED"].includes(String(error?.message)) ? "failed" : "uncertain",
          delivery_uncertainty_reason: ["RESEND_AUTH_REJECTED", "RESEND_SENDER_REJECTED", "RESEND_CONFIG_ERROR", "HOSTINGER_CONFIG_ERROR", "HOSTINGER_AUTH_ERROR", "EMAIL_QUOTA_TRACKER_UNAVAILABLE", "EMAIL_RECIPIENT_REJECTED"].includes(String(error?.message)) ? null : "The provider outcome could not be confirmed. Check provider logs before any retry.",
          error: String(error?.message || "Delivery failed").slice(0, 500),
          updated_at: now,
        })
        .eq("id", message.id)
        .eq("status", "sending"),
    );
    throw error;
  }

  const { data: sentMessage } = checked(
    await db
      .from("sales_messages")
      .update({
        status: "sent",
        sent_at: now,
        provider_message_id: receipt.id,
        provider_name: receipt.provider || "resend",
        provider_mailbox: receipt.mailbox || null,
        from_address: receipt.fromAddress || null,
        reply_to_address: receipt.replyToAddress || null,
        attempted_at: now,
        provider_accepted_at: now,
        delivery_state: "delivery_unconfirmed",
        delivery_uncertainty_reason: "Provider accepted the message; no receiving-server confirmation has been recorded.",
        template_version: receipt.templateVersion || createHash("sha256").update(`${message.subject || ""}\n${message.body_text || ""}`).digest("hex"),
        campaign_id: receipt.campaignId || message.campaign_id || null,
        error: null,
        updated_at: now,
      })
      .eq("id", message.id)
      .eq("status", "sending")
      .select("*")
      .single(),
  );

  const gaps=outreachGaps(outreachPolicy,campaignOffsets);
  const finalFollowUp=followUpStage===gaps.length;
  const followUpAt = finalFollowUp || replyToMessageId ? null : new Date(new Date(now).getTime() + gaps[followUpStage||0] * 86400000).toISOString();
  const existingFollowUp =
    !followUpStage && prospect.next_follow_up_at &&
    new Date(prospect.next_follow_up_at).getTime() > new Date(now).getTime()
      ? prospect.next_follow_up_at
      : null;
  const observation = replyToMessageId ? "" : (input.observation?.trim() || "");
  const notes = observation ? saveOutreachObservation(prospect.notes, observation) : String(prospect.notes || "");
  const updates: Row = {
    notes,
    updated_at: now,
  };

  if (!replyToMessageId && !["replied", "call_booked"].includes(String(prospect.outreach_status || ""))) {
    if (finalFollowUp) {
      // Terminal no-reply handling is finalized below only after the send
      // has been recorded, with inbound and in-flight safety checks.
      updates.outreach_status = "contacted";
      updates.next_follow_up_at = null;
    } else {
      updates.outreach_status = "contacted";
      updates.next_follow_up_at = existingFollowUp || followUpAt;
    }
  }

  const { data: updatedProspect } = checked(
    await db
      .from("prospects")
      .update(updates)
      .eq("id", prospect.id)
      .select("*")
      .single(),
  );

  if (finalFollowUp) {
    await scheduleNoReplyArchive(db, prospect.id, now);
  }

  if (followUpStage) {
    // A manually sent stage closes the due reminder and pending duplicate
    // drafts. The next stage remains manual without documented opt-in.
    checked(await db.from("sales_messages").update({
      status: "cancelled", updated_at: now, error: "Superseded by manually sent follow-up",
    }).eq("prospect_id", prospect.id).eq("direction", "outbound")
      .contains("provider_payload", { directStage: followUpStage })
      .neq("id", sentMessage.id).in("status", ["draft", "approved", "queued"]));
    checked(await db.from("sales_tasks").update({ status: "completed", updated_at: now })
      .eq("prospect_id", prospect.id).eq("task_type", "follow_up")
      .eq("status", "open").lte("due_at", now));
    if (followUpAt) {
      checked(await db.from("sales_tasks").upsert({
        id: salesRecordId("manual-prospect-follow-up:" + prospect.id + ":" + (followUpStage + 1)),
        prospect_id: prospect.id, title: "Follow up with " + prospect.name + " (" + (followUpStage + 1) + "/" + gaps.length + ")",
        task_type: "follow_up", status: "open", priority: "medium",
        due_at: followUpAt,
        metadata: { source: "manual_follow_up", stage: followUpStage + 1 }, updated_at: now,
      }, { onConflict: "id", ignoreDuplicates: true }));
    }
  } else if (!replyToMessageId && !["replied", "call_booked"].includes(String(prospect.outreach_status || ""))) {
    checked(
      await db.from("sales_tasks").upsert(
        {
          id: salesRecordId(`direct-follow-up:${input.requestId}`),
          prospect_id: prospect.id,
          title: `Follow up with ${prospect.name}`,
          task_type: "follow_up",
          priority: "medium",
          due_at: existingFollowUp || followUpAt,
          metadata: {
            directOutreachId: input.requestId,
            channel: input.channel,
            actorId: input.actorId,
          },
        },
        { onConflict: "id", ignoreDuplicates: true },
      ),
    );
  }

  if (replyToMessageId) {
    checked(
      await db
        .from("sales_tasks")
        .update({ status: "completed", updated_at: now })
        .eq("prospect_id", prospect.id)
        .eq("task_type", "reply")
        .eq("status", "open"),
    );
  }

  const auditFollowUp = await scheduleAuditFollowUp(sentMessage, updatedProspect || prospect);

  return {
    prospect: updatedProspect,
    recipient,
    message: sentMessage,
    providerMessageId: receipt.id,
    alreadySent: false,
    followUp: auditFollowUp,
  };
}

export async function saveSalesCallOutcome(db: Db, id: string, input: {
  status?: string; outcome?: string; nextAction?: string;
}, now: string) {
  const { data: existing } = checked(await db.from("sales_call_bookings").select("*").eq("id", id).maybeSingle());
  if (!existing) throw new Error("BOOKING_NOT_FOUND");
  const updates: Row = { updated_at: now };
  if (input.status !== undefined) updates.status = input.status;
  if (input.outcome !== undefined) updates.outcome = input.outcome || null;
  if (input.nextAction !== undefined) updates.next_action = input.nextAction || null;
  const { data: booking } = checked(await db.from("sales_call_bookings").update(updates).eq("id", id).select("*").single());
  if (["completed", "cancelled", "no_show"].includes(booking.status)) {
    checked(await db.from("sales_messages").update({ status: "cancelled", updated_at: now })
      .contains("provider_payload", { bookingId: id }).in("status", PENDING));
  }
  if (input.nextAction !== undefined) {
    const taskId = salesRecordId(`call-follow-up:${id}`);
    const { data: task } = checked(await db.from("sales_tasks").select("*").eq("id", taskId).maybeSingle());
    if (!input.nextAction) {
      checked(await db.from("sales_tasks").update({ status: "dismissed", updated_at: now }).eq("id", taskId).eq("status", "open"));
    } else {
      checked(await db.from("sales_tasks").upsert({
        id: taskId, lead_id: booking.lead_id, prospect_id: booking.prospect_id,
        title: input.nextAction, task_type: "call_follow_up", priority: "high",
        due_at: task?.due_at || new Date(new Date(now).getTime() + 86400000).toISOString(),
        status: task?.title === input.nextAction ? task.status : "open",
        updated_at: now, metadata: { bookingId: id },
      }, { onConflict: "id" }));
    }
  }
  return booking;
}
