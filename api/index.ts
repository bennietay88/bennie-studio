import { registerFinanceRoutes } from "../server/financeRoutes.js";
import { createBusinessAccess } from "../server/businessAccess.js";
import { createAuthenticateRequest } from "../server/authenticateRequest.js";
import { PILOT_SETTINGS_ID, readPilotControls, signPilotRelease } from "../server/commercialPilotControls.js";
import { collectedCheckout, proposalExpired, proposalCharge, quoteSignature, approvedPilot, proposalCanShare, proposalPaymentMatches, nextPilotStage } from "../server/commercialProposal.js";
import { loadCommercialReadiness } from "../server/commercialReadiness.js";
import { registerCustomDomainResolveRoutes } from "../server/customDomainResolveRoutes.js";
import { choosePrimaryWebsite } from "../src/lib/primaryWebsite.js";
import { registerWebsiteAddonRoutes, handleWebsiteAddonWebhook, cancelWebsiteAddonsWithParent } from "../server/websiteAddonRoutes.js";
import { registerInternalRoleTestRoutes } from "../server/internalRoleTestRoutes.js";
import { registerInternalAiDraftRoutes } from "../server/internalAiDraftRoutes.js";
import { registerCustomerSubscriptionRoutes } from "../server/customerSubscriptionRoutes.js";
import { registerCustomerAiGenerationRoutes } from "../server/customerAiGenerationRoutes.js";
import { registerCustomerAiUsageRoutes } from "../server/customerAiUsageRoutes.js";
import { createAiAccessGuard } from "../server/aiAccessGuard.js";
import { registerSeoAdminRoutes } from "../server/seo/adminRoutes.js";
import { registerSeoCustomerRoutes } from "../server/seo/customerRoutes.js";
import { finalizeSeoAuditCompletion } from "../server/seo/auditCompletion.js";
import { registerTeamMemberRoutes } from "../server/teamMemberRoutes.js";
import { registerSalesInboxRoutes } from "../server/salesInboxRoutes.js";
import { registerSalesTaskRoutes } from "../server/salesTaskRoutes.js";
import { registerPlatformSiteCmsRoutes } from "../server/platformSiteCmsRoutes.js";
import { registerStudioShowcaseRoutes } from "../server/studioShowcaseRoutes.js";
import { registerPublicSiteConfigRoutes } from "../server/publicSiteConfigRoutes.js";
import { registerPublicCommercialRoutes } from "../server/publicCommercialRoutes.js";
import { registerPublicUnsubscribeRoutes } from "../server/publicUnsubscribeRoutes.js";
import { registerPublicWebsiteAuditRoutes } from "../server/publicWebsiteAuditRoutes.js";
import { registerGooglePlacesRoutes } from "../server/googlePlacesRoutes.js";
import { applyStripeCreditTopup } from "../server/stripeCreditTopups.js";
import { defaultApiCachePolicy } from "../server/apiCachePolicy.js";
import { registerWebsitePortfolioRoutes } from "../server/websitePortfolioRoutes.js";
import { fetchPublishedPreviewContent, isPreviewPublicRead } from "../server/previewPublicContent.js";
import { buildInboundNewsletterMessages, INBOUND_NEWSLETTER_CONSENT, isSupportedNewsletterMarket } from "../server/inboundNewsletter.js";
import express from "express";
import compression from "compression";
import cors from "cors";
import path from "path";
import dns from "node:dns";
import { fileURLToPath } from "url";
import crypto from "crypto";
import Stripe from "stripe";
import dotenv from "dotenv";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";
import { waitUntil } from "@vercel/functions";
import { Resend } from "resend";
import { classifyResendSendError, selectEmailProvider, sendHostingerMail } from "../server/emailProviders.js";
import { z } from "zod";
import { Redis } from "@upstash/redis";
import { SharedAbuseProtection, getRateLimitClientIp, isSensitiveRateLimit } from "../server/sharedAbuseProtection.js";
import { callDeepSeek, callOpenAI } from "../src/lib/ai-providers.js";
import { analyzeWebsiteHtml, normalizeWebsiteAuditResult } from "../src/lib/websiteAudit.js";
import {
  classifyTenantHost,
  getAcceptedVercelCnames,
  getDomainLookupCandidates,
  getPlatformHosts,
  getPrimaryVercelCname,
  isValidCustomDomain,
  normalizeDomainInput,
  VERCEL_APEX_A,
} from "../src/lib/tenantDomains.js";
import {
  ensureVercelProjectDomain,
  getVercelDnsInstructions,
  isVercelDomainsConfigured,
  removeVercelProjectDomain,
} from "../server/vercelDomains.js";
import { auditReportPath, createAuditShareCode } from "../server/auditShareLinks.js";
import {
  claimAsyncJob,
  completeAsyncJob,
  createAsyncJob,
  failAsyncJob,
  getAsyncJob,
  getReadableAsyncJob,
  getJobWorkerSecret,
  publishJobToQstash,
  type AsyncJobRecord,
} from "../server/jobQueue.js";
import {
  captureServerError,
  initServerObservability,
  requestLogger,
  structuredLog,
} from "../server/observability.js";
import { analyzeTechnicalSeo } from "../server/seo/auditEngine.js";
import { loadSeoWorkspace, resolveSeoAccess } from "../server/seo/service.js";
import {
  escapeHtml as escapePortfolioHtml,
  normalizePortfolioLead,
  PORTFOLIO_LEAD_MAX_BODY_BYTES,
} from "../src/lib/portfolioLead.js";
import { registerPublicCallBookingRoutes } from "../server/publicCallBookingRoutes.js";
import {
  buildAvailableSalesCallSlots,
  isAllowedSalesCallSlot,
  SALES_CALL_DURATION_MINUTES,
  SALES_CALL_TIMEZONE,
} from "../server/salesCallSlots.js";
import { canTransitionLifecycle } from "../src/lib/operatingSystem.js";
import { buildInboundLeadSnapshot } from "../server/leadGeneration.js";
import { buildPublicPreviewProfile, extractPreviewEvidenceUrls } from "../server/publicPreview.js";
import { archiveDueNoReplyProspects } from "../server/prospectLifecycle.js";
import { canManageSalesOperations, isSalesSuppressed, exactEmailPattern, normalizeSalesEmail, recordSalesDeliveryEvent, recordSalesReply, runSalesDelivery, renderProspectFollowUpStage, renderProspectInitialEmail, resolveProspectFollowUpAsset, salesRecordId, saveManualOutreach, saveSalesCallOutcome, sendDirectProspectOutreach, suppressSalesRecipient } from "../server/salesOperations.js";
import { registerOutreachCompletionRoutes } from "../server/outreachCompletionRoutes.js";
import { registerProspectConsentImportRoutes } from "../server/prospectConsentImportRoutes.js";
import { registerProspectLifecycleRoutes } from "../server/prospectLifecycleRoutes.js";
import { attachUploaderOutreachDeclaration, parseProspectCsv } from "../src/lib/prospectImport.js";
import { parseRecipientConsentCsv } from "../src/lib/recipientConsentImport.js";
import { manualRecipientEvidenceSchema } from "../src/lib/manualRecipientEvidence.js";
import { scoreProspect } from "../src/lib/prospectScoring.js";
import { PROSPECT_TEMPLATE_KEYS, validateProspectEmailTemplate } from "../src/lib/prospectOutreachTemplates.js";
import type { ProspectEmailTemplateKey, ProspectEmailOverrides } from "../src/lib/prospectOutreachTemplates.js";
import { COMMERCIAL_DEFAULT_COMMITMENT_MONTHS, COMMERCIAL_RECURRING_COMMITMENT_MONTHS, getMinimumTermMonths } from "../src/lib/commercialPricing.js";
import { DEFAULT_LAUNCH_FLAGS, normalizeLaunchFlags, type LaunchFlags } from "../src/lib/launchFlags.js";
import { legacyPlanToPublicPlanSlug } from "../src/constants/deliveryStandards.js";
import { registerWebsiteHandoverExportRoutes } from "../server/websiteHandoverExportRoutes.js";
import { registerCustomerOffboardingRoutes } from "../server/customerOffboardingRoutes.js";
import { registerCustomerManagedServiceRoutes } from "../server/customerManagedServiceRoutes.js";
import { registerCustomerAccountDeletionRoutes } from "../server/customerAccountDeletionRoutes.js";
import { registerCustomerCheckoutRoutes } from "../server/customerCheckoutRoutes.js";
import { registerCustomerOnboardingCompletionRoutes } from "../server/customerOnboardingCompletionRoutes.js";
import { registerCustomerBillingPortalRoutes } from "../server/customerBillingPortalRoutes.js";
import { registerCustomerCheckoutStatusRoutes } from "../server/customerCheckoutStatusRoutes.js";
import { registerCustomerApprovalRoutes } from "../server/customerApprovalRoutes.js";
import { registerLaunchReadinessRoutes } from "../server/launchReadinessRoutes.js";
import { registerWebsiteHealthRoutes } from "../server/websiteHealthRoutes.js";
import { fetchPinnedPublic, resolvePinnedPublicAddress } from "../server/fetchPinnedPublic.js";
import { registerAiCreditBalanceSyncRoutes } from "../server/aiCreditBalanceSyncRoutes.js";
import { registerSystemStatusRoutes } from "../server/systemStatusRoutes.js";
import { generateIntegrationApiKey, hashIntegrationApiKey } from "../server/integrationApiKey.js";
import { registerLeadWebhookRoutes } from "../server/leadWebhookRoutes.js";
import { registerIntegrationApiKeyRoutes } from "../server/integrationApiKeyRoutes.js";
import { registerWebsiteRevisionRoutes } from "../server/websiteRevisionRoutes.js";
import { registerPublicLeadCaptureRoutes } from "../server/publicLeadCaptureRoutes.js";
import { registerCustomerLeadRoutes } from "../server/customerLeadRoutes.js";
import { registerPublicLeadInteractionRoutes } from "../server/publicLeadInteractionRoutes.js";
import { registerCustomerAppointmentRoutes } from "../server/customerAppointmentRoutes.js";
import { registerAdminAccountLifecycleRoutes } from "../server/adminAccountLifecycleRoutes.js";
import { HANDOVER_GRACE_DAYS, handoverGraceUntil, subscriptionAllowsPermanentDeletion } from "../src/lib/billingLifecycle.js";
import { nextStepForSubmission } from "../src/lib/funnelEngine.js";
import { registerSimpleFunnelAddonRoutes, handleSimpleFunnelAddonWebhook, cancelSimpleFunnelWithParent } from "../server/simpleFunnelAddon.js";
import { registerUnifiedFunnelTierRoutes, handleUnifiedFunnelTierWebhook, cancelUnifiedFunnelWithParent, unifiedFunnelMayServe, getUnifiedFunnelAccess } from "../server/unifiedFunnelTiers.js";
import { processDueFunnelWorkflowRuns, runFunnelAutomations } from "../server/funnelAutomation.js";
// Dark-launch until the new entitlement migration has been installed and verified.
const UNIFIED_FUNNEL_TIERS_ENABLED = process.env.UNIFIED_FUNNEL_TIERS_ENABLED === "true";
import { queueFunnelTrigger, processFunnelTriggerQueue } from "../server/funnelTriggerQueue.js";
import { runFinalLaunchCrawler } from "../server/finalLaunchQa.js";
import { isNewIntroOfferCustomer } from "./introOfferEligibility.js";
import { resolveStripeCommercialPlan } from "../src/lib/stripeCommercialPlanMapping.js";
import { shouldRunMonthlyReportSchedule } from "../src/lib/monthlyGrowthReportWorkflow.js";
import { summarizePlatformTraffic } from "../src/lib/trafficAnalytics.js";
import { recordPaidServicePeriod } from "../server/paidServicePeriods.js";
import { checkMonthlyEnquiryRoutes } from "../server/enquiryRouteChecks.js";
import { generateMonthlyGrowthReportDrafts } from "../server/monthlyGrowthReports.js";
import { registerMonthlyGrowthReportRoutes } from "../server/monthlyGrowthReportRoutes.js";
import { registerEmailProviderRoutes } from "../server/emailProviderRoutes.js";
import { registerEmailTestRoutes } from "../server/emailTestRoutes.js";
import { registerDashboardSummaryRoutes } from "../server/dashboardSummaryRoutes.js";
import {
  inspectServerSupabaseEnvironment,
  SUPABASE_UNCONFIGURED_KEY,
  SUPABASE_UNCONFIGURED_URL,
} from "../server/supabaseEnvironment.js";

dotenv.config();
initServerObservability();

const COMMERCIAL_TERMS_VERSION = "2026.09.27";

const serverSupabaseEnvironment = inspectServerSupabaseEnvironment(process.env);
const supabaseUrl = serverSupabaseEnvironment.configured
  ? serverSupabaseEnvironment.url
  : SUPABASE_UNCONFIGURED_URL;
const supabaseAnonKey = serverSupabaseEnvironment.configured
  ? serverSupabaseEnvironment.anonKey
  : SUPABASE_UNCONFIGURED_KEY;
const supabaseServiceKey = serverSupabaseEnvironment.configured
  ? serverSupabaseEnvironment.serviceKey
  : SUPABASE_UNCONFIGURED_KEY;

if (!serverSupabaseEnvironment.configured) {
  structuredLog("warn", "supabase_server_configuration_unavailable", {
    missingEnvironment: serverSupabaseEnvironment.missing,
    invalidEnvironment: serverSupabaseEnvironment.invalid,
  });
}

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

const supabase = createClient(supabaseUrl, supabaseAnonKey);
// Admin client for server-side operations that should bypass RLS
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

/**
 * Production-safe shared limiter: prefer Upstash when available, otherwise
 * use the existing Supabase Postgres RPC with an atomic UPSERT.
 * No additional infrastructure account is required for the PostgreSQL path.
 */
const postgresRateLimiter = serverSupabaseEnvironment.configured ? {
  async eval(_script: string, keys: string[], args: (string | number)[]): Promise<unknown> {
    const { data, error } = await supabaseAdmin.rpc("bs_consume_abuse_quota", {
      p_key: keys[0],
      p_max: Number(args[0]),
      p_window_ms: Number(args[1]),
    });
    if (error) {
      structuredLog("error", "postgres_abuse_counter_unavailable", { code: String(error.code || "rpc_failure") });
      throw new Error("Shared rate limiter database RPC unavailable");
    }
    return data;
  },
} : null;
const rateLimitStore = redis || postgresRateLimiter;
if (!rateLimitStore) {
  structuredLog("warn", "shared_rate_limit_store_unconfigured", {
    message: "No Redis or PostgreSQL shared abuse counter is configured.",
  });
} else {
  structuredLog("info", "shared_rate_limit_backend_selected", { backend: redis ? "redis" : "postgres" });
}
const abuseProtection = new SharedAbuseProtection({
  redis: rateLimitStore,
  requireShared: process.env.ABUSE_REQUIRE_SHARED_REDIS === "true" ||
    process.env.ABUSE_REQUIRE_SHARED_STORE === "true" ||
    process.env.VERCEL_ENV === "production",
  hashSecret: process.env.ABUSE_RATE_LIMIT_HASH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  warn: (message, context) => structuredLog("warn", message, context),
});

let platformSettings: any = null;
let platformSettingsLoadedAt = 0;
const PLATFORM_SETTINGS_TTL_MS = 60_000;
let launchFlags: LaunchFlags = DEFAULT_LAUNCH_FLAGS;
let launchFlagsLoadedAt = 0;

async function refreshLaunchFlags(force = false): Promise<LaunchFlags> {
  // E2E runs use deterministic local defaults; never make the test server depend
  // on a real Supabase project or network availability.
  if (process.env.E2E_TEST === "true") return launchFlags;
  if (!serverSupabaseEnvironment.configured) return DEFAULT_LAUNCH_FLAGS;
  if (!force && Date.now() - launchFlagsLoadedAt < PLATFORM_SETTINGS_TTL_MS) return launchFlags;
  try {
    const { data, error } = await supabaseAdmin.from("settings").select("content").eq("id", "launch_flags").maybeSingle();
    if (error) throw error;
    launchFlags = normalizeLaunchFlags(data?.content);
    launchFlagsLoadedAt = Date.now();
  } catch (error) {
    // Fail closed: a settings outage must not expose the new catalogue or AI controls.
    launchFlags = DEFAULT_LAUNCH_FLAGS;
    captureServerError(error, { phase: "launch_flags_refresh" });
  }
  return launchFlags;
}

async function refreshPlatformSettings(force = false) {
  // Keep browser tests hermetic. Production still loads settings from Supabase.
  if (process.env.E2E_TEST === "true") return;
  if (!serverSupabaseEnvironment.configured) return;
  if (!force && Date.now() - platformSettingsLoadedAt < PLATFORM_SETTINGS_TTL_MS) return;
  try {
    const { data, error } = await supabaseAdmin
      .from("settings")
      .select("content")
      .eq("id", "platform")
      .maybeSingle();
    if (error) throw error;
    if (data?.content) {
      const stripeKeyChanged = data.content.stripeSecretKey !== platformSettings?.stripeSecretKey;
      const resendKeyChanged = data.content.resendApiKey !== platformSettings?.resendApiKey;
      platformSettings = data.content;
      if (stripeKeyChanged) stripeInstance = null;
      if (resendKeyChanged) resendConfigCache.clear();
    }
    platformSettingsLoadedAt = Date.now();
  } catch (err) {
    captureServerError(err, { phase: "platform_settings_refresh" });
  }
}

refreshPlatformSettings().catch((error) => captureServerError(error, { phase: "platform_settings_initial_load" }));

// Dist folder resolution
const distPath = path.resolve(process.cwd(), "dist");

let stripeInstance: Stripe | null = null;
const merchantStripeCache = new Map<
  string,
  { instance: Stripe; timestamp: number }
>();

type ResendPurpose = "transactional" | "sales";
type ResendProviderConfig = { expires: number; key: string; from: string; client: Resend };
const resendConfigCache = new Map<ResendPurpose, ResendProviderConfig>();
async function getResendProvider(purpose: ResendPurpose = "transactional"): Promise<{ client: Resend; from: string }> {
  const cached = resendConfigCache.get(purpose);
  if (!cached || cached.expires <= Date.now()) {
    // Only the server-role connection reads Vault; API keys are never returned to the UI.
    const { data, error } = await supabaseAdmin.rpc("get_resend_provider_credentials_for_purpose", { p_purpose: purpose });
    if (error) {
      structuredLog("warn", "resend_provider_vault_read_failed", { code: error.code || "unknown", purpose });
      throw new Error("RESEND_CONFIG_ERROR");
    }
    const portal = Array.isArray(data) ? data[0] : null;
    const key = String(portal?.api_key || process.env.RESEND_API_KEY || "").trim();
    const from = String(portal?.from_address || process.env.RESEND_FROM_EMAIL || platformSettings?.emailFrom || "").trim();
    if (!key.startsWith("re_") || key.includes("TODO") || !from) throw new Error("RESEND_CONFIG_ERROR");
    resendConfigCache.set(purpose, { expires: Date.now() + 15_000, key, from, client: new Resend(key) });
  }
  const config = resendConfigCache.get(purpose)!;
  return { client: config.client, from: config.from };
}
const MAX_CACHE_SIZE = 500; // Keep up to 500 active merchant instances in memory
const CACHE_TTL = 1000 * 60 * 60; // 1 hour TTL

async function getStripe(merchantBusinessId?: string) {
  // Preview-only checkout tests can supply an isolated Stripe test key without
  // ever changing the production/live credential. The flag is deliberately
  // explicit so production continues using the live key by default.
  const configuredPlatformKey =
    process.env.NODE_ENV !== "production" &&
    process.env.STRIPE_TEST_DYNAMIC_PRICES === "true" &&
    process.env.STRIPE_TEST_SECRET_KEY
      ? process.env.STRIPE_TEST_SECRET_KEY
      : process.env.STRIPE_SECRET_KEY;
  let key = configuredPlatformKey;

  if (merchantBusinessId) {
    const cached = merchantStripeCache.get(merchantBusinessId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      cached.timestamp = Date.now(); // Refresh timestamp
      return cached.instance;
    }

    // Cleanup cache if it gets too big
    if (merchantStripeCache.size > MAX_CACHE_SIZE) {
      const oldestKey = merchantStripeCache.keys().next().value;
      if (oldestKey) merchantStripeCache.delete(oldestKey);
    }

    const { data: biz } = await supabaseAdmin
      .from("businesses")
      .select("stripe_secret_key, stripe_connected_account_id")
      .eq("id", merchantBusinessId)
      .single();

    // Case 1: Merchant provided their own Secret Key (legacy/manual)
    if (biz?.stripe_secret_key && biz.stripe_secret_key.trim() !== "") {
      key = biz.stripe_secret_key.trim();
      const merchantStripe = new Stripe(key, {
        apiVersion: "2025-01-27.acacia" as any,
      });
      merchantStripeCache.set(merchantBusinessId, {
        instance: merchantStripe,
        timestamp: Date.now(),
      });
      return merchantStripe;
    }

    // Case 2: Merchant used Stripe Connect (Single Click)
    if (biz?.stripe_connected_account_id) {
      const platformKey = configuredPlatformKey;
      if (platformKey && platformKey.startsWith("sk_")) {
        const merchantStripe = new Stripe(platformKey, {
          apiVersion: "2025-01-27.acacia" as any,
          stripeAccount: biz.stripe_connected_account_id,
        });
        merchantStripeCache.set(merchantBusinessId, {
          instance: merchantStripe,
          timestamp: Date.now(),
        });
        return merchantStripe;
      }
    }
  }

  if (
    !key ||
    key === "" ||
    key.trim() === "" ||
    key.includes("TODO") ||
    key === "undefined" ||
    key === "null"
  ) {
    throw new Error("STRIPE_CONFIG_ERROR");
  }

  key = key.trim();

  if (key.startsWith("pk_")) {
    throw new Error("STRIPE_SECRET_KEY_REQUIRED_BUT_GOT_PUBLISHABLE");
  }

  if (!key.startsWith("sk_") && !key.startsWith("rk_")) {
    throw new Error("STRIPE_INVALID_KEY_FORMAT");
  }

  if (!stripeInstance) {
    stripeInstance = new Stripe(key, {
      apiVersion: "2025-01-27.acacia" as any,
    });
  }
  return stripeInstance;
}

/**
 * Keep the customer-facing Stripe Product label aligned with the current
 * commercial catalogue without creating replacement Prices or Products.
 * Historical Stripe Prices can retain a retired Product name after the
 * application catalogue is renamed, so repair only the attached Product.
 */
async function syncCommercialStripeProductLabel(
  stripe: Stripe,
  priceId: string,
  expectedName: string,
  expectedDescription?: string | null,
) {
  const livePrice: any = await stripe.prices.retrieve(priceId, { expand: ["product"] });
  const product = livePrice.product && typeof livePrice.product === "object" ? livePrice.product : null;
  if (!product || product.active === false) throw new Error("STRIPE_CATALOG_MISMATCH");
  const expectedProductDescription = String(expectedDescription || "").trim().slice(0, 500);
  const updates: Record<string, string> = {};
  if (String(product.name || "").trim() !== expectedName) updates.name = expectedName;
  if (expectedProductDescription && String(product.description || "").trim() !== expectedProductDescription) {
    updates.description = expectedProductDescription;
  }
  if (Object.keys(updates).length > 0) {
    await stripe.products.update(product.id, updates);
  }
  return livePrice;
}

const app = express();

const jsonBodyParser = express.json({
  limit: "1mb",
  verify: (req: any, _res, buffer) => {
    req.rawBody = buffer;
  },
});

// Most API routes need parsed JSON bodies, including several privileged admin
// routes that are registered before the Stripe webhook. Keep the webhook raw
// so Stripe signature verification receives the exact request bytes.
// Deployment-safe body parsing hotfix verified for production admin actions.
app.use((req, res, next) => {
  if (req.path === "/api/webhook" || req.path === "/api/webhooks/resend") return next();
  return jsonBodyParser(req, res, next);
});

const normalizeCommercialMarket = (value: unknown) => {
  const market = String(value || "").toUpperCase();
  if (market === "MY") return "MY";
  if (market === "SG") return "SG";
  if (market === "GB" || market === "UK") return "GB";
  return "INTL";
};
const commercialCurrencyForMarket = (market: string) => ({ MY: "MYR", SG: "SGD", GB: "GBP", INTL: "USD" } as Record<string, string>)[market] || "USD";
const commercialMarketForCurrency = (currency: unknown) => {
  const normalized = String(currency || "USD").toUpperCase();
  if (normalized === "MYR") return "MY";
  if (normalized === "SGD") return "SG";
  if (normalized === "GBP") return "GB";
  return "INTL";
};
// Privileged OTC waiver resolution. Never read waived amounts from customer input.
const resolveOtcWaiver = async (businessId?: string | null): Promise<"global" | "customer" | null> => {
  const global = await supabaseAdmin.from("commercial_otc_waivers").select("waived").eq("scope","global").maybeSingle();
  if (global.error) throw global.error;
  if (global.data?.waived === true) return "global";
  if (!businessId) return null;
  const account = await supabaseAdmin.from("commercial_otc_waivers").select("waived")
    .eq("scope","customer").eq("business_id",businessId).maybeSingle();
  if (account.error) throw account.error;
  return account.data?.waived === true ? "customer" : null;
};
app.use(compression());
app.disable("x-powered-by");
app.use((req, res, next) => {
  const localDevelopment = process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  const requestId = String(req.headers["x-request-id"] || crypto.randomUUID());
  (req as any).requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Origin-Agent-Cluster", "?1");
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(self)",
  );
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `script-src 'self'${localDevelopment ? " 'unsafe-inline'" : ""} https://js.stripe.com https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://s.pinimg.com https://challenges.cloudflare.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      `connect-src 'self'${localDevelopment ? " ws://127.0.0.1:* ws://localhost:*" : ""} https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://api.deepseek.com https://api.openai.com https://api.resend.com https://ct.pinterest.com https://challenges.cloudflare.com https://*.sentry.io https://*.ingest.sentry.io`,
      "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://ct.pinterest.com https://challenges.cloudflare.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
      "form-action 'self' https://checkout.stripe.com",
    ].join("; "),
  );
  next();
});
app.use(requestLogger);
app.use("/api", defaultApiCachePolicy);

// Read-only public content can be inspected in Vercel preview without granting
// the preview deployment access to production Supabase or Stripe credentials.
app.use(async (req, res, next) => {
  if (!isPreviewPublicRead(process.env, req.method, req.path, serverSupabaseEnvironment.configured)) {
    return next();
  }
  try {
    const payload = await fetchPublishedPreviewContent(req.path);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.setHeader("X-Bennie-Preview-Source", "published-public-only");
    return res.status(200).json(payload);
  } catch {
    // Never substitute sample amounts or route preview writes into production.
    return res.status(503).json({ error: "Published public content could not be verified." });
  }
});
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const STATE_MAX_AGE_MS = 10 * 60 * 1000;
const UUID_SCHEMA = z.string().uuid();
const EMAIL_SCHEMA = z.string().email().max(254);
const TEXT_SCHEMA = z.string().trim().min(1).max(500);
const OPTIONAL_TEXT_SCHEMA = z.string().trim().max(5000).optional().nullable();
const BILLING_GRACE_DAYS = Math.max(0, Number(process.env.BILLING_GRACE_DAYS || 7));
const PUBLIC_URL_SCHEMA = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "URL must use http or https");


const PORTFOLIO_LEAD_ORIGIN = "https://portfolio.bennietay.com";

function portfolioLeadCors(req: any, res: any, next: any) {
  const origin = String(req.headers.origin || "");
  res.setHeader("Vary", "Origin");
  if (origin === PORTFOLIO_LEAD_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", PORTFOLIO_LEAD_ORIGIN);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (origin !== PORTFOLIO_LEAD_ORIGIN) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  return next();
}

function getClientIp(req: any) {
  return getRateLimitClientIp(req);
}

function rateLimit(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  key?: (req: any) => string;
}) {
  return async (req: any, res: any, next: any) => {
    // The test bypass must never run on a hosted deployment.
    if (process.env.E2E_TEST === "true" && !process.env.VERCEL && process.env.NODE_ENV !== "production") return next();

    const result = await abuseProtection.consume({
      keyPrefix: options.keyPrefix,
      identity: options.key ? String(options.key(req)) : getClientIp(req),
      windowMs: options.windowMs,
      max: options.max,
      sensitive: isSensitiveRateLimit(options.keyPrefix),
    });
    res.setHeader("X-RateLimit-Limit", String(options.max));
    res.setHeader("X-RateLimit-Remaining", String(result.remaining));
    if (result.status === "allowed") return next();

    res.setHeader("Retry-After", String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
    res.setHeader("Cache-Control", "no-store");
    if (result.status === "unavailable") {
      return res.status(503).json({ error: "This action is temporarily unavailable. Please try again shortly." });
    }
    structuredLog("info", "abuse_rate_limit_exceeded", { scope: options.keyPrefix, source: result.source });
    return res.status(429).json({ error: "Too many requests. Please try again later." });
  };
}

async function verifyPreviewTurnstile(req: any, token?: string | null) {
  const secret = String(process.env.TURNSTILE_SECRET_KEY || "").trim();
  const required = String(process.env.PREVIEW_TURNSTILE_REQUIRED || "").toLowerCase() === "true";

  if (!secret) {
    if (required && (process.env.NODE_ENV === "production" || process.env.VERCEL)) {
      throw new Error("PREVIEW_PROTECTION_NOT_CONFIGURED");
    }
    return { success: true, skipped: true };
  }

  if (!token) throw new Error("PREVIEW_HUMAN_VERIFICATION_REQUIRED");

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  const ip = getClientIp(req);
  if (ip && ip !== "unknown") form.set("remoteip", ip);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(8_000),
  });
  const result = await response.json().catch(() => null) as any;
  if (!response.ok || result?.success !== true) throw new Error("PREVIEW_HUMAN_VERIFICATION_FAILED");
  return { success: true, skipped: false };
}

function validateBody<T extends z.ZodTypeAny>(schema: T, req: any, res: any) {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: "Invalid request body",
      details: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return null;
  }
  return result.data as z.infer<T>;
}

const previewClaimSecret = () => String(
  process.env.PREVIEW_ORDER_CLAIM_SECRET
  || process.env.SUPABASE_SERVICE_ROLE_KEY
  || "",
).trim();

function createPreviewClaimToken(payload: {
  businessId: string;
  email: string;
  sessionId: string;
  previewId: string;
  exp: number;
}) {
  const secret = previewClaimSecret();
  if (!secret) throw new Error("PREVIEW_CLAIM_SECRET_MISSING");
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

function verifyPreviewClaimToken(token: string) {
  const secret = previewClaimSecret();
  if (!secret) throw new Error("PREVIEW_CLAIM_SECRET_MISSING");
  const [body, signature] = String(token || "").split(".");
  if (!body || !signature) throw new Error("INVALID_PREVIEW_CLAIM");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) {
    throw new Error("INVALID_PREVIEW_CLAIM");
  }
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (!payload?.businessId || !payload?.email || !payload?.sessionId || !payload?.previewId || Number(payload?.exp || 0) < Date.now()) {
    throw new Error("EXPIRED_PREVIEW_CLAIM");
  }
  return payload as { businessId: string; email: string; sessionId: string; previewId: string; exp: number };
}

function safeErrorMessage(error: any) {
  if (!error?.message) return "Unexpected server error";
  if (
    error.message.includes("SUPABASE_SERVICE_ROLE_KEY") ||
    error.message.includes("STRIPE_SECRET_KEY") ||
    error.message.includes("API key")
  ) {
    return "Server configuration error";
  }
  return error.message;
}

function isTestAccountEmail(email: unknown) {
  const normalized = String(email || "").trim().toLowerCase();
  return normalized.endsWith("@example.test") || normalized.includes("+e2e@");
}

function sanitizeFileName(value: string) {
  return (value || "customer")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "customer";
}

function escapeHtml(value: any) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function buildWebsiteHtmlSnapshot(website: any, business: any) {
  const pages = Array.isArray(website?.pages) ? website.pages : [];
  const primary = website?.theme?.primaryColor || "#4f46e5";
  const secondary = website?.theme?.secondaryColor || "#0f172a";
  const nav = pages
    .map((page: any) => `<a href="#page-${escapeHtml(page.slug || "home")}">${escapeHtml(page.title || "Page")}</a>`)
    .join("");
  const pageMarkup = pages
    .map((page: any) => {
      const sections = Array.isArray(page.sections) ? page.sections : [];
      const sectionMarkup = sections
        .filter((section: any) => section?.isVisible !== false)
        .map((section: any) => {
          const content = section?.content || {};
          const items = Array.isArray(content.items)
            ? `<div class="cards">${content.items
                .map((item: any) => `
                  <article>
                    <h3>${escapeHtml(item.title || item.name || item.question || "Item")}</h3>
                    <p>${escapeHtml(item.description || item.text || item.answer || item.role || "")}</p>
                  </article>
                `)
                .join("")}</div>`
            : "";

          return `
            <section class="section section-${escapeHtml(section.type || "content")}">
              <p class="eyebrow">${escapeHtml(section.type || "Section")}</p>
              <h2>${escapeHtml(content.headline || content.title || content.buttonText || section.type || "Section")}</h2>
              <p>${escapeHtml(content.subheadline || content.description || content.defaultMessage || "")}</p>
              ${items}
            </section>
          `;
        })
        .join("");

      return `
        <main id="page-${escapeHtml(page.slug || "home")}" class="page">
          <h1>${escapeHtml(page.title || business?.name || "Website")}</h1>
          ${sectionMarkup}
        </main>
      `;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(website?.seo?.title || business?.name || "Exported Website")}</title>
  <meta name="description" content="${escapeHtml(website?.seo?.description || "")}" />
  <style>
    :root { --primary: ${escapeHtml(primary)}; --secondary: ${escapeHtml(secondary)}; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; background: #f8fafc; line-height: 1.6; }
    header { padding: 24px; background: white; border-bottom: 1px solid #e2e8f0; position: sticky; top: 0; z-index: 10; }
    nav { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 12px; }
    nav a { color: var(--primary); font-weight: 800; text-decoration: none; }
    .page { max-width: 1120px; margin: 0 auto; padding: 56px 20px; }
    h1 { font-size: clamp(2.5rem, 6vw, 5rem); line-height: .95; letter-spacing: -.04em; margin: 0 0 32px; }
    h2 { font-size: clamp(1.75rem, 4vw, 3.5rem); line-height: 1; letter-spacing: -.03em; margin: 8px 0 16px; }
    .section { padding: 32px; border: 1px solid #e2e8f0; border-radius: 28px; background: white; margin: 20px 0; box-shadow: 0 12px 30px rgba(15, 23, 42, .05); }
    .section-hero { background: var(--secondary); color: white; }
    .eyebrow { color: var(--primary); text-transform: uppercase; letter-spacing: .18em; font-size: 12px; font-weight: 900; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 24px; }
    article { padding: 18px; border-radius: 18px; background: #f8fafc; border: 1px solid #e2e8f0; }
    footer { padding: 40px 24px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <header>
    <strong>${escapeHtml(business?.name || "Exported Website")}</strong>
    <nav>${nav}</nav>
  </header>
  ${pageMarkup}
  <footer>Portable website handover exported from Bennie Studio.</footer>
</body>
</html>`;
}

function getStateSecret() {
  return (
    process.env.STRIPE_CONNECT_STATE_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.STRIPE_SECRET_KEY ||
    "development-state-secret"
  );
}

function signStatePayload(payload: Record<string, any>) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getStateSecret())
    .update(body)
    .digest("hex");
  return `${body}.${signature}`;
}

function verifyStatePayload(state: string) {
  const [body, signature] = state.split(".");
  if (!body || !signature) throw new Error("Invalid OAuth state");

  const expected = crypto
    .createHmac("sha256", getStateSecret())
    .update(body)
    .digest("hex");

  if (
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    throw new Error("Invalid OAuth state signature");
  }

  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  if (!payload.createdAt || Date.now() - payload.createdAt > STATE_MAX_AGE_MS) {
    throw new Error("OAuth state expired");
  }
  return payload;
}

const dnsPromises = dns.promises;

async function checkDomainDns(domain: string) {
  const isWww = domain.startsWith("www.");
  const records: Array<{
    type: string;
    name: string;
    value: string;
    expected: string;
    detected: boolean;
  }> = [];
  const expected = isWww ? getPrimaryVercelCname() : VERCEL_APEX_A;
  const acceptedCnames = getAcceptedVercelCnames();
  const isAcceptedCname = (record: string) => acceptedCnames.includes(record.replace(/\.$/, "").toLowerCase());
  let dnsDetected = false;
  let error = "";

  try {
    if (isWww) {
      const cnameRecords = await dnsPromises.resolveCname(domain).catch(() => []);
      const aRecords = await dnsPromises.resolve4(domain).catch(() => []);
      dnsDetected =
        cnameRecords.some(isAcceptedCname) ||
        aRecords.includes(VERCEL_APEX_A);
      records.push({
        type: "CNAME",
        name: "www",
        value: cnameRecords.join(", ") || "Not detected",
        expected,
        detected: cnameRecords.some(isAcceptedCname),
      });
      records.push({
        type: "A",
        name: "www",
        value: aRecords.join(", ") || "Not detected",
        expected: VERCEL_APEX_A,
        detected: aRecords.includes(VERCEL_APEX_A),
      });
    } else {
      const aRecords = await dnsPromises.resolve4(domain).catch(() => []);
      dnsDetected = aRecords.includes(VERCEL_APEX_A);
      records.push({
        type: "A",
        name: "@",
        value: aRecords.join(", ") || "Not detected",
        expected,
        detected: dnsDetected,
      });
      const wwwDomain = `www.${domain}`;
      const cnameRecords = await dnsPromises.resolveCname(wwwDomain).catch(() => []);
      records.push({
        type: "CNAME",
        name: "www",
        value: cnameRecords.join(", ") || "Optional",
        expected: getPrimaryVercelCname(),
        detected: cnameRecords.some(isAcceptedCname),
      });
    }
  } catch (err: any) {
    error = err?.message || "DNS lookup failed";
  }

  return { dnsDetected, records, error };
}

async function checkHttpsIssued(domain: string) {
  try {
    await axios.get(`https://${domain}`, {
      timeout: 6000,
      maxRedirects: 0,
      validateStatus: () => true,
    });
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  // Supabase Auth Middleware
  const authenticate = createAuthenticateRequest(supabase);

  const claimPendingCustomerBusiness = async (userId: string, email: string) => {
    if (!userId || !email) return null;
    const normalizedEmail = String(email).trim().toLowerCase();
    const { data: pendingBusiness, error: pendingError } = await supabaseAdmin
      .from("businesses")
      .select("id,onboarding_steps")
      .is("owner_id", null)
      .eq("status", "pending")
      .contains("onboarding_steps", { customerContact: { email: normalizedEmail } })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pendingError) throw pendingError;
    if (!pendingBusiness) return null;
    const { data: claimedBusiness, error: claimError } = await supabaseAdmin
      .from("businesses")
      .update({ owner_id: userId, updated_at: new Date().toISOString() })
      .eq("id", pendingBusiness.id).is("owner_id", null).select("id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimedBusiness) return null;
    const { data: claimedProfile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({ business_id: pendingBusiness.id, role: "business_admin", status: "active", onboarding_completed: false })
      .eq("id", userId).is("business_id", null).select("*").single();
    if (profileError) throw profileError;
    return { businessId: pendingBusiness.id, profile: claimedProfile };
  };

  // Profile bootstrap is server-owned. Signup metadata may select only the
  // explicitly safe public account class (customer or affiliate); it can
  // never request staff, platform, or administrator privileges.
  app.post("/api/auth/ensure-profile", authenticate, async (req: any, res: any) => {
    const userId = String(req.user?.id || "");
    const email = String(req.user?.email || "").trim().toLowerCase();
    const signupKind = String(req.user?.user_metadata?.signup_kind || "").trim().toLowerCase();
    const initialRole = signupKind === "affiliate" ? "affiliate" : "business_admin";
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { data: existing, error: existingError } = await supabaseAdmin
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        if (!existing.business_id && email && !["super_admin", "platform_staff", "affiliate"].includes(String(existing.role || ""))) {
          const claimed = await claimPendingCustomerBusiness(userId, email);
          if (claimed?.profile) return res.json({ profile: claimed.profile, created: false, customerBusinessClaimed: true });
        }
        return res.json({ profile: existing, created: false });
      }

      const { data: created, error: createError } = await supabaseAdmin
        .from("profiles")
        .insert({ id: userId, email, role: initialRole })
        .select("*")
        .single();
      if (createError) {
        // A concurrent auth callback may have won the insert race. Re-read
        // rather than retrying a second write or changing the existing role.
        const { data: raced } = await supabaseAdmin.from("profiles").select("*").eq("id", userId).maybeSingle();
        if (raced) return res.json({ profile: raced, created: false });
        throw createError;
      }
      if (email && initialRole === "business_admin") {
        const claimed = await claimPendingCustomerBusiness(userId, email);
        if (claimed?.profile) return res.status(201).json({ profile: claimed.profile, created: true, customerBusinessClaimed: true });
      }
      return res.status(201).json({ profile: created, created: true });
    } catch (error) {
      console.error("Profile provisioning failed", error);
      return res.status(503).json({ error: "PROFILE_PROVISIONING_FAILED" });
    }
  });

  const { getProfileForUser, assertBusinessAccess, assertBusinessRoleAccess, assertBusinessAdminAccess, handleAccessError } = createBusinessAccess(supabaseAdmin);

  const normalizeAffiliateReferralCode = (value: unknown) =>
    String(value || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 120);

  const resolvePlatformAffiliateAttribution = async (value: unknown) => {
    const referralCode = normalizeAffiliateReferralCode(value);
    if (!referralCode) return null;
    const { data, error } = await supabaseAdmin
      .from("affiliates")
      .select("id,uid,referral_code,status,business_id")
      .eq("referral_code", referralCode)
      .is("business_id", null)
      .in("status", ["active", "approved"])
      .maybeSingle();
    if (error) throw error;
    return data || null;
  };

  const canManageLeadInbox = (profile: any) =>
    String(profile?.status || "").toLowerCase() === "active" &&
    (profile?.role === "super_admin" ||
    (profile?.role === "platform_staff" &&
      ["sales", "customer_health"].some((permission) =>
        Array.isArray(profile.staff_permissions) && profile.staff_permissions.includes(permission),
      )));

  const superAdminOnly = async (req: any, res: any, next: any) => {
    try {
      // Use the user's token to query their own profile to satisfy RLS
      const authHeader = req.headers.authorization;
      const userSupabase = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });

      const { data: profile, error } = await userSupabase
        .from("profiles")
        .select("role,status")
        .eq("id", req.user.id)
        .single();

      if (
        error
        || profile?.role !== "super_admin"
        || String(profile?.status || "").toLowerCase() !== "active"
      ) {
        console.warn(
          `Admin access denied for ${req.user.email}. Role: ${profile?.role || "none"}`,
        );
        return res
          .status(403)
          .json({ error: "Forbidden: Super Admin access required" });
      }
      next();
    } catch (err) {
      console.error("Superadmin middleware error:", err);
      res
        .status(500)
        .json({ error: "Internal Server Error verifying admin status" });
    }
  };

  registerFinanceRoutes(app, supabaseAdmin, authenticate, getProfileForUser);

  const aiAccessGuard = createAiAccessGuard({ getProfileForUser, refreshLaunchFlags, supabaseAdmin });

  app.get(
    "/api/admin/affiliates/unpaid-total",
    authenticate,
    superAdminOnly,
    async (_req: any, res: any) => {
      const { data, error } = await supabaseAdmin.rpc("sum_unpaid_earnings");
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ unpaidTotal: Number(data || 0) });
    },
  );

  registerWebsitePortfolioRoutes(app, supabaseAdmin, authenticate, getProfileForUser);
  registerInternalRoleTestRoutes(app,supabaseAdmin,authenticate,getProfileForUser);
  registerWebsiteAddonRoutes(app, supabaseAdmin, authenticate, getProfileForUser, getStripe);

  registerWebsiteHandoverExportRoutes({
    app,
    authenticate,
    getProfileForUser,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    sanitizeFileName,
  });

  registerCustomerOffboardingRoutes({
    app,
    authenticate,
    getProfileForUser,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    handoverGraceDays: HANDOVER_GRACE_DAYS,
    subscriptionAllowsPermanentDeletion,
  });

  registerCustomerAccountDeletionRoutes({
    app,
    authenticate,
    getProfileForUser,
    supabaseAdmin,
    subscriptionAllowsPermanentDeletion,
    safeErrorMessage,
  });

  registerAdminAccountLifecycleRoutes({
    app,
    authenticate,
    superAdminOnly,
    UUID_SCHEMA,
    validateBody,
    z,
    supabaseAdmin,
    subscriptionAllowsPermanentDeletion,
    safeErrorMessage,
  });

  const stripeTimestampToIso = (value?: number | null) =>
    value ? new Date(value * 1000).toISOString() : null;

  const billingGraceUntil = (preferredUnix?: number | null) =>
    stripeTimestampToIso(preferredUnix) ||
    new Date(Date.now() + BILLING_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const resolveBusinessForStripe = async (input: { subscriptionId?: string | null; customerId?: string | null }) => {
    const filters = [
      input.subscriptionId ? `stripe_subscription_id.eq.${input.subscriptionId}` : "",
      input.customerId ? `stripe_customer_id.eq.${input.customerId}` : "",
    ].filter(Boolean);
    if (!filters.length) return null;
    const { data, error } = await supabaseAdmin
      .from("businesses")
      .select("id, owner_id, stripe_subscription_id,plan,commercial_product_slug")
      .or(filters.join(","))
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as { id: string; plan?: string; commercial_product_slug?: string; owner_id?: string | null; stripe_subscription_id?: string | null } | null;
  };

  const syncUserSubscriptionByStripe = async (input: {
    subscriptionId?: string | null;
    customerId?: string | null;
    status: string;
    planId?: string | null;
    commercialProductSlug?: string | null;
    commercialMarket?: string | null;
    contractStartDate?: string | null;
    minimumTermMonths?: number | null;
    renewalState?: string | null;
    lastPaymentStatus?: string | null;
    lastWebhookEventId?: string | null;
    currentPeriodStart?: string | null;
    currentPeriodEnd?: string | null;
  }) => {
    const filters = [
      input.subscriptionId ? `stripe_subscription_id.eq.${input.subscriptionId}` : "",
      input.customerId ? `stripe_customer_id.eq.${input.customerId}` : "",
    ].filter(Boolean);
    if (!filters.length) return null;

    const payload: Record<string, any> = { status: input.status };
    if (input.planId !== undefined) payload.plan_id = input.planId;
    if (input.currentPeriodStart) payload.current_period_start = input.currentPeriodStart;
    if (input.currentPeriodEnd) payload.current_period_end = input.currentPeriodEnd;
    if (input.commercialProductSlug !== undefined) payload.commercial_product_slug = input.commercialProductSlug;
    if (input.commercialMarket !== undefined) payload.commercial_market = input.commercialMarket;
    if (input.contractStartDate !== undefined) payload.contract_start_date = input.contractStartDate;
    if (input.minimumTermMonths !== undefined) {
      payload.minimum_term_months = input.minimumTermMonths;
      if (input.contractStartDate && input.minimumTermMonths) {
        const end = new Date(input.contractStartDate);
        end.setUTCMonth(end.getUTCMonth() + input.minimumTermMonths);
        payload.minimum_term_end_date = end.toISOString().slice(0, 10);
      }
    }
    if (input.renewalState !== undefined) payload.renewal_state = input.renewalState;
    if (input.lastPaymentStatus !== undefined) payload.last_payment_status = input.lastPaymentStatus;
    if (input.lastWebhookEventId !== undefined) payload.last_webhook_event_id = input.lastWebhookEventId;

    const { data, error } = await supabaseAdmin
      .from("user_subscriptions")
      .update(payload)
      .or(filters.join(","))
      .select("user_id");
    if (error) throw error;
    return (data?.[0] || null) as { user_id: string } | null;
  };

  const insertBillingLifecycleEvent = async (payload: Record<string, any>) => {
    const { data: inserted, error } = await supabaseAdmin
      .from("billing_lifecycle_events")
      .insert(payload)
      .select("id,business_id,event_type,status,metadata,due_at")
      .maybeSingle();
    if (error) console.warn("Billing lifecycle event skipped:", error.message);
    if (error || !inserted || inserted.status !== "open") return;

    const followUp = inserted.event_type === "cancellation_requested"
      ? {
          task_type: "retention_save",
          action: "Review the customer’s reason, confirm what is working or missing, and offer a suitable pause, plan change, or handover option without delaying their cancellation rights.",
        }
      : inserted.event_type === "payment_failed"
        ? {
            task_type: "payment_recovery",
            action: "Contact the customer through the approved billing-support process, explain how to update payment, and monitor the grace period.",
          }
        : null;
    if (!followUp) return;

    const { error: taskError } = await supabaseAdmin.from("delivery_tasks").insert({
      business_id: inserted.business_id,
      task_type: followUp.task_type,
      source: "retention",
      priority: "high",
      due_at: inserted.due_at || new Date().toISOString(),
      metadata: {
        action: followUp.action,
        billingEventId: inserted.id,
        reason: typeof inserted.metadata?.reason === "string" ? inserted.metadata.reason : null,
      },
      idempotency_key: `billing-event:${inserted.id}`,
    });
    if (taskError && taskError.code !== "23505") {
      console.warn("Billing retention follow-up task skipped:", taskError.message);
    }
  };

  registerCustomerManagedServiceRoutes({
    app,
    authenticate,
    getProfileForUser,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    handoverGraceDays: HANDOVER_GRACE_DAYS,
    handoverGraceUntil,
    getStripe,
    insertBillingLifecycleEvent,
    stripeTimestampToIso,
    safeErrorMessage,
  });

  const insertFinanceTransaction = async (payload: Record<string, any>) => {
    const { data: settings } = await supabaseAdmin.from("finance_settings").select("base_currency").eq("id", "platform").maybeSingle();
    const currency = String(payload.currency || "USD").toUpperCase();
    const baseCurrency = String(settings?.base_currency || "MYR").toUpperCase();
    const sameCurrency = currency === baseCurrency;
    const suppliedBaseAmount = payload.base_currency_amount == null ? null : Number(payload.base_currency_amount);
    const baseAmount = sameCurrency ? Number(payload.amount) : (Number.isFinite(suppliedBaseAmount) ? suppliedBaseAmount : null);
    const sourceType = String(payload.source_type || "");
    const sourceId = String(payload.source_id || "");
    if (sourceType && sourceId) {
      const { data: existing, error: lookupError } = await supabaseAdmin
        .from("finance_transactions")
        .select("id")
        .eq("source_type", sourceType)
        .eq("source_id", sourceId)
        .limit(1)
        .maybeSingle();
      if (lookupError) {
        console.warn("Finance transaction duplicate check skipped:", lookupError.message);
        return;
      }
      if (existing) return;
    }
    const { error } = await supabaseAdmin.from("finance_transactions").insert({
      ...payload,
      currency,
      base_currency: baseAmount == null ? null : baseCurrency,
      base_currency_amount: baseAmount,
      reconciliation_status: baseAmount == null ? "REVIEW_REQUIRED" : (payload.reconciliation_status || "UNRECONCILED"),
      review_status: baseAmount == null ? "REVIEW_REQUIRED" : (payload.review_status || "NOT_REVIEWED"),
      document_status: payload.document_status || "MISSING",
    });
    if (error) console.warn("Finance transaction skipped:", error.message);
  };

  // Reconciles cancellation requests that were made during the minimum term.
  // This is deliberately idempotent: every run re-reads Stripe before writing
  // the local state and treats an already-scheduled/cancelled subscription as
  // successfully reconciled.
  const processPendingCancellations = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const startedAt = new Date().toISOString();
    const { data: workerRun } = await supabaseAdmin.from("billing_worker_runs").insert({
      worker_name: "pending-cancellations", started_at: startedAt, status: "running",
    }).select("id").single();
    const { data: pending, error } = await supabaseAdmin
      .from("user_subscriptions")
      .select("id,user_id,status,minimum_term_end_date,renewal_state,cancel_at_period_end,stripe_subscription_id")
      .eq("renewal_state", "cancellation_requested")
      .lte("minimum_term_end_date", today)
      .in("status", ["active", "trialing", "past_due"])
      .not("stripe_subscription_id", "is", null)
      .limit(200);
    if (error) {
      if (workerRun?.id) await supabaseAdmin.from("billing_worker_runs").update({ status: "failed", completed_at: new Date().toISOString(), error_summary: error.message }).eq("id", workerRun.id);
      throw error;
    }

    const results: Array<Record<string, unknown>> = [];
    for (const subscription of pending || []) {
      try {
        const stripe = await getStripe();
        const current = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id);
        const now = new Date().toISOString();
        if (current.status === "canceled") {
          await supabaseAdmin.from("user_subscriptions").update({
            status: "canceled", renewal_state: "cancelled", cancel_at_period_end: true,
            cancellation_effective_at: now, last_stripe_sync_at: now,
          }).eq("id", subscription.id);
          try {
            const cancelledProfile = await getProfileForUser(subscription.user_id);
            if (cancelledProfile?.business_id) {
              await supabaseAdmin.from("businesses").update({
                subscription_status: "canceled",
                status: "inactive",
                managed_service_cancellation_effective_at: now,
                handover_grace_until: handoverGraceUntil(now),
              }).eq("id", cancelledProfile.business_id);
            }
          } catch (handoverError: any) {
            console.warn("Cancellation reconciliation could not update handover grace", {
              userId: subscription.user_id,
              error: handoverError?.message || handoverError,
            });
          }
          results.push({ id: subscription.id, state: "cancelled", reconciled: true });
          continue;
        }
        const scheduled = current.cancel_at_period_end
          ? current
          : await stripe.subscriptions.update(subscription.stripe_subscription_id, { cancel_at_period_end: true });
        if (!scheduled.cancel_at_period_end) throw new Error("STRIPE_CANCELLATION_NOT_CONFIRMED");
        await supabaseAdmin.from("user_subscriptions").update({
          renewal_state: "cancellation_scheduled", cancel_at_period_end: true,
          cancellation_scheduled_at: now, last_stripe_sync_at: now,
        }).eq("id", subscription.id);
        await insertBillingLifecycleEvent({
          business_id: null, event_type: "cancellation_scheduled", status: "resolved", source: "system",
          metadata: { subscriptionId: subscription.id, stripeSubscriptionId: subscription.stripe_subscription_id },
          resolved_at: now,
        });
        results.push({ id: subscription.id, state: "cancellation_scheduled" });
      } catch (workerError: any) {
        console.error("Pending cancellation reconciliation failed", { subscriptionId: subscription.id, error: workerError?.message });
        results.push({ id: subscription.id, state: "failed", error: "RETRYABLE_STRIPE_RECONCILIATION_FAILURE" });
      }
    }
    const failed = results.filter((result) => result.state === "failed").length;
    if (workerRun?.id) await supabaseAdmin.from("billing_worker_runs").update({
      status: failed ? "failed" : "completed", completed_at: new Date().toISOString(),
      scanned_count: pending?.length || 0, processed_count: results.length - failed, failed_count: failed,
      error_summary: failed ? "One or more subscriptions require retry" : null,
    }).eq("id", workerRun.id);
    return { processed: results.length, failed, results, workerRunId: workerRun?.id || null };
  };

  // Stripe Webhook - MUST be before express.json()
  app.post(
    "/api/webhook",
    express.raw({ type: "application/json" }),
    async (req: any, res: any) => {
      await refreshPlatformSettings();
      const sig = req.headers["stripe-signature"];
      const businessIdParam = req.query.businessId as string;

      // Keep live and sandbox signing secrets separate. The live/platform
      // secret remains the default; an explicitly configured test secret is
      // only tried as a fallback so sandbox events can be verified in an
      // isolated environment without weakening live webhook verification.
      const webhookSecrets = [
        platformSettings?.stripeWebhookSecret,
        process.env.STRIPE_WEBHOOK_SECRET,
        process.env.STRIPE_TEST_WEBHOOK_SECRET,
      ].filter((secret): secret is string => Boolean(secret));

      if (businessIdParam) {
        const { data: biz } = await supabaseAdmin
          .from("businesses")
          .select("stripe_webhook_secret")
          .eq("id", businessIdParam)
          .single();
        if (biz?.stripe_webhook_secret) {
          webhookSecrets.unshift(biz.stripe_webhook_secret);
        }
      }

      if (!sig || webhookSecrets.length === 0) {
        return res
          .status(400)
          .send("Webhook Error: Missing signature or secret");
      }

      let event;
      let verificationError: unknown = null;

      const stripe = await getStripe(businessIdParam);
      for (const secret of webhookSecrets) {
        try {
          event = stripe.webhooks.constructEvent(req.body, sig, secret);
          verificationError = null;
          break;
        } catch (err: any) {
          verificationError = err;
        }
      }

      if (!event) {
        const message = verificationError instanceof Error ? verificationError.message : "Invalid webhook signature";
        console.error(`[Stripe Webhook] Verification Failed: ${message}`);
        return res
          .status(400)
          .send(`Webhook Verification Error: ${message}`);
      }

      console.log(
        `[Stripe Webhook] Received event: ${event.type} (${event.id})`,
      );
      // Ownership is claimed in one database transaction. This prevents two
      // concurrent Stripe deliveries from both applying side effects.
      const { data: claimRows, error: claimError } = await supabaseAdmin.rpc("claim_stripe_webhook_event", {
        p_stripe_event_id: event.id,
        p_event_type: event.type,
        p_stale_after_seconds: 10 * 60,
      });
      const claim = Array.isArray(claimRows) ? claimRows[0] : claimRows;
      if (claimError || !claim) {
        console.error("Stripe webhook idempotency claim failed", claimError);
        return res.status(503).json({ error: "Webhook processing temporarily unavailable" });
      }
      if (!claim.claimed) return res.json({ received: true, duplicate: true, reason: claim.reason });
      try {
      if (!(await handleWebsiteAddonWebhook(supabaseAdmin, getStripe, event)) && !(UNIFIED_FUNNEL_TIERS_ENABLED && await handleUnifiedFunnelTierWebhook(supabaseAdmin, event)) && !(await handleSimpleFunnelAddonWebhook(supabaseAdmin, getStripe, event))) switch (event.type) {
        case "checkout.session.completed": {
          const session = event.data.object as Stripe.Checkout.Session;
          const businessId = session.metadata?.businessId;
          const proposalId = session.metadata?.proposalId;
          const type = session.metadata?.type;
          const publicOrder = session.metadata?.publicOrder === "1";
          const publicOrderId = session.metadata?.orderId;
          const publicLeadId = session.metadata?.leadId;
          const publicPreviewId = session.metadata?.previewId;

          if ((publicOrder || proposalId) && !collectedCheckout(session)) break;
          if (publicOrder) {
            const paidAt = new Date().toISOString();
            if (publicPreviewId && session.payment_status === "paid") {
              const { error } = await supabaseAdmin.rpc("observe_preview", { p_preview: publicPreviewId, p_event: "paid", p_time: new Date(event.created * 1000).toISOString() });
              if (error) throw error;
            }
            if (publicOrderId && UUID_SCHEMA.safeParse(publicOrderId).success) {
              await supabaseAdmin.from("orders").update({
                status: "paid",
                stripe_session_id: session.id,
                customer_name: session.customer_details?.name || undefined,
                customer_email: session.customer_details?.email || session.customer_email || undefined,
                updated_at: paidAt,
              }).eq("id", publicOrderId);
            }
            if (publicLeadId && UUID_SCHEMA.safeParse(publicLeadId).success) {
              const { data: paidLead } = await supabaseAdmin
                .from("leads")
                .select("raw_fields")
                .eq("id", publicLeadId)
                .maybeSingle();
              await supabaseAdmin.from("leads").update({
                status: "won",
                automation_next_action: "Payment received — activate customer account and begin onboarding",
                next_follow_up_at: paidAt,
                raw_fields: {
                  ...(paidLead?.raw_fields || {}),
                  payment: {
                    stripeSessionId: session.id,
                    stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
                    stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
                    paidAt,
                    previewId: publicPreviewId || null,
                    orderId: publicOrderId || null,
                  },
                },
              }).eq("id", publicLeadId);
              await supabaseAdmin.from("sales_tasks").insert({
                lead_id: publicLeadId,
                title: "Activate paid preview customer",
                task_type: "onboarding",
                priority: "high",
                due_at: paidAt,
                metadata: {
                  businessId: businessId || null,
                  previewId: publicPreviewId || null,
                  orderId: publicOrderId || null,
                  stripeSessionId: session.id,
                },
              }).then(({ error }) => {
                if (error) console.warn("Paid preview onboarding task skipped:", error.message);
              });
            }
          }

          if (proposalId && UUID_SCHEMA.safeParse(proposalId).success) {
            const paidAt = new Date().toISOString();
            const { data: currentProposal,error:proposalError } = await supabaseAdmin.from("proposals").select("*").eq("id", proposalId).maybeSingle();
            if(proposalError||!currentProposal)throw Error("Paid proposal not found");
            if (!currentProposal.config?.checkoutSessionId) throw Error("Legacy proposal payment requires finance reconciliation");
            const payerEmail = String(session.customer_details?.email || session.customer_email || "").toLowerCase();
            if (!proposalPaymentMatches(currentProposal, session)
              || currentProposal.config.checkoutSessionId !== session.id
              || currentProposal.config.acceptance?.quoteSignature !== quoteSignature(currentProposal, previewClaimSecret())
              || !payerEmail || payerEmail !== String(currentProposal.accepted_email || "").toLowerCase()) {
              throw Error("Proposal payment mismatch");
            }
            if(currentProposal.config?.pilotId&&!approvedPilot(currentProposal,previewClaimSecret()))throw Error("Pilot approval mismatch");
            const pilot=Boolean(currentProposal.config?.pilotId);
            const payment = {
              stripeSessionId: session.id,
              stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
              stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
              paidAt,
            };
            const { data: paidProposal } = await supabaseAdmin.from("proposals").update({
              status: "Accepted",
              updated_at: paidAt,
              config: { ...(currentProposal?.config || {}), payment },
            }).eq("id", proposalId).select("id,lead_id,business_id,config").maybeSingle();
            if (paidProposal?.business_id && !pilot) {
              await supabaseAdmin.from("businesses").update({
                plan: paidProposal.config?.planId || "website_growth_partner",
                subscription_status: "active",
                stripe_customer_id: payment.stripeCustomerId,
                stripe_subscription_id: payment.stripeSubscriptionId,
              }).eq("id", paidProposal.business_id);
            }
            if (paidProposal?.lead_id) await supabaseAdmin.from("leads").update({ status: "won", automation_next_action: "Begin onboarding and collect website content", next_follow_up_at: paidAt }).eq("id", paidProposal.lead_id);
            await supabaseAdmin.from("proposal_events").insert({ proposal_id: proposalId, event_type: "paid", session_id: session.id, metadata: { amountTotal: session.amount_total, currency: session.currency } });
            await supabaseAdmin.from("sales_tasks").insert({ lead_id: paidProposal?.lead_id || null, proposal_id: proposalId, title: pilot?"Start approved service pilot — confirm access and scope":"Start onboarding for paid proposal", task_type: "onboarding", priority: "high", due_at: paidAt, metadata: { stripeSessionId: session.id,pilotId:currentProposal.config?.pilotId||null } });
            if(pilot)break; // Pilot services never grant managed website entitlements.
          }

          if (businessId) {
            console.log(
              `Processing successful checkout for business: ${businessId} (Type: ${type || "subscription"})`,
            );

            let stripePaymentFacts: any = {};
            try {
              const paymentStripe = await getStripe(businessId);
              const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
              if (paymentIntentId) {
                const paymentIntent = await paymentStripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
                const latestCharge: any = typeof paymentIntent.latest_charge === "object" ? paymentIntent.latest_charge : null;
                const balanceTransaction: any = latestCharge && typeof latestCharge.balance_transaction === "object" ? latestCharge.balance_transaction : null;
                stripePaymentFacts = {
                  stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
                  stripePaymentIntentId: paymentIntent.id,
                  stripeChargeId: latestCharge?.id || null,
                  stripeBalanceTransactionId: balanceTransaction?.id || null,
                  stripeFeeAmount: balanceTransaction?.fee != null ? Number(balanceTransaction.fee) / 100 : null,
                  stripeFeeCurrency: balanceTransaction?.fee_currency || balanceTransaction?.currency || null,
                  stripeExchangeRate: balanceTransaction?.exchange_rate || null,
                  settlementCurrency: balanceTransaction?.currency || null,
                  netAmount: balanceTransaction?.net != null ? Number(balanceTransaction.net) / 100 : Number(session.amount_total || 0) / 100,
                };
              }
            } catch (paymentLookupError) {
              console.warn("Stripe settlement detail lookup failed:", paymentLookupError);
            }

            await insertFinanceTransaction({
              business_id: businessId,
              source_type: "STRIPE_PAYMENT",
              source_id: session.id,
              source_event_id: event.id,
              stripe_customer_id: stripePaymentFacts.stripeCustomerId || (typeof session.customer === "string" ? session.customer : null),
              stripe_payment_intent_id: stripePaymentFacts.stripePaymentIntentId || (typeof session.payment_intent === "string" ? session.payment_intent : null),
              stripe_charge_id: stripePaymentFacts.stripeChargeId || null,
              stripe_balance_transaction_id: stripePaymentFacts.stripeBalanceTransactionId || null,
              stripe_fee_amount: stripePaymentFacts.stripeFeeAmount,
              stripe_fee_currency: stripePaymentFacts.stripeFeeCurrency,
              stripe_exchange_rate: stripePaymentFacts.stripeExchangeRate,
              settlement_currency: stripePaymentFacts.settlementCurrency,
              transaction_type: "income",
              transaction_date: new Date((session.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
              posted_date: new Date().toISOString(),
              description: `Stripe checkout ${type || "subscription"}`,
              counterparty: session.customer_details?.email || session.customer_email || null,
              country: session.customer_details?.address?.country || null,
              currency: session.currency || "USD",
              amount: Number(session.amount_total || 0) / 100,
              payment_method: "stripe_checkout",
              payment_processor: "stripe",
              net_amount: stripePaymentFacts.netAmount ?? Number(session.amount_total || 0) / 100,
              status: "posted",
              category: type === "one_time_package" ? "Website services" : type === "funnel_sale" ? "Funnel revenue" : "Subscription revenue",
              metadata: { stripeSessionId: session.id, checkoutType: type || "subscription" },
            });

            try {
              const stripe = ["product_sale", "funnel_sale"].includes(type || "") ? await getStripe(businessId) : await getStripe();

              if (type === "funnel_sale") {
                const funnelId = session.metadata?.funnelId;
                const funnelStepId = session.metadata?.funnelStepId;
                const funnelSessionId = session.metadata?.funnelSessionId;
                const offerId = session.metadata?.offerId;
                let funnelLeadId = session.metadata?.leadId || null;
                if (funnelSessionId && UUID_SCHEMA.safeParse(funnelSessionId).success) {
                  const { data: funnelSession } = await supabaseAdmin
                    .from("funnel_sessions")
                    .select("lead_id")
                    .eq("id", funnelSessionId)
                    .maybeSingle();
                  funnelLeadId = funnelLeadId || funnelSession?.lead_id || null;
                }
                if (funnelId && UUID_SCHEMA.safeParse(funnelId).success) {
                  await supabaseAdmin.from("funnel_events").insert({
                    business_id: businessId,
                    funnel_id: funnelId,
                    step_id: funnelStepId && UUID_SCHEMA.safeParse(funnelStepId).success ? funnelStepId : null,
                    session_id: funnelSessionId && UUID_SCHEMA.safeParse(funnelSessionId).success ? funnelSessionId : null,
                    lead_id: funnelLeadId && UUID_SCHEMA.safeParse(funnelLeadId).success ? funnelLeadId : null,
                    event_type: "purchase_completed",
                    revenue: Number(session.amount_total || 0) / 100,
                    currency: String(session.currency || "usd").toUpperCase(),
                    revenue_verified: true,
                    metadata: { stripeSessionId: session.id, offerId: offerId || null },
                  });
                  if (funnelLeadId && UUID_SCHEMA.safeParse(funnelLeadId).success) {
                    await supabaseAdmin.from("leads").update({
                      status: "won",
                      automation_next_action: "Funnel purchase completed — deliver the purchased offer",
                      next_follow_up_at: new Date().toISOString(),
                    }).eq("id", funnelLeadId);
                  }
                  if (UNIFIED_FUNNEL_TIERS_ENABLED) {
                  const triggerJob = await queueFunnelTrigger({
                     db: supabaseAdmin, businessId, funnelId,
                     eventKey: "funnel-purchase:" + session.id,
                     triggerEvent: "purchase_completed",
                     leadId: funnelLeadId && UUID_SCHEMA.safeParse(funnelLeadId).success ? funnelLeadId : null,
                     sessionId: funnelSessionId && UUID_SCHEMA.safeParse(funnelSessionId).success ? funnelSessionId : null,
                     context: {
                       email: session.customer_details?.email || session.customer_email || null,
                       amount: Number(session.amount_total || 0) / 100,
                       currency: String(session.currency || "usd").toUpperCase(),
                       offerId: offerId || null,
                     },
                   });
                   if (triggerJob) {
                     try { await processFunnelTriggerQueue({ db: supabaseAdmin, sendEmail: sendFunnelEmail, jobId: triggerJob, limit: 1 }); }
                     catch (error) { console.warn("Purchase trigger queued for retry:", safeErrorMessage(error)); }
                   }
                  } else {
                    try {
                      await runFunnelAutomations({
                        db: supabaseAdmin, sendEmail: sendFunnelEmail,
                        businessId, funnelId, triggerEvent: "purchase_completed",
                        leadId: funnelLeadId && UUID_SCHEMA.safeParse(funnelLeadId).success ? funnelLeadId : null,
                        sessionId: funnelSessionId && UUID_SCHEMA.safeParse(funnelSessionId).success ? funnelSessionId : null,
                        context: {
                          email: session.customer_details?.email || session.customer_email || null,
                          amount: Number(session.amount_total || 0) / 100,
                          currency: String(session.currency || "usd").toUpperCase(),
                          offerId: offerId || null,
                        },
                      });
                    } catch (error) { console.warn("Legacy purchase funnel automation failed:", safeErrorMessage(error)); }
                  }
                }
              } else if (type === "product_sale") {
                const orderId = session.metadata?.orderId;
                if (orderId) {
                  await supabaseAdmin
                    .from("orders")
                    .update({
                      status: "paid",
                      stripe_session_id: session.id,
                      customer_name:
                        session.customer_details?.name || "Customer",
                      customer_email: session.customer_details?.email || "",
                    })
                    .eq("id", orderId);
                  console.log(`Order ${orderId} marked as paid`);
                }
              } else if (type === "one_time_package") {
                // One-time website packages activate the customer's entitlement
                // without attempting to retrieve a subscription that does not exist.
                const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
                const priceId = lineItems.data[0]?.price?.id;
                const { data: paidPrice } = await supabaseAdmin
                  .from("commercial_market_prices")
                  .select("product_id,market,currency,monthly_price,billing_interval,stripe_one_time_price_id")
                  .eq("stripe_one_time_price_id", priceId)
                  .maybeSingle();
                const { data: paidProduct } = paidPrice?.product_id
                  ? await supabaseAdmin.from("commercial_products").select("slug,entitlement_plan_slug").eq("id", paidPrice.product_id).maybeSingle()
                  : { data: null };
                const packageSlug = paidProduct?.entitlement_plan_slug || paidProduct?.slug || session.metadata?.productSlug || "managed-website";
                await supabaseAdmin.from("businesses").update({
                  plan: packageSlug,
                  subscription_status: "active",
                  stripe_customer_id: typeof session.customer === "string" ? session.customer : null,
                  stripe_subscription_id: null,
                }).eq("id", businessId);
                await supabaseAdmin.from("billing_history").insert({
                  business_id: businessId,
                  amount: (session.amount_total || 0) / 100,
                  currency: session.currency || "myr",
                  description: `${paidProduct?.slug || "Website"} one-time package`,
                  status: "paid",
                  stripe_invoice_id: session.id,
                });
              } else if (type === "credits") {
                const topup = await applyStripeCreditTopup(
                  supabaseAdmin,
                  session,
                  event.id,
                  (sessionId) => stripe.checkout.sessions.listLineItems(sessionId),
                );
                if (topup.granted) {
                  console.log(`Successfully added ${topup.credits} credits to business ${businessId}`);
                  if (topup.billingHistoryError) console.warn("Credit top-up ledger is authoritative; billing history insert failed:", topup.billingHistoryError);
                }
              } else {
                // Existing Subscription logic
                const { data: plansData } = await supabaseAdmin
                  .from("plans")
                  .select("*");
                const plans = plansData || [];

                const lineItems = await stripe.checkout.sessions.listLineItems(
                  session.id,
                );
                const priceId = lineItems.data[0]?.price?.id;
                
                const requestedPlanSlug = String(session.metadata?.planId || "").toLowerCase();
                const requestedProductSlug = String(session.metadata?.productSlug || "").toLowerCase();
                const { data: priceMatch } = await supabaseAdmin
                  .from("commercial_market_prices")
                  .select("product_id,market,currency,monthly_price,annual_price")
                  .or(`stripe_monthly_price_id.eq.${priceId},stripe_annual_price_id.eq.${priceId},recurring_stripe_monthly_price_id.eq.${priceId},recurring_stripe_annual_price_id.eq.${priceId},recurring_stripe_setup_price_id.eq.${priceId}`)
                  .maybeSingle();
                let currentProduct: any = null;
                if (priceMatch?.product_id) {
                  const { data } = await supabaseAdmin
                    .from("commercial_products")
                    .select("id,slug,entitlement_plan_slug")
                    .eq("id", priceMatch.product_id)
                    .eq("active", true)
                    .maybeSingle();
                  currentProduct = data;
                } else if (requestedProductSlug) {
                  // New commercial checkouts use inline Stripe prices, so their
                  // price IDs are not present in commercial_market_prices.
                  // productSlug is set by this server when creating the session.
                  const { data } = await supabaseAdmin
                    .from("commercial_products")
                    .select("id,slug,entitlement_plan_slug")
                    .eq("slug", requestedProductSlug)
                    .eq("active", true)
                    .maybeSingle();
                  currentProduct = data;
                }
                let currentPrice: any = priceMatch;
                if (!currentPrice && currentProduct?.id && session.metadata?.market) {
                  const { data } = await supabaseAdmin
                    .from("commercial_market_prices")
                    .select("product_id,market,currency,monthly_price,annual_price")
                    .eq("product_id", currentProduct.id)
                    .eq("market", session.metadata.market)
                    .maybeSingle();
                  currentPrice = data;
                }
                const plan = resolveStripeCommercialPlan(
                  plans,
                  priceId,
                  requestedPlanSlug,
                  currentProduct?.entitlement_plan_slug,
                );
                const planSlug = currentProduct?.entitlement_plan_slug || plan?.slug || requestedPlanSlug;
                const planId = plan?.id;

                if (!planSlug || (!plan && !currentProduct)) {
                  throw new Error(`Unable to map paid Stripe price ${priceId || "unknown"} to an active plan`);
                }

                const subscription = (await stripe.subscriptions.retrieve(
                  session.subscription as string,
                  { expand: ["latest_invoice"] },
                )) as any;

                // Keep the commercial funnel observable from the server-side
                // confirmation point. New products are paid from day one;
                // legacy trial subscriptions are still recorded accurately.
                await supabaseAdmin.from("tracking_events").insert({
                  event_type: subscription.status === "trialing" ? "trial_started" : "paid",
                  source_platform: "stripe",
                  source_page: "/checkout/success",
                  metadata: {
                    businessId,
                    productSlug: currentProduct?.slug || requestedProductSlug || null,
                    subscriptionStatus: subscription.status,
                    stripeSessionId: session.id,
                  },
                });

                // 1. Activate the pending business created by public checkout.
                // A checkout can outlive its pending row (for example, after an
                // account cleanup). Verify the update matched a row; restore it
                // from server-owned Stripe metadata before creating FK children.
                const activatedAt = new Date().toISOString();
                const businessActivation = {
                  stripe_customer_id: session.customer as string,
                  stripe_subscription_id: session.subscription as string,
                  subscription_status: subscription.status,
                  status: "active",
                  plan: planSlug,
                  commercial_product_slug: currentProduct?.slug || requestedProductSlug || null,
                  commercial_market: currentPrice?.market || session.metadata?.market || null,
                  commercial_currency: currentPrice?.currency || session.metadata?.currency || null,
                  commercial_term_months: session.metadata?.termMonths ? Number(session.metadata.termMonths) : null,
                  commercial_started_at: activatedAt,
                  trial_ends_at: stripeTimestampToIso(subscription.trial_end),
                  ai_credits: plan?.monthly_credit_limit || 300
                };
                const { data: activatedBusiness, error: activationError } = await supabaseAdmin
                  .from("businesses")
                  .update(businessActivation)
                  .eq("id", businessId)
                  .select("id")
                  .maybeSingle();
                if (activationError) throw activationError;
                if (!activatedBusiness) {
                  const { error: restoreBusinessError } = await supabaseAdmin
                    .from("businesses")
                    .insert({
                      id: businessId,
                      name: "New Bennie Studio customer",
                      owner_id: null,
                      status: "active",
                      subscription_status: subscription.status,
                      plan: planSlug,
                      industry: "Professional Services",
                      business_nature: "Managed website customer awaiting account activation",
                      business_type: "local_service",
                      lifecycle_stage: "checkout",
                      lifecycle_stage_changed_at: activatedAt,
                      commercial_product_slug: currentProduct?.slug || requestedProductSlug || null,
                      commercial_market: currentPrice?.market || session.metadata?.market || null,
                      commercial_currency: currentPrice?.currency || session.metadata?.currency || null,
                      commercial_term_months: session.metadata?.termMonths ? Number(session.metadata.termMonths) : null,
                      stripe_customer_id: session.customer as string,
                      stripe_subscription_id: session.subscription as string,
                      commercial_started_at: activatedAt,
                      trial_ends_at: stripeTimestampToIso(subscription.trial_end),
                      ai_credits: plan?.monthly_credit_limit || 300,
                      admin_notes: `Restored from confirmed Stripe checkout ${session.id}.`,
                    });
                  if (restoreBusinessError) throw restoreBusinessError;
                  console.warn(`Restored missing business ${businessId} from confirmed Stripe checkout`);
                }

                // An invoice webhook can arrive before checkout has linked the business.
                await recordPaidServicePeriod(supabaseAdmin, subscription.latest_invoice, businessId,
                  currentProduct?.slug || requestedProductSlug || legacyPlanToPublicPlanSlug(planSlug));

                if (subscription.status === "trialing") {
                  const { data: trialBusiness } = await supabaseAdmin
                    .from("businesses")
                    .select("onboarding_steps")
                    .eq("id", businessId)
                    .maybeSingle();
                  const steps = trialBusiness?.onboarding_steps && typeof trialBusiness.onboarding_steps === "object"
                    ? trialBusiness.onboarding_steps
                    : {};
                  const trialGrant = steps.subscriptionTrialGrant;
                  if (trialGrant?.status === "pending") {
                    const { error: grantUpdateError } = await supabaseAdmin
                      .from("businesses")
                      .update({
                        onboarding_steps: {
                          ...steps,
                          subscriptionTrialGrant: {
                            ...trialGrant,
                            status: "granted",
                            trialEndsAt: stripeTimestampToIso(subscription.trial_end),
                            stripeSubscriptionId: subscription.id,
                          },
                        },
                        updated_at: activatedAt,
                      })
                      .eq("id", businessId);
                    if (grantUpdateError) throw grantUpdateError;
                  }
                }

                // Payment is the handoff boundary: create the first delivery
                // project exactly once so fulfilment can begin without a
                // manual database edit. The creation key makes webhook
                // retries safe even when Stripe delivers the event twice.
                const creationKey = `paid:${businessId}:${session.id}`;
                const { data: existingDeliveryProject } = await supabaseAdmin
                  .from("projects")
                  .select("id")
                  .eq("creation_key", creationKey)
                  .maybeSingle();
                if (!existingDeliveryProject) {
                  const { error: projectError } = await supabaseAdmin.from("projects").insert({
                    business_id: businessId,
                    type: "waas",
                    title: `${currentProduct?.slug || requestedProductSlug || "Managed Website"} delivery`,
                    package_name: planSlug,
                    status: "pending",
                    priority: "high",
                    creation_key: creationKey,
                    delivery_plan: currentProduct?.slug || requestedProductSlug || legacyPlanToPublicPlanSlug(planSlug),
                    pilot_intake: session.payment_status === "paid" && subscription.status === "active" && (currentProduct?.slug || requestedProductSlug || legacyPlanToPublicPlanSlug(planSlug)) === "managed-website",
                    admin_notes: "Created automatically after confirmed Stripe checkout. Complete onboarding before build.",
                  });
                  if (projectError && projectError.code !== "23505") throw projectError;
                }
                await supabaseAdmin.from("businesses").update({
                  lifecycle_stage: "onboarding",
                  lifecycle_stage_changed_at: new Date().toISOString(),
                  onboarding_started_at: new Date().toISOString(),
                }).eq("id", businessId).is("onboarding_started_at", null);
                await supabaseAdmin.from("business_lifecycle_events").insert({
                  business_id: businessId,
                  to_stage: "onboarding",
                  from_stage: "checkout",
                  reason: "Stripe checkout confirmed",
                  metadata: { stripeSessionId: session.id, productSlug: currentProduct?.slug || requestedProductSlug || null },
                }).then(({ error: lifecycleError }) => {
                  if (lifecycleError) console.warn("Lifecycle event skipped:", lifecycleError.message);
                });

                if (session.metadata?.promotionId) {
                  const { data: promotionUsage } = await supabaseAdmin.from("commercial_promotions").select("usage_count").eq("id", session.metadata.promotionId).maybeSingle();
                  if (promotionUsage) await supabaseAdmin.from("commercial_promotions").update({ usage_count: Number(promotionUsage.usage_count || 0) + 1, updated_at: new Date().toISOString() }).eq("id", session.metadata.promotionId);
                }

                // 2. Sync New User Subscriptions Table
                const { data: businessInfo } = await supabaseAdmin
                  .from("businesses")
                  .select("owner_id")
                  .eq("id", businessId)
                  .single();

                if (businessInfo?.owner_id) {
                  const ownerId = businessInfo.owner_id;
                  
                  // Update or Insert Subscription
                  await supabaseAdmin
                    .from("user_subscriptions")
                    .upsert({
                      user_id: ownerId,
                      plan_id: planId,
                      stripe_customer_id: session.customer as string,
                      stripe_subscription_id: session.subscription as string,
                      status: subscription.status,
                      current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
                      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
                      commercial_product_slug: currentProduct?.slug || requestedProductSlug || null,
                      commercial_market: currentPrice?.market || session.metadata?.market || null,
                      contract_start_date: new Date().toISOString().slice(0, 10),
                      minimum_term_months: Number(session.metadata?.termMonths || COMMERCIAL_DEFAULT_COMMITMENT_MONTHS),
                      minimum_term_end_date: (() => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() + Number(session.metadata?.termMonths || COMMERCIAL_DEFAULT_COMMITMENT_MONTHS)); return d.toISOString().slice(0, 10); })(),
                      renewal_state: "active",
                      last_payment_status: "paid",
                      last_webhook_event_id: event.id,
                    }, { onConflict: 'user_id' });

                  // 3. Initialize/Reset Credit Balance
                  const creditLimit = plan?.monthly_credit_limit || 300;
                  const { data: currentBalance } = await supabaseAdmin
                    .from("ai_credit_balances")
                    .select("*")
                    .eq("user_id", ownerId)
                    .maybeSingle();

                  if (currentBalance) {
                     // On new subscription, we might want to "top up" or reset
                     await supabaseAdmin
                      .from("ai_credit_balances")
                      .update({
                        monthly_credit_limit: creditLimit,
                        credits_remaining: creditLimit, // Reset for new plan
                        credits_used: 0,
                        reset_date: new Date(subscription.current_period_end * 1000).toISOString()
                      })
                      .eq("user_id", ownerId);
                  } else {
                    await supabaseAdmin
                      .from("ai_credit_balances")
                      .insert({
                        user_id: ownerId,
                        monthly_credit_limit: creditLimit,
                        credits_remaining: creditLimit,
                        credits_used: 0,
                        reset_date: new Date(subscription.current_period_end * 1000).toISOString()
                      });
                  }
                }

                console.log(
                  `Successfully updated business ${businessId} and user subscription to plan ${planSlug}`,
                );

                // Affiliate commission is resolved from server-owned attribution and
                // recorded atomically so webhook retries cannot double-credit.
                const { data: business } = await supabaseAdmin
                  .from("businesses")
                  .select("referred_by_affiliate_id,owner_id")
                  .eq("id", businessId)
                  .single();
                if (business?.referred_by_affiliate_id && session.amount_total) {
                  const { data: affiliate } = await supabaseAdmin
                    .from("affiliates")
                    .select("*")
                    .eq("id", business.referred_by_affiliate_id)
                    .in("status", ["active", "approved"])
                    .maybeSingle();

                  if (affiliate && affiliate.uid !== business.owner_id) {
                    const [{ data: affiliateProfile }, { data: program }] = await Promise.all([
                      supabaseAdmin.from("profiles").select("email").eq("id", affiliate.uid).maybeSingle(),
                      affiliate.business_id
                        ? supabaseAdmin.from("affiliate_programs").select("*,commission_tiers(*)").eq("business_id", affiliate.business_id).eq("is_enabled", true).maybeSingle()
                        : supabaseAdmin.from("affiliate_programs").select("*,commission_tiers(*)").eq("is_platform_program", true).eq("is_enabled", true).maybeSingle(),
                    ]);
                    const buyerEmail = String(session.customer_details?.email || session.customer_email || "").trim().toLowerCase();
                    const affiliateEmail = String(affiliateProfile?.email || "").trim().toLowerCase();
                    const isSelfReferral = Boolean(buyerEmail && affiliateEmail && buyerEmail === affiliateEmail);

                    if (program && !isSelfReferral) {
                      const tiers = [...(program.commission_tiers || [])].sort(
                        (a: any, b: any) =>
                          Number(b.requirement_value || 0) - Number(a.requirement_value || 0),
                      );
                      const activeTier =
                        tiers.find((tier: any) => {
                          const requirement = Number(tier.requirement_value || 0);
                          if (tier.requirement_type === "revenue_generated") {
                            return Number(affiliate.total_earnings || 0) >= requirement;
                          }
                          return Number(affiliate.total_referrals || 0) >= requirement;
                        }) || null;
                      const amountPaid = session.amount_total / 100;
                      const commissionType = activeTier?.commission_type || program.commission_type || "percentage";
                      const rate = Number(activeTier?.commission_rate ?? program.base_commission_rate ?? 0);
                      const commission =
                        commissionType === "fixed"
                          ? Number(activeTier?.fixed_commission_amount || program.fixed_commission_amount || 0)
                          : amountPaid * rate;

                      if (commission > 0) {
                        const { data: commissionResult, error: commissionError } = await supabaseAdmin.rpc("record_affiliate_commission", {
                          p_affiliate_id: affiliate.id,
                          p_amount: commission,
                          p_sale_amount: amountPaid,
                          p_referred_user_id: business.owner_id || null,
                          p_plan_slug: planSlug,
                          p_business_id: businessId,
                          p_stripe_session_id: session.id,
                          p_stripe_subscription_id: String(session.subscription || ""),
                          p_tier_name: activeTier?.name || "Default",
                          p_idempotency_key: `stripe-checkout:${session.id}`,
                        });
                        if (commissionError) throw commissionError;
                        const recorded = Array.isArray(commissionResult) ? commissionResult[0]?.recorded : commissionResult?.recorded;
                        if (recorded) {
                          console.log(`Rewarded affiliate ${affiliate.id} with ${commission.toFixed(2)}`);
                        }
                      }
                    } else if (isSelfReferral) {
                      console.warn(`Skipped self-referral commission for affiliate ${affiliate.id}`);
                    }
                  }
                }
              }
            } catch (err) {
              console.error(`Error updating business after checkout:`, err);
              // Leave the Stripe event retryable when activation or fulfilment
              // fails; acknowledging it here would permanently lose the order.
              throw err;
            }
          }
        }
          break;
        case "checkout.session.async_payment_succeeded": {
          const session = event.data.object as Stripe.Checkout.Session;
          if (session.metadata?.type === "credits") {
            const topup = await applyStripeCreditTopup(
              supabaseAdmin,
              session,
              event.id,
              (sessionId) => stripe.checkout.sessions.listLineItems(sessionId),
            );
            if (topup.granted) {
              console.log(`Successfully added ${topup.credits} credits to business ${session.metadata.businessId}`);
              if (topup.billingHistoryError) console.warn("Credit top-up ledger is authoritative; billing history insert failed:", topup.billingHistoryError);
            }
          }
          break;
        }
        case "customer.subscription.updated": {
          const subscription = event.data.object as any;
          if(subscription.metadata?.type==="commercial_pilot"){await supabaseAdmin.from("proposal_events").insert({proposal_id:subscription.metadata.proposalId,event_type:"pilot_subscription_updated",metadata:{status:subscription.status,eventId:event.id}});break;}
          console.log(
            `Subscription updated: ${subscription.id} (Status: ${subscription.status})`,
          );

          try {
            const { data: plansData } = await supabaseAdmin
              .from("plans")
              .select("*");
            const plans = plansData || [];
            
            const priceId = subscription.items?.data?.[0]?.price?.id;
            const plan = plans.find((p: any) => p.stripe_price_id === priceId || p.yearly_stripe_price_id === priceId);
            const planSlug = plan?.slug || "starter";
            const planId = plan?.id;
            const currentPeriodStart = stripeTimestampToIso(subscription.current_period_start);
            const currentPeriodEnd = stripeTimestampToIso(subscription.current_period_end);
            const isActiveAccess = ["active", "trialing"].includes(subscription.status);
            const isPastDue = subscription.status === "past_due";
            const isTerminal = ["canceled", "cancelled", "unpaid", "incomplete_expired"].includes(subscription.status);
            const graceUntil = isPastDue ? billingGraceUntil(subscription.current_period_end) : null;

            const updateData: any = {
              subscription_status: subscription.status,
              status: isActiveAccess || isPastDue ? "active" : "inactive",
              subscription_grace_until: graceUntil,
              trial_ends_at: stripeTimestampToIso(subscription.trial_end),
            };
            if (isTerminal) {
              updateData.handover_grace_until = handoverGraceUntil(new Date());
              updateData.managed_service_cancellation_effective_at = new Date().toISOString();
            } else if (isActiveAccess) {
              updateData.handover_grace_until = null;
              updateData.managed_service_cancellation_effective_at = null;
              updateData.managed_service_cancellation_requested_at = null;
            }

            if (plan) {
              updateData.plan = planSlug;
              updateData.ai_credits = plan.monthly_credit_limit;
            }

            // Update Business
            await supabaseAdmin
              .from("businesses")
              .update(updateData)
              .eq("stripe_subscription_id", subscription.id);

            const subInfo = await syncUserSubscriptionByStripe({
              subscriptionId: subscription.id,
              customerId: typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id,
              status: subscription.status,
              planId,
              currentPeriodStart,
              currentPeriodEnd,
              renewalState: isTerminal ? "cancelled" : isPastDue ? "past_due" : "active",
              lastPaymentStatus: isPastDue ? "past_due" : isTerminal ? "cancelled" : "paid",
              lastWebhookEventId: event.id,
            });

            if (subInfo?.user_id) {
              const userId = subInfo.user_id;

              if (plan) {
                const creditPayload: Record<string, any> = {
                  monthly_credit_limit: plan.monthly_credit_limit,
                  reset_date: currentPeriodEnd,
                };
                if (isTerminal) creditPayload.credits_remaining = 0;
                await supabaseAdmin
                  .from("ai_credit_balances")
                  .update(creditPayload)
                  .eq("user_id", userId);
              }
            }

          } catch (err) {
            console.error(`Error handling subscription update:`, err);
          }
          break;
        }
        case "customer.subscription.deleted": {
          const subscription = event.data.object as any;
          if(subscription.metadata?.type==="commercial_pilot"){await supabaseAdmin.from("proposal_events").insert({proposal_id:subscription.metadata.proposalId,event_type:"pilot_subscription_cancelled",metadata:{eventId:event.id}});await supabaseAdmin.from("sales_tasks").insert({proposal_id:subscription.metadata.proposalId,title:"Stop cancelled pilot service and arrange handover",task_type:"follow_up",priority:"high",due_at:new Date().toISOString()});break;}
          console.log(`Subscription deleted: ${subscription.id}`);

          try {
            const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
            const cancelledAt = new Date().toISOString();
            const migrationGraceUntil = handoverGraceUntil(cancelledAt);
            const { data: cancelledBusiness } = await supabaseAdmin
              .from("businesses")
              .update({
                subscription_status: "canceled",
                status: "inactive",
                subscription_grace_until: null,
                managed_service_cancellation_effective_at: cancelledAt,
                handover_grace_until: migrationGraceUntil,
              })
              .eq("stripe_subscription_id", subscription.id)
              .select("id, owner_id")
              .maybeSingle();

            const subInfo = await syncUserSubscriptionByStripe({
              subscriptionId: subscription.id,
              customerId,
              status: "canceled",
              currentPeriodStart: stripeTimestampToIso(subscription.current_period_start),
              currentPeriodEnd: stripeTimestampToIso(subscription.current_period_end),
              renewalState: "cancelled",
              lastPaymentStatus: "cancelled",
              lastWebhookEventId: event.id,
            });

            const userId = subInfo?.user_id || cancelledBusiness?.owner_id;
            if (userId) {
              await supabaseAdmin
                .from("ai_credit_balances")
                .update({ credits_remaining: 0, monthly_credit_limit: 0 })
                .eq("user_id", userId);
            }

            if (cancelledBusiness) {
              await cancelSimpleFunnelWithParent(supabaseAdmin, getStripe, cancelledBusiness.id);
              await cancelWebsiteAddonsWithParent(supabaseAdmin, getStripe, cancelledBusiness.id);
              if (UNIFIED_FUNNEL_TIERS_ENABLED) await cancelUnifiedFunnelWithParent(supabaseAdmin, getStripe, cancelledBusiness.id);
              await insertBillingLifecycleEvent({
                business_id: cancelledBusiness.id,
                event_type: "subscription_cancelled",
                status: "open",
                source: "stripe",
                metadata: { stripeEventId: event.id, stripeSubscriptionId: subscription.id, handoverGraceUntil: migrationGraceUntil },
              });
            }
          } catch (err) {
            console.error(`Error handling subscription deletion:`, err);
            // Stripe must retry if the dependent add-on could not be cancelled.
            throw err;
          }
          break;
        }
        case "charge.refunded": {
          const charge = event.data.object as any;
          const customerId = typeof charge.customer === "string" ? charge.customer : charge.customer?.id;
          const business = await resolveBusinessForStripe({ customerId });
          if (business && Number(charge.amount_refunded || 0) > 0) {
            let refunds = Array.isArray(charge.refunds?.data) ? charge.refunds.data : [];
            if (!refunds.length) {
              try {
                const expandedCharge = await stripe.charges.retrieve(charge.id, { expand: ["refunds.data"] });
                refunds = Array.isArray(expandedCharge.refunds?.data) ? expandedCharge.refunds.data : [];
              } catch (refundLookupError) {
                console.warn("Stripe refund detail lookup failed:", refundLookupError);
              }
            }
            if (!refunds.length) refunds = [{ id: `event_${event.id}`, amount: Number(charge.amount_refunded || 0), created: charge.created, currency: charge.currency, metadata: {} }];
            for (const refund of refunds) {
              await insertFinanceTransaction({
                business_id: business.id,
                source_type: "STRIPE_REFUND",
                source_id: String(refund.id),
                source_event_id: event.id,
                stripe_charge_id: charge.id,
                stripe_payment_intent_id: typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id || null,
                transaction_type: "refund",
                transaction_date: stripeTimestampToIso(refund.created || charge.created) || new Date().toISOString(),
                posted_date: new Date().toISOString(),
                description: `Stripe refund ${refund.id}`,
                counterparty: customerId,
                currency: String(refund.currency || charge.currency || "USD").toUpperCase(),
                amount: Number(refund.amount || 0) / 100,
                payment_method: "stripe",
                payment_processor: "stripe",
                net_amount: -Number(refund.amount || 0) / 100,
                status: "posted",
                category: "Refunds",
                metadata: { stripeEventId: event.id, chargeId: charge.id, refundId: refund.id, paymentIntentId: charge.payment_intent || null, reason: refund.reason || null },
              });
            }
          }
          break;
        }
        case "invoice.payment_failed": {
          const invoice = event.data.object as any;
          const pilotMetadata=invoice.parent?.subscription_details?.metadata||invoice.subscription_details?.metadata;
          if(pilotMetadata?.type==="commercial_pilot"){await supabaseAdmin.from("proposal_events").insert({proposal_id:pilotMetadata.proposalId,event_type:"pilot_invoice_failed",metadata:{eventId:event.id,invoiceId:invoice.id,amount:invoice.amount_paid,currency:invoice.currency}});await supabaseAdmin.from("sales_tasks").insert({proposal_id:pilotMetadata.proposalId,title:"Review pilot subscription payment failure before further service",task_type:"follow_up",priority:"high",due_at:new Date().toISOString()});break;}
          const invoiceSubscription = invoice.subscription || invoice.parent?.subscription_details?.subscription;
          const subscriptionId = typeof invoiceSubscription === "string" ? invoiceSubscription : invoiceSubscription?.id;
          const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
          const business = await resolveBusinessForStripe({ subscriptionId, customerId });
          if (business && subscriptionId && business.stripe_subscription_id === subscriptionId) {
            const dueAt = stripeTimestampToIso(invoice.next_payment_attempt);
            const graceUntil = billingGraceUntil(invoice.next_payment_attempt);
            await supabaseAdmin
              .from("businesses")
              .update({
                subscription_status: "past_due",
                status: "active",
                subscription_grace_until: graceUntil,
              })
              .eq("id", business.id);
            await syncUserSubscriptionByStripe({ subscriptionId, customerId, status: "past_due", renewalState: "past_due", lastPaymentStatus: "failed", lastWebhookEventId: event.id });
            await insertBillingLifecycleEvent({
              business_id: business.id,
              event_type: "payment_failed",
              status: "open",
              source: "stripe",
              amount: Number(invoice.amount_due || 0) / 100,
              currency: invoice.currency || "usd",
              due_at: dueAt || graceUntil,
              metadata: { stripeEventId: event.id, invoiceId: invoice.id, stripeSubscriptionId: subscriptionId, graceUntil },
            });
          }
          break;
        }
        case "invoice.paid": {
          const invoice = event.data.object as any;
          const pilotMetadata=invoice.parent?.subscription_details?.metadata||invoice.subscription_details?.metadata;
          if(pilotMetadata?.type==="commercial_pilot"){await supabaseAdmin.from("proposal_events").insert({proposal_id:pilotMetadata.proposalId,event_type:"pilot_invoice_paid",metadata:{eventId:event.id,invoiceId:invoice.id,amount:invoice.amount_paid,currency:invoice.currency}});break;}
          const invoiceSubscription = invoice.subscription || invoice.parent?.subscription_details?.subscription;
          const subscriptionId = typeof invoiceSubscription === "string" ? invoiceSubscription : invoiceSubscription?.id;
          const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
          const business = await resolveBusinessForStripe({ subscriptionId, customerId });
          if (business && subscriptionId && business.stripe_subscription_id === subscriptionId) {
            await recordPaidServicePeriod(supabaseAdmin, invoice, business.id,
              business.commercial_product_slug || legacyPlanToPublicPlanSlug(business.plan));
            await supabaseAdmin.from("businesses").update({ subscription_status: "active", status: "active", subscription_grace_until: null }).eq("id", business.id);
            await syncUserSubscriptionByStripe({ subscriptionId, customerId, status: "active", renewalState: "active", lastPaymentStatus: "paid", lastWebhookEventId: event.id });
            await supabaseAdmin.from("billing_lifecycle_events").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("business_id", business.id).eq("event_type", "payment_failed").eq("status", "open");
            await insertBillingLifecycleEvent({ business_id: business.id, event_type: "payment_recovered", status: "resolved", source: "stripe", amount: Number(invoice.amount_paid || 0) / 100, currency: invoice.currency || "usd", resolved_at: new Date().toISOString(), metadata: { stripeEventId: event.id, invoiceId: invoice.id, stripeSubscriptionId: subscriptionId } });
            if (invoice.billing_reason !== "subscription_create") {
              await insertFinanceTransaction({
                business_id: business.id,
                source_type: "SUBSCRIPTION",
                source_id: invoice.id,
                transaction_type: "income",
                transaction_date: stripeTimestampToIso(invoice.status_transitions?.paid_at || invoice.created) || new Date().toISOString(),
                posted_date: new Date().toISOString(),
                description: `Stripe invoice ${invoice.number || invoice.id}`,
                counterparty: customerId,
                currency: invoice.currency || "USD",
                amount: Number(invoice.amount_paid || 0) / 100,
                payment_method: "stripe_invoice",
                payment_processor: "stripe",
                net_amount: Number(invoice.amount_paid || 0) / 100,
                status: "posted",
                category: "Subscription revenue",
                metadata: { stripeEventId: event.id, invoiceId: invoice.id, billingReason: invoice.billing_reason || null },
              });
            }
          }
          break;
        }
      default:
          console.log(`Unhandled event type ${event.type}`);
      }

      await supabaseAdmin.from("tracking_events").insert({
        event_type: "stripe_webhook_completed",
        source_platform: "stripe",
        metadata: { stripeEventId: event.id, stripeEventType: event.type },
      }).then(({ error }) => {
        if (error) console.warn("Stripe webhook completion log skipped:", error.message);
      });
      await supabaseAdmin.from("stripe_webhook_events").update({ status: "completed", completed_at: new Date().toISOString(), processing_started_at: null, error_message: null, failed_at: null }).eq("stripe_event_id", event.id).eq("status", "processing");

      res.json({ received: true });
      } catch (processingError: any) {
        const message = String(processingError?.message || "WEBHOOK_PROCESSING_FAILED").slice(0, 500);
        await supabaseAdmin.from("stripe_webhook_events").update({
          status: "failed", failed_at: new Date().toISOString(), processing_started_at: null, error_message: message,
        }).eq("stripe_event_id", event.id).eq("status", "processing");
        console.error("Stripe webhook processing failed", { eventId: event.id, type: event.type, error: message });
        return res.status(500).json({ error: "Webhook processing failed; Stripe may retry this event." });
      }
    },
  );

  app.use(async (_req, _res, next) => {
    await refreshPlatformSettings();
    next();
  });
  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      try {
        const hostname = new URL(origin).hostname.toLowerCase();
        const configuredHosts = getPlatformHosts();
        const vercelHosts = [
          process.env.VERCEL_URL,
          process.env.VERCEL_BRANCH_URL,
          process.env.VERCEL_PROJECT_PRODUCTION_URL,
        ].filter(Boolean).map((host) => String(host).toLowerCase());
        const localDevelopment = process.env.NODE_ENV !== "production" && !process.env.VERCEL;
        const allowed = configuredHosts.has(hostname)
          || vercelHosts.includes(hostname)
          || (localDevelopment && ["localhost", "127.0.0.1"].includes(hostname));
        return callback(null, allowed);
      } catch {
        return callback(null, false);
      }
    },
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID", "X-API-Key"],
    maxAge: 600,
  }));

  const publicAppUrl = () => String(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").replace(/\/+$/, "");
  const customerOnboardingUrl = (email: string, hasAccount: boolean) =>
    publicAppUrl() + "/" + (hasAccount ? "login" : "signup")
    + "?redirectTo=" + encodeURIComponent("/dashboard/onboarding")
    + "&email=" + encodeURIComponent(email);

  // Vault secrets are available only to this server-side service-role client.
  const loadHostingerSettings = async (): Promise<NodeJS.ProcessEnv> => {
    const { data, error } = await supabaseAdmin.rpc("get_hostinger_smtp_credentials");
    if (error) {
      structuredLog("warn", "hostinger_vault_settings_unavailable", { code: error.code || "unknown" });
      throw new Error("HOSTINGER_CONFIG_ERROR");
    }
    const record = Array.isArray(data) ? data[0] : null;
    if (!record?.smtp_user || !record?.smtp_password) throw new Error("HOSTINGER_CONFIG_ERROR");
    return {
      HOSTINGER_SMTP_USER: String(record.smtp_user),
      HOSTINGER_SMTP_PASSWORD: String(record.smtp_password),
      HOSTINGER_FROM_EMAIL: String(record.from_email),
      HOSTINGER_SMTP_PORT: String(record.smtp_port),
    };
  };

  const reserveHostingerEmailQuota = async (mailbox: string) => {
    // Database reservation is required on every serverless instance, never in memory.
    const { data, error } = await supabaseAdmin.rpc("claim_hostinger_smtp_slot", {
      p_mailbox: mailbox, p_daily_limit: 100,
    });
    if (error) {
      structuredLog("error", "hostinger_quota_reservation_failed", { code: error.code || "unknown" });
      throw new Error("EMAIL_QUOTA_TRACKER_UNAVAILABLE");
    }
    return data === true;
  };

  const sendConfiguredEmail = async (
    purpose: ResendPurpose,
    input: {
      to: string | string[];
      subject: string;
      html: string;
      text?: string;
      replyTo?: string;
      headers?: Record<string, string>;
      tags?: Array<{ name: string; value: string }>;
    },
    idempotencyKey?: string,
  ): Promise<{ data: { id: string } | null; error: any; provider: "resend" | "hostinger" }> => {
    const setting = purpose === "sales"
      ? platformSettings?.salesEmailProvider
      : platformSettings?.transactionalEmailProvider;
    if (selectEmailProvider(setting) === "hostinger") {
      const { to, tags: _tags, ...message } = input;
      const recipients = Array.isArray(to) ? to : [to];
      const receipts: Array<{ id: string }> = [];
      for (const recipient of recipients) {
        receipts.push(await sendHostingerMail(
          { ...message, to: recipient },
          await loadHostingerSettings(),
          reserveHostingerEmailQuota,
        ));
      }
      return { data: { id: receipts[0]?.id || "" }, error: null, provider: "hostinger" };
    }
    const { client, from } = await getResendProvider(purpose);
    const payload = { ...input, from };
    const result = idempotencyKey
      ? await client.emails.send(payload, { idempotencyKey })
      : await client.emails.send(payload);
    return { data: result.data || null, error: result.error || null, provider: "resend" };
  };

  const deliverCustomerOnboardingInvite = async (input: {
    businessId: string;
    businessName: string;
    email: string;
    contactName?: string | null;
    hasAccount: boolean;
    requestId: string;
  }) => {
    await refreshPlatformSettings();
    const onboardingUrl = customerOnboardingUrl(input.email, input.hasAccount);
    const greeting = input.contactName ? " " + escapeHtml(input.contactName) : "";
    const inviteHtml = "<div style=\"font-family:Arial,sans-serif;line-height:1.65;color:#172033\">"
      + "<p>Hi" + greeting + ",</p><p>Your Bennie Studio customer workspace for <strong>" + escapeHtml(input.businessName) + "</strong> is ready.</p>"
      + "<p><a href=\"" + onboardingUrl + "\" style=\"display:inline-block;padding:12px 18px;border-radius:10px;background:#4f46e5;color:#fff;text-decoration:none;font-weight:700\">Start onboarding</a></p>"
      + "<p style=\"color:#64748b;font-size:13px\">Use " + escapeHtml(input.email) + " when signing in or creating your account. Your workspace will attach automatically.</p></div>";
    const inviteText = "Your Bennie Studio customer workspace for " + input.businessName
      + " is ready. Start onboarding: " + onboardingUrl
      + "\n\nUse " + input.email + " when signing in or creating your account. Your workspace will attach automatically.";
    if (selectEmailProvider(platformSettings?.transactionalEmailProvider) === "hostinger") {
      const receipt = await sendHostingerMail({
        to: input.email,
        subject: "Your Bennie Studio onboarding is ready",
        html: inviteHtml,
        text: inviteText,
        replyTo: process.env.SALES_REPLY_TO || platformSettings?.supportEmail || undefined,
      }, await loadHostingerSettings(), reserveHostingerEmailQuota);
      return {
        status: input.hasAccount ? "existing_user_notified" : "invite_sent",
        email: input.email, sentAt: new Date().toISOString(),
        providerMessageId: receipt.id, onboardingUrl,
      };
    }
    const { data, error } = await (await getResendProvider()).client.emails.send({
      from: (await getResendProvider()).from,
      to: input.email,
      subject: "Your Bennie Studio onboarding is ready",
      html: inviteHtml,
      text: inviteText,
      replyTo: process.env.SALES_REPLY_TO || platformSettings?.supportEmail || undefined,
    }, { idempotencyKey: "customer-onboarding-" + input.businessId + "-" + input.requestId });
    if (error || !data?.id) throw new Error("CUSTOMER_INVITE_DELIVERY_FAILED");
    return {
      status: input.hasAccount ? "existing_user_notified" : "invite_sent",
      email: input.email,
      sentAt: new Date().toISOString(),
      providerMessageId: data.id,
      onboardingUrl,
    };
  };


  const processDueSalesMessages = (limit = 40, messageIds?: string[]) => runSalesDelivery({
    db: supabaseAdmin,
    limit,
    messageIds,
    send: async (message) => {
      const unsubscribeUrl = `${publicAppUrl()}/api/public/unsubscribe/${message.unsubscribe_token}`;
      // Approved text is authoritative; a previous HTML draft must not override edits.
      const html = `<div style="font-family:Arial,sans-serif;line-height:1.65;color:#172033">${escapeHtml(message.body_text).replace(/\n/g, "<br>")}<p style="margin-top:24px;font-size:12px;color:#64748b"><a href="${unsubscribeUrl}">Stop receiving these emails</a></p></div>`;
      const provider = await getResendProvider("sales");
      const replyTo = process.env.SALES_REPLY_TO || platformSettings?.supportEmail || undefined;
      const { data, error } = await provider.client.emails.send({
        from: provider.from,
        to: message.recipient,
        subject: message.subject || "A note from Bennie Studio",
        html,
        text: `${message.body_text}\n\nStop receiving these emails: ${unsubscribeUrl}`,
        replyTo,
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [{ name: "sales_message_id", value: message.id }],
      }, { idempotencyKey: message.idempotency_key });
      if (error) {
        const kind = classifyResendSendError(error);
        structuredLog("warn", "resend_sales_provider_rejected", kind);
        throw new Error(kind.category === "quota" || kind.category === "throttled" ? "EMAIL_RATE_LIMITED"
        : kind.category === "authentication" ? "RESEND_AUTH_REJECTED"
        : kind.category === "sender" ? "RESEND_SENDER_REJECTED"
        : "EMAIL_DELIVERY_FAILED");
      }
      if (!data?.id) throw new Error("EMAIL_DELIVERY_FAILED");
      return { id: data.id, provider: "resend", mailbox: provider.from, fromAddress: provider.from, replyToAddress: replyTo,
        templateVersion: crypto.createHash("sha256").update(`${message.subject || ""}\n${message.body_text || ""}`).digest("hex"),
        campaignId: message.campaign_id || message.provider_payload?.campaignId || null };
    },
  });

  const sendDirectSalesEmail = async (message: any) => {
    const target = normalizeSalesEmail(message.recipient);
    if (!target || await isSalesSuppressed(supabaseAdmin, target)) throw new Error("CONTACT_SUPPRESSED");
    await refreshPlatformSettings();
    const unsubscribeUrl = `${publicAppUrl()}/api/public/unsubscribe/${message.unsubscribe_token}`;
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.65;color:#172033">${escapeHtml(message.body_text).replace(/\n/g, "<br>")}<p style="margin-top:24px;font-size:12px;color:#64748b"><a href="${unsubscribeUrl}">Stop receiving these emails</a></p></div>`;
    const selectedProvider = selectEmailProvider(platformSettings?.salesEmailProvider);
    if (selectedProvider === "hostinger") {
      // Only the authenticated server-created manual outreach message or a verified
      // permissioned message may use direct dispatch; never fabricate consent.
      if (!message.reply_to_message_id &&
        (message.provider_payload?.directSend !== true ||
          (message.provider_payload?.manualProspectEmail !== true && message.provider_payload?.recipientPermissionVerified !== true))) {
        throw new Error("CONTACT_PERMISSION_NOT_VERIFIED");
      }
      return sendHostingerMail({
        to: message.recipient,
        subject: message.subject || "A note from Bennie Studio",
        html,
        text: `${message.body_text}\n\nStop receiving these emails: ${unsubscribeUrl}`,
        replyTo: process.env.SALES_REPLY_TO || platformSettings?.supportEmail || undefined,
        headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      }, await loadHostingerSettings(), reserveHostingerEmailQuota);
    }
    const provider = await getResendProvider("sales");
    const replyTo = process.env.SALES_REPLY_TO || platformSettings?.supportEmail || undefined;
    const { data, error } = await provider.client.emails.send({
      from: provider.from,
      to: message.recipient,
      subject: message.subject || "A note from Bennie Studio",
      html,
      text: `${message.body_text}\n\nStop receiving these emails: ${unsubscribeUrl}`,
      replyTo,
      headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [{ name: "sales_message_id", value: message.id }],
    }, { idempotencyKey: message.idempotency_key });
    if (error) {
      const kind = classifyResendSendError(error);
      structuredLog("warn", "resend_direct_provider_rejected", kind);
      throw new Error(kind.category === "quota" || kind.category === "throttled" ? "EMAIL_RATE_LIMITED"
        : kind.category === "authentication" ? "RESEND_AUTH_REJECTED"
        : kind.category === "sender" ? "RESEND_SENDER_REJECTED"
        : "EMAIL_DELIVERY_FAILED");
    }
    if (!data?.id) throw new Error("EMAIL_DELIVERY_FAILED");
    return { id: data.id, provider: "resend", mailbox: provider.from, fromAddress: provider.from, replyToAddress: replyTo,
      templateVersion: crypto.createHash("sha256").update(`${message.subject || ""}\n${message.body_text || ""}`).digest("hex"),
      campaignId: message.campaign_id || message.provider_payload?.campaignId || null };
  };

  const assertPublicAuditUrl = async (value: string) => {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("INVALID_AUDIT_URL");
    }
    await resolvePinnedPublicAddress(parsed.hostname);
    return parsed;
  };

  const fetchAuditResource = async (initialUrl: string, method: "GET" | "HEAD" = "GET", requestedBudgetMs = 16_000) => {
    let current = initialUrl;
    const startedAt = Date.now();
    const totalBudgetMs = Math.max(1_000, Math.min(16_000, requestedBudgetMs));
    for (let redirect = 0; redirect <= 4; redirect += 1) {
      if (Date.now() - startedAt >= totalBudgetMs) throw new Error("AUDIT_FETCH_TIMEOUT");
      const remainingMs = totalBudgetMs - (Date.now() - startedAt);
      if (remainingMs <= 0) throw new Error("AUDIT_FETCH_TIMEOUT");
      const response = await fetchPinnedPublic(current, method, Math.max(1, Math.min(5_000, remainingMs)));
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) throw new Error("INVALID_REDIRECT");
        current = new URL(location, current).toString();
        continue;
      }
      return { response, finalUrl: current };
    }
    throw new Error("TOO_MANY_REDIRECTS");
  };

  const runWebsiteAudit = async (payload: {
    url: string;
    businessName?: string | null;
    industry?: string | null;
    leadId?: string | null;
    leadEmail?: string | null;
    requestId: string;
  }) => {
    const startedAt = Date.now();
    const { response, finalUrl } = await fetchAuditResource(payload.url);
    // Classify target-server errors before parsing HTML: a WAF 403 is permanent,
    // while rate limiting and upstream 5xx may justify bounded retries.
    if (!response.ok) {
      const error = new Error(`The website returned HTTP ${response.status} and could not be analysed.`);
      (error as any).statusCode = response.status === 429 || response.status >= 500 ? 503 : 422;
      throw error;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      const error = new Error("The submitted URL did not return a website page.");
      (error as any).statusCode = 422;
      throw error;
    }
    const declaredLength = Number(response.headers.get("content-length") || 0);
    if (declaredLength > 2_000_000) {
      const error = new Error("The website page is too large to analyse safely.");
      (error as any).statusCode = 422;
      throw error;
    }
    const html = await response.text();
    if (!html.trim() || new TextEncoder().encode(html).length > 2_000_000) {
      const error = new Error("The website returned no analysable HTML or exceeded the audit limit.");
      (error as any).statusCode = 422;
      throw error;
    }
    const origin = new URL(finalUrl).origin;
    const safeStatus = async (resourceUrl: string) => {
      try {
        const result = await fetchAuditResource(resourceUrl, "HEAD");
        return result.response.status >= 200 && result.response.status < 400;
      } catch { return false; }
    };
    const anchorTargets = [...html.matchAll(/<a\b[^>]+href=["']([^"'#]+)["']/gi)]
      .map((match) => { try { return new URL(match[1], finalUrl); } catch { return null; } })
      .filter((target): target is URL => Boolean(target && target.origin === origin && ["http:", "https:"].includes(target.protocol)))
      .filter((target, index, list) => list.findIndex((item) => item.href === target.href) === index)
      .slice(0, 8);
    const [robotsFound, sitemapFound, linkResults] = await Promise.all([
      safeStatus(`${origin}/robots.txt`),
      safeStatus(`${origin}/sitemap.xml`),
      Promise.all(anchorTargets.map(async (target) => ({ target: target.href, ok: await safeStatus(target.href) }))),
    ]);
    const report = analyzeWebsiteHtml({
      url: finalUrl,
      html,
      statusCode: response.status,
      responseTimeMs: Date.now() - startedAt,
      businessName: payload.businessName || undefined,
      industry: payload.industry || undefined,
      robotsFound,
      sitemapFound,
      checkedLinks: linkResults.length,
      brokenLinks: linkResults.filter((item) => !item.ok).map((item) => item.target),
    });
    if (payload.leadId && payload.leadEmail) {
      const { data: lead } = await supabaseAdmin.from("leads").select("id,raw_fields").eq("id", payload.leadId).eq("email", payload.leadEmail).maybeSingle();
      if (lead) {
        await supabaseAdmin.from("leads").update({
          raw_fields: { ...(lead.raw_fields || {}), websiteAudit: report, auditCompletedAt: report.analyzedAt },
        }).eq("id", lead.id).then(({ error }) => {
          if (error) console.warn(`[WebsiteAudit:${payload.requestId}] Report persistence failed:`, error.message);
        });
      }
    }
    return report;
  };

  const buildPreviewProfileFromWebsite = async (input: {
    websiteUrl: string;
    businessName?: string | null;
    location?: string | null;
    mainService?: string | null;
  }) => {
    const { response, finalUrl } = await fetchAuditResource(input.websiteUrl);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml"))) {
      throw new Error("PREVIEW_NOT_HTML");
    }
    const declaredLength = Number(response.headers.get("content-length") || 0);
    if (declaredLength > 1_500_000) throw new Error("PREVIEW_TOO_LARGE");
    const homeHtml = await response.text();
    if (!homeHtml.trim() || new TextEncoder().encode(homeHtml).length > 1_500_000) {
      throw new Error("PREVIEW_EMPTY");
    }

    const evidenceHtml: string[] = [homeHtml];
    const evidenceUrls = extractPreviewEvidenceUrls(homeHtml, finalUrl, 6);
    const evidencePages = await Promise.all(evidenceUrls.map(async (url) => {
      try {
        const result = await fetchAuditResource(url);
        const type = result.response.headers.get("content-type") || "";
        if (!result.response.ok || (!type.includes("text/html") && !type.includes("application/xhtml+xml"))) return "";
        const page = await result.response.text();
        return page && new TextEncoder().encode(page).length <= 750_000 ? page : "";
      } catch {
        // A secondary evidence page must never block the preview.
        return "";
      }
    }));
    evidenceHtml.push(...evidencePages.filter(Boolean));

    return buildPublicPreviewProfile({
      html: evidenceHtml.join("\n<!-- preview-evidence-page -->\n"),
      finalUrl,
      fallbackBusinessName: input.businessName,
      fallbackLocation: input.location,
      fallbackMainService: input.mainService,
    });
  };

  app.post(
    "/api/public/preview-intake",
    // Preview regeneration is an interactive design workflow, not a one-shot
    // lead form. Rate-limit bursts by IP and sustained use by the verified lead
    // instead of blocking the same email after only a few legitimate rebuilds.
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      keyPrefix: "preview-intake-burst-v3",
    }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 500,
      keyPrefix: "preview-intake-lead-v3",
      key: (req) => String(req.body?.leadId || req.body?.previewId || getClientIp(req)).trim().toLowerCase(),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        mode: z.enum(["website", "business"]),
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        leadEmail: EMAIL_SCHEMA,
        websiteUrl: PUBLIC_URL_SCHEMA.optional().nullable(),
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
        businessTypeId: z.string().trim().max(160).optional().nullable(),
        templateId: z.string().trim().max(160).optional().nullable(),
        location: z.string().trim().max(160).optional().nullable(),
        mainService: z.string().trim().max(300).optional().nullable(),
      }), req, res);
      if (!body) return;

      const { data: lead, error: leadError } = await supabaseAdmin
        .from("leads")
        .select("id,email,preview_id,raw_fields")
        .eq("id", body.leadId)
        .ilike("email", body.leadEmail)
        .maybeSingle();

      if (leadError) return res.status(503).json({ error: "Preview verification is temporarily unavailable." });
      if (!lead || lead.preview_id !== body.previewId) return res.status(403).json({ error: "Preview verification failed." });

      const PREVIEW_PROFILE_VERSION = 11;
      const cached = lead.raw_fields?.previewProfile;
      const cachedVersion = Number(lead.raw_fields?.previewProfileVersion || 0);
      const cachedAt = Date.parse(String(lead.raw_fields?.previewProfileCapturedAt || ""));
      const websiteCacheFresh = Number.isFinite(cachedAt) && Date.now() - cachedAt < 15 * 60 * 1000;
      const canUseCachedProfile =
        Boolean(cached)
        && cachedVersion === PREVIEW_PROFILE_VERSION
        && lead.raw_fields?.previewMode === body.mode
        && String(lead.raw_fields?.businessTypeId || "") === String(body.businessTypeId || "")
        && String(lead.raw_fields?.templateId || "") === String(body.templateId || "")
        && (
          body.mode !== "website"
          || (websiteCacheFresh && cached.sourceUrl === body.websiteUrl)
        );

      if (canUseCachedProfile) {
        return res.json({ success: true, profile: cached, cached: true, aiUsed: false, estimatedAiCostUsd: 0 });
      }

      try {
        let profile: any;
        if (body.mode === "website") {
          if (!body.websiteUrl) return res.status(400).json({ error: "A website URL is required." });
          profile = await buildPreviewProfileFromWebsite({
            websiteUrl: body.websiteUrl,
            businessName: body.businessName,
            location: body.location,
            mainService: body.mainService,
          });
        } else {
          profile = {
            sourceUrl: "",
            businessName: body.businessName || "",
            description: "",
            location: body.location || "",
            contactEmail: "",
            contactPhone: "",
            services: body.mainService
              ? body.mainService.split(/[,/\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8)
              : [],
            heroImage: "",
            sourceTitle: "",
            aiUsed: false,
            estimatedAiCostUsd: 0,
          };
        }

        const nextRawFields = {
          ...(lead.raw_fields || {}),
          previewMode: body.mode,
          industry: body.industry || null,
          businessTypeId: body.businessTypeId || null,
          templateId: body.templateId || null,
          previewProfile: profile,
          previewProfileVersion: PREVIEW_PROFILE_VERSION,
          previewProfileCapturedAt: new Date().toISOString(),
          previewGenerationMethod: "deterministic",
          previewAiCostUsd: 0,
        };
        await supabaseAdmin.from("leads").update({ raw_fields: nextRawFields }).eq("id", lead.id);

        return res.json({
          success: true,
          profile,
          cached: false,
          aiUsed: false,
          estimatedAiCostUsd: 0,
        });
      } catch (error: any) {
        const code = String(error?.message || "");
        if (code === "PRIVATE_AUDIT_URL") return res.status(422).json({ error: "Private or local URLs cannot be previewed." });
        if (code === "INVALID_AUDIT_URL") return res.status(422).json({ error: "Enter a valid public website URL." });
        console.warn("[PublicPreviewIntake]", code || error);
        return res.status(422).json({
          error: "We could not read that website. You can still build a preview from business details.",
          fallbackMode: "business",
        });
      }
    },
  );

  app.post(
    "/api/admin/sales-preview-intake",
    authenticate,
    async (req: any, res: any) => {
      const caller = await getProfileForUser(req.user.id).catch(() => null);
      if (caller?.status !== "active" || !["super_admin", "platform_staff"].includes(String(caller.role))) {
        return res.status(403).json({ error: "Bennie Studio staff access required." });
      }
      const body = validateBody(z.object({
        mode: z.enum(["website", "business"]),
        previewId: z.string().trim().min(8).max(160),
        prospectId: UUID_SCHEMA.optional(),
        websiteUrl: PUBLIC_URL_SCHEMA.optional().nullable(),
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
        businessTypeId: z.string().trim().max(160).optional().nullable(),
        templateId: z.string().trim().max(160).optional().nullable(),
        location: z.string().trim().max(160).optional().nullable(),
        mainService: z.string().trim().max(300).optional().nullable(),
      }), req, res);
      if (!body) return;

      try {
        // Linking a prepared concept to an outbound prospect requires sales privileges.
        if (body.prospectId) {
          if (!canManageSalesOperations(caller)) return res.status(403).json({ error: "Sales permission required to link prospect previews." });
          const { data: prospect, error: prospectError } = await supabaseAdmin.from("prospects")
            .select("id,name,domain,website_status,outreach_exhausted_at")
            .eq("id", body.prospectId).maybeSingle();
          if (prospectError) throw prospectError;
          if (!prospect || prospect.outreach_exhausted_at) return res.status(409).json({ error: "This prospect is unavailable for a new preview." });
          if (body.mode === "website") {
            const sourceHost = new URL(body.websiteUrl || "").hostname.toLowerCase().replace(/^www\./, "");
            const prospectHost = String(prospect.domain || "").replace(/^https?:\/\//i, "").split("/")[0].toLowerCase().replace(/^www\./, "");
            if (!prospectHost || sourceHost !== prospectHost) return res.status(422).json({ error: "The source website must match the prospect's verified domain." });
          }
        }
        const profile = body.mode === "website"
          ? await buildPreviewProfileFromWebsite({
              websiteUrl: body.websiteUrl || "",
              businessName: body.businessName,
              location: body.location,
              mainService: body.mainService,
            })
          : {
              sourceUrl: "",
              businessName: body.businessName || "",
              description: "",
              location: body.location || "",
              contactEmail: "",
              contactPhone: "",
              services: body.mainService ? body.mainService.split(/[,/\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8) : [],
              heroImage: "",
              sourceTitle: "",
              aiUsed: false,
              estimatedAiCostUsd: 0,
            };

        const rawFields = {
          businessName: profile.businessName || body.businessName || null,
          industry: body.industry || null,
          businessTypeId: body.businessTypeId || null,
          templateId: body.templateId || null,
          location: profile.location || body.location || null,
          mainService: body.mainService || profile.services?.[0] || null,
          previewMode: body.mode,
          previewProfile: profile,
          previewProfileVersion: 11,
          previewProfileCapturedAt: new Date().toISOString(),
          previewGenerationMethod: "deterministic",
          previewAiCostUsd: 0,
          internalSalesPreview: true,
          prospectId: body.prospectId || null,
          createdBy: req.user.id,
        };
        const { data: existingLead } = await supabaseAdmin
          .from("leads")
          .select("id,email,raw_fields")
          .eq("preview_id", body.previewId)
          .eq("source", "sales_preview")
          .maybeSingle();

        const internalEmail = String(existingLead?.email || `sales-preview+${crypto.randomUUID()}@bennietay.com`);
        let leadId = existingLead?.id || "";
        if (existingLead?.id) {
          const { error: updateError } = await supabaseAdmin.from("leads").update({
            name: profile.businessName || body.businessName || "Sales preview prospect",
            message: `Internal Bennie Studio sales preview for ${profile.sourceUrl || body.businessName || "prospect"}`,
            raw_fields: { ...(existingLead.raw_fields || {}), ...rawFields },
          }).eq("id", existingLead.id);
          if (updateError) throw updateError;
        } else {
          const { data: lead, error } = await supabaseAdmin.from("leads").insert({
            name: profile.businessName || body.businessName || "Sales preview prospect",
            email: internalEmail,
            message: `Internal Bennie Studio sales preview for ${profile.sourceUrl || body.businessName || "prospect"}`,
            source: "sales_preview",
            source_page: "/generate-preview?sales=1",
            form_name: "Internal sales preview",
            status: "new",
            preview_id: body.previewId,
            raw_fields: rawFields,
          }).select("id").single();
          if (error || !lead) throw error || new Error("SALES_PREVIEW_LEAD_CREATE_FAILED");
          leadId = lead.id;
        }

        return res.json({
          success: true,
          leadId,
          leadEmail: internalEmail,
          previewId: body.previewId,
          profile,
          internal: true,
        });
      } catch (error: any) {
        const code = String(error?.message || "");
        if (code === "PRIVATE_AUDIT_URL" || code === "INVALID_AUDIT_URL") return res.status(422).json({ error: "Enter a valid public website URL." });
        if (code === "PREVIEW_NOT_HTML") return res.status(422).json({ error: "That URL did not return a public website page." });
        console.error("Sales preview intake failed", code || error);
        return res.status(422).json({ error: "The sales preview could not be prepared." });
      }
    },
  );

  app.post(
    "/api/admin/sales-preview-site",
    authenticate,
    async (req: any, res: any) => {
      const caller = await getProfileForUser(req.user.id).catch(() => null);
      if (caller?.status !== "active" || !["super_admin", "platform_staff"].includes(String(caller.role))) {
        return res.status(403).json({ error: "Bennie Studio staff access required." });
      }
      const body = validateBody(z.object({
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        summary: z.object({
          headline: z.string().trim().min(1).max(220),
          opportunitySummary: z.string().trim().min(1).max(700),
          proposedStructure: z.array(z.string().trim().min(1).max(120)).min(1).max(5),
          proofSignals: z.array(z.string().trim().min(1).max(160)).max(8),
          primaryConversionPath: z.string().trim().min(1).max(160),
          recommendedProduct: z.object({
            slug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"]),
            label: z.string().trim().min(1).max(120),
            reason: z.string().trim().min(1).max(400),
            salesMotion: z.enum(["self_serve", "review"]),
          }),
        }),
        website: z.object({
          theme: z.record(z.string(), z.any()),
          pages: z.array(z.any()).min(1).max(5),
          seo: z.record(z.string(), z.any()),
        }),
      }), req, res);
      if (!body) return;

      const serialized = JSON.stringify(body.website);
      if (Buffer.byteLength(serialized, "utf8") > 400_000) {
        return res.status(413).json({ error: "Preview payload is too large." });
      }

      try {
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .select("id,name,email,business_id,preview_id,raw_fields,source")
          .eq("id", body.leadId)
          .eq("preview_id", body.previewId)
          .eq("source", "sales_preview")
          .maybeSingle();
        if (leadError) throw leadError;
        if (!lead) return res.status(403).json({ error: "This sales preview could not be verified." });

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        const profile = raw.previewProfile && typeof raw.previewProfile === "object" ? raw.previewProfile : {};
        const businessName = String(profile.businessName || raw.businessName || lead.name || "Website preview").trim().slice(0, 160);
        const industry = String(raw.industry || raw.service || "Professional Services").trim().slice(0, 160);
        const location = String(profile.location || raw.location || "").trim().slice(0, 160);

        let businessId = lead.business_id as string | null;
        if (businessId) {
          const { data: existingBusiness } = await supabaseAdmin
            .from("businesses")
            .select("id,owner_id")
            .eq("id", businessId)
            .maybeSingle();
          if (!existingBusiness || existingBusiness.owner_id) businessId = null;
        }
        if (!businessId) {
          const { data: business, error: businessError } = await supabaseAdmin
            .from("businesses")
            .insert({
              name: businessName,
              owner_id: null,
              plan: "business",
              status: "pending",
              subscription_status: "incomplete",
              industry,
              location: location || null,
              business_nature: String(profile.description || raw.mainService || industry).slice(0, 500),
              business_type: "local_service",
              lifecycle_stage: "prospect",
              lifecycle_stage_changed_at: new Date().toISOString(),
              admin_notes: `Internal sales preview ${body.previewId}. No domain attached.`,
            })
            .select("id")
            .single();
          if (businessError || !business) throw businessError || new Error("BUSINESS_CREATE_FAILED");
          businessId = business.id;
        }

        const { data: currentWebsite, error: currentWebsiteError } = await supabaseAdmin
          .from("websites")
          .select("id")
          .eq("business_id", businessId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (currentWebsiteError) throw currentWebsiteError;

        const websitePayload = {
          business_id: businessId,
          theme: body.website.theme,
          pages: body.website.pages,
          seo: body.website.seo,
          status: "published",
          slug: `prospect-${body.previewId.replace(/[^a-zA-Z0-9_-]/g, "").slice(-48)}`,
          generation_status: "complete",
          preview_status: "ready",
          design_profile: String(body.website.theme?.designProfile || "modern").slice(0, 120),
          design_profile_version: "1",
          template_version: "1",
          renderer_version: "1",
          content_schema_version: "1",
          updated_at: new Date().toISOString(),
        };

        let websiteId: string;
        if (currentWebsite?.id) {
          const { data: updated, error: updateError } = await supabaseAdmin
            .from("websites")
            .update(websitePayload)
            .eq("id", currentWebsite.id)
            .select("id")
            .single();
          if (updateError || !updated) throw updateError || new Error("WEBSITE_UPDATE_FAILED");
          websiteId = updated.id;
        } else {
          const { data: created, error: createError } = await supabaseAdmin
            .from("websites")
            .insert(websitePayload)
            .select("id")
            .single();
          if (createError || !created) throw createError || new Error("WEBSITE_CREATE_FAILED");
          websiteId = created.id;
        }

        const existingShareToken = String(raw.previewShareToken || "");
        const shareToken = /^s_[A-Za-z0-9_-]{20}$/.test(existingShareToken)
          ? existingShareToken
          : `s_${crypto.randomBytes(15).toString("base64url")}`;
        const shareUrl = `${publicAppUrl()}/p/${encodeURIComponent(shareToken)}`;
        const { error: leadUpdateError } = await supabaseAdmin.from("leads").update({
          business_id: businessId,
          raw_fields: {
            ...raw,
            previewShareToken: shareToken,
            salesPreviewSummary: body.summary,
            previewBusinessId: businessId,
            previewWebsiteId: websiteId,
            shareablePreviewUrl: shareUrl,
            previewPublishedAt: new Date().toISOString(),
          },
        }).eq("id", lead.id);
        if (leadUpdateError) throw leadUpdateError;
        if (raw.prospectId) {
          // Only persisted, quality-checked internal previews become outreach assets.
          const { error: prospectLinkError } = await supabaseAdmin.from("prospects").update({
            design_preview_url: shareUrl,
            preview_generated_at: new Date().toISOString(),
          }).eq("id", raw.prospectId).is("outreach_exhausted_at", null);
          if (prospectLinkError) throw prospectLinkError;
        }

        return res.json({ success: true, businessId, websiteId, shareUrl, noindex: true });
      } catch (error: any) {
        console.error("Sales preview persistence failed", error?.message || error);
        return res.status(500).json({ error: "The prospect preview could not be saved." });
      }
    },
  );

  app.get(
    "/api/public/prospect-preview/:previewId",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 120, keyPrefix: "prospect-preview-read" }),
    async (req: any, res: any) => {
      const requestedId = String(req.params.previewId || "").trim();
      const isShortShareToken = /^s_[A-Za-z0-9_-]{20}$/.test(requestedId);
      if ((!isShortShareToken && (requestedId.length < 8 || requestedId.length > 160))) return res.status(404).json({ error: "Preview not found." });
      try {
        let leadQuery = supabaseAdmin
          .from("leads")
          .select("id,name,business_id,preview_id,raw_fields,source")
          .eq("source", "sales_preview");
        leadQuery = isShortShareToken
          ? leadQuery.contains("raw_fields", { previewShareToken: requestedId })
          : leadQuery.eq("preview_id", requestedId);
        const { data: lead, error: leadError } = await leadQuery.maybeSingle();
        if (leadError) throw leadError;
        if (!lead?.business_id) return res.status(404).json({ error: "Preview not found." });
        const previewId = String(lead.preview_id || requestedId);

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        const summary = raw.salesPreviewSummary && typeof raw.salesPreviewSummary === "object" ? raw.salesPreviewSummary : null;
        if (!summary) return res.status(404).json({ error: "Preview not found." });

        let websiteQuery = supabaseAdmin
          .from("websites")
          .select("id,business_id,theme,pages,seo,status,updated_at")
          .eq("business_id", lead.business_id);
        if (raw.previewWebsiteId) websiteQuery = websiteQuery.eq("id", raw.previewWebsiteId);
        const { data: website, error: websiteError } = await websiteQuery
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (websiteError) throw websiteError;
        if (!website) return res.status(404).json({ error: "Preview not found." });

        return res.json({
          preview: {
            previewId,
            businessName: String(raw.previewProfile?.businessName || raw.businessName || lead.name || "Your business").slice(0, 160),
            businessType: String(raw.industry || raw.businessTypeId || "").slice(0, 160),
            sourceUrl: String(raw.previewProfile?.sourceUrl || raw.websiteUrl || "").slice(0, 500),
            websiteOnlyUrl: `${publicAppUrl()}/w/${lead.business_id}`,
            headline: String(summary.headline || "").slice(0, 220),
            opportunitySummary: String(summary.opportunitySummary || "").slice(0, 700),
            proposedStructure: Array.isArray(summary.proposedStructure) ? summary.proposedStructure.slice(0, 5) : [],
            proofSignals: Array.isArray(summary.proofSignals) ? summary.proofSignals.slice(0, 8) : [],
            primaryConversionPath: String(summary.primaryConversionPath || "").slice(0, 160),
            recommendedProduct: summary.recommendedProduct || null,
            website: {
              id: website.id,
              businessId: website.business_id,
              theme: website.theme || {},
              pages: Array.isArray(website.pages) ? website.pages.slice(0, 5) : [],
              seo: website.seo || {},
              status: website.status || "draft",
              updatedAt: website.updated_at ? new Date(website.updated_at).getTime() : Date.now(),
            },
          },
        });
      } catch (error: any) {
        console.error("Prospect preview read failed", error?.message || error);
        return res.status(500).json({ error: "Preview could not be loaded." });
      }
    },
  );

  app.post(
    "/api/public/preview-site",
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      keyPrefix: "preview-site-burst-v3",
    }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 500,
      keyPrefix: "preview-site-lead-v3",
      key: (req) => String(req.body?.leadId || req.body?.previewId || getClientIp(req)).trim().toLowerCase(),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        email: EMAIL_SCHEMA,
        website: z.object({
          theme: z.record(z.string(), z.any()),
          pages: z.array(z.any()).min(1).max(5),
          seo: z.record(z.string(), z.any()),
        }),
      }), req, res);
      if (!body) return;

      const serialized = JSON.stringify(body.website);
      if (Buffer.byteLength(serialized, "utf8") > 400_000) {
        return res.status(413).json({ error: "Preview payload is too large." });
      }

      try {
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .select("id,name,email,phone,business_id,preview_id,raw_fields")
          .eq("id", body.leadId)
          .ilike("email", body.email)
          .maybeSingle();
        if (leadError) throw leadError;
        if (!lead || lead.preview_id !== body.previewId) {
          return res.status(403).json({ error: "This preview could not be verified." });
        }

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        const profile = raw.previewProfile && typeof raw.previewProfile === "object" ? raw.previewProfile : {};
        const businessName = String(profile.businessName || raw.businessName || lead.name || "Website preview").trim().slice(0, 160);
        const industry = String(raw.industry || raw.service || "Professional Services").trim().slice(0, 160);
        const location = String(profile.location || raw.location || "").trim().slice(0, 160);

        let businessId = lead.business_id as string | null;
        if (businessId) {
          const { data: existingBusiness } = await supabaseAdmin
            .from("businesses")
            .select("id,owner_id")
            .eq("id", businessId)
            .maybeSingle();
          if (!existingBusiness || existingBusiness.owner_id) businessId = null;
        }

        if (!businessId) {
          const { data: business, error: businessError } = await supabaseAdmin
            .from("businesses")
            .insert({
              name: businessName,
              owner_id: null,
              plan: "business",
              status: "pending",
              subscription_status: "incomplete",
              industry,
              location: location || null,
              business_nature: String(profile.description || raw.mainService || industry).slice(0, 500),
              business_type: "local_service",
              lifecycle_stage: "prospect",
              lifecycle_stage_changed_at: new Date().toISOString(),
              admin_notes: `Shareable public preview generated from lead preview ${body.previewId}. No domain attached.`,
            })
            .select("id")
            .single();
          if (businessError || !business) throw businessError || new Error("BUSINESS_CREATE_FAILED");
          businessId = business.id;
          const { error: linkError } = await supabaseAdmin
            .from("leads")
            .update({ business_id: businessId })
            .eq("id", lead.id);
          if (linkError) throw linkError;
        }

        const { data: currentWebsite, error: currentWebsiteError } = await supabaseAdmin
          .from("websites")
          .select("id")
          .eq("business_id", businessId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (currentWebsiteError) throw currentWebsiteError;

        const websitePayload = {
          business_id: businessId,
          theme: body.website.theme,
          pages: body.website.pages,
          seo: body.website.seo,
          status: "published",
          slug: `preview-${body.previewId.replace(/[^a-zA-Z0-9_-]/g, "").slice(-48)}`,
          generation_status: "complete",
          preview_status: "ready",
          design_profile: String(body.website.theme?.designProfile || "modern").slice(0, 120),
          design_profile_version: "1",
          template_version: "1",
          renderer_version: "1",
          content_schema_version: "1",
          updated_at: new Date().toISOString(),
        };

        let websiteId: string;
        if (currentWebsite?.id) {
          const { data: updated, error: updateError } = await supabaseAdmin
            .from("websites")
            .update(websitePayload)
            .eq("id", currentWebsite.id)
            .select("id")
            .single();
          if (updateError || !updated) throw updateError || new Error("WEBSITE_UPDATE_FAILED");
          websiteId = updated.id;
        } else {
          const { data: created, error: createError } = await supabaseAdmin
            .from("websites")
            .insert(websitePayload)
            .select("id")
            .single();
          if (createError || !created) throw createError || new Error("WEBSITE_CREATE_FAILED");
          websiteId = created.id;
        }

        const shareUrl = `${publicAppUrl()}/w/${businessId}`;
        await supabaseAdmin.from("leads").update({
          raw_fields: {
            ...raw,
            previewBusinessId: businessId,
            previewWebsiteId: websiteId,
            shareablePreviewUrl: shareUrl,
            previewPublishedAt: new Date().toISOString(),
          },
        }).eq("id", lead.id);

        const { error: observationError } = await supabaseAdmin.rpc("observe_preview", {
          p_preview: body.previewId, p_event: "completed", p_time: new Date().toISOString(),
        });
        if (observationError) throw observationError;
        return res.json({
          success: true,
          businessId,
          websiteId,
          shareUrl,
          noindex: true,
        });
      } catch (error: any) {
        console.error("Shareable preview persistence failed", error?.message || error);
        return res.status(500).json({ error: "The preview was generated, but the shareable link could not be saved yet." });
      }
    },
  );

  const runSeoAudit = async (payload: {
    auditRunId: string;
    projectId: string;
    businessId: string;
    url?: string | null;
    requestId: string;
  }) => {
    const { data: priorRun, error: priorRunError } = await supabaseAdmin.from("seo_audit_runs")
      .select("id,business_id,project_id,status,completed_at,source_url,summary,health_score,metrics,pages_crawled")
      .eq("id", payload.auditRunId).eq("business_id", payload.businessId).eq("project_id", payload.projectId).maybeSingle();
    if (priorRunError) throw priorRunError;
    if (!priorRun) throw new Error("SEO_AUDIT_RUN_NOT_FOUND");
    if (priorRun.status === "completed" && priorRun.completed_at) {
      await finalizeSeoAuditCompletion(supabaseAdmin, priorRun);
      return {
        auditRunId: priorRun.id,
        projectId: priorRun.project_id,
        summary: priorRun.summary,
        healthScore: priorRun.health_score,
        findingCount: Number(priorRun.metrics?.findingCount || 0),
        completedAt: priorRun.completed_at,
      };
    }
    const [{ data: project, error: projectError }, { data: business, error: businessError }] = await Promise.all([
      supabaseAdmin
        .from("seo_projects")
        .select("id,business_id,website_id,domain,status,adapter_type")
        .eq("id", payload.projectId)
        .eq("business_id", payload.businessId)
        .single(),
      supabaseAdmin
        .from("businesses")
        .select("id,name,custom_domain")
        .eq("id", payload.businessId)
        .single(),
    ]);
    if (projectError || !project) throw projectError || new Error("SEO_PROJECT_NOT_FOUND");
    if (businessError || !business) throw businessError || new Error("BUSINESS_NOT_FOUND");
    if (project.status !== "active") throw new Error("SEO_PROJECT_NOT_ACTIVE");

    const configuredDomain = String(payload.url || project.domain || business.custom_domain || "").trim();
    const platformBase = String(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").replace(/\/+$/, "");
    const sourceUrl = configuredDomain
      ? (/^https?:\/\//i.test(configuredDomain) ? configuredDomain : `https://${configuredDomain}`)
      : `${platformBase}/w/${payload.businessId}`;

    await supabaseAdmin.from("seo_audit_runs").update({
      status: "running",
      source_url: sourceUrl,
      started_at: new Date().toISOString(),
      error_message: null,
    }).eq("id", payload.auditRunId).eq("project_id", payload.projectId);

    const startedAt = Date.now();
    const { response, finalUrl } = await fetchAuditResource(sourceUrl);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("The SEO project URL did not return an HTML page.");
    }
    const html = await response.text();
    if (!html.trim() || new TextEncoder().encode(html).length > 2_000_000) {
      throw new Error("The SEO project page returned no analysable HTML or exceeded the audit limit.");
    }

    const origin = new URL(finalUrl).origin;
    const safeStatus = async (resourceUrl: string) => {
      try {
        const result = await fetchAuditResource(resourceUrl, "HEAD");
        return result.response.status >= 200 && result.response.status < 400;
      } catch {
        return false;
      }
    };
    const internalTargets = [...html.matchAll(/<a\b[^>]+href=["']([^"'#]+)["']/gi)]
      .map((match) => { try { return new URL(match[1], finalUrl); } catch { return null; } })
      .filter((target): target is URL => Boolean(target && target.origin === origin && ["http:", "https:"].includes(target.protocol)))
      .filter((target, index, list) => list.findIndex((item) => item.href === target.href) === index)
      .slice(0, 8);
    const [robotsFound, sitemapFound, linkResults, moduleConfig] = await Promise.all([
      safeStatus(`${origin}/robots.txt`),
      safeStatus(`${origin}/sitemap.xml`),
      Promise.all(internalTargets.map(async (target) => ({ target: target.href, ok: await safeStatus(target.href) }))),
      supabaseAdmin.from("seo_module_definitions").select("default_config").eq("module_key", "technical").maybeSingle(),
    ]);
    const technicalResult = analyzeTechnicalSeo({
      url: finalUrl,
      html,
      statusCode: response.status,
      responseTimeMs: Date.now() - startedAt,
      robotsFound,
      sitemapFound,
      checkedLinks: linkResults.length,
      brokenLinks: linkResults.filter((item) => !item.ok).map((item) => item.target),
      weights: moduleConfig.data?.default_config?.healthWeights,
    });

    const { data: previousIssues, error: previousIssuesError } = await supabaseAdmin
      .from("seo_issues")
      .select("id,issue_key,status")
      .eq("project_id", payload.projectId);
    if (previousIssuesError) throw previousIssuesError;
    const detectedKeys = new Set(technicalResult.findings.map((finding) => finding.issueKey));
    const issueRows = technicalResult.findings.map((finding) => ({
      business_id: payload.businessId,
      project_id: payload.projectId,
      audit_run_id: payload.auditRunId,
      issue_key: finding.issueKey,
      module_key: finding.moduleKey,
      severity: finding.severity,
      title: finding.title,
      what_we_found: finding.whatWeFound,
      why_it_matters: finding.whyItMatters,
      recommended_action: finding.recommendedAction,
      evidence: finding.evidence,
      affected_urls: finding.affectedUrls,
      status: "open",
      last_detected_at: new Date().toISOString(),
      resolved_at: null,
      validated_at: null,
    }));
    const { data: savedIssues, error: saveIssuesError } = issueRows.length
      ? await supabaseAdmin.from("seo_issues").upsert(issueRows, { onConflict: "project_id,issue_key" }).select("*")
      : { data: [], error: null };
    if (saveIssuesError) throw saveIssuesError;

    const resolvedIssues = (previousIssues || []).filter((issue: any) =>
      !detectedKeys.has(issue.issue_key) && !["validated", "dismissed"].includes(issue.status),
    );
    if (resolvedIssues.length > 0) {
      await Promise.all(resolvedIssues.map((issue: any) =>
        supabaseAdmin.from("seo_issues").update({
          status: "validated",
          resolved_at: new Date().toISOString(),
          validated_at: new Date().toISOString(),
          audit_run_id: payload.auditRunId,
        }).eq("id", issue.id),
      ));
    }

    const issueIds = (savedIssues || []).map((issue: any) => issue.id);
    const { data: existingOpportunities, error: opportunityReadError } = issueIds.length
      ? await supabaseAdmin.from("seo_opportunities").select("id,source_issue_id,status").in("source_issue_id", issueIds)
      : { data: [], error: null };
    if (opportunityReadError) throw opportunityReadError;
    const existingByIssue = new Map((existingOpportunities || []).map((item: any) => [item.source_issue_id, item]));
    for (const issue of savedIssues || []) {
      const existing = existingByIssue.get(issue.id) as any;
      const priority = issue.severity === "critical" || issue.severity === "high" ? "high" : issue.severity === "medium" ? "medium" : "low";
      const opportunityPayload = {
        business_id: payload.businessId,
        project_id: payload.projectId,
        source_issue_id: issue.id,
        module_key: issue.module_key,
        title: issue.title,
        what_we_found: issue.what_we_found,
        why_it_matters: issue.why_it_matters,
        recommended_action: issue.recommended_action,
        expected_impact: "Remove the confirmed technical obstacle, then validate the page and monitor connected search data for any measured change.",
        effort: technicalResult.findings.find((finding) => finding.issueKey === issue.issue_key)?.effort || "medium",
        priority,
        evidence: issue.evidence,
        automation_available: project.adapter_type === "waas",
        status: existing?.status && existing.status !== "completed" ? existing.status : "detected",
      };
      if (existing?.id) {
        const { error } = await supabaseAdmin.from("seo_opportunities").update(opportunityPayload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabaseAdmin.from("seo_opportunities").insert(opportunityPayload);
        if (error) throw error;
      }
    }

    const completedAt = new Date().toISOString();
    const { error: runUpdateError } = await supabaseAdmin.from("seo_audit_runs").update({
        status: "completed",
        source_url: finalUrl,
        pages_crawled: 1,
        health_score: technicalResult.score,
        health_explanation: technicalResult.scoreExplanation,
        summary: technicalResult.summary,
        metrics: { ...technicalResult.metrics, findingCount: technicalResult.findings.length },
        completed_at: completedAt,
      }).eq("id", payload.auditRunId).eq("business_id", payload.businessId).eq("project_id", payload.projectId);
    if (runUpdateError) throw runUpdateError;
    await finalizeSeoAuditCompletion(supabaseAdmin, {
      id: payload.auditRunId,
      business_id: payload.businessId,
      project_id: payload.projectId,
      completed_at: completedAt,
      summary: technicalResult.summary,
      health_score: technicalResult.score,
      metrics: { ...technicalResult.metrics, findingCount: technicalResult.findings.length },
      pages_crawled: 1,
    });

    return {
      auditRunId: payload.auditRunId,
      projectId: payload.projectId,
      summary: technicalResult.summary,
      healthScore: technicalResult.score,
      findingCount: technicalResult.findings.length,
      completedAt,
    };
  };

  const runAsyncJob = async (job: AsyncJobRecord) => {
    if (job.job_type === "website_audit") {
      const report = await runWebsiteAudit({
        url: String(job.payload?.url || ""),
        businessName: job.payload?.businessName || null,
        industry: job.payload?.industry || null,
        leadId: job.payload?.leadId || null,
        leadEmail: job.payload?.leadEmail || null,
        requestId: job.id,
      });

      // Deliver the completed report without asking the prospect to stay on the page.
      // This is a transactional response to an explicitly requested free audit.
      // Failure to deliver email must not turn a completed, saved audit into a failed job.
      const reportUrl = `${publicAppUrl()}${auditReportPath(job)}`;
      let delivery: "sent" | "not_configured" | "failed" | "skipped" = "skipped";
      if (job.payload?.leadEmail && job.payload?.leadId && job.payload?.reportAccessKey) {
        try {
          if (selectEmailProvider(platformSettings?.transactionalEmailProvider) === "hostinger") {
            await loadHostingerSettings();
          } else {
            await getResendProvider("transactional");
          }
        } catch {
          delivery = "not_configured";
        }
        if (delivery !== "not_configured") {
          try {
            const safeWebsite = escapeHtml(String(job.payload?.businessName || report.analyzedUrl || "your website").slice(0, 160));
            const findings = (report.findings || []).slice(0, 3);
            const findingHtml = findings.map((finding: any) => `<li><strong>${escapeHtml(String(finding.title || "").slice(0, 140))}</strong>: ${escapeHtml(String(finding.recommendation || "").slice(0, 280))}</li>`).join("");
            const linkHtml = escapeHtml(reportUrl);
            const emailHtml = `<div style="font-family:Arial,sans-serif;color:#182034;line-height:1.7;max-width:640px;margin:auto"><p style="color:#5746e8;font-weight:700">Bennie Studio · Free website review</p><h1>Your website review is ready</h1><p>We completed an automated review of <strong>${safeWebsite}</strong> based on publicly accessible page evidence. Findings may need human validation, especially on JavaScript-heavy websites.</p><h2>Recommended improvements</h2><ul>${findingHtml}</ul><p style="margin:28px 0"><a href="${linkHtml}" style="background:#5746e8;color:white;text-decoration:none;padding:14px 20px;border-radius:7px">Open your private review</a></p><p>Prefer to discuss your website with a person? <a href="${publicAppUrl()}/book-demo">Request a website consultation</a>.</p><p style="font-size:12px;color:#64748b">This is a requested review, not a guarantee of traffic, rankings, conversions or sales. The private link can be opened by anyone who possesses it.</p></div>`;
            const textBody = [
              "Your Bennie Studio website review is ready.",
              `Website: ${report.analyzedUrl}`,
              "Top recommendations:",
              ...findings.map((finding: any, i: number) => `${i + 1}. ${finding.title}: ${finding.recommendation}`),
              `Open the review: ${reportUrl}`,
              `Discuss with the studio: ${publicAppUrl()}/book-demo`,
              "This automated review is based on accessible page evidence. It is not a guarantee of rankings or revenue.",
            ].join("\n\n");
            const { data, error } = await sendConfiguredEmail("transactional", {
              to: String(job.payload.leadEmail),
              replyTo: process.env.SALES_REPLY_TO || undefined,
              subject: "Your Bennie Studio website review is ready",
              html: emailHtml,
              text: textBody,
            }, `requested-website-audit-${job.id}`);
            if (error || !data?.id) throw new Error("AUDIT_EMAIL_NOT_ACCEPTED");
            delivery = "sent";
          } catch (emailError: any) {
            delivery = "failed";
            console.warn(`[WebsiteAudit:${job.id}] Report email was not delivered:`, emailError?.message || emailError);
          }
        }
      }
      if (job.payload?.leadId && job.payload?.leadEmail) {
        const { data: lead } = await supabaseAdmin.from("leads")
          .select("id,raw_fields")
          .eq("id", job.payload.leadId)
          .eq("email", job.payload.leadEmail)
          .maybeSingle();
        if (lead) {
          await supabaseAdmin.from("leads").update({
            raw_fields: { ...(lead.raw_fields || {}), auditDeliveryStatus: delivery, auditJobId: job.id, auditReportReadyAt: new Date().toISOString() },
          }).eq("id", lead.id).then(({error}) => { if (error) console.warn("Audit delivery status update failed", error.message); });
        }
        // Update the existing open lead-response task with real audit outcome.
        // Preserve its original due date and do not create duplicate tasks.
        await supabaseAdmin.from("sales_tasks").update({
          title: "Follow up on completed website review",
          priority: "high",
          notes: `The automated website review has completed for ${String(report.analyzedUrl || "").slice(0,250)}. Transactional report email status: ${delivery}. Review the stored report on the linked lead before contacting the prospect. Discuss verified findings and suitability; never promise rankings or enquiries.`,
        }).eq("lead_id", job.payload.leadId).eq("task_type", "new_lead_response").eq("status", "open")
          .then(({ error }) => { if (error) console.warn("Audit follow-up update failed", error.message); });
        // Do not create duplicate sales tasks or mark leads as converted.
      }
      // Prospect imports are internal research; never send outreach emails automatically.
      // Record the result against the imported prospect and expose the shareable
      // review only after the audit actually completes.
      if (job.payload?.prospectId && !job.payload?.leadId) {
        const prospectId = String(job.payload.prospectId);
        const completedAt = new Date().toISOString();
        const opportunityLevel = report.findings.some((finding: any) => finding.priority === "high") ? "high" : "medium";
        const { error: reportError } = await supabaseAdmin.from("audit_reports").insert({
          prospect_id: prospectId, score: null, report_data: report,
        });
        if (reportError) console.warn(`[ProspectAudit:${job.id}] Audit history insert failed:`, reportError.message);
        const { error: prospectUpdateError } = await supabaseAdmin.from("prospects").update({
          preview_url: reportUrl,
          preview_generated_at: completedAt,
          last_audit_at: completedAt,
          opportunity_level: opportunityLevel,
        }).eq("id", prospectId);
        if (prospectUpdateError) throw prospectUpdateError;
      }
      return { success: true, report, deliveryStatus: delivery, completedAt: new Date().toISOString() };
    }

    if (job.job_type === "seo_audit") {
      const result = await runSeoAudit({
        auditRunId: String(job.payload?.auditRunId || ""),
        projectId: String(job.payload?.projectId || ""),
        businessId: String(job.business_id || job.payload?.businessId || ""),
        url: job.payload?.url || null,
        requestId: job.id,
      });
      return { success: true, ...result };
    }

    throw new Error(`Unsupported job type: ${job.job_type}`);
  };

  const processQueuedJob = async (jobId?: string) => {
    const workerId = `api-worker-${process.pid}-${crypto.randomUUID()}`;
    const job = await claimAsyncJob(supabaseAdmin, jobId, workerId);
    if (!job) return { processed: false, job: null };

    try {
      const result = await runAsyncJob(job);
      await completeAsyncJob(supabaseAdmin, job.id, result, job.locked_by);
      return { processed: true, job: { ...job, status: "completed" as const }, result };
    } catch (error: any) {
      const message = safeErrorMessage(error);
      captureServerError(error, {
        requestId: job.id,
        jobId: job.id,
        jobType: job.job_type,
        attempts: job.attempts,
      });
      const transition = await failAsyncJob(supabaseAdmin, job, message, typeof error?.statusCode === "number" ? error.statusCode : undefined);
      if (!transition) return { processed: false, job: null };
      if (job.job_type === "seo_audit" && job.payload?.auditRunId) {
        const { error: syncError } = await supabaseAdmin.from("seo_audit_runs").update({
          status: transition.status,
          error_message: message,
          completed_at: transition.status === "queued" ? null : new Date().toISOString(),
        }).eq("id", job.payload.auditRunId).eq("business_id", job.business_id).eq("job_id", job.id).neq("status", "completed");
        if (syncError) captureServerError(syncError, { phase: "seo_job_status_sync", jobId: job.id });
      }
      if (transition.status === "queued") {
        try {
          await publishJobToQstash(job.id, Math.max(1, Math.ceil((Date.parse(transition.run_after) - Date.now()) / 1000)));
        } catch (dispatchError) {
          captureServerError(dispatchError, { phase: "async_retry_dispatch", jobId: job.id });
        }
      }
      return { processed: true, job: { ...job, status: transition.status }, error: message };
    }
  };

  app.post(
    "/api/jobs/process",
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "jobs-process" }),
    async (req, res) => {
      const workerSecret = getJobWorkerSecret();
      const provided = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (!workerSecret || provided !== workerSecret) {
        return res.status(401).json({ error: "Unauthorized job worker request" });
      }

      const body = validateBody(z.object({ jobId: UUID_SCHEMA.optional() }), req, res);
      if (!body) return;

      try {
        const outcome = await processQueuedJob(body.jobId);
        return res.json(outcome);
      } catch (error: any) {
        console.error("[AsyncJobs] Worker failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get("/api/jobs/:jobId", authenticate, async (req: any, res: any) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!UUID_SCHEMA.safeParse(req.params.jobId).success) {
      return res.status(400).json({ error: "Invalid job ID" });
    }
    try {
      const profile = await getProfileForUser(req.user.id);
      const access = await getReadableAsyncJob(supabaseAdmin, req.params.jobId, profile, req.user.id);
      if (access.forbidden) return res.status(403).json({ error: "Forbidden" });
      const job = access.job;
      if (!job) return res.status(404).json({ error: "Job not found" });

      return res.json({
        id: job.id,
        jobType: job.job_type,
        status: job.status,
        attempts: job.attempts,
        maxAttempts: job.max_attempts,
        result: job.status === "completed" ? job.result : null,
        error: job.status === "failed" ? job.last_error : null,
        createdAt: job.created_at,
        updatedAt: job.updated_at,
        completedAt: job.completed_at,
      });
    } catch (error: any) {
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  registerSeoCustomerRoutes({
    app,
    authenticate,
    rateLimit,
    UUID_SCHEMA,
    validateBody,
    supabaseAdmin,
    assertBusinessRoleAccess,
    handleAccessError,
    safeErrorMessage,
    loadSeoWorkspace,
    resolveSeoAccess,
    createAsyncJob,
    publishJobToQstash,
    processQueuedJob,
    waitUntil,
  });

  registerSeoAdminRoutes({
    app,
    authenticate,
    superAdminOnly,
    supabaseAdmin,
    validateBody,
    UUID_SCHEMA,
    safeErrorMessage,
    publishJobToQstash,
    processQueuedJob,
    waitUntil,
  });

  // Each audit gets its own invocation and deadline. The cron request only
  // recovers expired leases and orchestrates a small bounded batch.
  app.post("/api/cron/website-audit-worker", async (req: any, res: any) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorized" });
    const body = validateBody(z.object({ jobId: UUID_SCHEMA }).strict(), req, res);
    if (!body) return;
    try {
      const candidate = await getAsyncJob(supabaseAdmin, body.jobId);
      if (!candidate || candidate.job_type !== "website_audit") return res.status(404).json({ error: "Audit job not found" });
      const outcome = await processQueuedJob(body.jobId);
      res.setHeader("Cache-Control", "no-store");
      return res.json({ processed: outcome.processed, status: outcome.job?.status || "not_claimed" });
    } catch (error: any) {
      captureServerError(error, { phase: "website_audit_worker" });
      return res.status(503).json({ error: "Audit worker temporarily unavailable" });
    }
  });

  // Production recovery: never execute four long-running audits inside the
  // cron's own 60-second function invocation.
  app.get("/api/cron/website-audits", async (req: any, res: any) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorized" });
    try {
      const now = new Date().toISOString();
      const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: stale, error: staleError } = await supabaseAdmin.from("async_jobs")
        .select("id,job_type,business_id,payload,locked_at,attempts,max_attempts")
        .in("job_type", ["website_audit", "seo_audit"]).eq("status", "processing").lt("locked_at", staleBefore)
        .order("locked_at", { ascending: true }).limit(12);
      if (staleError) throw staleError;
      let recoveredStaleJobs = 0;
      let exhaustedStaleJobs = 0;
      for (const staleJob of stale || []) {
        const exhausted = Number(staleJob.attempts) >= Number(staleJob.max_attempts);
        const { data, error } = await supabaseAdmin.from("async_jobs").update({
          status: exhausted ? "failed" : "queued",
          locked_at: null,
          locked_by: null,
          run_after: now,
          ...(exhausted ? { last_error: "Audit worker expired after its maximum attempts.", completed_at: now } : { completed_at: null }),
        }).eq("id", staleJob.id).eq("status", "processing")
          .eq("locked_at", staleJob.locked_at).eq("attempts", staleJob.attempts)
          .select("id").maybeSingle();
        if (error) throw error;
        if (data) {
          if (exhausted) exhaustedStaleJobs += 1;
          else recoveredStaleJobs += 1;
          if (staleJob.job_type === "seo_audit" && staleJob.payload?.auditRunId) {
            const { error: runSyncError } = await supabaseAdmin.from("seo_audit_runs").update({
              status: exhausted ? "failed" : "queued",
              error_message: exhausted ? "Audit worker expired after its maximum attempts." : null,
              completed_at: exhausted ? now : null,
            }).eq("id", staleJob.payload.auditRunId).eq("business_id", staleJob.business_id).eq("job_id", staleJob.id);
            if (runSyncError) captureServerError(runSyncError, { phase: "seo_stale_job_status_sync", jobId: staleJob.id });
          }
        }
      }

      const { data: queued, error: pendingError } = await supabaseAdmin.from("async_jobs")
        .select("id").eq("job_type", "website_audit").eq("status", "queued")
        .lte("run_after", now).order("created_at", { ascending: true }).limit(4);
      if (pendingError) throw pendingError;
      const { data: queuedSeo, error: queuedSeoError } = await supabaseAdmin.from("async_jobs")
        .select("id").eq("job_type", "seo_audit").eq("status", "queued")
        .lte("run_after", now).order("created_at", { ascending: true }).limit(12);
      if (queuedSeoError) throw queuedSeoError;
      const seoDispatches = await Promise.allSettled((queuedSeo || []).map((job: any) => publishJobToQstash(job.id)));
      const dispatchedSeo = seoDispatches.filter((result) => result.status === "fulfilled" && result.value.published).length;
      const failedSeoDispatches = seoDispatches.length - dispatchedSeo;
      for (const result of seoDispatches) {
        if (result.status === "rejected") captureServerError(result.reason, { phase: "seo_queued_job_dispatch" });
      }
      // This is a fixed platform domain, never a user-supplied callback URL.
      // A worker is authenticated and can only claim a website_audit job.
      const workerPath = "/api/cron/website-audit-worker";
      const workerUrl = process.env.VERCEL_ENV === "production"
        ? `https://app.bennietay.com${workerPath}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}${workerPath}`
          : `http://127.0.0.1:${PORT}${workerPath}`;
      const outcomes = await Promise.allSettled((queued || []).map(async (job: any) => {
        const response = await fetch(workerUrl, {
          method: "POST",
          headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id }),
          signal: AbortSignal.timeout(40_000),
        });
        if (!response.ok) throw new Error(`AUDIT_WORKER_HTTP_${response.status}`);
        return await response.json() as { processed: boolean; status: string };
      }));
      const completed = outcomes.filter((result) => result.status === "fulfilled" && result.value.status === "completed").length;
      const failedAttempts = outcomes.filter((result) => result.status === "fulfilled" && result.value.status === "failed").length;
      const unconfirmed = outcomes.filter((result) => result.status === "rejected").length;

      const { error: serviceReviewError } = await supabaseAdmin.rpc("queue_service_reviews");
      if (serviceReviewError) captureServerError(serviceReviewError, { phase: "service_review_queue" });
      let checkedEnquiryRoutes = 0;
      try {
        checkedEnquiryRoutes = await checkMonthlyEnquiryRoutes(supabaseAdmin);
      } catch (error) {
        captureServerError(error, { phase: "enquiry_route_checks" });
      }
      let monthlyReportDrafts: any = { enabled: false };
      const flags = await refreshLaunchFlags();
      if (flags.monthly_reporting_workflow) {
        if (!shouldRunMonthlyReportSchedule()) {
          monthlyReportDrafts = { enabled: true, skipped: "outside_monthly_window" };
        } else {
          try {
            monthlyReportDrafts = { enabled: true, ...(await generateMonthlyGrowthReportDrafts(supabaseAdmin)) };
          } catch (reportError: any) {
            monthlyReportDrafts = { enabled: true, error: "Draft generation failed" };
            captureServerError(reportError, { phase: "monthly_growth_report_cron" });
          }
        }
      }
      res.setHeader("Cache-Control", "no-store");
      return res.json({ recoveredStaleJobs, exhaustedStaleJobs, dispatched: (queued || []).length, dispatchedSeo, failedSeoDispatches, completed, failedAttempts, unconfirmed, monthlyReportDrafts, checkedEnquiryRoutes });
    } catch (err: any) {
      captureServerError(err, { phase: "website_audit_cron" });
      return res.status(503).json({ error: "Website audit recovery temporarily unavailable." });
    }
  });

  registerPublicWebsiteAuditRoutes({
    app,
    rateLimit,
    UUID_SCHEMA,
    EMAIL_SCHEMA,
    supabaseAdmin,
    getAsyncJob,
    normalizeWebsiteAuditResult,
    safeErrorMessage,
  });

  app.post(
    "/api/admin/website-audit",
    authenticate,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 120,
      keyPrefix: "admin-website-audit",
      key: (req) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      const requestId = crypto.randomUUID();
      const body = validateBody(z.object({
        url: PUBLIC_URL_SCHEMA,
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
      }), req, res);
      if (!body) return;

      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageSalesOperations(profile)) {
          return res.status(403).json({ error: "Sales access required" });
        }

        const report = await runWebsiteAudit({
          url: body.url,
          businessName: body.businessName,
          industry: body.industry,
          requestId,
        });

        return res.json({ success: true, report, requestId });
      } catch (error: any) {
        console.warn(`[AdminWebsiteAudit:${requestId}]`, error?.message || error);
        const userMessage = error?.message === "PRIVATE_AUDIT_URL"
          ? "Private or local network URLs cannot be analysed."
          : error?.message === "INVALID_AUDIT_URL"
            ? "Enter a valid public website URL."
            : "The website could not be reached or analysed. Check the URL and try again.";
        return res.status(422).json({ error: userMessage, requestId });
      }
    },
  );

  app.post(
    "/api/public/website-audit",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 8, keyPrefix: "website-audit" }),
    async (req, res) => {
      const requestId = crypto.randomUUID();
      const body = validateBody(z.object({
        url: PUBLIC_URL_SCHEMA,
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
        leadId: UUID_SCHEMA.optional().nullable(),
        leadEmail: EMAIL_SCHEMA.optional().nullable(),
        async: z.boolean().optional(),
      }), req, res);
      if (!body) return;
      try {
        if (body.async) {
          await assertPublicAuditUrl(body.url);
          // Only send a report for an actual saved enquiry. A caller must not be
          // able to trigger unsolicited reports to arbitrary email addresses.
          if (!body.leadId || !body.leadEmail) return res.status(400).json({ error: "Save your review enquiry first." });
          const { data: matchingLead, error: leadLookupError } = await supabaseAdmin.from("leads")
            .select("id,business_id")
            .eq("id", body.leadId).eq("email", body.leadEmail).maybeSingle();
          if (leadLookupError) throw leadLookupError;
          if (!matchingLead?.business_id) return res.status(403).json({ error: "The website review request could not be verified." });
          const { job, existing } = await createAsyncJob(supabaseAdmin, {
            jobType: "website_audit",
            businessId: matchingLead.business_id,
            payload: {
              url: body.url,
              businessName: body.businessName || null,
              industry: body.industry || null,
              leadId: body.leadId,
              leadEmail: body.leadEmail,
              reportAccessKey: crypto.randomBytes(32).toString("hex"),
              shareCode: createAuditShareCode(),
            },
            idempotencyKey: `website_audit:${crypto.createHash("sha256").update(`${body.url}:${body.leadId || ""}:${body.leadEmail || ""}`).digest("hex")}`,
          });
          const dispatch = await publishJobToQstash(job.id).catch((error) => {
            console.warn(`[AsyncJobs:${job.id}] QStash dispatch skipped:`, error?.message || error);
            return { published: false, reason: "QStash dispatch failed" };
          });

          let status = job.status;
          let report: any = null;
          let jobError: string | null = null;

          // Production browser requests must not wait for an entire audit.
          // Dispatch an authenticated worker in the background if QStash is
          // absent. Keep local/E2E fixtures synchronous for compatibility.
          const inlineTestFallback = process.env.E2E_TEST === "true" || process.env.VERCEL_ENV !== "production";
          if (!dispatch.published && job.status === "queued" && !inlineTestFallback && process.env.CRON_SECRET) {
            const workerPromise = fetch(`https://app.bennietay.com/api/cron/website-audit-worker`, {
              method: "POST",
              headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, "content-type": "application/json" },
              body: JSON.stringify({ jobId: job.id }),
              signal: AbortSignal.timeout(40_000),
            }).then((response) => {
              if (!response.ok) throw new Error(`AUDIT_WORKER_HTTP_${response.status}`);
            }).catch((error) => {
              captureServerError(error, { phase: "requested_audit_dispatch", jobId: job.id });
            });
            waitUntil(workerPromise);
          }
          if (!dispatch.published && inlineTestFallback) {
            const outcome = await processQueuedJob(job.id);
            const outcomeError = "error" in outcome ? outcome.error : null;
            const refreshedJob = await getAsyncJob(supabaseAdmin, job.id);
            status = refreshedJob?.status || outcome.job?.status || job.status;
            report =
              status === "completed" && refreshedJob?.result?.report
                ? normalizeWebsiteAuditResult(refreshedJob.result.report)
                : null;
            jobError =
              status === "failed"
                ? refreshedJob?.last_error || outcomeError || "Website audit failed."
                : null;
          }

          return res.status(status !== "completed" && !existing ? 202 : 200).json({
            success: true,
            queued: status !== "completed",
            jobId: job.id,
            status,
            report,
            // The token belongs to this verified submitter; it is also emailed
            // on completion. No customer contact data is placed in the URL.
            reportUrl: auditReportPath(job),
            deliveryStatus: status === "completed" ? (await getAsyncJob(supabaseAdmin, job.id))?.result?.deliveryStatus || "unknown" : "pending",
            error: jobError,
            dispatch,
            requestId,
          });
        }

        const report = await runWebsiteAudit({
          url: body.url,
          businessName: body.businessName,
          industry: body.industry,
          leadId: body.leadId,
          leadEmail: body.leadEmail,
          requestId,
        });
        return res.json({ success: true, report, requestId });
      } catch (error: any) {
        console.warn(`[WebsiteAudit:${requestId}]`, error?.message || error);
        const userMessage = error?.message === "PRIVATE_AUDIT_URL" ? "Private or local network URLs cannot be analysed."
          : error?.message === "INVALID_AUDIT_URL" ? "Enter a valid public website URL."
          : "The website could not be reached or analysed. Check the URL and try again.";
        return res.status(422).json({ error: userMessage, requestId });
      }
    },
  );

  app.post(
    "/api/admin/prospects/:prospectId/website-review",
    authenticate,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 60,
      keyPrefix: "admin-prospect-website-review",
      key: (req) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.prospectId).success) {
        return res.status(400).json({ error: "Invalid prospect ID" });
      }

      const requestId = crypto.randomUUID();
      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageSalesOperations(profile)) {
          return res.status(403).json({ error: "Sales access required" });
        }

        const { data: prospect, error: prospectError } = await supabaseAdmin
          .from("prospects")
          .select("id,name,domain,industry,location")
          .eq("id", req.params.prospectId)
          .maybeSingle();
        if (prospectError) throw prospectError;
        if (!prospect) return res.status(404).json({ error: "Prospect not found" });
        if (!prospect.domain) return res.status(422).json({ error: "Add a public website domain before preparing a review." });

        const rawUrl = /^https?:\/\//i.test(String(prospect.domain)) ? String(prospect.domain) : `https://${prospect.domain}`;
        const parsedUrl = PUBLIC_URL_SCHEMA.safeParse(rawUrl);
        if (!parsedUrl.success) return res.status(422).json({ error: "Enter a valid public website URL." });

        const report = await runWebsiteAudit({
          url: parsedUrl.data,
          businessName: prospect.name,
          industry: prospect.industry,
          requestId,
        });
        const reportAccessKey = crypto.randomBytes(32).toString("hex");
        const shareCode = createAuditShareCode();
        const { job } = await createAsyncJob(supabaseAdmin, {
          jobType: "website_audit",
          payload: {
            url: parsedUrl.data,
            businessName: prospect.name || null,
            industry: prospect.industry || null,
            reportAccessKey,
            shareCode,
            prospectId: prospect.id,
          },
        });
        await completeAsyncJob(supabaseAdmin, job.id, { report, deliveryStatus: "skipped" });

        const reportUrl = `${publicAppUrl()}${auditReportPath(job)}`;
        const preparedAt = new Date().toISOString();
        const { error: updateError } = await supabaseAdmin.from("prospects").update({
          preview_url: reportUrl,
          audit_report_url: reportUrl,
          preview_generated_at: preparedAt,
          last_audit_at: preparedAt,
          opportunity_level: report.findings.some((finding: any) => finding.priority === "high") ? "high" : "medium",
        }).eq("id", prospect.id);
        if (updateError) throw updateError;

        res.setHeader("Cache-Control", "private, no-store");
        return res.json({ success: true, report, reportUrl, preparedAt, findingCount: report.findings.length });
      } catch (error: any) {
        console.warn(`[AdminProspectWebsiteReview:${requestId}]`, error?.message || error);
        const userMessage = error?.message === "PRIVATE_AUDIT_URL"
          ? "Private or local network URLs cannot be analysed."
          : error?.message === "INVALID_AUDIT_URL"
            ? "Enter a valid public website URL."
            : "The website could not be reached or analysed. Check the URL and try again.";
        return res.status(422).json({ error: userMessage, requestId });
      }
    },
  );

  registerAiCreditBalanceSyncRoutes({ app, authenticate, superAdminOnly, supabaseAdmin });

  app.post(
    "/api/admin/businesses/:businessId/termination-export",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const businessId = req.params.businessId;
      if (!UUID_SCHEMA.safeParse(businessId).success) {
        return res.status(400).json({ error: "Invalid business ID" });
      }

      try {
        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("*")
          .eq("id", businessId)
          .maybeSingle();

        if (businessError) throw businessError;
        if (!business) return res.status(404).json({ error: "Business not found" });

        const readTableByBusiness = async (table: string) => {
          const { data, error } = await supabaseAdmin
            .from(table)
            .select("*")
            .eq("business_id", businessId);
          if (error) {
            console.warn(`[Termination Export] Skipping ${table}: ${error.message}`);
            return { rows: [], error: error.message };
          }
          return { rows: data || [], error: null };
        };

        const readNamedTable = async (key: string, table: string) => {
          const result = await readTableByBusiness(table);
          return [key, result] as const;
        };

        const ownerProfilePromise = business.owner_id
          ? supabaseAdmin
              .from("profiles")
              .select("*")
              .eq("id", business.owner_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any);

        const businessProfilesPromise = supabaseAdmin
          .from("profiles")
          .select("*")
          .eq("business_id", businessId);

        const [
          ownerProfileRes,
          businessProfilesRes,
          websitesResult,
          leadsResult,
          eventsResult,
          trackingResult,
          appointmentsResult,
          appointmentSettingsResult,
          postsResult,
          productsResult,
          ordersResult,
          localSeoResult,
          updateRequestsResult,
          supportResult,
          syncLogsResult,
          notificationsResult,
          campaignsResult,
          projectsResult,
          apiKeysResult,
        ] = await Promise.all([
          ownerProfilePromise,
          businessProfilesPromise,
          readNamedTable("websites", "websites"),
          readNamedTable("leads", "leads"),
          readNamedTable("analytics_events", "analytics_events"),
          readNamedTable("tracking_events", "tracking_events"),
          readNamedTable("appointments", "appointments"),
          readNamedTable("appointment_settings", "appointment_settings"),
          readNamedTable("posts", "posts"),
          readNamedTable("products", "products"),
          readNamedTable("orders", "orders"),
          readNamedTable("local_seo_pages", "local_seo_pages"),
          readNamedTable("monthly_update_requests", "monthly_update_requests"),
          readNamedTable("support_messages", "support_messages"),
          readNamedTable("sync_logs", "sync_logs"),
          readNamedTable("notifications", "notifications"),
          readNamedTable("campaigns", "campaigns"),
          readNamedTable("projects", "projects"),
          readNamedTable("api_keys", "api_keys"),
        ]);

        const tableResults = Object.fromEntries([
          websitesResult,
          leadsResult,
          eventsResult,
          trackingResult,
          appointmentsResult,
          appointmentSettingsResult,
          postsResult,
          productsResult,
          ordersResult,
          localSeoResult,
          updateRequestsResult,
          supportResult,
          syncLogsResult,
          notificationsResult,
          campaignsResult,
          projectsResult,
          apiKeysResult,
        ]);

        const ownerAuthUser =
          business.owner_id
            ? await supabaseAdmin.auth.admin
                .getUserById(business.owner_id)
                .then(({ data, error }) =>
                  error
                    ? { error: error.message, user: null }
                    : {
                        error: null,
                        user: data.user
                          ? {
                              id: data.user.id,
                              email: data.user.email,
                              created_at: data.user.created_at,
                              last_sign_in_at: data.user.last_sign_in_at,
                              app_metadata: data.user.app_metadata,
                              user_metadata: data.user.user_metadata,
                            }
                          : null,
                      },
                )
                .catch((error: any) => ({ error: error.message, user: null }))
            : { error: null, user: null };

        const websites = tableResults.websites?.rows || [];
        const websiteSnapshots = websites.map((website: any) => ({
          websiteId: website.id,
          status: website.status,
          fileName: `${sanitizeFileName(business.name)}-${sanitizeFileName(website.slug || website.id)}.html`,
          html: buildWebsiteHtmlSnapshot(website, business),
        }));

        const exportedAt = new Date().toISOString();
        const exportPackage = {
          exportMeta: {
            type: "paid_service_termination_export",
            exportedAt,
            exportedByUserId: req.user.id,
            exportedByEmail: req.user.email,
            businessId,
            businessName: business.name,
            version: "2026-06-21",
            notes: [
              "Generated by superadmin only.",
              "Use for paid service termination handover.",
              "Secrets such as API key hashes are included only as stored records; raw secret values cannot be recovered.",
              "Review personal data and legal obligations before sharing this package externally.",
            ],
          },
          business,
          owner: {
            profile: ownerProfileRes.data || null,
            authUser: ownerAuthUser,
          },
          profiles: {
            ownerProfileError: ownerProfileRes.error?.message || null,
            businessProfiles: businessProfilesRes.data || [],
            businessProfilesError: businessProfilesRes.error?.message || null,
          },
          data: Object.fromEntries(
            Object.entries(tableResults).map(([key, result]: any) => [
              key,
              result.rows,
            ]),
          ),
          readWarnings: Object.fromEntries(
            Object.entries(tableResults)
              .filter(([, result]: any) => result.error)
              .map(([key, result]: any) => [key, result.error]),
          ),
          websiteSnapshots,
          deployment: {
            subdomain: business.subdomain || null,
            customDomain: business.custom_domain || null,
            customDomainStatus: business.custom_domain_status || null,
            sslStatus: business.ssl_status || null,
            siteUrl: business.site_url || null,
          },
        };

        await supabaseAdmin
          .from("sync_logs")
          .insert({
            business_id: businessId,
            direction: "export",
            event_type: "termination_export_generated",
            status: "completed",
            message: `Termination export generated by ${req.user.email || req.user.id}`,
            payload: {
              exportedAt,
              exportedByUserId: req.user.id,
              dataSections: Object.keys(exportPackage.data),
              websiteCount: websites.length,
            },
          })
          .then(({ error }) => {
            if (error) console.warn("[Termination Export] Audit log skipped:", error.message);
          });

        const filename = `${sanitizeFileName(business.name)}-termination-export-${exportedAt.slice(0, 10)}.json`;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        return res.status(200).send(JSON.stringify(exportPackage, null, 2));
      } catch (error: any) {
        console.error("[Termination Export] Failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  // Fallback Synthesis Generator for when AI fails (Permanent Fix)
  function getFallbackSynthesis(context: any) {
    const { businessName, industry, location, template } = context || {};
    const bName = businessName || "Your Business";
    const ind = industry || "Excellence";
    const loc = location || "Global";
    
    return {
      pages: [
        {
          title: "Home",
          slug: "index",
          sections: [
            {
              type: "Hero",
              content: {
                title: `${bName}: Leader in ${ind}`,
                subtitle: `High-performance ${ind} solutions tailored for ${loc}. Experience the next level of service and quality.`,
                cta: "Book a Consultation"
              }
            },
            {
              type: "Proof",
              content: {
                title: "Why Trust Us",
                stats: [
                  { label: "Successful Projects", value: "250+" },
                  { label: "Client Satisfaction", value: "99%" },
                  { label: "Expert Certifications", value: "15+" }
                ]
              }
            },
            {
              type: "Services",
              content: {
                title: "Our Core Offerings",
                items: [
                  { title: `${ind} Strategic Planning`, description: "A comprehensive roadmap designed to align with your objectives and drive measurable growth." },
                  { title: "Bespoke Implementation", description: "Precision execution of high-impact strategies tailored to your unique market positioning." },
                  { title: "24/7 Digital Support", description: "Around-the-clock assistance and monitoring to ensure your operations remain seamless and secure." }
                ]
              }
            },
            {
              type: "Benefits",
              content: {
                title: "The Competitive Edge",
                items: [
                  { title: "Innovation First", description: "We leverage the latest technology to keep you ahead of the curve." },
                  { title: "ROI Focused", description: "Every action we take is measured against your bottom line." },
                  { title: "Strategic Partnerships", description: "Access a global network of industry leaders through our ecosystem." }
                ]
              }
            },
            {
              type: "Process",
              content: {
                title: "How We Work",
                steps: [
                  { title: "Discovery", description: "Deep dive into your challenges and goals." },
                  { title: "Strategy", description: "Crafting a bespoke roadmap for success." },
                  { title: "Execution", description: "Precise implementation with agile feedback loops." }
                ]
              }
            },
            {
              type: "FAQ",
              content: {
                title: "Frequently Asked Questions",
                items: [
                  { question: "How long does a typical project take?", answer: "Most projects are completed within 4-6 weeks depending on complexity." },
                  { question: "Do you offer post-deployment support?", answer: "Yes, we provide 24/7 technical assistance and optimization services." }
                ]
              }
            },
            {
              type: "CTA",
              content: {
                title: "Transform Your Vision into Reality",
                description: "Contact us today to receive a customized proposal and strategy session.",
                buttonText: "Join the Network"
              }
            }
          ]
        }
      ],
      seo: { 
        title: `${bName} | ${ind} Solutions ${loc}`, 
        description: `Premium ${ind} services by ${bName}. Dedicated to excellence and innovation in ${loc}.`, 
        keywords: [bName, ind, loc, "services", "solutions"] 
      }
    };
  }

  registerInternalAiDraftRoutes({ app, supabaseAdmin, authenticate, superAdminOnly, rateLimit, getProfileForUser, refreshLaunchFlags, validateBody, uuidSchema: UUID_SCHEMA });

  registerCustomerSubscriptionRoutes({ app, supabaseAdmin, authenticate, getStripe, assertBusinessAdminAccess, handleAccessError, insertBillingLifecycleEvent, validateBody, uuidSchema: UUID_SCHEMA });

  // Unified AI Generation Route
  registerCustomerAiGenerationRoutes({ app, authenticate, aiAccessGuard, rateLimit, getClientIp, validateBody, uuidSchema: UUID_SCHEMA, supabaseAdmin, getProfileForUser, assertBusinessAccess, handleAccessError, getFallbackSynthesis });

  app.options("/api/portfolio-leads", portfolioLeadCors, (_req, res) => res.status(204).end());
  app.post(
    "/api/portfolio-leads",
    portfolioLeadCors,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 8,
      keyPrefix: "portfolio-leads",
      key: (req) => `${getClientIp(req)}:${String(req.headers.origin || "")}`,
    }),
    async (req, res) => {
      const contentType = String(req.headers["content-type"] || "").toLowerCase();
      const declaredLength = Number(req.headers["content-length"] || 0);
      if (!contentType.startsWith("application/json")) {
        return res.status(400).json({ error: "Content-Type must be application/json" });
      }
      const rawBodyLength = Buffer.isBuffer((req as any).rawBody) ? (req as any).rawBody.length : 0;
      if (declaredLength > PORTFOLIO_LEAD_MAX_BODY_BYTES || rawBodyLength > PORTFOLIO_LEAD_MAX_BODY_BYTES) {
        return res.status(400).json({ error: "Request body is too large" });
      }

      let leadBody;
      try {
        leadBody = normalizePortfolioLead(req.body);
      } catch {
        return res.status(400).json({ error: "Please check the enquiry details." });
      }
      if (leadBody.honeypot) {
        return res.status(400).json({ error: "Please check the enquiry details." });
      }

      const referrer = String(req.get("referer") || "").slice(0, 500) || null;
      const sourcePage = leadBody.sourcePage || referrer || "/";
      const automationSnapshot = buildInboundLeadSnapshot({
        message: leadBody.message,
        leadType: "portfolio_enquiry",
        source: "portfolio",
      });
      const notificationState = { status: "pending", attemptedAt: null as string | null };
      const rawFields = {
        industry: leadBody.industry || null,
        consent: true,
        consentGiven: true,
        consentTimestamp: leadBody.consentTimestamp,
        privacyPolicyVersion: leadBody.privacyPolicyVersion,
        utmSource: leadBody.utmSource || null,
        utmMedium: leadBody.utmMedium || null,
        utmCampaign: leadBody.utmCampaign || null,
        utmContent: leadBody.utmContent || null,
        utmTerm: leadBody.utmTerm || null,
        referrer,
        landingPage: sourcePage,
        notification: notificationState,
      };

      try {
        const payloads = [
          {
            name: leadBody.name,
            email: leadBody.email,
            message: leadBody.message,
            source: "portfolio",
            source_platform: "portfolio",
            source_page: sourcePage,
            form_name: "Portfolio enquiry",
            raw_fields: rawFields,
            consent_given: true,
            consent_timestamp: leadBody.consentTimestamp,
            referrer,
            campaign: leadBody.utmCampaign || null,
            status: "new",
            ...automationSnapshot,
          },
          {
            name: leadBody.name,
            email: leadBody.email,
            message: leadBody.message,
            source: "portfolio",
            source_page: sourcePage,
            form_name: "Portfolio enquiry",
            raw_fields: rawFields,
            status: "new",
          },
          {
            name: leadBody.name,
            email: leadBody.email,
            message: leadBody.message,
            source: "portfolio",
            status: "new",
          },
        ];
        let lead: any = null;
        let lastError: any = null;
        for (const payload of payloads) {
          const result = await supabaseAdmin.from("leads").insert(payload).select("id").single();
          if (!result.error) {
            lead = result.data;
            lastError = null;
            break;
          }
          lastError = result.error;
          const missingOptionalColumn = result.error.code === "42703" || /column|schema cache/i.test(String(result.error.message || ""));
          if (!missingOptionalColumn) break;
        }
        if (lastError || !lead?.id) throw lastError || new Error("LEAD_INSERT_FAILED");

        await supabaseAdmin.from("tracking_events").insert({
          event_type: "portfolio_lead_submitted",
          source_platform: "portfolio",
          source_page: sourcePage,
          metadata: { leadId: lead.id, industry: leadBody.industry || null, utmSource: leadBody.utmSource || null, utmMedium: leadBody.utmMedium || null, utmCampaign: leadBody.utmCampaign || null },
        }).then(({ error }) => {
          if (error) console.warn("Portfolio lead tracking skipped:", error.message);
        });

        const notificationAttemptedAt = new Date().toISOString();
        let notificationStatus = "sent";
        try {
          const recipient = process.env.SALES_REPLY_TO || platformSettings?.supportEmail || "support@bennietay.com";
          const safeName = escapePortfolioHtml(leadBody.name);
          const safeEmail = escapePortfolioHtml(leadBody.email);
          const safeIndustry = escapePortfolioHtml(leadBody.industry || "Not specified");
          const safeMessage = escapePortfolioHtml(leadBody.message).replace(/\n/g, "<br />");
          const { error: emailError } = await sendConfiguredEmail("sales", {
            to: recipient,
            replyTo: leadBody.email,
            subject: `New portfolio enquiry from ${safeName}`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033"><h2>New portfolio enquiry</h2><p><strong>Name:</strong> ${safeName}</p><p><strong>Email:</strong> ${safeEmail}</p><p><strong>Industry:</strong> ${safeIndustry}</p><p><strong>Message:</strong><br />${safeMessage}</p><p style="font-size:12px;color:#64748b">Source: portfolio · ${escapePortfolioHtml(sourcePage)}</p></div>`,
          });
          if (emailError) throw new Error("EMAIL_SEND_FAILED");
        } catch (emailError) {
          notificationStatus = "failed";
          console.warn("Portfolio lead notification failed:", emailError instanceof Error ? emailError.message : "unknown error");
        }
        notificationState.status = notificationStatus;
        notificationState.attemptedAt = notificationAttemptedAt;
        await supabaseAdmin.from("leads").update({ raw_fields: { ...rawFields, notification: notificationState } }).eq("id", lead.id);
        await supabaseAdmin.from("sales_tasks").insert({
          lead_id: lead.id,
          title: "Respond to new portfolio enquiry",
          task_type: "new_lead_response",
          priority: automationSnapshot.automation_temperature === "Hot" ? "high" : "medium",
          due_at: automationSnapshot.next_follow_up_at,
          notes: automationSnapshot.automation_next_action,
        }).then(({ error }) => {
          if (error) console.warn("Portfolio lead sales task skipped:", error.message);
        });

        return res.status(201).json({ success: true, submissionId: `lead_${lead.id}`, message: "Enquiry received." });
      } catch (error) {
        console.error("Portfolio lead submission failed:", error instanceof Error ? error.message : "unknown error");
        return res.status(500).json({ error: "We could not receive your enquiry. Please try again." });
      }
    },
  );
  app.all("/api/portfolio-leads", portfolioLeadCors, (_req, res) => res.status(405).json({ error: "Method not allowed" }));

  // Newsletter-specific limits protect the public form from unsolicited email
  // amplification without throttling legitimate business preview enquiries.
  const newsletterIpLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "newsletter-ip-v1",
    key: (req) => getClientIp(req),
  });
  const newsletterAddressLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, max: 3, keyPrefix: "newsletter-address-v1",
    key: (req) => crypto.createHash("sha256").update(String(req.body?.email || "").trim().toLowerCase()).digest("hex"),
  });
  app.post(
    "/api/platform-leads",
    (req, res, next) => req.body?.leadType === "newsletter_opt_in"
      ? newsletterIpLimiter(req, res, next) : next(),
    (req, res, next) => req.body?.leadType === "newsletter_opt_in"
      ? newsletterAddressLimiter(req, res, next) : next(),
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "platform-leads-burst-v3" }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 200,
      keyPrefix: "platform-leads-identity-v3",
      key: (req) => String(
        req.body?.previewId
        || req.body?.email
        || getClientIp(req)
      ).trim().toLowerCase(),
    }),
    async (req, res) => {
      const leadBody = validateBody(
        z.object({
          name: TEXT_SCHEMA,
          email: EMAIL_SCHEMA,
          phone: z.string().trim().max(80).optional().nullable(),
          businessName: z.string().trim().max(160).optional().nullable(),
          industry: z.string().trim().max(160).optional().nullable(),
          websiteUrl: z.string().trim().max(500).optional().nullable(),
          message: OPTIONAL_TEXT_SCHEMA,
          sourcePage: z.string().trim().max(500).optional().nullable(),
          formName: z.string().trim().max(120).optional().nullable(),
          referralCode: z.string().trim().max(120).optional().nullable(),
          leadType: z.string().trim().max(80).optional().nullable(),
          country: z.string().trim().max(80).optional().nullable(),
          pageTitle: z.string().trim().max(180).optional().nullable(),
          utmSource: z.string().trim().max(120).optional().nullable(),
          utmMedium: z.string().trim().max(120).optional().nullable(),
          utmCampaign: z.string().trim().max(160).optional().nullable(),
          campaign: z.string().trim().max(160).optional().nullable(),
          referrer: z.string().trim().max(500).optional().nullable(),
          previewId: z.string().trim().max(160).optional().nullable(),
          market: z.string().trim().max(20).optional().nullable(),
          currency: z.string().trim().max(10).optional().nullable(),
          landingPage: z.string().trim().max(500).optional().nullable(),
          service: z.string().trim().max(160).optional().nullable(),
          selectedProduct: z.string().trim().max(80).optional().nullable(),
          turnstileToken: z.string().trim().max(4096).optional().nullable(),
          website: z.string().trim().max(200).optional().nullable(),
          marketingConsent: z.boolean().optional().default(false),
          recipientType: z.enum(["business", "individual"]).optional(),
          firstTouch: z.record(z.string(), z.any()).optional(),
          lastTouch: z.record(z.string(), z.any()).optional(),
        }),
        req,
        res,
      );
      if (!leadBody) return;

      const {
        name,
        email,
        phone,
        businessName,
        industry,
        websiteUrl,
        message,
        sourcePage,
        formName,
        referralCode,
        leadType,
        country,
        pageTitle,
        utmSource,
        utmMedium,
        utmCampaign,
        campaign,
        referrer,
        previewId,
        market,
        currency,
        landingPage,
        service,
        selectedProduct,
        turnstileToken,
        website: honeypot,
        marketingConsent,
        recipientType,
        firstTouch,
        lastTouch,
      } = leadBody;

      if (honeypot) {
        // Honeypot submissions are acknowledged but deliberately discarded.
        return res.status(200).json({ success: true, filtered: true });
      }

      if ((leadType || "").includes("preview")) {
        try {
          await verifyPreviewTurnstile(req, turnstileToken);
        } catch (verificationError: any) {
          const code = String(verificationError?.message || "");
          const status = code === "PREVIEW_PROTECTION_NOT_CONFIGURED" ? 503 : 403;
          return res.status(status).json({
            success: false,
            message: status === 503
              ? "Preview protection is temporarily unavailable."
              : "Please complete the human verification and try again.",
          });
        }
      }

      if (leadType === "newsletter_opt_in") {
        if (marketingConsent !== true) {
          return res.status(400).json({ success: false, message: "Explicit marketing consent is required to subscribe." });
        }
        if (!isSupportedNewsletterMarket(country) || !["business", "individual"].includes(recipientType || "")) {
          return res.status(422).json({ success: false, message: "Select your country and recipient type before subscribing." });
        }
        try {
          if (await isSalesSuppressed(supabaseAdmin, normalizeSalesEmail(email))) {
            return res.status(409).json({ success: false, message: "This email has opted out of marketing. Contact support if you wish to change your preferences." });
          }
          // Repeated clicks or retries cannot create fresh nurture series.
          const { data: previous, error: lookupError } = await supabaseAdmin.from("leads")
            .select("id,marketing_consent").ilike("email", exactEmailPattern(email))
            .contains("raw_fields", { leadType: "newsletter_opt_in" })
            .order("created_at", { ascending: false }).limit(1).maybeSingle();
          if (lookupError) throw lookupError;
          if (previous?.id) {
            if (previous.marketing_consent !== true) {
              return res.status(409).json({ success: false, message: "The previous subscription was withdrawn. Contact support to review your preferences." });
            }
            const { error: queueError } = await supabaseAdmin.from("sales_messages")
              .upsert(buildInboundNewsletterMessages({ email, leadId: previous.id, sourcePage }), { onConflict: "idempotency_key", ignoreDuplicates: true });
            if (queueError) throw queueError;
            // An existing subscription is already scheduled; do not resend a
            // welcome to an address simply because the user submits twice.
            return res.status(200).json({ success: true, leadId: previous.id, reused: true });
          }
        } catch {
          return res.status(503).json({ success: false, message: "Subscription processing is temporarily unavailable." });
        }
      }

      const automationSnapshot = buildInboundLeadSnapshot({ message, leadType, source: sourcePage, phone });

      const salesMessage = [
        leadType ? `Lead type: ${leadType}` : null,
        businessName ? `Business: ${businessName}` : null,
        industry ? `Industry: ${industry}` : null,
        country ? `Country/market: ${country}` : null,
        websiteUrl ? `Website URL: ${websiteUrl}` : null,
        referralCode ? `Referral code: ${referralCode}` : null,
        message ? `Message: ${message}` : null,
      ].filter(Boolean).join("\n");

      if (previewId) {
        const { data: existingLead, error: duplicateLookupError } = await supabaseAdmin
          .from("leads")
          .select("id")
          .eq("preview_id", previewId)
          .ilike("email", email)
          .maybeSingle();
        if (duplicateLookupError) return res.status(503).json({ success: false, message: "Lead intake is temporarily unavailable" });
        if (existingLead?.id) {
          // Re-submitting an already verified preview must not manufacture consent.
          // Only an explicitly checked optional box can add the marketing permission.
          if (marketingConsent) {
            const optedInAt = new Date().toISOString();
            const { data: previous } = await supabaseAdmin.from("leads").select("raw_fields").eq("id", existingLead.id).maybeSingle();
            const { error: consentError } = await supabaseAdmin.from("leads").update({
              marketing_consent: true,
              consent_timestamp: optedInAt,
              consent_text: "Optional checkbox: send me occasional website-improvement tips and relevant Bennie Studio offers; unsubscribe at any time.",
              raw_fields: { ...(previous?.raw_fields || {}), marketingConsentEmail: email.trim().toLowerCase(), marketingConsentSource: "Optional unchecked-by-default preview form checkbox", marketingConsent: true, marketingConsentAt: optedInAt },
            }).eq("id", existingLead.id);
            if (consentError) return res.status(503).json({ success: false, message: "Could not record consent. Please retry." });
          }
          return res.status(200).json({ success: true, leadId: existingLead.id, reused: true });
        }
      }

      const optedInAt = marketingConsent ? new Date().toISOString() : null;
      const explicitConsent = {
        marketing_consent: marketingConsent === true,
        consent_timestamp: optedInAt,
        consent_text: marketingConsent ? (leadType === "newsletter_opt_in" ? INBOUND_NEWSLETTER_CONSENT : "Optional checkbox: send me occasional website-improvement tips and relevant Bennie Studio offers; unsubscribe at any time.") : null,
      };
      const payloads: Record<string, any>[] = [
        {
          name,
          email,
          ...explicitConsent,
          ...(leadType === "newsletter_opt_in" ? {
            contact_jurisdiction: country,
            contact_recipient_type: recipientType,
            contact_lawful_basis: "consent",
          } : {}),
          phone,
          message: salesMessage || "Free website preview requested from landing page.",
          source_platform: "bennie_studio",
          source_page: sourcePage || req.get("referer") || "/",
          form_name: formName || "Website preview request",
          raw_fields: {
            businessName,
            industry,
            websiteUrl,
            referralCode,
            leadType: leadType || "free_website_preview",
            country,
            pageTitle,
            utmSource,
            utmMedium,
            utmCampaign,
            campaign,
            referrer,
            previewId,
            market,
            currency,
            landingPage,
            service,
            selectedProduct,
            firstTouch,
            lastTouch,
            intent: leadType || "free_website_preview",
            marketingConsent: marketingConsent === true,
            marketingConsentEmail: marketingConsent ? email.trim().toLowerCase() : null,
            marketingConsentSource: marketingConsent ? (leadType === "newsletter_opt_in" ? "Explicit homepage newsletter checkbox, unchecked by default" : "Optional unchecked-by-default preview form checkbox") : null,
            marketingConsentAt: optedInAt,
            ...(leadType === "newsletter_opt_in" ? { recipientType, newsletterVersion: "bs-inbound-opt-in-v1" } : {}),
          },
          status: "new",
          ...automationSnapshot,
          first_touch_source: firstTouch?.sourcePage || firstTouch?.utmSource || null,
          last_touch_source: lastTouch?.sourcePage || lastTouch?.utmSource || null,
          referrer: referrer || null,
          preview_id: previewId || null,
          market: market || null,
          currency: currency || null,
          campaign: campaign || utmCampaign || null,
        },
        {
          name,
          email,
          phone,
          message: salesMessage || "Free website preview requested from landing page.",
          source_page: sourcePage || req.get("referer") || "/",
          form_name: formName || "Website preview request",
          ...explicitConsent,
          status: "new",
        },
        {
          name,
          email,
          phone,
          message: salesMessage || "Free website preview requested from landing page.",
          ...explicitConsent,
          status: "new",
        },
      ];

      try {
        let lead: any = null;
        let lastError: any = null;

        // Never fall back to a schema that silently drops opt-in consent.
        for (const payload of (leadType === "newsletter_opt_in" ? payloads.slice(0, 1) : payloads)) {
          const { data, error } = await supabaseAdmin
            .from("leads")
            .insert(payload)
            .select("id")
            .single();

          if (!error) {
            lead = data;
            lastError = null;
            break;
          }

          lastError = error;
        }

        if (lastError) throw lastError;

        if (leadType === "newsletter_opt_in") {
          if (!lead?.id) throw new Error("SUBSCRIPTION_NOT_SAVED");
          const messages = buildInboundNewsletterMessages({ email, leadId: lead.id, sourcePage });
          const { error: queueError } = await supabaseAdmin.from("sales_messages")
            .upsert(messages, { onConflict: "idempotency_key", ignoreDuplicates: true });
          if (queueError) throw queueError;
          // Deliver the requested checklist promptly, without waiting for the
          // once-daily cron. The existing worker verifies consent, suppression
          // and provider status, and atomically claims the exact message once.
          if (process.env.VERCEL_ENV === "production" && messages[0]?.id) {
            waitUntil(processDueSalesMessages(1, [String(messages[0].id)])
              .catch((error) => structuredLog("warn", "newsletter_welcome_delivery_deferred", { reason: safeErrorMessage(error) })));
          }
        }

        await supabaseAdmin.from("tracking_events").insert({
          event_type: leadType === "newsletter_opt_in" ? "newsletter_opt_in" : "platform_lead_submitted",
          source_platform: "bennie_studio_public",
          source_page: sourcePage || req.get("referer") || "/",
          metadata: {
            leadId: lead?.id,
            businessName,
            industry,
            referralCode,
            leadType: leadType || "free_website_preview",
            country,
            pageTitle,
            utmSource,
            utmMedium,
            utmCampaign,
            firstTouch,
            lastTouch,
          },
        }).then(({ error }) => {
          if (error) console.warn("Platform lead tracking log failed:", error.message);
        });

        await supabaseAdmin.from("analytics_events").insert({
          event_type: leadType === "newsletter_opt_in" ? "newsletter_opt_in" : "platform_preview_request",
          page_path: sourcePage || req.get("referer") || "/",
          metadata: {
            leadId: lead?.id,
            businessName,
            industry,
            referralCode,
            leadType: leadType || "free_website_preview",
            country,
            pageTitle,
            utmSource,
            utmMedium,
            utmCampaign,
          },
        }).then(({ error }) => {
          if (error) console.warn("Platform lead analytics log failed:", error.message);
        });

        if (leadType !== "newsletter_opt_in") await supabaseAdmin.from("sales_tasks").insert({
          lead_id: lead?.id,
          title: "Respond to new website enquiry",
          task_type: "new_lead_response",
          priority: automationSnapshot.automation_temperature === "Hot" ? "high" : "medium",
          due_at: automationSnapshot.next_follow_up_at,
          notes: automationSnapshot.automation_next_action,
        }).then(({ error }) => {
          if (error) console.warn("Platform lead sales task skipped:", error.message);
        });

        res.status(201).json({ success: true, leadId: lead?.id, ...(leadType === "newsletter_opt_in" ? { subscribed: true } : {}) });
      } catch (err: any) {
        console.error("Platform lead submission error:", err);
        res.status(500).json({ success: false, message: "Failed to submit preview request" });
      }
    },
  );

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

  // Commercial data integrity is read-only. Never recreate historical leads from
  // anonymous tracking events: those events do not contain a verified enquiry.
  app.get("/api/admin/commercial-readiness", authenticate, superAdminOnly, rateLimit({windowMs:60000,max:5,keyPrefix:"commercial-readiness"}), async (_req:any,res:any)=>{
    try{res.setHeader("Cache-Control","no-store");return res.json(await loadCommercialReadiness(supabaseAdmin,()=>getStripe()));}
    catch{return res.status(503).json({error:"Commercial readiness data unavailable"});}
  });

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
            .select("*").eq("id", focusedLeadId).maybeSingle();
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

  const getPilotRelease=async(id:string)=>{try{return (await readPilotControls(supabaseAdmin,previewClaimSecret())).releases[id]||null;}catch{return null;}};
  app.get("/api/admin/commercial-pilot-controls",authenticate,superAdminOnly,async(_req:any,res:any)=>{try{const {releases,updatedAt}=await readPilotControls(supabaseAdmin,previewClaimSecret());res.setHeader("Cache-Control","no-store");return res.json({releases,updatedAt});}catch{return res.status(503).json({error:"Pilot release settings unavailable."});}});
  app.patch("/api/admin/commercial-pilot-controls",authenticate,superAdminOnly,rateLimit({windowMs:60000,max:12,keyPrefix:"pilot-release"}),async(req:any,res:any)=>{
    const body=validateBody(z.object({id:z.enum(["conversion-sprint","website-care","agency-partner"]),enabled:z.boolean(),terms:z.string().trim().min(20).max(3000),confirmation:z.literal("APPROVE COMMERCIAL PILOT")}).strict(),req,res);if(!body)return;
    try{const current=await readPilotControls(supabaseAdmin,previewClaimSecret());const release={enabled:body.enabled,terms:body.terms,approvedAt:new Date().toISOString(),approvedBy:req.user.id};const content={...current.raw,[body.id]:{...release,signature:signPilotRelease(body.id,release,previewClaimSecret())}};
    const result=current.updatedAt?await supabaseAdmin.from("settings").update({content,updated_at:release.approvedAt}).eq("id",PILOT_SETTINGS_ID).eq("updated_at",current.updatedAt).select("id").maybeSingle():await supabaseAdmin.from("settings").insert({id:PILOT_SETTINGS_ID,content,updated_at:release.approvedAt}).select("id").maybeSingle();
    if(result.error||!result.data)return res.status(409).json({error:"Settings changed; refresh and retry."});return res.json({success:true,release});}catch{return res.status(503).json({error:"Pilot release setting could not be saved."});}
  });
  // Explicit owner approval; approval signature binds the exact scoped quote.
  app.post("/api/admin/proposals/:proposalId/approve-pilot", authenticate, superAdminOnly, async(req:any,res:any)=>{
    if(!UUID_SCHEMA.safeParse(req.params.proposalId).success||req.body?.confirm!==true)return res.status(400).json({error:"Explicit approval required"});
    const {data:row,error}=await supabaseAdmin.from("proposals").select("*").eq("id",req.params.proposalId).maybeSingle();
    if(error||!row||row.status!=="Draft"||!row.config?.pilotId||!proposalCharge(row)||proposalExpired(row)||row.checkout_url)return res.status(409).json({error:"Review a current, unpaid scoped pilot draft first."});
    const release=await getPilotRelease(row.config.pilotId);
    if(!release?.enabled)return res.status(409).json({error:"Pilot release is disabled. Approve the service in Commercial execution first."});
    const config={...row.config,approvalState:"approved",approvedAt:new Date().toISOString(),approvedBy:req.user.id,releaseApprovedAt:release.approvedAt,approvalSignature:quoteSignature(row,previewClaimSecret())};
    const {data:updated,error:writeError}=await supabaseAdmin.from("proposals").update({config,updated_at:new Date().toISOString()}).eq("id",row.id).eq("updated_at",row.updated_at).select("id").maybeSingle();
    if(writeError||!updated)return res.status(409).json({error:"Draft changed; refresh and review again."});
    return res.json({success:true});
  });
  app.post("/api/admin/proposals/:proposalId/fulfilment", authenticate, superAdminOnly, async(req:any,res:any)=>{
    const body=validateBody(z.object({stage:z.enum(["access_confirmed","in_delivery","review","delivered","maintenance","closed"]),evidence:z.string().trim().min(10).max(1500)}).strict(),req,res);if(!body)return;
    if(!UUID_SCHEMA.safeParse(req.params.proposalId).success)return res.status(400).json({error:"Invalid proposal ID"});
    try{
      const {data:row,error}=await supabaseAdmin.from("proposals").select("*").eq("id",req.params.proposalId).maybeSingle();
      if(error||!row||!approvedPilot(row,previewClaimSecret())||!nextPilotStage(row,body.stage))return res.status(409).json({error:"Invalid pilot fulfilment transition"});
      const stripe=await getStripe();const session=await stripe.checkout.sessions.retrieve(row.config.payment.stripeSessionId);
      if(!proposalPaymentMatches(row,session))return res.status(409).json({error:"Payment could not be verified"});
      if(row.config.pilotId==="website-care"&&body.stage!=="closed"){const subscription=await stripe.subscriptions.retrieve(String(session.subscription));if(subscription.status!=="active")return res.status(409).json({error:"Website Care subscription is not active; reconcile billing first."});}
      const fulfilment={stage:body.stage,evidence:body.evidence,updatedAt:new Date().toISOString(),updatedBy:req.user.id};
      const {data:updated,error:writeError}=await supabaseAdmin.from("proposals").update({config:{...row.config,fulfilment},updated_at:fulfilment.updatedAt}).eq("id",row.id).eq("updated_at",row.updated_at).select("id").maybeSingle();
      if(writeError||!updated)return res.status(409).json({error:"Proposal changed; reload"});
      await supabaseAdmin.from("proposal_events").insert({proposal_id:row.id,event_type:"pilot_fulfilment",metadata:fulfilment});return res.json({success:true,fulfilment});
    }catch{return res.status(503).json({error:"Pilot fulfilment could not be verified"});}
  });
  app.post("/api/admin/proposals/:proposalId/create-checkout", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.proposalId).success) return res.status(400).json({ error: "Invalid proposal ID" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageLeadInbox(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: proposal, error } = await supabaseAdmin.from("proposals").select("*,leads(email)").eq("id", req.params.proposalId).single();
      if (error || !proposal) return res.status(404).json({ error: "Proposal not found" });
      if(proposal.status!=="Accepted"||proposalExpired(proposal)||!proposal.config?.acceptance?.termsAcceptedAt||proposal.config?.payment?.paidAt)return res.status(409).json({error:"Customer acceptance of a current unpaid quote is required."});
      const email=String(proposal.accepted_email||"").toLowerCase();
      if(!EMAIL_SCHEMA.safeParse(email).success)return res.status(409).json({error:"Customer acceptance email is missing."});
      const charge=proposalCharge(proposal);
      if(proposal.config?.acceptance?.quoteSignature!==quoteSignature(proposal,previewClaimSecret()))return res.status(409).json({error:"Accepted quote has changed or is legacy. Obtain acceptance of a new quote."});
      if(!charge)return res.status(409).json({error:"Quote terms could not be verified. Issue a new quote."});
      const pilot=Boolean(proposal.config?.pilotId);
      if(pilot){const release=await getPilotRelease(proposal.config.pilotId);if(!release?.enabled||release.approvedAt!==proposal.config.releaseApprovedAt||profile.role!=="super_admin"||!approvedPilot(proposal,previewClaimSecret()))return res.status(403).json({error:"Pilot payments are not approved for these release terms."});}
      let planId="";
      if(!pilot){
        const {data:product,error:priceError}=await supabaseAdmin.from("commercial_products").select("slug,entitlement_plan_slug,commercial_market_prices!inner(currency,recurring_monthly_price,recurring_setup_fee,minimum_term_months,recurring_config_status,active)").eq("slug",proposal.config.commercialProductSlug).eq("active",true).eq("commercial_market_prices.market","INTL").eq("commercial_market_prices.active",true).maybeSingle();
        if(priceError||!product)return res.status(409).json({error:"Current product is unavailable."});
        const price=Array.isArray(product.commercial_market_prices)?product.commercial_market_prices[0]:product.commercial_market_prices;
        const waiver=await resolveOtcWaiver(proposal.business_id);
        if(!price||price.currency!=="USD"||price.recurring_config_status!=="live"||charge.monthlyMinor!==Math.round(Number(price.recurring_monthly_price)*100)||charge.setupMinor!==(waiver?0:Math.round(Number(price.recurring_setup_fee||0)*100))||charge.term!==getMinimumTermMonths({minimumTermMonths:price.minimum_term_months}))return res.status(409).json({error:"Current catalogue terms differ. Issue a new quote and obtain acceptance."});
        planId=product.entitlement_plan_slug||product.slug;
        if(proposal.business_id){const {data:business,error:businessError}=await supabaseAdmin.from("businesses").select("stripe_subscription_id,subscription_status").eq("id",proposal.business_id).maybeSingle();if(businessError||!business||business.stripe_subscription_id||business.subscription_status==="active")return res.status(409).json({error:"Existing subscriptions require the account upgrade workflow, not a new proposal subscription."});}
      }
      const stripe=await getStripe();
      const previous=String(proposal.config?.checkoutSessionId||"");
      if(previous){
        const existing=await stripe.checkout.sessions.retrieve(previous);
        if(existing.status==="open"&&existing.url)return res.json({checkoutUrl:existing.url,reused:true});
        if(existing.status==="complete")return res.status(409).json({error:"Checkout already completed; reconcile payment before proceeding."});
      }else if(proposal.checkout_url)return res.status(409).json({error:"Legacy payment link requires finance reconciliation before replacement."});
      const checkoutHour=Math.floor(Date.now()/3600000);
      const expiresAt=Math.min(Math.floor(Date.parse(String(proposal.expires_at||proposal.valid_until)+"T23:59:59Z")/1000),checkoutHour*3600+23*3600);
      if(expiresAt<Math.floor(Date.now()/1000)+1800)return res.status(409).json({error:"Quote expires too soon. Issue an updated quote."});
      const metadata={proposalId:proposal.id,leadId:proposal.lead_id||"",businessId:pilot?"":proposal.business_id||"",planId,productSlug:pilot?"":proposal.config.commercialProductSlug||"",market:"INTL",termMonths:String(charge.term),termsVersion:COMMERCIAL_TERMS_VERSION,type:pilot?"commercial_pilot":"proposal_subscription",pilotId:pilot?String(proposal.config.pilotId):""};
      const lineItems: any[]=[];
      if(charge.monthlyMinor)lineItems.push({price_data:{currency:"usd",product_data:{name:proposal.package_name},unit_amount:charge.monthlyMinor,recurring:{interval:"month"}},quantity:1});
      if(charge.setupMinor)lineItems.push({price_data:{currency:"usd",product_data:{name:proposal.package_name+(charge.monthlyMinor?" setup":"")},unit_amount:charge.setupMinor},quantity:1});
      const url=publicAppUrl()+"/proposal/"+proposal.proposal_token;
      const session=await stripe.checkout.sessions.create({mode:charge.monthlyMinor?"subscription":"payment",customer_email:email,line_items:lineItems,expires_at:expiresAt,billing_address_collection:"required",tax_id_collection:{enabled:true},payment_method_types:["card"],success_url:url+"?payment=returned",cancel_url:url,metadata,...(charge.monthlyMinor?{subscription_data:{metadata}}:{})},{idempotencyKey:"commercial-proposal-"+proposal.id+"-"+(previous||"initial")+"-"+checkoutHour});
      if(!session.url)throw Error("Checkout unavailable");
      const {error:saveError}=await supabaseAdmin.from("proposals").update({checkout_url:session.url,config:{...proposal.config,checkoutSessionId:session.id,planId},updated_at:new Date().toISOString()}).eq("id",proposal.id);
      if(saveError)throw saveError;
      await supabaseAdmin.from("proposal_events").insert({proposal_id:proposal.id,event_type:"checkout_started",metadata:{sessionId:session.id,createdBy:req.user.id}});
      return res.json({checkoutUrl:session.url});
    } catch (error: any) {
      console.error("Proposal checkout creation failed:",error?.message);
      return res.status(500).json({error:"Secure proposal checkout could not be prepared."});
    }
  });

  app.get(
    "/api/public/proposals/:token",
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-proposal" }),
    async (req, res) => {
      if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid proposal link" });
      try {
        const { data, error } = await supabaseAdmin
          .from("proposals")
          .select("id,lead_id,business_id,title,package_name,value,amount,setup_fee,status,expires_at,valid_until,scope,outcome,config,checkout_url,proposal_token,view_count,first_viewed_at,last_viewed_at,businesses(name),leads(name)")
          .eq("proposal_token", req.params.token)
          .maybeSingle();
        if (error) throw error;
        res.setHeader("Cache-Control","no-store");
        if (!data || !proposalCanShare(data,previewClaimSecret())) return res.status(404).json({ error: "Proposal not available. Ask Bennie Studio for a current quote." });
        const viewedAt = new Date().toISOString();
        const visitorKey = crypto.createHash("sha256").update(`${req.params.token}:${getClientIp(req)}:${req.get("user-agent") || ""}`).digest("hex").slice(0, 24);
        const dedupeAfter = new Date(Date.now() - 30 * 60000).toISOString();
        const { data: recentView } = await supabaseAdmin.from("proposal_events").select("id").eq("proposal_id", data.id).eq("event_type", "viewed").gte("created_at", dedupeAfter).contains("metadata", { visitorKey }).limit(1).maybeSingle();
        const viewCount = Number(data.view_count || 0) + (recentView ? 0 : 1);
        if (!recentView) {
          await supabaseAdmin.from("proposals").update({ first_viewed_at: data.first_viewed_at || viewedAt, last_viewed_at: viewedAt, view_count: viewCount }).eq("id", data.id);
          await supabaseAdmin.from("proposal_events").insert({ proposal_id: data.id, event_type: "viewed", metadata: { visitorKey } });
        }
        const config={market:data.config?.market,currency:data.config?.currency,commitmentMonths:data.config?.commitmentMonths,billing:data.config?.billing,paymentRecorded:Boolean(data.config?.payment?.paidAt&&data.config?.payment?.stripeSessionId),checkoutReady:Boolean(data.status==="Accepted"&&data.checkout_url&&!data.config?.payment?.paidAt)};
        return res.json({ proposal: { id:data.id,title:data.title,package_name:data.package_name,value:data.value,setup_fee:data.setup_fee,status:data.status,expires_at:data.expires_at,scope:data.scope,outcome:data.outcome,config,businesses:data.businesses,leads:{name:(data.leads as any)?.name},view_count:viewCount,first_viewed_at:data.first_viewed_at||viewedAt,last_viewed_at:viewedAt } });
      } catch (error) {
        console.error("Public proposal load failed:", error);
        return res.status(500).json({ error: "Proposal could not be loaded" });
      }
    },
  );

  app.post(
    "/api/public/proposals/:token/accept",
    rateLimit({ windowMs: 60 * 1000, max: 12, keyPrefix: "public-proposal-accept" }),
    async (req, res) => {
      if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid proposal link" });
      const body = validateBody(z.object({ email: EMAIL_SCHEMA, termsAccepted: z.literal(true) }), req, res);
      if (!body) return;
      try {
        const { data: proposal, error } = await supabaseAdmin
          .from("proposals")
          .select("*,leads(email)")
          .eq("proposal_token", req.params.token)
          .maybeSingle();
        if (error) throw error;
        if (!proposal || !proposalCanShare(proposal,previewClaimSecret())) return res.status(404).json({ error: "Proposal not available" });
        if (proposal.expires_at && new Date(`${proposal.expires_at}T23:59:59Z`) < new Date()) return res.status(410).json({ error: "This proposal has expired. Please request an updated version." });
        const leadEmail = String((proposal as any).leads?.email || proposal.accepted_email || "").toLowerCase();
        if (leadEmail && leadEmail !== body.email.toLowerCase()) return res.status(403).json({ error: "Use the email address that received this proposal." });
        if(!leadEmail)return res.status(409).json({error:"This proposal needs a verified recipient email. Ask for a lead-linked quote."});
        if(proposal.config?.payment?.paidAt)return res.json({success:true,paid:true,checkoutUrl:null});
        if(proposal.config?.pilotId){const release=await getPilotRelease(proposal.config.pilotId);if(!release?.enabled||release.approvedAt!==proposal.config.releaseApprovedAt)return res.status(409).json({error:"This service quote needs updated commercial approval."});}
        if(proposal.status==="Accepted"&&proposal.config?.acceptance?.termsAcceptedAt){if(proposal.config.acceptance.quoteSignature!==quoteSignature(proposal,previewClaimSecret()))return res.status(409).json({error:"Quote changed; request a new quote."});return res.json({success:true,checkoutUrl:proposal.checkout_url||null});}
        const acceptedAt = new Date().toISOString();
        const acceptance = { termsAcceptedAt: acceptedAt, termsVersion: COMMERCIAL_TERMS_VERSION, quoteSignature:quoteSignature(proposal,previewClaimSecret()) };
        const { error: updateError } = await supabaseAdmin.from("proposals").update({
          status: "Accepted",
          accepted_at: acceptedAt,
          accepted_email: body.email.toLowerCase(),
          updated_at: acceptedAt,
          config: { ...((proposal as any).config || {}), acceptance },
        }).eq("id", proposal.id);
        if (updateError) throw updateError;
        if (proposal.lead_id) await supabaseAdmin.from("leads").update({ status: "proposal", automation_next_action: "Prepare secure checkout for accepted quote; payment pending", next_follow_up_at: acceptedAt }).eq("id", proposal.lead_id);
        await supabaseAdmin.from("proposal_events").insert({ proposal_id: proposal.id, event_type: "accepted", metadata: { leadId: proposal.lead_id || null, ...acceptance } });
        await supabaseAdmin.from("tracking_events").insert({ event_type: "proposal_accepted", source_platform: "bennie_studio_public", source_page: "/proposal", metadata: { proposalId: proposal.id, leadId: proposal.lead_id || null } }).then(({ error: trackingError }) => {
          if (trackingError) console.warn("Proposal acceptance tracking skipped:", trackingError.message);
        });
        return res.json({ success: true, checkoutUrl: proposal.checkout_url || null });
      } catch (error) {
        console.error("Proposal acceptance failed:", error);
        return res.status(500).json({ error: "Proposal could not be accepted" });
      }
    },
  );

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
          ? await supabaseAdmin.from("leads").select("first_response_at,raw_fields").eq("id", req.params.leadId).maybeSingle()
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

  app.delete(
    "/api/admin/leads/:leadId",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "admin-lead-delete", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      if (!UUID_SCHEMA.safeParse(req.params.leadId).success) {
        return res.status(400).json({ error: "Invalid lead ID" });
      }

      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageLeadInbox(profile)) {
          return res.status(403).json({ error: "Forbidden: sales access required" });
        }

        const { data: existingLead, error: lookupError } = await supabaseAdmin
          .from("leads")
          .select("id")
          .eq("id", req.params.leadId)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (!existingLead) return res.status(404).json({ error: "Lead not found" });

        const { error } = await supabaseAdmin.from("leads").delete().eq("id", req.params.leadId);
        if (error) throw error;
        return res.json({ success: true });
      } catch (error: any) {
        if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Admin lead deletion failed:", error);
        return res.status(500).json({ error: "Failed to delete enquiry" });
      }
    },
  );

  app.post(
    "/api/platform-events",
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "platform-events" }),
    async (req, res) => {
      const eventBody = validateBody(
        z.object({
          eventType: z.string().trim().min(1).max(120),
          sourcePage: z.string().trim().max(500).optional().nullable(),
          label: z.string().trim().max(180).optional().nullable(),
          target: z.string().trim().max(500).optional().nullable(),
          visitorId: z.string().trim().max(120).optional().nullable(),
          sessionId: z.string().trim().max(120).optional().nullable(),
          metadata: z.record(z.string(), z.any()).optional().nullable(),
        }),
        req,
        res,
      );
      if (!eventBody) return;

      // Browser E2E uses a deliberately fake Supabase URL. Keep payload validation
      // and the API response contract under test, but do not send telemetry from
      // the isolated fixture server to a non-existent remote project.
      if (process.env.E2E_TEST === "true") return res.json({ success: true });

      try {
        await supabaseAdmin.from("tracking_events").insert({
          event_type: eventBody.eventType,
          source_platform: "bennie_studio_public",
          source_page: eventBody.sourcePage || req.get("referer") || "/",
          metadata: {
            ...(eventBody.metadata || {}),
            label: eventBody.label || null,
            target: eventBody.target || null,
            visitorId: eventBody.visitorId || null,
            sessionId: eventBody.sessionId || null,
          },
        }).then(({ error }) => {
          if (error) throw error;
        });

        res.json({ success: true });
      } catch (err: any) {
        console.warn("Platform event tracking failed:", err?.message || err);
        res.status(202).json({ success: false, message: "Tracking event was not stored" });
      }
    },
  );

  registerCustomerAiUsageRoutes({ app, authenticate, aiAccessGuard, supabaseAdmin, refreshLaunchFlags });

  // DeepSeek AI Proxy (Retained for backward compatibility if needed, but updated)
  app.post(
    "/api/ai/deepseek",
    authenticate,
    aiAccessGuard,
    rateLimit({
      windowMs: 60 * 1000,
      max: 20,
      keyPrefix: "deepseek",
      key: (req) => req.user?.id || getClientIp(req),
    }),
    async (req, res) => {
    const envKey = process.env.DEEPSEEK_API_KEY;
    
    const isValid = (k: any) => {
      if (!k || typeof k !== "string") return false;
      const ck = k.trim();
      return ck !== "" && ck !== "undefined" && !ck.includes("YOUR_") && !ck.includes("PLACEHOLDER") && ck !== "null";
    };

    const apiKey = isValid(envKey) ? envKey!.trim() : null;

    if (!apiKey) {
      return res.status(400).json({
        error: "DEEPSEEK_CONFIG_ERROR",
        message:
          "DeepSeek API Key is not configured or is a placeholder. Please add it to your environment or settings.",
      });
    }

    try {
      const deepSeekBody = validateBody(
        z.object({
          model: z.string().trim().max(120).optional(),
          messages: z.array(
            z.object({
              role: z.enum(["system", "user", "assistant"]),
              content: z.string().min(1).max(30_000),
            }),
          ).min(1).max(40),
          max_tokens: z.coerce.number().int().min(1).max(4096).optional(),
          response_format: z.object({ type: z.enum(["text", "json_object"]) }).optional(),
        }),
        req,
        res,
      );
      if (!deepSeekBody) return;

      const { model, messages, max_tokens, response_format } = deepSeekBody;

      const response = await axios.post(
        "https://api.deepseek.com/v1/chat/completions",
        {
          model: model || "deepseek-chat",
          messages,
          max_tokens: max_tokens || 4096,
          response_format: response_format || { type: "text" },
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            "Content-Type": "application/json",
          },
        },
      );

      res.json(response.data);
    } catch (error: any) {
      console.error(
        "DeepSeek Proxy Error:",
        error.response?.data || error.message,
      );
      res
        .status(error.response?.status || 500)
        .json(error.response?.data || { error: "Internal AI synthesis error" });
    }
  });

  registerIntegrationApiKeyRoutes({ app, authenticate, supabaseAdmin, assertBusinessAdminAccess, handleAccessError, safeErrorMessage, generateIntegrationApiKey, hashIntegrationApiKey });

  // Approval-first sales automation. Cron and manual runs share conditional
  // database claims and provider idempotency keys; uncertain sends need review.
  app.post("/api/admin/prospects/:prospectId/recalculate-score", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: prospect, error } = await supabaseAdmin.from("prospects").select("*").eq("id", req.params.prospectId).maybeSingle();
      if (error) throw error;
      if (!prospect) return res.status(404).json({ error: "Prospect not found" });
      const score = scoreProspect(prospect, new Date());
      const { data, error: updateError } = await supabaseAdmin.from("prospects").update({
        qualification_score: score.score, qualification_category: score.category,
        score_factors: score.factors, qualification_component_scores: score.componentScores,
        recommended_next_action: score.recommendedNextAction, scoring_version: score.version,
        qualification_score_version: score.version, scored_at: score.calculatedAt,
        qualification_calculated_at: score.calculatedAt, updated_at: new Date().toISOString(),
      }).eq("id", prospect.id).select("*").single();
      if (updateError) throw updateError;
      return res.json({ prospect: data, score });
    } catch (error: any) {
      return res.status(500).json({ error: "Prospect score could not be recalculated" });
    }
  });

  app.post("/api/admin/prospects/import", authenticate, async (req: any, res) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const body = validateBody(z.object({ csv: z.string().min(1).max(500000) }), req, res);
      if (!body) return;
      let parsed;
      try { parsed = parseProspectCsv(body.csv); }
      catch (error: any) { return res.status(400).json({ error: error.message }); }
      const domains = new Set<string>(); const emails = new Set<string>(); const names = new Set<string>();
      const domainKey = (value: string) => String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
      // Read every page rather than silently checking only PostgREST's first 1,000 records.
      for (let offset = 0; ; offset += 1000) {
        if (offset >= 20000) return res.status(409).json({ error: "Large-list import needs a dedicated duplicate review before adding more prospects." });
        const { data, error } = await supabaseAdmin.from("prospects").select("id,name,location,domain,contact_email").order("id").range(offset, offset + 999);
        if (error) throw error;
        for (const row of data || []) {
          if (row.domain) domains.add(domainKey(row.domain));
          if (row.contact_email) emails.add(row.contact_email.trim().toLowerCase());
          names.add(`${String(row.name || "").trim().toLowerCase()}|${String(row.location || "").trim().toLowerCase()}`);
        }
        if ((data || []).length < 1000) break;
      }
      const skippedReasons = { withinFile: parsed.duplicates, existingEmail: 0, existingDomain: 0, existingBusiness: 0 };
      const rows = parsed.prospects.filter((row) => {
        const businessKey = `${row.name.toLowerCase()}|${(row.location || "").toLowerCase()}`;
        if (row.contact_email && emails.has(row.contact_email)) { skippedReasons.existingEmail++; return false; }
        if (row.domain && domains.has(row.domain)) { skippedReasons.existingDomain++; return false; }
        if (names.has(businessKey)) { skippedReasons.existingBusiness++; return false; }
        if (row.domain) domains.add(row.domain);
        if (row.contact_email) emails.add(row.contact_email);
        names.add(businessKey);
        return true;
      });
      const duplicates = Object.values(skippedReasons).reduce((total, n) => total + n, 0);
      if (!rows.length) return res.json({ prospects: [], imported: 0, duplicates, skippedReasons, submitted: parsed.prospects.length + parsed.duplicates });
      // CSV upload is the operator's declaration of authority for manual outreach.
      // Preserve provenance without inventing a recipient opt-in or overriding suppression.
      const importedAt = new Date().toISOString();
      const { data, error } = await supabaseAdmin.from("prospects").insert(
        rows.map((row) => {
          const imported = { ...attachUploaderOutreachDeclaration(row, importedAt), created_by: req.user.id };
          const score = scoreProspect(imported as any, new Date(importedAt));
          return { ...imported, qualification_score: score.score, qualification_category: score.category,
            qualification_component_scores: score.componentScores, qualification_score_version: score.version,
            qualification_calculated_at: score.calculatedAt, recommended_next_action: score.recommendedNextAction };
        }),
      ).select("*");
      if (error) throw error;
      // Importing prospects schedules evidence-based website checks without
      // blocking the CSV response or triggering any unsolicited emails.
      const importBatchId = crypto.randomUUID();
      const imported = data || [];
      const auditCandidates: Array<{ prospect: any; url: string }> = [];
      const auditSkipped: Array<{ prospectId: string; name: string; domain: string; status: string; reason: string }> = [];
      for (const prospect of imported) {
        const domain = String(prospect.domain || "").trim();
        if (!domain) {
          auditSkipped.push({ prospectId: prospect.id, name: prospect.name, domain: "", status: "unknown", reason: "No website URL supplied; research is required" });
          continue;
        }
        const url = /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
        const parsedUrl = PUBLIC_URL_SCHEMA.safeParse(url);
        if (!parsedUrl.success || new URL(url).username || new URL(url).password) {
          auditSkipped.push({ prospectId: prospect.id, name: prospect.name, domain, status: "invalid_url", reason: "Invalid public website URL" });
          continue;
        }
        auditCandidates.push({ prospect, url: parsedUrl.data });
      }
      let auditJobs: any[] = [];
      let auditQueueError: string | null = null;
      if (auditCandidates.length) {
        const jobs = auditCandidates.map(({ prospect, url }) => ({
          job_type: "website_audit",
          status: "queued",
          user_id: req.user.id,
          priority: 80,
          max_attempts: 3,
          idempotency_key: `prospect-import-website-audit:${prospect.id}`,
          payload: {
            importBatchId, prospectId: prospect.id, url,
            businessName: String(prospect.name || "").slice(0, 160),
            industry: String(prospect.industry || "").slice(0, 160),
            reportAccessKey: crypto.randomBytes(32).toString("hex"),
          },
        }));
        const created = await supabaseAdmin.from("async_jobs").insert(jobs).select("id,status,payload");
        if (created.error) {
          auditQueueError = "Audit queue could not be created. The prospects were imported but their audits need retry.";
          console.warn("[ProspectImportAudits] Queue failed:", created.error.message);
        } else {
          auditJobs = created.data || [];
          // Dispatch jobs after responding. QStash runs the existing hardened audit
          // worker. The recurring cron independently recovers undelivered jobs.
          const dispatchJobs = async () => {
            let next = 0;
            const workers = Array.from({ length: Math.min(12, auditJobs.length) }, async () => {
              while (next < auditJobs.length) {
                const job = auditJobs[next++];
                try { await publishJobToQstash(job.id); }
                catch (dispatchError: any) { console.warn("[ProspectImportAudits] Dispatch deferred to recovery:", job.id, dispatchError?.message); }
              }
            });
            await Promise.all(workers);
          };
          const background = process.env.QSTASH_TOKEN && getJobWorkerSecret()
            ? dispatchJobs()
            : Promise.all(auditJobs.slice(0, 4).map(async (job: any) => {
                // Accelerate the first few audits even without an external queue.
                // All remaining jobs persist for authenticated batch processing
                // and scheduled recovery, independent of the uploader's browser.
                try { await processQueuedJob(job.id); }
                catch (error: any) { console.warn("[ProspectImportAudits] Initial processing deferred:", job.id, error?.message); }
              }));
          if (process.env.VERCEL === "1") waitUntil(background);
          else void background;
        }
      }
      res.setHeader("Cache-Control", "private, no-store");
      return res.status(201).json({
        prospects: imported, imported: imported.length, duplicates, skippedReasons,
        submitted: parsed.prospects.length + parsed.duplicates, importBatchId,
        auditsQueued: auditJobs.length, auditSkipped, auditQueueError,
      });
    } catch {
      return res.status(503).json({ error: "Prospect import could not be completed. Please retry; existing records will be checked again." });
    }
  });

  app.get("/api/admin/prospects/import-audits/:batchId", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.batchId).success) return res.status(400).json({ error: "Invalid import batch" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data, error } = await supabaseAdmin.from("async_jobs")
        .select("id,status,payload,result,last_error,created_at,updated_at,completed_at")
        .eq("job_type", "website_audit")
        .eq("user_id", req.user.id)
        .contains("payload", { importBatchId: req.params.batchId })
        .order("created_at", { ascending: true }).limit(500);
      if (error) throw error;
      const audits = (data || []).map((job: any) => {
        const report = job.status === "completed" ? job.result?.report : null;
        const findings = Array.isArray(report?.findings) ? report.findings : [];
        const reportKey = String(job.payload?.reportAccessKey || "");
        return {
          id: job.id,
          prospectId: job.payload?.prospectId || null,
          name: job.payload?.businessName || "Prospect",
          domain: job.payload?.url || "",
          status: job.status,
          findingsCount: report ? findings.length : null,
          highPriorityCount: report ? findings.filter((finding: any) => finding.priority === "high").length : null,
          summary: report ? String(report.summary || "") : null,
          topFinding: findings[0]?.title || null,
          reportUrl: report && reportKey ? `${publicAppUrl()}/website-audit?report=${encodeURIComponent(job.id)}&key=${encodeURIComponent(reportKey)}` : null,
          error: job.status === "failed" ? String(job.last_error || "The audit could not be completed.") : null,
          completedAt: job.completed_at,
        };
      });
      res.setHeader("Cache-Control", "private, no-store");
      return res.json({ importBatchId: req.params.batchId, audits });
    } catch (error: any) {
      return res.status(503).json({ error: "Import audit results are temporarily unavailable." });
    }
  });

  app.post("/api/admin/prospects/import-audits/:batchId/process", authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 6, keyPrefix: "admin-import-audit-process", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.batchId).success) return res.status(400).json({ error: "Invalid import batch" });
      try {
        const profile = await getProfileForUser(req.user.id);
        if (!canManageSalesOperations(profile)) return res.status(403).json({ error: "Sales access required" });
        const { data, error } = await supabaseAdmin.from("async_jobs")
          .select("id").eq("job_type", "website_audit").eq("user_id", req.user.id)
          .contains("payload", { importBatchId: req.params.batchId })
          .eq("status", "queued").lte("run_after", new Date().toISOString())
          .order("created_at", { ascending: true }).limit(4);
        if (error) throw error;
        const results = await Promise.all((data || []).map((job: any) => processQueuedJob(job.id)));
        res.setHeader("Cache-Control", "private, no-store");
        return res.json({
          processed: results.filter((item) => item.processed).length,
          completed: results.filter((item) => item.job?.status === "completed").length,
          queuedForRetry: results.filter((item) => item.job?.status === "failed").length,
        });
      } catch (error: any) {
        console.warn("[ProspectImportAudits] Batch processing failed:", error?.message || error);
        return res.status(503).json({ error: "Automatic audit processing is temporarily unavailable." });
      }
    },
  );

  registerSalesInboxRoutes({ app, authenticate, supabaseAdmin, getProfileForUser, canManageSalesOperations, uuidSchema: UUID_SCHEMA, publicAppUrl });
  registerProspectLifecycleRoutes({
    app,
    authenticate,
    UUID_SCHEMA,
    validateBody,
    getProfileForUser,
    supabaseAdmin,
    createActorClient: (authorization) => createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  });

  registerSalesTaskRoutes({ app, authenticate, supabaseAdmin, getProfileForUser, validateBody, uuidSchema: UUID_SCHEMA });

  app.post("/api/admin/prospects/:prospectId/convert", authenticate, async (req: any, res: any) => {
    const prospectId = String(req.params.prospectId || "");
    if (!UUID_SCHEMA.safeParse(prospectId).success) {
      return res.status(400).json({ error: "Invalid prospect ID" });
    }
    const body = validateBody(
      z.object({
        productSlug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"]).default("managed-website"),
        market: z.enum(["MY", "SG", "GB", "INTL"]).default("INTL"),
        termMonths: z.number().int().min(1).max(120).optional(),
        setupFee: z.number().finite().min(0).max(1000000).default(0),
        recurringFee: z.number().finite().min(0).max(1000000).default(0),
        customerName: z.string().trim().min(1).max(160).optional(),
        contactName: z.string().trim().max(160).optional().nullable(),
        contactEmail: z.string().trim().email().max(320).optional().nullable(),
        contactPhone: z.string().trim().max(60).optional().nullable(),
        contactWhatsapp: z.string().trim().max(60).optional().nullable(),
      }).strict(),
      req,
      res,
    );
    if (!body) return;

    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required" });
      }

      const { data: prospect, error: prospectError } = await supabaseAdmin
        .from("prospects")
        .select("*")
        .eq("id", prospectId)
        .maybeSingle();
      if (prospectError) throw prospectError;
      if (!prospect) return res.status(404).json({ error: "Prospect not found" });

      const now = new Date().toISOString();
      const businessId = prospect.converted_business_id || salesRecordId(`prospect-business:${prospectId}`);
      const projectId = salesRecordId(`prospect-project:${prospectId}`);
      const onboardingId = salesRecordId(`prospect-onboarding:${prospectId}`);
      const currencyByMarket: Record<string, string> = { MY: "MYR", SG: "SGD", GB: "GBP", INTL: "USD" };
      const plan = ["website-growth", "growth-partner"].includes(body.productSlug) ? "growth" : "business";
      let effectiveTermMonths = body.termMonths || COMMERCIAL_DEFAULT_COMMITMENT_MONTHS;
      if (body.productSlug !== "custom-website" && body.termMonths === undefined) {
        const { data: catalogueProduct } = await supabaseAdmin
          .from("commercial_products")
          .select("id,commercial_market_prices!inner(market,minimum_term_months,active)")
          .eq("slug", body.productSlug)
          .eq("commercial_market_prices.market", body.market)
          .eq("commercial_market_prices.active", true)
          .maybeSingle();
        const cataloguePrice = catalogueProduct && (Array.isArray((catalogueProduct as any).commercial_market_prices)
          ? (catalogueProduct as any).commercial_market_prices[0]
          : (catalogueProduct as any).commercial_market_prices);
        effectiveTermMonths = getMinimumTermMonths({ minimumTermMonths: cataloguePrice?.minimum_term_months });
      }

      let ownerId: string | null = null;
      const prospectEmail = normalizeSalesEmail(body.contactEmail || prospect.contact_email);
      const customerName = String(body.customerName || prospect.name || "New customer").trim().slice(0, 160);
      const commercialAgreement = {
        productSlug: body.productSlug, market: body.market, currency: currencyByMarket[body.market],
        setupFee: body.setupFee, recurringFee: body.recurringFee, termMonths: effectiveTermMonths,
        agreedAt: now, sourceProspectId: prospectId,
      };
      const customerContact = {
        name: body.contactName || null, email: prospectEmail || null,
        phone: body.contactPhone || prospect.contact_phone || null,
        whatsapp: body.contactWhatsapp || prospect.contact_whatsapp || null,
      };
      if (prospectEmail) {
        const { data: existingProfile } = await supabaseAdmin
          .from("profiles")
          .select("id,business_id,role")
          .ilike("email", prospectEmail)
          .maybeSingle();
        if (
          existingProfile &&
          !existingProfile.business_id &&
          !["super_admin", "platform_staff"].includes(existingProfile.role)
        ) {
          ownerId = existingProfile.id;
        }
      }

      const { data: existingBusiness, error: existingBusinessError } = await supabaseAdmin
        .from("businesses")
        .select("id,owner_id,onboarding_steps")
        .eq("id", businessId)
        .maybeSingle();
      if (existingBusinessError) throw existingBusinessError;

      if (!existingBusiness) {
        const { error: businessError } = await supabaseAdmin.from("businesses").insert({
          id: businessId,
          name: customerName,
          owner_id: ownerId,
          plan,
          status: "pending",
          subscription_status: "incomplete",
          industry: prospect.industry || null,
          location: prospect.location || null,
          business_nature: prospect.notes ? String(prospect.notes).slice(0, 500) : prospect.industry || null,
          lifecycle_stage: "onboarding",
          lifecycle_stage_changed_at: now,
          onboarding_started_at: now,
          commercial_product_slug: body.productSlug,
          commercial_market: body.market,
          commercial_currency: currencyByMarket[body.market],
          commercial_term_months: effectiveTermMonths,
          onboarding_steps: {
            commercialAgreement,
            customerContact,
            sourceProspect: { id: prospectId, previewUrl: prospect.preview_url || null, website: prospect.domain || null },
          },
          admin_notes: `Converted from prospect ${prospectId}. Agreed ${currencyByMarket[body.market]} ${body.setupFee} setup + ${body.recurringFee} recurring; ${effectiveTermMonths}-month initial commitment. Customer account/payment may still need to be attached.`,
        });
        if (businessError) throw businessError;
      } else if (ownerId && !existingBusiness.owner_id) {
        const { error: ownerError } = await supabaseAdmin
          .from("businesses")
          .update({ owner_id: ownerId })
          .eq("id", businessId)
          .is("owner_id", null);
        if (ownerError) throw ownerError;
      }

      if (ownerId) {
        const { error: profileUpdateError } = await supabaseAdmin
          .from("profiles")
          .update({ business_id: businessId, role: "business_admin", status: "active", onboarding_completed: false })
          .eq("id", ownerId).is("business_id", null);
        if (profileUpdateError) throw profileUpdateError;
      }

      let customerAccess: Record<string, any> = prospectEmail
        ? { status: ownerId ? "existing_user_attached" : "invite_pending", email: prospectEmail }
        : { status: "missing_customer_email" };
      if (prospectEmail) {
        try {
          customerAccess = await deliverCustomerOnboardingInvite({
            businessId,
            businessName: customerName,
            email: prospectEmail,
            contactName: customerContact.name,
            hasAccount: Boolean(ownerId),
            requestId: "conversion-v1",
          });
        } catch (inviteError: any) {
          console.warn("[Prospect Conversion] Customer onboarding invite could not be delivered:", inviteError?.message || inviteError);
          customerAccess = {
            status: ownerId ? "existing_user_attached" : "invite_delivery_pending",
            email: prospectEmail,
            onboardingUrl: customerOnboardingUrl(prospectEmail, Boolean(ownerId)),
            error: "Invite delivery pending",
          };
        }
      }
      const onboardingSteps = {
        commercialAgreement, customerContact,
        sourceProspect: { id: prospectId, previewUrl: prospect.preview_url || null, website: prospect.domain || null },
        customerAccess,
      };
      const { error: handoffUpdateError } = await supabaseAdmin.from("businesses").update({
        commercial_product_slug: body.productSlug, commercial_market: body.market,
        commercial_currency: currencyByMarket[body.market], commercial_term_months: effectiveTermMonths,
        onboarding_steps: onboardingSteps, updated_at: now,
      }).eq("id", businessId);
      if (handoffUpdateError) throw handoffUpdateError;

      const { error: onboardingError } = await supabaseAdmin.from("onboarding_sessions").upsert({
        id: onboardingId,
        business_id: businessId,
        current_step: "Awaiting customer onboarding",
        progress: 5,
        status: "In Progress",
        notes: prospectEmail
          ? "Prospect converted. Collect the complete customer brief before production."
          : "Prospect converted without an email address. Attach a customer account before onboarding.",
        updated_at: now,
      }, { onConflict: "id" });
      if (onboardingError) throw onboardingError;

      const { error: projectError } = await supabaseAdmin.from("projects").upsert({
        id: projectId,
        business_id: businessId,
        type: "waas",
        package_name: body.productSlug,
        title: `${prospect.name} Managed Website`,
        status: "awaiting_onboarding",
        priority: prospect.opportunity_level === "high" ? "high" : "medium",
        delivery_checklist: [],
        creation_key: `prospect-conversion:${prospectId}`,
        updated_at: now,
      }, { onConflict: "id" });
      if (projectError) throw projectError;

      const { data: convertedProspect, error: updateError } = await supabaseAdmin
        .from("prospects")
        .update({
          converted_business_id: businessId,
          converted_at: prospect.converted_at || now,
          outreach_status: "won",
          status: "converted",
          next_follow_up_at: null,
          updated_at: now,
        })
        .eq("id", prospectId)
        .select("*")
        .single();
      if (updateError) throw updateError;

      await supabaseAdmin
        .from("sales_tasks")
        .update({ status: "completed", updated_at: now })
        .eq("prospect_id", prospectId)
        .eq("status", "open");

      if (!prospect.converted_business_id) {
        await supabaseAdmin.from("deal_stage_events").insert({
          prospect_id: prospectId,
          from_stage: prospect.outreach_status || prospect.status || null,
          to_stage: "won",
          event_type: "prospect_converted",
          metadata: {
            businessId,
            projectId,
            onboardingId,
            productSlug: body.productSlug,
            market: body.market,
            currency: currencyByMarket[body.market],
            setupFee: body.setupFee,
            recurringFee: body.recurringFee,
            termMonths: effectiveTermMonths,
            customerName,
            customerContact,
            actorId: req.user.id,
          },
        });
      }

      return res.json({
        success: true,
        alreadyConverted: Boolean(prospect.converted_business_id),
        prospect: convertedProspect,
        business: {
          id: businessId,
          ownerId,
          accountStatus: customerAccess.status,
          onboardingPath: "/dashboard/onboarding",
          customerAccess,
        },
        project: { id: projectId, status: "awaiting_onboarding" },
        onboarding: { id: onboardingId, progress: 5 },
        commercial: commercialAgreement,
        contact: customerContact,
      });
    } catch (error: any) {
      console.error("[Prospect Conversion] Failed:", error?.message || error);
      return res.status(503).json({ error: "Prospect could not be converted. No duplicate customer should be created on retry." });
    }
  });

  app.post(
    "/api/admin/businesses/:businessId/grant-trial",
    authenticate,
    superAdminOnly,
    rateLimit({ windowMs: 60 * 60 * 1000, max: 10, keyPrefix: "admin-grant-trial", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res: any) => {
      const businessId = String(req.params.businessId || "");
      if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business reference." });
      try {
        const { data: business, error } = await supabaseAdmin
          .from("businesses")
          .select("id,name,status,subscription_status,stripe_customer_id,stripe_subscription_id,trial_ends_at,onboarding_steps")
          .eq("id", businessId)
          .maybeSingle();
        if (error) throw error;
        if (!business) return res.status(404).json({ error: "Business not found." });

        const now = new Date();
        const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
        const onboardingSteps = business.onboarding_steps && typeof business.onboarding_steps === "object"
          ? business.onboarding_steps
          : {};
        const existingGrant = onboardingSteps.subscriptionTrialGrant;
        if (existingGrant?.grantedAt || business.subscription_status === "trialing") {
          return res.status(409).json({ error: "A trial has already been granted to this customer." });
        }

        let updatedBusiness: any;
        if (business.stripe_subscription_id) {
          const stripe = await getStripe();
          const subscription: any = await stripe.subscriptions.retrieve(business.stripe_subscription_id, { expand: ["customer", "default_payment_method"] });
          if (subscription.status !== "active") {
            return res.status(409).json({ error: "Only an active subscription can be moved into a free trial." });
          }
          const customer: any = typeof subscription.customer === "object"
            ? subscription.customer
            : await stripe.customers.retrieve(String(subscription.customer));
          if (customer?.deleted) {
            return res.status(409).json({ error: "The Stripe customer is unavailable. Update the billing profile before granting a trial." });
          }
          const paymentMethod = subscription.default_payment_method
            || customer?.invoice_settings?.default_payment_method
            || customer?.default_source;
          if (!paymentMethod) {
            return res.status(409).json({ error: "Add a payment method in billing before granting a trial, so automatic billing can resume when it ends." });
          }
          const updatedSubscription: any = await stripe.subscriptions.update(business.stripe_subscription_id, {
            trial_end: Math.floor(trialEnd.getTime() / 1000),
            proration_behavior: "none",
            trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
            metadata: { ...(subscription.metadata || {}), adminGrantedTrialDays: "14" },
          });
          const { data, error: updateError } = await supabaseAdmin
            .from("businesses")
            .update({
              status: "active",
              subscription_status: updatedSubscription.status,
              trial_ends_at: stripeTimestampToIso(updatedSubscription.trial_end),
              onboarding_steps: {
                ...onboardingSteps,
                subscriptionTrialGrant: {
                  status: "granted",
                  days: 14,
                  grantedAt: now.toISOString(),
                  grantedBy: req.user.id,
                  trialEndsAt: stripeTimestampToIso(updatedSubscription.trial_end),
                },
              },
              updated_at: now.toISOString(),
            })
            .eq("id", businessId)
            .select("*")
            .single();
          if (updateError) throw updateError;
          updatedBusiness = data;
        } else {
          if (!["incomplete", "pending"].includes(String(business.subscription_status || ""))) {
            return res.status(409).json({ error: "This customer has no active Stripe subscription. Grant a trial after billing is set up." });
          }
          const pendingGrant = {
            status: "pending",
            days: 14,
            grantedAt: now.toISOString(),
            grantedBy: req.user.id,
          };
          const { data, error: updateError } = await supabaseAdmin
            .from("businesses")
            .update({
              onboarding_steps: { ...onboardingSteps, subscriptionTrialGrant: pendingGrant },
              updated_at: now.toISOString(),
            })
            .eq("id", businessId)
            .select("*")
            .single();
          if (updateError) throw updateError;
          updatedBusiness = data;
        }

        const grant = updatedBusiness.onboarding_steps?.subscriptionTrialGrant;
        const { error: auditError } = await supabaseAdmin.from("admin_action_audit_logs").insert({
          actor_user_id: req.user.id,
          actor_email: req.user.email || null,
          action_type: "business.trial_granted",
          target_type: "business",
          target_id: businessId,
          target_label: business.name || null,
          metadata: { days: 14, status: grant?.status || "granted", trialEndsAt: grant?.trialEndsAt || updatedBusiness.trial_ends_at || null },
        });
        if (auditError) console.error("[Admin Trial Grant] Audit record could not be saved:", auditError.message);
        return res.json({ success: true, business: updatedBusiness, trialEndsAt: grant?.trialEndsAt || updatedBusiness.trial_ends_at || null });
      } catch (error: any) {
        console.error("[Admin Trial Grant] Failed:", error?.message || error);
        return res.status(503).json({ error: "The 14-day trial could not be granted." });
      }
    },
  );

  app.post("/api/admin/businesses/:businessId/onboarding-invite", authenticate, async (req: any, res: any) => {
    const businessId = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business reference." });
    const body = validateBody(z.object({ requestId: UUID_SCHEMA }).strict(), req, res);
    if (!body) return;
    try {
      await assertBusinessRoleAccess(req.user.id, businessId, {
        customerRoles: [],
        platformPermissions: ["sales", "delivery", "customer_health"],
      });
      const { data: business, error } = await supabaseAdmin
        .from("businesses")
        .select("id,name,owner_id,onboarding_steps")
        .eq("id", businessId)
        .maybeSingle();
      if (error) throw error;
      if (!business) return res.status(404).json({ error: "Business not found." });

      const onboardingSteps =
        business.onboarding_steps && typeof business.onboarding_steps === "object"
          ? business.onboarding_steps
          : {};
      const customerContact =
        onboardingSteps.customerContact && typeof onboardingSteps.customerContact === "object"
          ? onboardingSteps.customerContact
          : {};
      const email = normalizeSalesEmail(customerContact.email);
      if (!email) return res.status(400).json({ error: "Add the customer email before sending onboarding access." });

      try {
        const customerAccess = await deliverCustomerOnboardingInvite({
          businessId,
          businessName: String(business.name || "Customer"),
          email,
          contactName: customerContact.name || null,
          hasAccount: Boolean(business.owner_id),
          requestId: body.requestId,
        });
        const { error: updateError } = await supabaseAdmin.from("businesses").update({
          onboarding_steps: { ...onboardingSteps, customerAccess },
          updated_at: new Date().toISOString(),
        }).eq("id", businessId);
        if (updateError) throw updateError;
        return res.json({ success: true, customerAccess });
      } catch (inviteError: any) {
        const customerAccess = {
          status: business.owner_id ? "existing_user_attached" : "invite_delivery_pending",
          email,
          onboardingUrl: customerOnboardingUrl(email, Boolean(business.owner_id)),
          error: "Invite delivery pending",
          lastAttemptAt: new Date().toISOString(),
        };
        await supabaseAdmin.from("businesses").update({
          onboarding_steps: { ...onboardingSteps, customerAccess },
          updated_at: new Date().toISOString(),
        }).eq("id", businessId);
        return res.status(503).json({
          error: "Onboarding invitation could not be delivered.",
          customerAccess,
        });
      }
    } catch (error: any) {
      if (["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("[Customer Onboarding Invite] Failed:", error?.message || error);
      return res.status(503).json({ error: "Onboarding invitation could not be sent." });
    }
  });

  app.post("/api/admin/prospects/attest-imported-consent", authenticate, (_req: any, res: any) =>
    res.status(410).json({ error: "Uploader declarations cannot be converted into recipient consent. Add independently recorded consent for the exact address instead." }));

  registerEmailProviderRoutes({ app, authenticate, supabaseAdmin, getProfileForUser, refreshPlatformSettings, getPlatformSettings: () => platformSettings, clearResendConfigCache: () => resendConfigCache.clear(), loadHostingerSettings, uuidSchema: UUID_SCHEMA });

  app.post("/api/admin/prospects/:prospectId/outreach", authenticate, async (req: any, res) => {
    if (!UUID_SCHEMA.safeParse(req.params.prospectId).success) {
      return res.status(400).json({ error: "Invalid prospect ID" });
    }

    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required" });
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
        }),
        req,
        res,
      );
      if (!body) return;

      if (body.recipientEvidence !== undefined && (profile?.role !== "super_admin" || body.action !== "send" || body.channel !== "email" || body.replyToMessageId)) {
        return res.status(403).json({ error: "External recipient evidence is available only for super-admin direct marketing email sends." });
      }
      if (body.action === "send") {
        if (body.channel !== "email") {
          return res.status(400).json({
            error: "Direct WhatsApp is not enabled. Use the WhatsApp button to open wa.me.",
          });
        }
        const result = await sendDirectProspectOutreach(
          supabaseAdmin,
          {
            ...body,
            channel: "email",
            prospectId: req.params.prospectId,
            actorId: req.user.id,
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
            .select("id,custom_domain,custom_domain_status")
            .in("id", businessIds)
        : { data: [], error: null };
      if (businessError) throw businessError;

      const businessById = new Map((healthBusinesses || []).map((business: any) => [business.id, business]));
      const healthResults = await Promise.all((publishedSites || []).map(async (site: any) => {
        const business: any = businessById.get(site.business_id);
        if (!business) return null;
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
      return res.json({
        success: true,
        ...sales,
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

  app.post("/api/internal/billing/process-cancellations", async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: "Unauthorized" });
    try {
      return res.json({ success: true, ...(await processPendingCancellations()) });
    } catch (error: any) {
      console.error("Billing cancellation worker failed", { error: error?.message || error });
      return res.status(500).json({ error: "Billing cancellation worker failed; retry scheduled." });
    }
  });
  // Vercel Cron invokes GET; keep the POST variant for manual/internal runners.
  app.get("/api/internal/billing/process-cancellations", async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: "Unauthorized" });
    try {
      return res.json({ success: true, ...(await processPendingCancellations()) });
    } catch (error: any) {
      console.error("Billing cancellation worker failed", { error: error?.message || error });
      return res.status(500).json({ error: "Billing cancellation worker failed; retry scheduled." });
    }
  });
  app.get("/api/internal/billing/cancellation-status", async (req, res) => {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: "Unauthorized" });
    const { data, error } = await supabaseAdmin.from("billing_worker_runs")
      .select("id,worker_name,started_at,completed_at,status,scanned_count,processed_count,failed_count,error_summary,metadata")
      .eq("worker_name", "pending-cancellations").order("started_at", { ascending: false }).limit(10);
    if (error) return res.status(503).json({ error: "Worker status unavailable" });
    return res.json({ runs: data || [] });
  });


  // One editable source of truth for previewed and sent prospect outreach copy.
  // Edits never change cadence, contact eligibility, suppression, or active status.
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
        overrides: z.record(z.string(), z.object({
          subject: z.string().min(1).max(160),
          body: z.string().min(1).max(8000),
        }).strict()),
      }).strict(), req, res);
      if (!body) return;
      const next: ProspectEmailOverrides = {};
      for (const [id, template] of Object.entries(body.overrides)) {
        if (!PROSPECT_TEMPLATE_KEYS.includes(id as ProspectEmailTemplateKey)) {
          return res.status(422).json({ error: "Unknown email template: " + id });
        }
        const problem = validateProspectEmailTemplate(id as ProspectEmailTemplateKey, template);
        if (problem) return res.status(422).json({ error: id + ": " + problem });
        next[id as ProspectEmailTemplateKey] = template;
      }
      const { data: existing, error: readError } = await supabaseAdmin.from("outreach_sequences")
        .select("id,settings,updated_at").eq("name", "Permissioned website review").maybeSingle();
      if (readError) throw readError;
      if (!existing) return res.status(404).json({ error: "Prospect sequence not found" });
      if (existing.updated_at !== body.expectedUpdatedAt) return res.status(409).json({
        error: "Templates have changed since you opened the editor. Reload before saving."
      });
      const updatedAt = new Date().toISOString();
      const { data: saved, error: saveError } = await supabaseAdmin.from("outreach_sequences").update({
        settings: { ...(existing.settings || {}), emailTemplateOverrides: next, templateUpdatedAt: updatedAt, templateUpdatedBy: req.user.id },
        updated_at: updatedAt,
      }).eq("id", existing.id).eq("updated_at", existing.updated_at).select("updated_at,settings").maybeSingle();
      if (saveError) throw saveError;
      if (!saved) return res.status(409).json({ error: "Templates changed during save. Reload and try again." });
      return res.json({ success: true, updatedAt: saved.updated_at,
        overrides: saved.settings?.emailTemplateOverrides || {} });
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

  registerPublicUnsubscribeRoutes({ app, UUID_SCHEMA, supabaseAdmin, exactEmailPattern, suppressSalesRecipient });
  registerProspectConsentImportRoutes({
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
  });


  // Hostinger is the actual reply mailbox. Its webhook is separate from Resend's
  // provider-delivery webhook, which does not observe mail delivered to Hostinger.
  app.post("/api/webhooks/hostinger-mail", async (req: any, res: any) => {
    const configuredSecret = String(process.env.HOSTINGER_MAIL_WEBHOOK_SECRET || "");
    if (!configuredSecret) return res.status(503).json({ error: "Mail webhook is not configured" });
    const suppliedToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const provided = Buffer.from(suppliedToken);
    const configured = Buffer.from(configuredSecret);
    if (!suppliedToken || provided.length !== configured.length || !crypto.timingSafeEqual(provided, configured)) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const payload = req.body && typeof req.body === "object" ? req.body : {};
      const eventType = String(payload.event || payload.type || payload.data?.event || "");
      if (eventType !== "message.received") return res.json({ received: true, ignored: true });
      const detail = payload.message || payload.data?.message || payload.data || {};
      const fromValue = detail.from || payload.from || "";
      const sender = typeof fromValue === "string" ? fromValue : String(fromValue?.address || "");
      if (!normalizeSalesEmail(sender)) return res.json({ received: true, ignored: true });
      const eventId = detail.uid || detail.messageId || detail.message_id || detail.id || payload.id
        || crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
      const event = {
        provider: "hostinger",
        type: "email.received",
        created_at: detail.date || detail.timestamp || payload.timestamp || new Date().toISOString(),
        data: {
          email_id: `hostinger:${String(eventId).slice(0, 128)}`,
          from: sender,
          subject: String(detail.subject || payload.subject || "Email reply").slice(0, 500),
          in_reply_to: detail.inReplyTo || detail.in_reply_to || "",
          references: detail.references || detail.headers?.references || [],
          headers: detail.headers || {},
        },
      };
      // Hostinger's webhook provides a preview, not necessarily the complete body.
      // Never present this as a full message or fabricate a reply.
      const snippet = String(detail.preview || detail.snippet || detail.text || "").slice(0, 1000);
      await recordSalesReply(supabaseAdmin, event, async () =>
        `[Hostinger email received; open the hello@bennietay.com mailbox to read and reply to the full message.${snippet ? ` Provider preview: ${snippet}` : ""}]`,
        new Date().toISOString(),
      );
      return res.json({ received: true });
    } catch (error: any) {
      structuredLog("warn", "hostinger_sales_reply_sync_failed", { reason: String(error?.message || "unknown").slice(0, 100) });
      return res.status(503).json({ error: "Reply sync unavailable; retry delivery" });
    }
  });

  app.post("/api/webhooks/resend", express.raw({ type: "application/json", limit: "1mb" }), async (req: any, res) => {
    const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
    if (!webhookSecret) return res.status(503).json({ error: "Webhook is not configured" });
    let event: any;
    try {
      event = (await getResendProvider()).client.webhooks.verify({
        payload: Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "",
        headers: {
          id: String(req.headers["svix-id"] || req.headers["webhook-id"] || ""),
          timestamp: String(req.headers["svix-timestamp"] || req.headers["webhook-timestamp"] || ""),
          signature: String(req.headers["svix-signature"] || req.headers["webhook-signature"] || ""),
        },
        webhookSecret,
      });
    } catch {
      return res.status(400).json({ error: "Invalid webhook" });
    }
    try {
      const now = new Date().toISOString();
      if (event.type === "email.received") {
        event.provider = "resend";
        await recordSalesReply(supabaseAdmin, event, async () => {
          // Keep the optional receiving credential server-side. Permission failures
          // are recorded as a manual-review task instead of failing delivery.
          const receiver = process.env.RESEND_RECEIVING_API_KEY ? new Resend(process.env.RESEND_RECEIVING_API_KEY) : (await getResendProvider()).client;
          const received = await receiver.emails.receiving.get(event.data.email_id);
          if (received.error || !received.data) {
            const statusCode = Number((received.error as any)?.statusCode || (received.error as any)?.status || 0);
            if (statusCode === 401 || statusCode === 403) {
              // Preserve the reply and stop its sequence even when this key cannot
              // read inbound content. The original remains available in Resend.
              structuredLog("warn", "sales_reply_body_unavailable", {
                reason: "receiving_api_key_required",
              });
              return `[Reply body unavailable. Add a receiving-capable RESEND_RECEIVING_API_KEY and review this email in Resend (email ID: ${event.data.email_id}).]`;
            }
            throw new Error("REPLY_RETRIEVAL_UNAVAILABLE");
          }
          return received.data.text || received.data.html?.replace(/<[^>]+>/g, " ") || "";
        }, now);
      } else {
        await recordSalesDeliveryEvent(supabaseAdmin, event, now);
      }
      return res.json({ received: true });
    } catch {
      // A valid event whose storage/read failed must be retried by the provider.
      structuredLog("warn", "sales_webhook_processing_failed", { type: event.type });
      return res.status(503).json({ error: "Email event could not be processed. Please retry." });
    }
  });

  registerGooglePlacesRoutes({
    app,
    authenticate,
    rateLimit,
    validateBody,
    uuidSchema: UUID_SCHEMA,
    supabaseAdmin,
    getClientIp,
  });

  registerPublicCallBookingRoutes({
    app, supabaseAdmin, rateLimit, validateBody, uuidSchema: UUID_SCHEMA,
    textSchema: TEXT_SCHEMA, emailSchema: EMAIL_SCHEMA,
    salesCallTimezone: SALES_CALL_TIMEZONE, salesCallDurationMinutes: SALES_CALL_DURATION_MINUTES,
    buildAvailableSalesCallSlots, isAllowedSalesCallSlot, publicAppUrl,
    processDueSalesMessages, safeErrorMessage,
  });

  app.get("/api/admin/otc-waivers", authenticate, superAdminOnly, async (_req:any,res:any)=>{
    const [waivers,businesses]=await Promise.all([
      supabaseAdmin.from("commercial_otc_waivers").select("scope,business_id,waived,reason,updated_at").order("updated_at",{ascending:false}),
      supabaseAdmin.from("businesses").select("id,name,commercial_market").order("name").limit(500),
    ]);
    if(waivers.error || businesses.error)return res.status(503).json({error:"OTC waiver controls unavailable"});
    return res.json({waivers:waivers.data||[],businesses:businesses.data||[]});
  });
  app.patch("/api/admin/otc-waivers/global", authenticate, superAdminOnly, async (req:any,res:any)=>{
    const body=validateBody(z.object({waived:z.boolean(),reason:z.string().trim().max(500)}).strict(),req,res);
    if(!body)return;
    if(body.waived&&!body.reason)return res.status(400).json({error:"Enter a reason for enabling the global waiver."});
    const old=await supabaseAdmin.from("commercial_otc_waivers").select("waived").eq("scope","global").single();
    if(old.error)return res.status(503).json({error:"Unable to load global waiver"});
    const update=await supabaseAdmin.from("commercial_otc_waivers")
      .update({waived:body.waived,reason:body.reason,updated_by:req.user.id,updated_at:new Date().toISOString()})
      .eq("scope","global").select("scope,waived,reason,updated_at").single();
    if(update.error)return res.status(503).json({error:"Unable to save global waiver"});
    const audit=await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id:req.user.id,actor_email:req.user.email||null,
      action_type:"otc_global_waiver_changed",target_type:"catalogue",target_id:"global",
      target_label:"Global OTC waiver",metadata:{from:old.data.waived,to:body.waived,reason:body.reason},
    });
    if(audit.error)console.error("OTC global waiver audit failed:",audit.error.message);
    return res.json({waiver:update.data});
  });
  app.patch("/api/admin/otc-waivers/customers/:businessId", authenticate, superAdminOnly, async (req:any,res:any)=>{
    const id=String(req.params.businessId||"");
    if(!UUID_SCHEMA.safeParse(id).success)return res.status(400).json({error:"Invalid customer ID"});
    const body=validateBody(z.object({waived:z.boolean(),reason:z.string().trim().max(500)}).strict(),req,res);
    if(!body)return;
    if(body.waived&&!body.reason)return res.status(400).json({error:"Enter a reason for the customer waiver."});
    const business=await supabaseAdmin.from("businesses").select("id,name").eq("id",id).maybeSingle();
    if(business.error)return res.status(503).json({error:"Unable to check customer"});
    if(!business.data)return res.status(404).json({error:"Customer not found"});
    const old=await supabaseAdmin.from("commercial_otc_waivers").select("waived").eq("scope","customer").eq("business_id",id).maybeSingle();
    if(old.error)return res.status(503).json({error:"Unable to check previous waiver"});
    const update=await supabaseAdmin.from("commercial_otc_waivers").upsert({
      scope:"customer",business_id:id,waived:body.waived,reason:body.reason,
      updated_by:req.user.id,updated_at:new Date().toISOString(),
    },{onConflict:"business_id"}).select("scope,business_id,waived,reason,updated_at").single();
    if(update.error)return res.status(503).json({error:"Unable to save customer waiver"});
    const audit=await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id:req.user.id,actor_email:req.user.email||null,
      action_type:"otc_customer_waiver_changed",target_type:"business",target_id:id,target_label:business.data.name,
      metadata:{from:old.data?.waived||false,to:body.waived,reason:body.reason},
    });
    if(audit.error)console.error("OTC customer waiver audit failed:",audit.error.message);
    return res.json({waiver:update.data});
  });
  app.get("/api/account/otc-waiver", authenticate, async (req:any,res:any)=>{
    const id=String(req.query.businessId||"");
    if(!UUID_SCHEMA.safeParse(id).success)return res.status(400).json({error:"Invalid customer ID"});
    try {
      await assertBusinessAdminAccess(req.user.id,id);
      const source=await resolveOtcWaiver(id);
      return res.json({waived:Boolean(source),source});
    }catch(error){return res.status(403).json({error:"Could not verify customer waiver"});}
  });
  registerPublicCommercialRoutes({
    app, supabaseAdmin, rateLimit, refreshLaunchFlags, resolveOtcWaiver, commercialCurrencyForMarket,
  });

  // New read-mostly outreach completion APIs; all writes require an authorized operator action.
  registerOutreachCompletionRoutes({ app, db: supabaseAdmin, authenticate, getProfileForUser, getStripe, rateLimit });

  // Unified Sales Funnel Engine commercial entitlements; legacy add-on routes retained for safe migration.
  if (UNIFIED_FUNNEL_TIERS_ENABLED) registerUnifiedFunnelTierRoutes({ app, db: supabaseAdmin, authenticate, superAdminOnly, getStripe, publicAppUrl, rateLimit });
  registerSimpleFunnelAddonRoutes({
    app, db: supabaseAdmin, authenticate, superAdminOnly, assertBusinessAdminAccess,
    getStripe, publicAppUrl, rateLimit,
  });

  app.get("/api/admin/commercial-catalogue", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const [products, prices, promotions, legacyPlans] = await Promise.all([
      supabaseAdmin.from("commercial_products").select("*").order("sort_order", { ascending: true }),
      supabaseAdmin.from("commercial_market_prices").select("*").order("market", { ascending: true }),
      supabaseAdmin.from("commercial_promotions").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("plans").select("id,name,slug,is_active,sales_motion,price_usd,setup_fee,commitment_months").order("sort_order", { ascending: true }),
    ]);
    if (products.error || prices.error || legacyPlans.error) return res.status(500).json({ error: "Commercial catalogue unavailable" });
    return res.json({ products: products.data || [], prices: prices.data || [], promotions: promotions.data || [], legacyPlans: legacyPlans.data || [] });
  });

  // Keep product availability controllable from Super Admin without editing
  // the production database or changing historical customer entitlements.
  app.patch("/api/admin/commercial-catalogue/products/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid product record" });
    const body = validateBody(z.object({ active: z.boolean() }), req, res);
    if (!body) return;
    const { data: existing, error: lookupError } = await supabaseAdmin.from("commercial_products")
      .select("id,slug,active").eq("id", id).maybeSingle();
    if (lookupError) return res.status(503).json({ error: "Product availability cannot be verified" });
    if (!existing || !["personal-profile", "managed-website", "website-growth", "growth-partner"].includes(existing.slug)) {
      return res.status(404).json({ error: "Managed website product not found" });
    }
    const { data, error } = await supabaseAdmin.from("commercial_products")
      .update({ active: body.active }).eq("id", id).select("id,slug,active").single();
    if (error || !data) return res.status(503).json({ error: "Product availability could not be updated" });
    if (existing.active !== body.active) {
      const { error: auditError } = await supabaseAdmin.from("admin_action_audit_logs").insert({
        actor_user_id: req.user.id,
        actor_email: req.user.email || null,
        action_type: body.active ? "commercial_product.sales_resumed" : "commercial_product.sales_paused",
        target_type: "commercial_product",
        target_id: id,
        target_label: data.slug,
        metadata: { previousActive: existing.active, active: body.active },
      });
      if (auditError) {
        captureServerError(auditError, { phase: "commercial_product_availability_audit" });
        return res.status(503).json({ error: "Product updated but the audit log could not be saved. Refresh before changing it again." });
      }
    }
    return res.json({ product: data });
  });

  app.get("/api/admin/launch-flags", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const flags = await refreshLaunchFlags(true);
    return res.json({ flags });
  });

  app.patch("/api/admin/launch-flags", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      otcMrcCatalogue: z.boolean().optional(),
      internalAiContentEngine: z.boolean().optional(),
      analyticsV2: z.boolean().optional(),
      customerAiControls: z.boolean().optional(),
      aiCreditTopupsEnabled: z.boolean().optional(),
      monthlyReportingWorkflow: z.boolean().optional(),
    }), req, res);
    if (!body) return;
    const current = await refreshLaunchFlags(true);
    const next = normalizeLaunchFlags({
      otc_mrc_catalogue: body.otcMrcCatalogue ?? current.otc_mrc_catalogue,
      internal_ai_content_engine: body.internalAiContentEngine ?? current.internal_ai_content_engine,
      analytics_v2: body.analyticsV2 ?? current.analytics_v2,
      customer_ai_controls: body.customerAiControls ?? current.customer_ai_controls,
      ai_credit_topups_enabled: body.aiCreditTopupsEnabled ?? current.ai_credit_topups_enabled,
      monthly_reporting_workflow: body.monthlyReportingWorkflow ?? current.monthly_reporting_workflow,
    });
    const { error } = await supabaseAdmin.from("settings").upsert({ id: "launch_flags", content: next, updated_at: new Date().toISOString() });
    if (error) return res.status(400).json({ error: "Launch flags could not be saved" });
    launchFlags = next;
    launchFlagsLoadedAt = Date.now();
    return res.json({ flags: next });
  });

  app.get("/api/admin/delivery-business-metrics", authenticate, superAdminOnly, async (_req, res) => {
    const [business, pilot] = await Promise.all([
      supabaseAdmin.rpc("delivery_business_metrics"), supabaseAdmin.rpc("delivery_pilot_metrics"),
    ]);
    if (business.error || pilot.error) return res.status(503).json({ error: "Delivery metrics unavailable." });
    return res.json({ ...business.data, pilot: pilot.data });
  });

  registerMonthlyGrowthReportRoutes({ app, authenticate, superAdminOnly, supabaseAdmin, refreshLaunchFlags, validateBody, uuidSchema: UUID_SCHEMA });

  app.get("/api/admin/contracts/renewals", authenticate, superAdminOnly, async (req: any, res: any) => {
    const horizonDays = Math.min(Math.max(Number(req.query.horizonDays || 60), 1), 365);
    const horizon = new Date(Date.now() + horizonDays * 86400000).toISOString().slice(0, 10);
    const { data, error } = await supabaseAdmin.from("user_subscriptions")
      .select("id,user_id,commercial_product_slug,commercial_market,status,renewal_state,minimum_term_end_date,cancel_at_period_end,last_payment_status,payment_failure_count")
      .lte("minimum_term_end_date", horizon)
      .not("renewal_state", "eq", "cancelled")
      .order("minimum_term_end_date", { ascending: true })
      .limit(200);
    if (error) return res.status(503).json({ error: "Contract renewals are temporarily unavailable" });
    const subscriptions = data || [];
    const userIds = Array.from(new Set(subscriptions.map((item: any) => item.user_id).filter(Boolean)));
    const { data: profiles, error: profileError } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,business_id").in("id", userIds)
      : { data: [], error: null };
    if (profileError) return res.status(503).json({ error: "Renewal customer associations are temporarily unavailable" });
    const businessByUser = new Map((profiles || []).map((profile: any) => [profile.id, profile.business_id]));
    const businessIds = Array.from(new Set((profiles || []).map((profile: any) => profile.business_id).filter(Boolean)));
    const { data: businesses, error: businessError } = businessIds.length
      ? await supabaseAdmin.from("businesses").select("id,name,plan").in("id", businessIds)
      : { data: [], error: null };
    if (businessError) return res.status(503).json({ error: "Renewal business names are temporarily unavailable" });
    const businessById = new Map((businesses || []).map((business: any) => [business.id, business]));
    return res.json({ horizonDays, renewals: subscriptions.map((subscription: any) => {
      const businessId = businessByUser.get(subscription.user_id) || null;
      const business = businessId ? businessById.get(businessId) : null;
      return {
        ...subscription,
        business_id: businessId,
        business_name: business?.name || null,
        business_plan: business?.plan || null,
        attribution_status: business ? "matched" : "unmatched",
      };
    }) });
  });

  // Customer-specific commitment override. The commercial catalogue remains
  // the default source of truth; a super admin may set a negotiated term for
  // a specific customer. Null restores the current catalogue term.
  app.patch("/api/admin/businesses/:businessId/contract-term", authenticate, superAdminOnly, async (req: any, res: any) => {
    const businessId = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business ID" });
    const body = validateBody(z.object({ termMonths: z.number().int().min(1).max(120).nullable() }).strict(), req, res);
    if (!body) return;
    const { data: current, error: readError } = await supabaseAdmin.from("businesses").select("id,name,commercial_term_months,commercial_product_slug,commercial_market").eq("id", businessId).maybeSingle();
    if (readError) return res.status(503).json({ error: "Business could not be loaded" });
    if (!current) return res.status(404).json({ error: "Business not found" });
    let effectiveTermMonths = body.termMonths;
    if (effectiveTermMonths === null && current.commercial_product_slug && current.commercial_market) {
      const { data: catalogueProduct } = await supabaseAdmin
        .from("commercial_products")
        .select("id,commercial_market_prices!inner(market,minimum_term_months,active)")
        .eq("slug", current.commercial_product_slug)
        .eq("commercial_market_prices.market", current.commercial_market)
        .eq("commercial_market_prices.active", true)
        .maybeSingle();
      const cataloguePrice = catalogueProduct && (Array.isArray((catalogueProduct as any).commercial_market_prices)
        ? (catalogueProduct as any).commercial_market_prices[0]
        : (catalogueProduct as any).commercial_market_prices);
      effectiveTermMonths = getMinimumTermMonths({ minimumTermMonths: cataloguePrice?.minimum_term_months });
    }
    const { data, error } = await supabaseAdmin.from("businesses").update({ commercial_term_months: effectiveTermMonths }).eq("id", businessId).select("id,name,commercial_term_months").single();
    if (error) return res.status(400).json({ error: "Contract term could not be updated" });
    await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id: req.user.id,
      action_type: "business.contract_term_updated",
      target_type: "business",
      target_id: businessId,
      target_label: current.name || businessId,
      metadata: { previousTermMonths: current.commercial_term_months, requestedTermMonths: body.termMonths, effectiveTermMonths },
    });
    return res.json({ business: data, effectiveTermMonths });
  });

  app.patch("/api/admin/commercial-catalogue/prices/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid price record" });
    const body = validateBody(z.object({
      monthlyPrice: z.number().finite().min(0).nullable().optional(),
      setupFee: z.number().finite().min(0).optional(),
      annualPrice: z.number().finite().min(0).nullable().optional(),
      stripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      stripeAnnualPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      stripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringMonthlyPrice: z.number().finite().min(0).nullable().optional(),
      recurringSetupFee: z.number().finite().min(0).nullable().optional(),
      recurringAnnualPrice: z.number().finite().min(0).nullable().optional(),
      minimumTermMonths: z.number().int().min(0).max(120).optional(),
      recurringStripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringStripeAnnualPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringStripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringConfigStatus: z.enum(["draft", "preview", "live", "disabled"]).optional(),
      active: z.boolean().optional(),
    }), req, res);
    if (!body) return;
    const patch: Record<string, unknown> = {};
    if (body.monthlyPrice !== undefined) patch.monthly_price = body.monthlyPrice;
    if (body.setupFee !== undefined) patch.setup_fee = body.setupFee;
    if (body.annualPrice !== undefined) patch.annual_price = body.annualPrice;
    if (body.stripeMonthlyPriceId !== undefined) patch.stripe_monthly_price_id = body.stripeMonthlyPriceId;
    if (body.stripeAnnualPriceId !== undefined) patch.stripe_annual_price_id = body.stripeAnnualPriceId;
    if (body.stripeSetupPriceId !== undefined) patch.stripe_setup_price_id = body.stripeSetupPriceId;
    if (body.recurringMonthlyPrice !== undefined) patch.recurring_monthly_price = body.recurringMonthlyPrice;
    if (body.recurringSetupFee !== undefined) patch.recurring_setup_fee = body.recurringSetupFee;
    if (body.recurringAnnualPrice !== undefined) patch.recurring_annual_price = body.recurringAnnualPrice;
    if (body.minimumTermMonths !== undefined) patch.minimum_term_months = body.minimumTermMonths;
    if (body.recurringStripeMonthlyPriceId !== undefined) patch.recurring_stripe_monthly_price_id = body.recurringStripeMonthlyPriceId;
    if (body.recurringStripeAnnualPriceId !== undefined) patch.recurring_stripe_annual_price_id = body.recurringStripeAnnualPriceId;
    if (body.recurringStripeSetupPriceId !== undefined) patch.recurring_stripe_setup_price_id = body.recurringStripeSetupPriceId;
    if (body.recurringConfigStatus !== undefined) patch.recurring_config_status = body.recurringConfigStatus;
    if (body.active !== undefined) patch.active = body.active;
    patch.updated_at = new Date().toISOString();
    const { data, error } = await supabaseAdmin.from("commercial_market_prices").update(patch).eq("id", id).select("*").single();
    if (error) return res.status(400).json({ error: "Price record could not be updated" });
    return res.json({ price: data });
  });

  app.post("/api/admin/commercial-catalogue/promotions", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      name: z.string().trim().min(2).max(160), code: z.string().trim().max(80).nullable().optional(), market: z.enum(["MY", "SG", "GB", "INTL"]).nullable().optional(), productId: UUID_SCHEMA.nullable().optional(),
      promotionalMonthlyPrice: z.number().finite().min(0).nullable().optional(), promotionalSetupFee: z.number().finite().min(0).nullable().optional(), startsAt: z.string().datetime().nullable().optional(), endsAt: z.string().datetime().nullable().optional(), usageLimit: z.number().int().positive().nullable().optional(), commitmentMonths: z.number().int().positive().nullable().optional(), stripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(), stripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(), active: z.boolean().optional().default(false),
    }), req, res);
    if (!body) return;
    const { data, error } = await supabaseAdmin.from("commercial_promotions").insert({ code: body.code || null, name: body.name, market: body.market || null, product_id: body.productId || null, promotional_monthly_price: body.promotionalMonthlyPrice ?? null, promotional_setup_fee: body.promotionalSetupFee ?? null, starts_at: body.startsAt || null, ends_at: body.endsAt || null, usage_limit: body.usageLimit ?? null, commitment_months: body.commitmentMonths ?? null, stripe_monthly_price_id: body.stripeMonthlyPriceId || null, stripe_setup_price_id: body.stripeSetupPriceId || null, active: body.active }).select("*").single();
    if (error) return res.status(400).json({ error: "Promotion could not be created" });
    return res.status(201).json({ promotion: data });
  });

  app.patch("/api/admin/commercial-catalogue/promotions/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid promotion" });
    const body = validateBody(z.object({ active: z.boolean().optional(), usageLimit: z.number().int().positive().nullable().optional(), endsAt: z.string().datetime().nullable().optional() }), req, res);
    if (!body) return;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.active !== undefined) patch.active = body.active;
    if (body.usageLimit !== undefined) patch.usage_limit = body.usageLimit;
    if (body.endsAt !== undefined) patch.ends_at = body.endsAt;
    const { data, error } = await supabaseAdmin.from("commercial_promotions").update(patch).eq("id", id).select("*").single();
    if (error) return res.status(400).json({ error: "Promotion could not be updated" });
    return res.json({ promotion: data });
  });


  registerStudioShowcaseRoutes(app, { supabaseAdmin, authenticate, superAdminOnly, rateLimit, validateBody });

  registerPlatformSiteCmsRoutes(app, { supabaseAdmin, authenticate, superAdminOnly, rateLimit, validateBody });

  registerWebsiteRevisionRoutes({ app, authenticate, uuidSchema: UUID_SCHEMA, supabaseAdmin, assertBusinessRoleAccess, handleAccessError });

  registerPublicSiteConfigRoutes(app, { supabaseAdmin, rateLimit });

  registerEmailTestRoutes({ app, authenticate, rateLimit, getProfileForUser, EMAIL_SCHEMA, sendConfiguredEmail });

  // Sales Funnel Engine public boundary. Public visitors never write directly to
  // tenant tables; the server validates published state and records events with
  // the service role.
  const sendFunnelEmail = async ({ to, subject, html }: { to: string; subject: string; html: string }) => {
    const recipient = normalizeSalesEmail(to);
    if (!recipient || await isSalesSuppressed(supabaseAdmin, recipient)) throw new Error("CONTACT_SUPPRESSED");
    const { error } = await sendConfiguredEmail("sales", { to, subject, html });
    if (error) throw new Error("EMAIL_PROVIDER_ERROR");
  };

  const getOrCreateFunnelSession = async ({
    funnel,
    sessionKey,
    stepId,
    leadId,
    source,
    medium,
    campaign,
    referrer,
    device,
    metadata = {},
  }: any) => {
    const { data: existing } = await supabaseAdmin
      .from("funnel_sessions")
      .select("*")
      .eq("public_session_key", sessionKey)
      .eq("funnel_id", funnel.id)
      .eq("business_id", funnel.business_id)
      .maybeSingle();

    if (existing) {
      const { data, error } = await supabaseAdmin
        .from("funnel_sessions")
        .update({
          current_step_id: stepId || existing.current_step_id,
          lead_id: leadId || existing.lead_id,
          last_source: source || existing.last_source,
          last_medium: medium || existing.last_medium,
          last_campaign: campaign || existing.last_campaign,
          referrer: referrer || existing.referrer,
          device: device || existing.device,
          last_seen_at: new Date().toISOString(),
          metadata: { ...(existing.metadata || {}), ...(metadata || {}) },
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) throw error;
      return data;
    }

    const { data, error } = await supabaseAdmin
      .from("funnel_sessions")
      .insert({
        public_session_key: sessionKey,
        business_id: funnel.business_id,
        funnel_id: funnel.id,
        lead_id: leadId || null,
        first_step_id: stepId || null,
        current_step_id: stepId || null,
        first_source: source || null,
        first_medium: medium || null,
        first_campaign: campaign || null,
        last_source: source || null,
        last_medium: medium || null,
        last_campaign: campaign || null,
        referrer: referrer || null,
        device: device || null,
        metadata,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data;
  };

  // A simple funnel must never serve visitors or accept submissions after its
  // parent website subscription or separate add-on entitlement lapses.
  const simpleFunnelMayServe = async (funnel: any) => {
    if (funnel.template_key !== "simple-two-page") return true;
    const [addonResult, businessResult] = await Promise.all([
      supabaseAdmin.from("simple_funnel_addons").select("status")
        .eq("funnel_id", funnel.id).eq("business_id", funnel.business_id).maybeSingle(),
      supabaseAdmin.from("businesses").select("subscription_status,status")
        .eq("id", funnel.business_id).maybeSingle(),
    ]);
    if (addonResult.error || businessResult.error) throw addonResult.error || businessResult.error;
    return addonResult.data?.status === "active"
      && businessResult.data?.status === "active"
      && ["active", "trialing"].includes(String(businessResult.data?.subscription_status || ""));
  };

  // One public entitlement check for all modern funnels; historical simple funnels
  // retain their dedicated billing guard until their records are migrated.
  const funnelMayServe = (funnel: any) => funnel.template_key === "simple-two-page"
    ? simpleFunnelMayServe(funnel)
    : UNIFIED_FUNNEL_TIERS_ENABLED ? unifiedFunnelMayServe(supabaseAdmin, funnel)
    : Promise.resolve(true); // preserve existing published advanced funnel traffic

  app.get(
    "/api/public/funnels/:businessId/:funnelSlug",
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "public-funnel-read" }),
    async (req: any, res: any) => {
      const businessId = String(req.params.businessId || "");
      const funnelSlug = String(req.params.funnelSlug || "").trim().toLowerCase();
      if (!UUID_SCHEMA.safeParse(businessId).success || !/^[a-z0-9-]{1,80}$/.test(funnelSlug)) {
        return res.status(400).json({ error: "Invalid funnel route." });
      }
      try {
        const { data: funnel, error } = await supabaseAdmin
          .from("funnels")
          .select("*")
          .eq("business_id", businessId)
          .eq("slug", funnelSlug)
          .eq("status", "published")
          .maybeSingle();
        if (error) throw error;
        if (!funnel) return res.status(404).json({ error: "This funnel is not published." });
        if (!(await funnelMayServe(funnel))) {
          return res.status(404).json({ error: "This funnel is not currently available." });
        }

        const [{ data: business }, { data: steps }, { data: connections }, { data: variants }, { data: offers }] = await Promise.all([
          supabaseAdmin.from("businesses").select("id,name,industry,location").eq("id", businessId).maybeSingle(),
          supabaseAdmin.from("funnel_steps").select("*").eq("funnel_id", funnel.id).eq("status", "published").order("sort_order"),
          supabaseAdmin.from("funnel_connections").select("*").eq("funnel_id", funnel.id).order("priority"),
          supabaseAdmin.from("funnel_variants").select("id,step_id,name,weight,status,page_content").eq("funnel_id", funnel.id).eq("status", "active"),
          supabaseAdmin.from("funnel_offers").select("id,step_id,offer_type,name,description,amount,currency,active,settings").eq("funnel_id", funnel.id).eq("active", true),
        ]);

        return res.json({
          funnel,
          business,
          steps: steps || [],
          connections: connections || [],
          variants: variants || [],
          offers: offers || [],
        });
      } catch (error: any) {
        console.error("Public funnel load failed:", error?.message || error);
        return res.status(503).json({ error: "This funnel is temporarily unavailable." });
      }
    },
  );

  app.post(
    "/api/public/funnels/:funnelId/events",
    rateLimit({ windowMs: 60 * 1000, max: 180, keyPrefix: "public-funnel-event" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success) return res.status(400).json({ error: "Invalid funnel." });
      const body = validateBody(z.object({
        sessionKey: z.string().uuid(),
        stepId: UUID_SCHEMA.optional().nullable(),
        variantId: UUID_SCHEMA.optional().nullable(),
        eventType: z.enum(["funnel_view", "step_view", "cta_click", "form_started", "appointment_started", "checkout_started", "upsell_viewed", "upsell_declined"]),
        source: z.string().trim().max(120).optional(),
        medium: z.string().trim().max(120).optional(),
        campaign: z.string().trim().max(180).optional(),
        content: z.string().trim().max(180).optional(),
        term: z.string().trim().max(180).optional(),
        referrer: z.string().trim().max(1000).optional(),
        device: z.string().trim().max(40).optional(),
        metadata: z.record(z.string(), z.any()).optional(),
      }), req, res);
      if (!body) return;
      try {
        const { data: funnel } = await supabaseAdmin.from("funnels").select("id,business_id,status,template_key").eq("id", funnelId).maybeSingle();
        if (!funnel || funnel.status !== "published" || !(await funnelMayServe(funnel))) {
          return res.status(404).json({ error: "Funnel not found." });
        }
        if (body.stepId) {
          const { data: step } = await supabaseAdmin.from("funnel_steps").select("id").eq("id", body.stepId).eq("funnel_id", funnelId).maybeSingle();
          if (!step) return res.status(400).json({ error: "Invalid funnel step." });
        }
        const session = await getOrCreateFunnelSession({ funnel, ...body });
        const { error } = await supabaseAdmin.from("funnel_events").insert({
          business_id: funnel.business_id,
          funnel_id: funnel.id,
          step_id: body.stepId || null,
          variant_id: body.variantId || null,
          session_id: session.id,
          lead_id: session.lead_id || null,
          event_type: body.eventType,
          source: body.source || session.last_source || null,
          medium: body.medium || session.last_medium || null,
          campaign: body.campaign || session.last_campaign || null,
          content: body.content || null,
          term: body.term || null,
          referrer: body.referrer || session.referrer || null,
          device: body.device || session.device || null,
          metadata: body.metadata || {},
        });
        if (error) throw error;
        return res.status(201).json({ success: true, sessionId: session.id });
      } catch (error: any) {
        console.error("Funnel event failed:", error?.message || error);
        return res.status(503).json({ error: "Event could not be recorded." });
      }
    },
  );

  app.post(
    "/api/public/funnels/:funnelId/submit",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 30, keyPrefix: "public-funnel-submit" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success) return res.status(400).json({ error: "Invalid funnel." });
      const body = validateBody(z.object({
        sessionKey: z.string().uuid(),
        stepId: UUID_SCHEMA,
        variantId: UUID_SCHEMA.optional().nullable(),
        data: z.record(z.string(), z.any()),
        source: z.string().trim().max(120).optional(),
        medium: z.string().trim().max(120).optional(),
        campaign: z.string().trim().max(180).optional(),
        referrer: z.string().trim().max(1000).optional(),
        device: z.string().trim().max(40).optional(),
      }), req, res);
      if (!body) return;
      const entries = Object.entries(body.data || {});
      if (entries.length > 40) return res.status(400).json({ error: "Too many form fields." });

      const cleaned = Object.fromEntries(entries.map(([key, value]) => {
        const safeKey = String(key).replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 80);
        if (Array.isArray(value)) return [safeKey, value.slice(0, 20).map((item) => String(item).slice(0, 500))];
        if (typeof value === "number" || typeof value === "boolean") return [safeKey, value];
        return [safeKey, String(value ?? "").slice(0, 3000)];
      }).filter(([key]) => Boolean(key)));

      try {
        const { data: funnel } = await supabaseAdmin.from("funnels").select("*").eq("id", funnelId).eq("status", "published").maybeSingle();
        if (!funnel) return res.status(404).json({ error: "Funnel not found." });
        if (!(await funnelMayServe(funnel))) {
          return res.status(404).json({ error: "This funnel is not currently available." });
        }
        const { data: step } = await supabaseAdmin.from("funnel_steps").select("*").eq("id", body.stepId).eq("funnel_id", funnel.id).eq("status", "published").maybeSingle();
        if (!step) return res.status(400).json({ error: "Invalid funnel step." });
        // Honor customer-configured required fields on the server (HTML required is not a security boundary).
        const provided = (body.data || {}) as Record<string, any>;
        if (provided.__website) return res.status(201).json({ success: true, nextStepId: null }); // honeypot
        if (!["lead_form","survey","application","appointment"].includes(step.step_type)) {
          return res.status(400).json({ error: "This step does not accept form submissions." });
        }
        for (const field of (Array.isArray(step.page_content?.fields) ? step.page_content.fields : [])) {
          if (field.required && (String(provided[field.name] ?? "").trim() === "" ||
              (field.type === "checkbox" && provided[field.name] !== true))) {
            return res.status(400).json({ error: "Complete all required fields." });
          }
          if (field.type === "email" && provided[field.name] && !EMAIL_SCHEMA.safeParse(String(provided[field.name])).success) {
            return res.status(400).json({ error: "Enter a valid email address." });
          }
        }

        let session = await getOrCreateFunnelSession({ funnel, ...body, stepId: step.id });
        const emailValue = String((cleaned as any).email || "").trim().toLowerCase();
        const email = EMAIL_SCHEMA.safeParse(emailValue).success ? emailValue : null;
        let lead: any = null;

        if (email) {
          const { data: existing } = await supabaseAdmin.from("leads").select("id,name,phone,message,raw_fields,last_touch_source,referrer,campaign").eq("business_id", funnel.business_id).eq("email", email).order("created_at", { ascending: false }).limit(1).maybeSingle();
          const rawFields = {
            ...(existing?.raw_fields || {}),
            ...cleaned,
            funnel: {
              funnelId: funnel.id,
              funnelName: funnel.name,
              funnelStepId: step.id,
              funnelStepName: step.name,
              sessionKey: body.sessionKey,
              source: body.source || session.last_source || null,
              medium: body.medium || session.last_medium || null,
              campaign: body.campaign || session.last_campaign || null,
            },
          };
          if (existing) {
            const { data: updated, error } = await supabaseAdmin.from("leads").update({
              name: String((cleaned as any).name || existing.name || email.split("@")[0]).slice(0, 200),
              phone: String((cleaned as any).phone || existing.phone || "").slice(0, 100) || null,
              message: String((cleaned as any).message || existing.message || `Funnel submission: ${step.name}`).slice(0, 5000),
              source_platform: "funnel",
              source_page: step.slug,
              form_name: step.name,
              raw_fields: rawFields,
              last_touch_source: body.source || session.last_source || existing.last_touch_source || "funnel",
              referrer: body.referrer || existing.referrer || null,
              campaign: body.campaign || session.last_campaign || existing.campaign || null,
            }).eq("id", existing.id).select("id,name,email,automation_score").single();
            if (error) throw error;
            lead = updated;
          } else {
            const { data: created, error } = await supabaseAdmin.from("leads").insert({
              business_id: funnel.business_id,
              name: String((cleaned as any).name || email.split("@")[0]).slice(0, 200),
              email,
              phone: String((cleaned as any).phone || "").slice(0, 100) || null,
              message: String((cleaned as any).message || `Funnel submission: ${step.name}`).slice(0, 5000),
              status: "new",
              source_platform: "funnel",
              source_page: step.slug,
              form_name: step.name,
              raw_fields: rawFields,
              visitor_id: body.sessionKey,
              first_touch_source: body.source || session.first_source || "funnel",
              last_touch_source: body.source || session.last_source || "funnel",
              referrer: body.referrer || null,
              campaign: body.campaign || session.last_campaign || null,
            }).select("id,name,email,automation_score").single();
            if (error) throw error;
            lead = created;
          }
          session = await getOrCreateFunnelSession({ funnel, ...body, stepId: step.id, leadId: lead.id });
        }

        const submissionType = step.step_type === "survey" ? "survey" : step.step_type === "appointment" ? "appointment" : step.step_type === "application" ? "application" : "form";
        const { data: submission, error: submissionError } = await supabaseAdmin.from("funnel_submissions").insert({
          business_id: funnel.business_id,
          funnel_id: funnel.id,
          step_id: step.id,
          session_id: session.id,
          lead_id: lead?.id || null,
          submission_type: submissionType,
          data: cleaned,
        }).select("id").single();
        if (submissionError) throw submissionError;

        let triggerEvent = step.step_type === "survey" ? "survey_completed" : "form_submitted";
        if (step.step_type === "appointment" && lead && (cleaned as any).date && (cleaned as any).time) {
          const { error: appointmentError } = await supabaseAdmin.from("appointments").insert({
            business_id: funnel.business_id,
            customer_name: String((cleaned as any).name || lead.name || "Funnel lead").slice(0, 200),
            customer_email: lead.email,
            service: String((cleaned as any).service || funnel.name).slice(0, 200),
            date: String((cleaned as any).date),
            time: String((cleaned as any).time),
            status: "pending",
          });
          if (appointmentError) throw appointmentError;
          triggerEvent = "appointment_requested";
        }

        const { data: edges } = await supabaseAdmin.from("funnel_connections").select("*").eq("funnel_id", funnel.id).order("priority");
        const nextStepId = nextStepForSubmission(edges || [], step.id, cleaned, Number(lead?.automation_score || 0));
        const nextStep = nextStepId ? (await supabaseAdmin.from("funnel_steps").select("id,slug").eq("id", nextStepId).maybeSingle()).data : null;

        await supabaseAdmin.from("funnel_events").insert({
          business_id: funnel.business_id,
          funnel_id: funnel.id,
          step_id: step.id,
          variant_id: body.variantId || null,
          session_id: session.id,
          lead_id: lead?.id || null,
          event_type: triggerEvent,
          source: body.source || session.last_source || null,
          medium: body.medium || session.last_medium || null,
          campaign: body.campaign || session.last_campaign || null,
          referrer: body.referrer || session.referrer || null,
          device: body.device || session.device || null,
          metadata: { submissionId: submission.id, nextStepId: nextStep?.id || null },
        });

        if (UNIFIED_FUNNEL_TIERS_ENABLED) {
        const triggerJob = await queueFunnelTrigger({
           db: supabaseAdmin, businessId: funnel.business_id, funnelId: funnel.id,
           eventKey: "funnel-submission:" + submission.id,
           triggerEvent, leadId: lead?.id || null, sessionId: session.id,
           context: { ...cleaned, email: lead?.email || email || null, submissionId: submission.id, stepId: step.id },
         });
         if (triggerJob) {
           try { await processFunnelTriggerQueue({ db: supabaseAdmin, sendEmail: sendFunnelEmail, jobId: triggerJob, limit: 1 }); }
           catch (error) { console.warn("Funnel trigger queued for retry:", safeErrorMessage(error)); }
         }
        } else {
          try {
            await runFunnelAutomations({
              db: supabaseAdmin, sendEmail: sendFunnelEmail,
              businessId: funnel.business_id, funnelId: funnel.id,
              triggerEvent, leadId: lead?.id || null, sessionId: session.id,
              context: { ...cleaned, email: lead?.email || email || null, submissionId: submission.id, stepId: step.id },
            });
          } catch (error) { console.warn("Legacy funnel automation failed:", safeErrorMessage(error)); }
        }

        return res.status(201).json({ success: true, leadId: lead?.id || null, submissionId: submission.id, nextStepId: nextStep?.id || null, nextSlug: nextStep?.slug || null });
      } catch (error: any) {
        console.error("Funnel submission failed:", error?.message || error);
        return res.status(503).json({ error: "Your information could not be submitted. Please try again." });
      }
    },
  );

  app.post(
    "/api/public/funnels/:funnelId/checkout",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 8, keyPrefix: "public-funnel-checkout" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success) return res.status(400).json({ error: "Invalid funnel." });
      const body = validateBody(z.object({
        sessionKey: z.string().uuid(),
        stepId: UUID_SCHEMA,
        offerId: UUID_SCHEMA,
      }), req, res);
      if (!body) return;

      try {
        const { data: funnel } = await supabaseAdmin.from("funnels").select("*").eq("id", funnelId).eq("status", "published").maybeSingle();
        if (!funnel) return res.status(404).json({ error: "Funnel not found." });
        if (!(await funnelMayServe(funnel))) {
          return res.status(404).json({ error: "This funnel is not currently available." });
        }
        const access = UNIFIED_FUNNEL_TIERS_ENABLED ? await getUnifiedFunnelAccess(supabaseAdmin, funnel.business_id) : null;
        // Historical simple add-on never includes checkout; the free unified plan cannot sell products.
        if (funnel.template_key === "simple-two-page" ||
          (UNIFIED_FUNNEL_TIERS_ENABLED && (!access?.active || !access.limits.checkout))) {
          return res.status(403).json({ error: "Checkout is not included in this funnel plan." });
        }
        const { data: step } = await supabaseAdmin.from("funnel_steps").select("id,slug,step_type").eq("id", body.stepId).eq("funnel_id", funnel.id).eq("status","published").maybeSingle();
        if (!step || !["checkout","order_bump","upsell","downsell"].includes(step.step_type)) return res.status(400).json({ error: "Invalid checkout step." });
        const { data: offer } = await supabaseAdmin.from("funnel_offers").select("*").eq("id", body.offerId).eq("funnel_id", funnel.id).eq("step_id", step.id).eq("business_id", funnel.business_id).eq("active", true).maybeSingle();
        if (!offer) return res.status(409).json({ error: "This funnel offer is not active." });
        if (Number(offer.amount || 0) <= 0 && !offer.stripe_price_id) return res.status(409).json({ error: "This offer does not have a valid payment amount." });

        const sessionRecord = await getOrCreateFunnelSession({ funnel, sessionKey: body.sessionKey, stepId: step.id });
        const { data: edges } = await supabaseAdmin.from("funnel_connections").select("*").eq("funnel_id", funnel.id).eq("source_step_id", step.id).order("priority");
        const nextEdge =
          (edges || []).find((edge: any) => edge.condition_type === "purchased")
          || (edges || []).find((edge: any) => edge.condition_type === "always")
          || (edges || [])[0];
        const nextStep = nextEdge ? (await supabaseAdmin.from("funnel_steps").select("slug").eq("id", nextEdge.target_step_id).maybeSingle()).data : null;
        const successSlug = nextStep?.slug || step.slug;

        const stripe = await getStripe(funnel.business_id);
        const mode = offer.settings?.mode === "subscription" ? "subscription" : "payment";
        let lineItem: any;
        if (offer.stripe_price_id) {
          lineItem = { price: offer.stripe_price_id, quantity: 1 };
        } else {
          lineItem = {
            quantity: 1,
            price_data: {
              currency: String(offer.currency || "USD").toLowerCase(),
              unit_amount: Math.round(Number(offer.amount || 0) * 100),
              product_data: { name: offer.name, description: offer.description || undefined },
              ...(mode === "subscription" ? { recurring: { interval: "month" } } : {}),
            },
          };
        }

        const session = await stripe.checkout.sessions.create({
          mode,
          payment_method_types: ["card"],
          line_items: [lineItem],
          success_url: `${publicAppUrl()}/f/${funnel.business_id}/${funnel.slug}/${successSlug}?checkout=returned&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${publicAppUrl()}/f/${funnel.business_id}/${funnel.slug}/${step.slug}?checkout_cancelled=1`,
          metadata: {
            type: "funnel_sale",
            businessId: funnel.business_id,
            funnelId: funnel.id,
            funnelStepId: step.id,
            funnelSessionId: sessionRecord.id,
            offerId: offer.id,
            leadId: sessionRecord.lead_id || "",
          },
          ...(sessionRecord.lead_id ? {} : {}),
        });

        await supabaseAdmin.from("funnel_events").insert({
          business_id: funnel.business_id,
          funnel_id: funnel.id,
          step_id: step.id,
          session_id: sessionRecord.id,
          lead_id: sessionRecord.lead_id || null,
          event_type: "checkout_started",
          currency: offer.currency || "USD",
          metadata: { offerId: offer.id, stripeSessionId: session.id },
        });
        return res.json({ url: session.url, id: session.id });
      } catch (error: any) {
        console.error("Funnel checkout failed:", error?.message || error);
        if (["STRIPE_CONFIG_ERROR","STRIPE_SECRET_KEY_REQUIRED_BUT_GOT_PUBLISHABLE","STRIPE_INVALID_KEY_FORMAT"].includes(error?.message)) {
          return res.status(409).json({ error: "Stripe is not configured for this customer yet." });
        }
        return res.status(503).json({ error: "Secure checkout could not be started." });
      }
    },
  );


  app.get("/api/public/funnels/:funnelId/checkout-status/:sessionId",
    rateLimit({ windowMs: 60 * 1000, max: 15, keyPrefix: "public-funnel-checkout-status" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      const sessionId = String(req.params.sessionId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success || !/^cs_(test|live)_[a-zA-Z0-9_]{8,}$/.test(sessionId)) {
        return res.status(400).json({ error: "Invalid confirmation reference." });
      }
      try {
        const { data: funnel } = await supabaseAdmin.from("funnels")
          .select("id,business_id").eq("id", funnelId).maybeSingle();
        if (!funnel) return res.status(404).json({ error: "Funnel not found." });
        const stripe = await getStripe(funnel.business_id);
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        const valid = session.metadata?.type === "funnel_sale"
          && session.metadata?.funnelId === funnel.id
          && session.metadata?.businessId === funnel.business_id;
        if (!valid) return res.status(404).json({ error: "Checkout record not found." });
        return res.json({ paid: session.payment_status === "paid", status: session.payment_status });
      } catch (error: any) {
        console.warn("Funnel payment confirmation unavailable:", safeErrorMessage(error));
        return res.status(503).json({ error: "Payment confirmation is temporarily unavailable." });
      }
    });

  app.post(
    "/api/funnels/strategy",
    authenticate,
    rateLimit({ windowMs: 60 * 60 * 1000, max: 20, keyPrefix: "funnel-strategy" }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        offer: z.string().trim().min(2).max(500),
        audience: z.string().trim().min(2).max(700),
        trafficSource: z.string().trim().min(2).max(120),
        objective: z.enum(["lead","appointment","quote","application","sale","subscription"]),
        knownObjections: z.string().trim().max(1500).optional(),
      }), req, res);
      if (!body) return;

      try {
        const [caller, businessResult] = await Promise.all([
          getProfileForUser(req.user.id),
          supabaseAdmin
            .from("businesses")
            .select("id,name,industry,location,business_type,business_nature,custom_enabled_features,sales_funnels_access_mode")
            .eq("id", body.businessId)
            .maybeSingle(),
        ]);
        const business = businessResult.data;
        if (!business) return res.status(404).json({ error: "Business not found." });

        const features = Array.isArray(business.custom_enabled_features) ? business.custom_enabled_features : [];
        const access = UNIFIED_FUNNEL_TIERS_ENABLED ? await getUnifiedFunnelAccess(supabaseAdmin, body.businessId) : null;
        const internalAllowed =
          caller?.role === "super_admin"
          || (caller?.role === "platform_staff" && (caller?.staff_permissions || []).includes("delivery"));
        const customerAllowed =
          caller?.role === "business_admin"
          && caller?.business_id === body.businessId
          && features.includes("sales_funnels")
          && (!UNIFIED_FUNNEL_TIERS_ENABLED || (Boolean(access?.active) && Boolean(access?.limits.ai)))
          && business.sales_funnels_access_mode !== "managed";

        if (!internalAllowed && !customerAllowed) {
          return res.status(403).json({ error: "Funnel strategy access is not enabled for this account." });
        }

        const usableKey = (value: unknown) =>
          typeof value === "string"
          && value.trim().length >= 10
          && !/TODO|PLACEHOLDER|YOUR_|^MY_|^GEMINI_/i.test(value.trim());
        const providers: Array<{ name: "openai" | "deepseek"; key: string }> = [
          { name: "openai", key: usableKey(process.env.OPENAI_API_KEY) ? String(process.env.OPENAI_API_KEY).trim() : "" },
          { name: "deepseek", key: usableKey(process.env.DEEPSEEK_API_KEY) ? String(process.env.DEEPSEEK_API_KEY).trim() : "" },
        ].filter((item): item is { name: "openai" | "deepseek"; key: string } => Boolean(item.key));
        if (!providers.length) return res.status(503).json({ error: "No AI provider is configured for funnel strategy." });

        const StepType = z.enum(["landing","sales","lead_form","survey","application","appointment","checkout","order_bump","upsell","downsell","confirmation","thank_you","custom"]);
        const StrategySchema = z.object({
          name: z.string().trim().min(2).max(140),
          objective: z.enum(["lead","appointment","quote","application","sale","subscription"]),
          rationale: z.string().trim().min(10).max(1600),
          steps: z.array(z.object({
            type: StepType,
            name: z.string().trim().min(2).max(120),
            headline: z.string().trim().min(2).max(220),
            subheadline: z.string().trim().max(500).optional(),
            ctaLabel: z.string().trim().max(80).optional(),
            rationale: z.string().trim().max(700).optional(),
          })).min(2).max(10),
          cautions: z.array(z.string().trim().min(2).max(300)).max(8).optional().default([]),
        });

        const verifiedContext = {
          businessName: business.name,
          industry: business.industry || null,
          location: business.location || null,
          businessType: business.business_type || null,
          businessNature: business.business_nature || null,
          offer: body.offer,
          audience: body.audience,
          trafficSource: body.trafficSource,
          objective: body.objective,
          knownObjections: body.knownObjections || null,
        };
        const systemMessage = [
          "You are the Bennie Studio funnel strategist.",
          "Design a concise conversion journey using only the verified context supplied.",
          "You may propose structure and draft generic conversion copy.",
          "Never invent prices, discounts, availability, guarantees, testimonials, customers, credentials, performance claims, health claims, quantified results, or business facts.",
          "If a fact would be useful but is not provided, put it in cautions instead of inventing it.",
          "Use appointment steps as requests unless verified live availability is explicitly supplied.",
          "Return JSON only matching the requested schema.",
        ].join(" ");
        const prompt = [
          "VERIFIED CONTEXT:",
          JSON.stringify(verifiedContext, null, 2),
          "",
          "Create a practical sales funnel with 2-10 steps.",
          "Match the primary objective. Lead/appointment funnels should not force checkout.",
          "Sale/subscription funnels may use checkout, order bump, upsell or downsell only where commercially coherent.",
          "End in confirmation or thank_you.",
          "Return keys: name, objective, rationale, steps[{type,name,headline,subheadline,ctaLabel,rationale}], cautions[].",
        ].join("\n");

        const provider = providers[0];
        const request = { prompt, systemMessage, temperature: 0.2, maxTokens: 2200, isJson: true };
        const response = provider.name === "openai"
          ? await callOpenAI(provider.key, request, "gpt-5.6-luna")
          : await callDeepSeek(provider.key, request, "deepseek-chat");

        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(String(response.text || "").trim());
        } catch {
          return res.status(502).json({ error: "AI returned an invalid funnel strategy. Try again." });
        }
        const strategy = StrategySchema.safeParse(parsedJson);
        if (!strategy.success) {
          return res.status(502).json({ error: "AI returned an incomplete funnel strategy. Try again." });
        }

        await supabaseAdmin.from("ai_generation_logs").insert({
          user_id: req.user.id,
          project_id: body.businessId,
          feature_key: "funnel_strategy",
          provider: provider.name,
          model: provider.name === "openai" ? "gpt-5.6-luna" : "deepseek-chat",
          prompt_tokens: response.usage.promptTokens,
          output_tokens: response.usage.completionTokens,
          status: "completed",
          review_status: "draft",
          provenance: { verifiedContext, generatedBy: req.user.id },
        }).then(({ error }) => {
          if (error) console.warn("Funnel AI provenance log skipped:", error.message);
        });

        return res.status(201).json({
          strategy: strategy.data,
          reviewStatus: "draft",
          provider: provider.name,
        });
      } catch (error: any) {
        captureServerError(error, { requestId: req.requestId, phase: "funnel_strategy" });
        return res.status(502).json({ error: "Funnel strategy could not be generated. No funnel was changed." });
      }
    },
  );

  registerTeamMemberRoutes({
    app,
    authenticate,
    supabaseAdmin,
    validateBody,
    EMAIL_SCHEMA,
    UUID_SCHEMA,
    assertBusinessRoleAccess,
    handleAccessError,
    getServiceRoleKey: () => process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    supabaseUrl,
    createClient,
    safeErrorMessage,
    getProfileForUser,
  });

  // Optional acquisition offer for NEW customers only. A one-time fixed-value
  // coupon offsets the first monthly charge, not future recurring invoices.
  // This preserves immediate setup payment and normal paid-subscription activation.
  const INTRO_OFFER_CODE = "FIRST_MONTH_FREE_12M";
  const INTRO_OFFER_TERM_MONTHS = 12;
  async function createIntroOfferCoupon(stripe: any, amount: number, currency: string, reference: string) {
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("INTRO_OFFER_INVALID_AMOUNT");
    return stripe.coupons.create({
      amount_off: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      duration: "once",
      max_redemptions: 1,
      name: "First managed-service month free — 12-month commitment",
      metadata: { offerCode: INTRO_OFFER_CODE, checkoutReference: reference },
    }, { idempotencyKey: `bt-firstmonth12-${crypto.createHash("sha256").update(`${reference}:${currency}:${amount}`).digest("hex")}` });
  }

  app.post(
    "/api/public/plan-checkout",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "public-plan-checkout" }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        productSlug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner"]),
        billingCycle: z.literal("monthly").optional().default("monthly"),
        currency: z.literal("USD").optional().default("USD"),
        customerEmail: EMAIL_SCHEMA.optional().nullable(),
        referralCode: z.string().trim().max(120).optional().nullable(),
        introOffer: z.literal("FIRST_MONTH_FREE_12M").optional(),
        termsAccepted: z.literal(true),
      }), req, res);
      if (!body) return;

      const market = commercialMarketForCurrency(body.currency);
      try {
        const { data: product, error: productError } = await supabaseAdmin
          .from("commercial_products")
          .select("id,slug,name,description,sales_motion,entitlement_plan_slug,active,commercial_market_prices!inner(market,currency,recurring_monthly_price,recurring_setup_fee,minimum_term_months,recurring_stripe_monthly_price_id,recurring_stripe_setup_price_id,recurring_config_status,active)")
          .eq("slug", body.productSlug)
          .eq("active", true)
          .eq("commercial_market_prices.market", market)
          .eq("commercial_market_prices.active", true)
          .maybeSingle();
        if (productError) throw productError;

        const price = product && (Array.isArray(product.commercial_market_prices)
          ? product.commercial_market_prices[0]
          : product.commercial_market_prices);
        if (!product || !price || product.sales_motion !== "self_serve") {
          return res.status(409).json({ error: "This plan is not available for self-serve checkout." });
        }
        if (
          price.recurring_config_status !== "live"
          || Number(price.recurring_monthly_price || 0) <= 0
        ) {
          return res.status(409).json({
            error: "Secure checkout for this plan is not active yet.",
            code: "PLAN_CHECKOUT_NOT_LIVE",
          });
        }

        const monthly = Number(price.recurring_monthly_price || 0);
        const otcWaiver=await resolveOtcWaiver();
        const originalSetup=Number(price.recurring_setup_fee || 0);
        const setup=otcWaiver ? 0 : originalSetup;
        const isIntroOffer = false;
        if (isIntroOffer && !body.customerEmail) {
          return res.status(400).json({ error: "Enter your email to check introductory offer eligibility." });
        }
        const termMonths = isIntroOffer ? INTRO_OFFER_TERM_MONTHS : getMinimumTermMonths({ minimumTermMonths: price.minimum_term_months }, COMMERCIAL_RECURRING_COMMITMENT_MONTHS);
        const termsAcceptedAt = new Date().toISOString();
        const checkoutRef = crypto.randomUUID();
        const stripe = await getStripe();
        if (isIntroOffer && !(await isNewIntroOfferCustomer(body.customerEmail, stripe, supabaseAdmin))) {
          return res.status(409).json({ error: "This offer is available to new Bennie Studio customers only." });
        }
        // Test-mode QA cannot use live-mode Price IDs from the commercial
        // catalogue. Build equivalent inline prices only when the deployment
        // is explicitly configured with the Stripe test key and test flag.
        const useInlinePrices = true;
        const lineItems: any[] = useInlinePrices
          ? [
              {
                price_data: {
                  currency: String(price.currency || commercialCurrencyForMarket(market)).toLowerCase(),
                  product_data: { name: product.name, description: product.description || undefined },
                  unit_amount: Math.round(monthly * 100),
                  recurring: { interval: "month" },
                },
                quantity: 1,
              },
              ...(setup > 0
                ? [{
                    price_data: {
                      currency: String(price.currency || commercialCurrencyForMarket(market)).toLowerCase(),
                      product_data: { name: `${product.name} setup`, description: "One-time website setup" },
                      unit_amount: Math.round(setup * 100),
                    },
                    quantity: 1,
                  }]
                : []),
            ]
          : [{ price: price.recurring_stripe_monthly_price_id, quantity: 1 }];
        if (!useInlinePrices && setup > 0) {
          if (!price.recurring_stripe_setup_price_id) {
            return res.status(409).json({
              error: "The setup fee is not configured for secure checkout yet.",
              code: "SETUP_PRICE_NOT_CONFIGURED",
            });
          }
          lineItems.push({ price: price.recurring_stripe_setup_price_id, quantity: 1 });
        }

        // Validate the live Stripe catalogue before creating any pending
        // Bennie Studio record. Failed configuration checks must not leave junk.
        const verifyStripePrice = async (priceId: string, expectedAmount: number, recurring: boolean) => {
          const live = await syncCommercialStripeProductLabel(stripe, priceId, product.name, product.description);
          if (live.active === false || String(live.currency || "").toUpperCase() !== String(price.currency || commercialCurrencyForMarket(market)).toUpperCase()) {
            throw new Error("STRIPE_CATALOG_MISMATCH");
          }
          if (Number(live.unit_amount || 0) !== Math.round(expectedAmount * 100)) {
            throw new Error("STRIPE_CATALOG_MISMATCH");
          }
          if (recurring && (!live.recurring || live.recurring.interval !== "month" || live.recurring.interval_count !== 1)) {
            throw new Error("STRIPE_CATALOG_MISMATCH");
          }
          if (!recurring && live.recurring) throw new Error("STRIPE_CATALOG_MISMATCH");
        };
        if (!useInlinePrices) {
          await verifyStripePrice(price.recurring_stripe_monthly_price_id, monthly, true);
          if (setup > 0) await verifyStripePrice(price.recurring_stripe_setup_price_id, setup, false);
        }

        const introCoupon = isIntroOffer ? await createIntroOfferCoupon(stripe, monthly, String(price.currency || commercialCurrencyForMarket(market)), checkoutRef) : null;
        const affiliateAttribution = await resolvePlatformAffiliateAttribution(body.referralCode);

        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .insert({
            name: "New Bennie Studio customer",
            owner_id: null,
            plan: product.entitlement_plan_slug || product.slug,
            status: "pending",
            subscription_status: "incomplete",
            industry: "Professional Services",
            business_nature: "Managed website customer awaiting checkout completion",
            business_type: "local_service",
            lifecycle_stage: "checkout",
            lifecycle_stage_changed_at: new Date().toISOString(),
            commercial_product_slug: product.slug,
            commercial_market: market,
            commercial_currency: price.currency || commercialCurrencyForMarket(market),
            commercial_term_months: termMonths,
            referred_by_affiliate_id: affiliateAttribution?.id || null,
            admin_notes: `Created from public pricing checkout ${checkoutRef}. Awaiting payment/account activation.`,
          })
          .select("id")
          .single();
        if (businessError || !business) throw businessError || new Error("BUSINESS_CREATE_FAILED");

        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          payment_method_types: ["card"],
          payment_method_collection: "always",
          billing_address_collection: "required",
          tax_id_collection: { enabled: true },
          ...(body.customerEmail ? { customer_email: body.customerEmail } : {}),
          line_items: lineItems,
          ...(introCoupon ? { discounts: [{ coupon: introCoupon.id }] } : {}),
          success_url: `${publicAppUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}&public_order=1&preview_id=${encodeURIComponent(checkoutRef)}&direct_checkout=1`,
          cancel_url: `${publicAppUrl()}/pricing?product=${encodeURIComponent(product.slug)}&cancelled=1`,
          metadata: {
            businessId: business.id,
            productSlug: product.slug,
            market,
            currency: price.currency || commercialCurrencyForMarket(market),
            termMonths: String(termMonths),
            introOffer: isIntroOffer ? INTRO_OFFER_CODE : "",
            introOfferDiscount: isIntroOffer ? String(monthly) : "0",
            otcWaiver: otcWaiver || "", waivedSetupAmount: otcWaiver ? String(originalSetup) : "0",
            previewId: checkoutRef,
            publicOrder: "1",
            directCheckout: "1",
            affiliateId: affiliateAttribution?.id || "",
            type: "subscription",
            termsVersion: COMMERCIAL_TERMS_VERSION,
            termsAcceptedAt,
          },
          subscription_data: {
            metadata: {
              businessId: business.id,
              productSlug: product.slug,
              previewId: checkoutRef,
              publicOrder: "1",
              directCheckout: "1",
              affiliateId: affiliateAttribution?.id || "",
              termMonths: String(termMonths),
              introOffer: isIntroOffer ? INTRO_OFFER_CODE : "",
              termsVersion: COMMERCIAL_TERMS_VERSION,
              termsAcceptedAt,
            },
          },
        });

        await supabaseAdmin.from("businesses").update({
          admin_notes: `Public pricing checkout ${checkoutRef}; Stripe session ${session.id}. Awaiting payment/account activation.`,
          updated_at: new Date().toISOString(),
        }).eq("id", business.id);

        return res.json({
          success: true,
          url: session.url,
          checkoutRef,
          businessId: business.id,
          dueToday: setup + (isIntroOffer ? 0 : monthly),
          introOfferDiscount: isIntroOffer ? monthly : 0,
          introOffer: isIntroOffer ? INTRO_OFFER_CODE : null,
          monthly,
          setup,
          currency: price.currency || commercialCurrencyForMarket(market),
          termMonths,
        });
      } catch (error: any) {
        console.error("Public plan checkout failed", error?.message || error);
        if (error?.message === "STRIPE_CATALOG_MISMATCH") {
          return res.status(503).json({
            error: "Secure checkout pricing is being verified. Please try again later.",
            code: "STRIPE_CATALOG_MISMATCH",
          });
        }
        return res.status(500).json({ error: "Secure checkout could not be started." });
      }
    },
  );

  app.post(
    "/api/public/preview-checkout",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 3, keyPrefix: "preview-checkout" }),
    rateLimit({
      windowMs: 24 * 60 * 60 * 1000,
      max: 2,
      keyPrefix: "preview-checkout-email",
      key: (req) => String(req.body?.email || getClientIp(req)).trim().toLowerCase(),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        email: EMAIL_SCHEMA,
        productSlug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner"]),
        currency: z.literal("USD").optional().default("USD"),
        referralCode: z.string().trim().max(120).optional().nullable(),
        introOffer: z.literal("FIRST_MONTH_FREE_12M").optional(),
        termsAccepted: z.literal(true),
      }), req, res);
      if (!body) return;

      try {
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .select("id,name,email,phone,business_id,preview_id,raw_fields,status")
          .eq("id", body.leadId)
          .ilike("email", body.email)
          .maybeSingle();
        if (leadError) throw leadError;
        if (!lead || lead.preview_id !== body.previewId) {
          return res.status(403).json({ error: "This preview could not be verified." });
        }

        const previewProfile = lead.raw_fields?.previewProfile || {};
        const businessName = String(
          previewProfile.businessName
          || lead.raw_fields?.businessName
          || lead.name
          || "Website customer",
        ).trim().slice(0, 160);
        const industry = String(
          lead.raw_fields?.industry
          || lead.raw_fields?.service
          || "Professional Services",
        ).trim().slice(0, 160);
        const location = String(previewProfile.location || "").trim().slice(0, 160);

        const market = commercialMarketForCurrency(body.currency);
        const { data: product, error: productError } = await supabaseAdmin
          .from("commercial_products")
          .select("id,slug,name,description,sales_motion,entitlement_plan_slug,active,commercial_market_prices!inner(market,currency,recurring_monthly_price,recurring_setup_fee,minimum_term_months,recurring_stripe_monthly_price_id,recurring_stripe_setup_price_id,recurring_config_status,active)")
          .eq("slug", body.productSlug)
          .eq("active", true)
          .eq("commercial_market_prices.market", market)
          .eq("commercial_market_prices.active", true)
          .maybeSingle();
        if (productError) throw productError;
        const price = product && (Array.isArray(product.commercial_market_prices)
          ? product.commercial_market_prices[0]
          : product.commercial_market_prices);
        if (!product || !price || product.sales_motion !== "self_serve") {
          return res.status(409).json({ error: "This plan is not available for self-serve checkout." });
        }
        if (
          price.recurring_config_status !== "live"
          || Number(price.recurring_monthly_price || 0) <= 0
        ) {
          return res.status(409).json({
            error: "Secure checkout for this plan is not active yet. Your preview and lead details are saved.",
            code: "PREVIEW_CHECKOUT_NOT_LIVE",
          });
        }

        const monthly = Number(price.recurring_monthly_price || 0);
        const otcWaiver=await resolveOtcWaiver(lead.business_id || null);
        const originalSetup=Number(price.recurring_setup_fee || 0);
        const setup=otcWaiver ? 0 : originalSetup;
        const isIntroOffer = false;
        const stripe = await getStripe();
        if (isIntroOffer && !(await isNewIntroOfferCustomer(body.email, stripe, supabaseAdmin))) {
          return res.status(409).json({ error: "This offer is available to new Bennie Studio customers only." });
        }
        const termMonths = isIntroOffer ? INTRO_OFFER_TERM_MONTHS : getMinimumTermMonths({ minimumTermMonths: price.minimum_term_months }, COMMERCIAL_DEFAULT_COMMITMENT_MONTHS);
        const termsAcceptedAt = new Date().toISOString();
        const dueToday = setup + (isIntroOffer ? 0 : monthly);
        const referralCode =
          body.referralCode
          || lead.raw_fields?.referralCode
          || lead.raw_fields?.attribution?.referralCode
          || null;
        const affiliateAttribution = await resolvePlatformAffiliateAttribution(referralCode);

        let businessId = lead.business_id || null;
        if (businessId) {
          const { data: existingBusiness } = await supabaseAdmin
            .from("businesses")
            .select("id,owner_id,lifecycle_stage")
            .eq("id", businessId)
            .maybeSingle();
          if (!existingBusiness || existingBusiness.owner_id) businessId = null;
        }

        if (!businessId) {
          const { data: business, error: businessError } = await supabaseAdmin
            .from("businesses")
            .insert({
              name: businessName,
              owner_id: null,
              plan: product.entitlement_plan_slug || product.slug,
              status: "pending",
              subscription_status: "incomplete",
              industry,
              location: location || null,
              business_nature: String(previewProfile.description || industry).slice(0, 500),
              business_type: "local_service",
              lifecycle_stage: "checkout",
              lifecycle_stage_changed_at: new Date().toISOString(),
              commercial_product_slug: product.slug,
              commercial_market: market,
              commercial_currency: price.currency || "USD",
              commercial_term_months: termMonths,
              referred_by_affiliate_id: affiliateAttribution?.id || null,
              admin_notes: `Created from public preview ${body.previewId}. Awaiting payment/account activation.`,
            })
            .select("id")
            .single();
          if (businessError || !business) throw businessError || new Error("BUSINESS_CREATE_FAILED");
          businessId = business.id;
          await supabaseAdmin.from("leads").update({
            business_id: businessId,
            automation_next_action: "Checkout started from website preview",
          }).eq("id", lead.id);
        } else {
          await supabaseAdmin.from("businesses").update({
            plan: product.entitlement_plan_slug || product.slug,
            status: "pending",
            subscription_status: "incomplete",
            lifecycle_stage: "checkout",
            lifecycle_stage_changed_at: new Date().toISOString(),
            commercial_product_slug: product.slug,
            commercial_market: market,
            commercial_currency: price.currency || "USD",
            commercial_term_months: termMonths,
          }).eq("id", businessId);
        }

        if (affiliateAttribution?.id) {
          await supabaseAdmin
            .from("businesses")
            .update({ referred_by_affiliate_id: affiliateAttribution.id })
            .eq("id", businessId)
            .is("referred_by_affiliate_id", null);
        }

        const { data: existingOrder } = await supabaseAdmin
          .from("orders")
          .select("id,status,stripe_session_id,items")
          .eq("business_id", businessId)
          .eq("customer_email", body.email)
          .eq("status", "pending")
          .contains("items", [{ previewId: body.previewId }])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const orderItems = [{
          type: "managed_website_subscription",
          previewId: body.previewId,
          leadId: lead.id,
          productSlug: product.slug,
          productName: product.name,
          setupFee: setup,
          monthlyPrice: monthly,
          currency: price.currency || "USD",
          minimumTermMonths: termMonths,
          introOffer: isIntroOffer ? INTRO_OFFER_CODE : null,
          discountAmount: isIntroOffer ? monthly : 0,
        }];

        // Do not reuse an order created under different price/commitment terms.
        let orderId = existingOrder?.items?.[0]?.introOffer === (isIntroOffer ? INTRO_OFFER_CODE : null)
          && Number(existingOrder?.items?.[0]?.minimumTermMonths || 0) === termMonths
          ? existingOrder?.id || null : null;
        if (!orderId) {
          const { data: order, error: orderError } = await supabaseAdmin
            .from("orders")
            .insert({
              business_id: businessId,
              customer_name: lead.name || businessName,
              customer_email: body.email,
              total_amount: dueToday,
              status: "pending",
              items: orderItems,
            })
            .select("id")
            .single();
          if (orderError || !order) throw orderError || new Error("ORDER_CREATE_FAILED");
          orderId = order.id;
        }

        // Catalogue amounts are server-side; inline Checkout prices avoid stale immutable Price IDs.
        const lineItems: any[] = [{ price_data: {
          currency: String(price.currency || commercialCurrencyForMarket(market)).toLowerCase(),
          product_data: { name: product.name, description: product.description || undefined },
          unit_amount: Math.round(monthly * 100), recurring: { interval: "month" },
        }, quantity: 1 }];
        if (setup > 0) lineItems.push({ price_data: {
          currency: String(price.currency || commercialCurrencyForMarket(market)).toLowerCase(),
          product_data: { name: `${product.name} setup` },
          unit_amount: Math.round(setup * 100),
        }, quantity: 1 });
        const introCoupon = isIntroOffer ? await createIntroOfferCoupon(stripe, monthly, String(price.currency || "USD"), body.previewId) : null;

        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          payment_method_types: ["card"],
          payment_method_collection: "always",
          billing_address_collection: "required",
          tax_id_collection: { enabled: true },
          customer_email: body.email,
          line_items: lineItems,
          ...(introCoupon ? { discounts: [{ coupon: introCoupon.id }] } : {}),
          success_url: `${publicAppUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}&public_order=1&preview_id=${encodeURIComponent(body.previewId)}`,
          cancel_url: `${publicAppUrl()}/preview-order?cancelled=1`,
          metadata: {
            businessId,
            productSlug: product.slug,
            market,
            currency: price.currency || "USD",
            termMonths: String(termMonths),
            introOffer: isIntroOffer ? INTRO_OFFER_CODE : "",
            introOfferDiscount: isIntroOffer ? String(monthly) : "0",
            otcWaiver: otcWaiver || "", waivedSetupAmount: otcWaiver ? String(originalSetup) : "0",
            orderId,
            leadId: lead.id,
            previewId: body.previewId,
            publicOrder: "1",
            affiliateId: affiliateAttribution?.id || "",
            type: "subscription",
            termsVersion: COMMERCIAL_TERMS_VERSION,
            termsAcceptedAt,
          },
          subscription_data: {
            metadata: {
              businessId,
              productSlug: product.slug,
              orderId,
              leadId: lead.id,
              previewId: body.previewId,
              publicOrder: "1",
              affiliateId: affiliateAttribution?.id || "",
              termMonths: String(termMonths),
              introOffer: isIntroOffer ? INTRO_OFFER_CODE : "",
              termsVersion: COMMERCIAL_TERMS_VERSION,
              termsAcceptedAt,
            },
          },
        });

        await supabaseAdmin.from("orders").update({
          stripe_session_id: session.id,
          updated_at: new Date().toISOString(),
        }).eq("id", orderId);
        await supabaseAdmin.from("leads").update({
          status: lead.status === "won" ? "won" : "qualified",
          automation_next_action: "Complete secure checkout",
          next_follow_up_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          raw_fields: {
            ...(lead.raw_fields || {}),
            introOffer: isIntroOffer ? INTRO_OFFER_CODE : null,
            selectedProduct: product.slug,
            checkoutOrderId: orderId,
            checkoutStartedAt: new Date().toISOString(),
          },
        }).eq("id", lead.id);

        return res.json({
          success: true,
          url: session.url,
          orderId,
          dueToday,
          monthly,
          setup,
          currency: price.currency || "USD",
          termMonths,
        });
      } catch (error: any) {
        console.error("Public preview checkout failed", error?.message || error);
        if (error?.message === "STRIPE_CATALOG_MISMATCH") {
          return res.status(503).json({
            error: "Secure checkout pricing is being verified. Please try again later.",
            code: "STRIPE_CATALOG_MISMATCH",
          });
        }
        return res.status(500).json({ error: "Secure checkout could not be started." });
      }
    },
  );

  app.get(
    "/api/public/preview-checkout/status",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 20, keyPrefix: "preview-checkout-status" }),
    async (req: any, res: any) => {
      const sessionId = String(req.query.session_id || "");
      const previewId = String(req.query.preview_id || "");
      if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || previewId.length < 8 || previewId.length > 160) {
        return res.status(400).json({ error: "Invalid checkout confirmation." });
      }
      try {
        const stripe = await getStripe();
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.metadata?.publicOrder !== "1" || session.metadata?.previewId !== previewId) {
          return res.status(403).json({ error: "Checkout confirmation does not match this preview." });
        }
        const complete = collectedCheckout(session);
        if (!complete) {
          return res.json({ status: session.status || "open", paymentStatus: session.payment_status || "unpaid", complete: false });
        }
        const email = String(session.customer_details?.email || session.customer_email || "").trim().toLowerCase();
        const businessId = String(session.metadata?.businessId || "");
        const orderId = String(session.metadata?.orderId || "");
        if (!EMAIL_SCHEMA.safeParse(email).success || !UUID_SCHEMA.safeParse(businessId).success) {
          return res.status(409).json({ error: "Checkout completed but account activation details are incomplete." });
        }
        const claimToken = createPreviewClaimToken({
          businessId,
          email,
          sessionId,
          previewId,
          exp: Date.now() + 24 * 60 * 60 * 1000,
        });
        return res.json({
          status: "complete",
          paymentStatus: session.payment_status,
          complete: true,
          email,
          businessId,
          orderId: UUID_SCHEMA.safeParse(orderId).success ? orderId : null,
          productSlug: session.metadata?.productSlug || null,
          claimToken,
        });
      } catch (error: any) {
        console.error("Public preview checkout status failed", error?.message || error);
        return res.status(502).json({ error: "Checkout confirmation is temporarily unavailable." });
      }
    },
  );

  app.post(
    "/api/preview-checkout/claim",
    authenticate,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 6,
      keyPrefix: "preview-checkout-claim",
      key: (req: any) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({ claimToken: z.string().trim().min(40).max(4096) }), req, res);
      if (!body) return;
      try {
        const claim = verifyPreviewClaimToken(body.claimToken);
        const userEmail = String(req.user?.email || "").trim().toLowerCase();
        if (!userEmail || userEmail !== String(claim.email).trim().toLowerCase()) {
          return res.status(403).json({ error: "Sign in with the same email used at checkout." });
        }

        const stripe = await getStripe();
        const session = await stripe.checkout.sessions.retrieve(claim.sessionId);
        if (
          !collectedCheckout(session)
          || session.metadata?.businessId !== claim.businessId
          || session.metadata?.previewId !== claim.previewId
          || session.metadata?.publicOrder !== "1"
        ) {
          return res.status(409).json({ error: "This paid order could not be verified." });
        }

        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("id,owner_id,plan,commercial_product_slug,commercial_market,commercial_term_months,stripe_customer_id,stripe_subscription_id,status")
          .eq("id", claim.businessId)
          .maybeSingle();
        if (businessError || !business) return res.status(404).json({ error: "Paid website order not found." });
        if (business.owner_id && business.owner_id !== req.user.id) {
          return res.status(409).json({ error: "This paid website has already been activated by another account." });
        }

        const now = new Date().toISOString();
        const { error: businessUpdateError } = await supabaseAdmin.from("businesses").update({
          owner_id: req.user.id,
          status: "active",
          lifecycle_stage: "onboarding",
          lifecycle_stage_changed_at: now,
          onboarding_started_at: now,
        }).eq("id", business.id);
        if (businessUpdateError) throw businessUpdateError;

        const { error: profileError } = await supabaseAdmin.from("profiles").update({
          business_id: business.id,
          role: "business_admin",
          status: "active",
        }).eq("id", req.user.id);
        if (profileError) throw profileError;

        if (business.stripe_subscription_id) {
          const subscription = await stripe.subscriptions.retrieve(business.stripe_subscription_id) as any;
          const { data: plan } = await supabaseAdmin
            .from("plans")
            .select("id,monthly_credit_limit")
            .eq("slug", business.plan)
            .maybeSingle();
          const termMonths = Number(business.commercial_term_months || COMMERCIAL_DEFAULT_COMMITMENT_MONTHS);
          const startDate = new Date().toISOString().slice(0, 10);
          const minimumEnd = new Date();
          minimumEnd.setUTCMonth(minimumEnd.getUTCMonth() + termMonths);
          const subscriptionRecord = {
            user_id: req.user.id,
            plan_id: plan?.id || null,
            stripe_customer_id: business.stripe_customer_id,
            stripe_subscription_id: business.stripe_subscription_id,
            status: subscription.status || "active",
            current_period_start: subscription.current_period_start ? new Date(subscription.current_period_start * 1000).toISOString() : now,
            current_period_end: subscription.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : now,
            commercial_product_slug: business.commercial_product_slug,
            commercial_market: business.commercial_market || "INTL",
            contract_start_date: startDate,
            minimum_term_months: termMonths,
            minimum_term_end_date: minimumEnd.toISOString().slice(0, 10),
            renewal_state: "active",
            last_payment_status: "paid",
            updated_at: now,
          };
          const { data: existingSubscription } = await supabaseAdmin
            .from("user_subscriptions")
            .select("id")
            .eq("user_id", req.user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (existingSubscription?.id) {
            await supabaseAdmin.from("user_subscriptions").update(subscriptionRecord).eq("id", existingSubscription.id);
          } else {
            await supabaseAdmin.from("user_subscriptions").insert(subscriptionRecord);
          }

          const creditLimit = Number(plan?.monthly_credit_limit || 300);
          const creditRecord = {
            user_id: req.user.id,
            monthly_credit_limit: creditLimit,
            credits_remaining: creditLimit,
            credits_used: 0,
            reset_date: subscription.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : null,
            updated_at: now,
          };
          const { data: existingCredits } = await supabaseAdmin
            .from("ai_credit_balances")
            .select("id")
            .eq("user_id", req.user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (existingCredits?.id) {
            await supabaseAdmin.from("ai_credit_balances").update(creditRecord).eq("id", existingCredits.id);
          } else {
            await supabaseAdmin.from("ai_credit_balances").insert(creditRecord);
          }
        }

        await supabaseAdmin.from("business_lifecycle_events").insert({
          business_id: business.id,
          from_stage: "onboarding",
          to_stage: "onboarding",
          reason: "Paid preview order claimed by authenticated customer",
          metadata: { userId: req.user.id, stripeSessionId: claim.sessionId, previewId: claim.previewId },
        }).then(({ error }) => {
          if (error) console.warn("Preview claim lifecycle event skipped:", error.message);
        });

        return res.json({ success: true, businessId: business.id, redirectTo: "/dashboard/onboarding" });
      } catch (error: any) {
        console.error("Preview order claim failed", error?.message || error);
        const code = String(error?.message || "");
        if (["INVALID_PREVIEW_CLAIM", "EXPIRED_PREVIEW_CLAIM"].includes(code)) {
          return res.status(403).json({ error: "This account activation link has expired or is invalid." });
        }
        return res.status(500).json({ error: "Account activation could not be completed." });
      }
    },
  );

  registerCustomerCheckoutRoutes({
    app,
    authenticate,
    rateLimit,
    getClientIp,
    validateBody,
    UUID_SCHEMA,
    EMAIL_SCHEMA,
    isTestAccountEmail,
    normalizeCommercialMarket,
    supabaseAdmin,
    resolveOtcWaiver,
    COMMERCIAL_DEFAULT_COMMITMENT_MONTHS,
    refreshLaunchFlags,
    getMinimumTermMonths,
    COMMERCIAL_RECURRING_COMMITMENT_MONTHS,
    commercialCurrencyForMarket,
    getStripe,
    COMMERCIAL_TERMS_VERSION,
    publicAppUrl,
    supabase,
    platformSettings,
    safeErrorMessage,
    assertBusinessAdminAccess,
    handleAccessError,
  });

  app.post(
    "/api/create-product-checkout",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "product-checkout" }),
    async (req: any, res: any) => {
    const productCheckoutBody = validateBody(
      z.object({
        productId: UUID_SCHEMA,
        quantity: z.coerce.number().int().min(1).max(99).default(1),
        businessId: UUID_SCHEMA,
        customerEmail: EMAIL_SCHEMA.optional().nullable(),
      }),
      req,
      res,
    );
    if (!productCheckoutBody) return;

    const { productId, quantity, businessId, customerEmail } = productCheckoutBody;

    try {
      await assertBusinessRoleAccess(req.user.id, businessId, {
        customerRoles: ["business_admin", "staff"],
        platformPermissions: ["delivery"],
      });
      const orderEmail = customerEmail || req.user.email;
      if (!orderEmail) return res.status(400).json({ error: "A customer email is required" });
      // 1. Fetch product details from Supabase (to ensure valid price)
      const { data: product, error: productError } = await supabaseAdmin
        .from("products")
        .select("*")
        .eq("id", productId)
        .eq("business_id", businessId)
        .single();

      if (productError || !product) {
        if (
          productError?.code === "PGRST204" ||
          productError?.message.includes("schema cache")
        ) {
          return res.status(400).json({
            error:
              "The product catalog is still initializing. Please wait a moment and try again.",
            code: "TABLE_NOT_FOUND",
          });
        }
        return res.status(404).json({ error: "Product not found" });
      }

      // 2. Create a placeholder order record
      const { data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .insert({
          business_id: businessId,
          total_amount: product.price * quantity,
          status: "pending",
          customer_email: orderEmail,
          items: [
            {
              productId: product.id,
              name: product.name,
              quantity,
              price: product.price,
            },
          ],
        })
        .select()
        .single();

      if (orderError) {
        if (
          orderError.code === "PGRST204" ||
          orderError.message.includes("schema cache") ||
          orderError.message.includes("not found")
        ) {
          return res.status(400).json({
            error:
              "The e-commerce system is still initializing (missing orders table). Please wait a moment and try again.",
            code: "TABLE_NOT_FOUND",
          });
        }
        throw orderError;
      }

      const stripe = await getStripe(businessId);

      const sessionOptions: any = {
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: product.name,
                description: product.description,
                images: product.image_url ? [product.image_url] : [],
              },
              unit_amount: Math.round(product.price * 100),
            },
            quantity,
          },
        ],
        mode: "payment",
        success_url: `${publicAppUrl()}/?success=true&order_id=${order.id}`,
        cancel_url: `${publicAppUrl()}/?canceled=true`,
        metadata: {
          businessId,
          productId,
          orderId: order.id,
          type: "product_sale",
        },
      };

      if (customerEmail) {
        sessionOptions.customer_email = customerEmail;
      }

      const session = await stripe.checkout.sessions.create(sessionOptions);
      res.json({ id: session.id, url: session.url });
    } catch (error: any) {
      console.error("Error creating product checkout:", error);
      res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post(
    "/api/platform/test-stripe",
    authenticate,
    superAdminOnly,
    async (req, res) => {
      try {
        const { secretKey } = req.body;

        let stripe;
        if (secretKey && secretKey.trim()) {
          const trimmedKey = secretKey.trim();

          if (trimmedKey.startsWith("pk_")) {
            return res.status(400).json({
              error:
                "You provided a Publishable Key (pk_...) instead of a Secret Key (sk_...). Please use your Stripe Secret Key.",
            });
          }

          if (!trimmedKey.startsWith("sk_") && !trimmedKey.startsWith("rk_")) {
            return res.status(400).json({
              error:
                'Invalid Stripe Secret Key format. It should start with "sk_" or "rk_".',
            });
          }

          // Test with provided key
          stripe = new Stripe(trimmedKey, {
            apiVersion: "2025-01-27.acacia" as any,
          });
        } else {
          // Fallback to saved/local key
          try {
            stripe = await getStripe();
          } catch (err: any) {
            if (
              err.message === "STRIPE_CONFIG_ERROR" ||
              err.message === "STRIPE_INVALID_KEY_FORMAT"
            ) {
              return res.status(400).json({
                error:
                  'No valid Stripe Secret Key found. Please enter a key starting with "sk_".',
              });
            }
            throw err;
          }
        }

        // Simple call to verify key
        await stripe.balance.retrieve();
        res.json({ success: true, message: "Stripe connection successful!" });
      } catch (error: any) {
        console.error("Stripe test failed:", error);
        let message = "Stripe connection failed";
        let code = "STRIPE_ERROR";

        const errorMsg = error.message || String(error);

        if (error.type === "StripeAuthenticationError") {
          message = "Invalid Stripe API Key. Please check your secret key.";
          code = "STRIPE_INVALID_KEY";
        } else if (
          errorMsg.includes("STRIPE_SECRET_KEY_REQUIRED_BUT_GOT_PUBLISHABLE")
        ) {
          message =
            "You provided a Publishable Key (pk_...) instead of a Secret Key (sk_...). Please use your Stripe Secret Key.";
          code = "STRIPE_INVALID_KEY";
        } else if (errorMsg.includes("STRIPE_INVALID_KEY_FORMAT")) {
          message =
            'Invalid Stripe Secret Key format. Your key should start with "sk_" or "rk_".';
          code = "STRIPE_INVALID_KEY";
        } else if (errorMsg.includes("STRIPE_CONFIG_ERROR")) {
          message = "Stripe is not configured.";
          code = "STRIPE_CONFIG_MISSING";
        }

        res.status(400).json({
          error: message,
          code,
          details: errorMsg,
        });
      }
    },
  );

  registerCustomerCheckoutStatusRoutes({
    app,
    authenticate,
    rateLimit,
    getClientIp,
    uuidSchema: UUID_SCHEMA,
    getStripe,
    assertBusinessAdminAccess,
    handleAccessError,
  });

  registerCustomerApprovalRoutes({
    app,
    authenticate,
    uuidSchema: UUID_SCHEMA,
    validateBody,
    assertBusinessRoleAccess,
    supabaseAdmin,
    handleAccessError,
    publicAppUrl,
    canTransitionLifecycle,
    salesRecordId,
  });

  registerLaunchReadinessRoutes({
    app,
    authenticate,
    uuidSchema: UUID_SCHEMA,
    assertBusinessRoleAccess,
    supabaseAdmin,
    handleAccessError,
    normalizeDomainInput,
    publicAppUrl,
    fetchAuditResource,
    runFinalLaunchCrawler,
  });

  registerWebsiteHealthRoutes({
    app,
    authenticate,
    rateLimit,
    getClientIp,
    uuidSchema: UUID_SCHEMA,
    assertBusinessRoleAccess,
    supabaseAdmin,
    handleAccessError,
    normalizeDomainInput,
    publicAppUrl,
    fetchAuditResource,
    safeErrorMessage,
  });

  registerCustomerOnboardingCompletionRoutes({
    app,
    authenticate,
    rateLimit,
    getClientIp,
    validateBody,
    uuidSchema: UUID_SCHEMA,
    assertBusinessAdminAccess,
    supabaseAdmin,
    handleAccessError,
  });

  registerCustomerBillingPortalRoutes({
    app,
    authenticate,
    rateLimit,
    getClientIp,
    validateBody,
    uuidSchema: UUID_SCHEMA,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    getStripe,
    publicAppUrl,
    safeErrorMessage,
  });

  app.get(
    "/api/platform/ai-usage",
    authenticate,
    superAdminOnly,
    async (req, res) => {
      try {
        const { data } = await supabaseAdmin
          .from("settings")
          .select("content")
          .eq("id", "ai_metrics")
          .maybeSingle();
        res.json({
          success: true,
          data: data?.content || { totalGenerations: 0, estimatedCost: 0 },
        });
      } catch (error: any) {
        res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get(
    "/api/platform/traffic-metrics",
    authenticate,
    superAdminOnly,
    async (req, res) => {
      try {
        const requestedDays = parseInt(req.query.days as string) || 30;
        const days = Math.min(90, Math.max(1, requestedDays));
        const since = new Date();
        since.setDate(since.getDate() - days);
        const sinceIso = since.toISOString();

        const fetchAllRows = async (buildQuery: (from: number, to: number) => any) => {
          const rows: any[] = [];
          const pageSize = 1000;
          for (let from = 0; ; from += pageSize) {
            const { data, error } = await buildQuery(from, from + pageSize - 1);
            if (error) throw error;
            const page = data || [];
            rows.push(...page);
            if (page.length < pageSize) break;
          }
          return rows;
        };

        const [
          pageViewsResult,
          trackingEventsResult,
          profilesResult,
          businessesResult,
          leadsResult,
        ] = await Promise.allSettled([
          fetchAllRows((from, to) => supabaseAdmin
            .from("page_views")
            .select("visitor_id, session_id, page_path, referrer, created_at")
            .gte("created_at", sinceIso)
            .order("created_at", { ascending: false })
            .range(from, to)),
          fetchAllRows((from, to) => supabaseAdmin
            .from("tracking_events")
            .select("event_type, source_platform, source_page, metadata, created_at")
            .gte("created_at", sinceIso)
            .order("created_at", { ascending: false })
            .range(from, to)),
          fetchAllRows((from, to) => supabaseAdmin
            .from("profiles")
            .select("id, created_at")
            .gte("created_at", sinceIso)
            .order("created_at", { ascending: false })
            .range(from, to)),
          fetchAllRows((from, to) => supabaseAdmin
            .from("businesses")
            .select("id, created_at")
            .gte("created_at", sinceIso)
            .order("created_at", { ascending: false })
            .range(from, to)),
          fetchAllRows((from, to) => supabaseAdmin
            .from("leads")
            .select("id, source, status, visitor_id, created_at")
            .gte("created_at", sinceIso)
            .order("created_at", { ascending: false })
            .range(from, to)),
        ]);

        const unwrapRows = <T = any>(result: PromiseSettledResult<any>): T[] => {
          if (result.status !== "fulfilled") return [];
          if (Array.isArray(result.value)) return result.value;
          if (result.value?.error) {
            console.warn("Traffic metric source unavailable:", result.value.error.message);
            return [];
          }
          return result.value?.data || [];
        };

        const pageViews = unwrapRows<any>(pageViewsResult);
        const trackingEvents = unwrapRows<any>(trackingEventsResult);
        const profiles = unwrapRows<any>(profilesResult);
        const businesses = unwrapRows<any>(businessesResult);
        const leads = unwrapRows<any>(leadsResult);
        const clickEventPattern = /(click|cta|whatsapp|call|email|booking|quote|checkout|form_submit|appointment)/i;
        const clickEvents = trackingEvents.filter((event) =>
          clickEventPattern.test(String(event.event_type || "")),
        );
        const actualPageViews = pageViews.filter((view) => !String(view.page_path || "").includes(":"));
        const aggregate = summarizePlatformTraffic({ pageViews: actualPageViews, trackingEvents, profiles, businesses, leads });

        const topPages = Object.entries(
          actualPageViews.reduce((acc: Record<string, number>, view) => {
            const path = String(view.page_path || "/");
            acc[path] = (acc[path] || 0) + 1;
            return acc;
          }, {}),
        )
          .map(([path, count]) => ({ path, count }))
          .sort((a, b) => Number(b.count) - Number(a.count));

        const utcToday = new Date();
        const utcMidnight = Date.UTC(utcToday.getUTCFullYear(), utcToday.getUTCMonth(), utcToday.getUTCDate());
        const dateKeys = Array.from({ length: days }, (_, index) =>
          new Date(utcMidnight - (days - 1 - index) * 86400000).toISOString().slice(0, 10),
        );
        const trend = dateKeys.map((date) => {
          const views = actualPageViews.filter((view) => String(view.created_at || "").startsWith(date));
          const dailyVisitors = new Set(views.map((view) => view.visitor_id).filter(Boolean));
          const clicks = clickEvents.filter((event) => String(event.created_at || "").startsWith(date)).length;
          const signups = profiles.filter((profile) => String(profile.created_at || "").startsWith(date)).length;
          return { date, views: views.length, uniques: dailyVisitors.size, clicks, registrations: signups };
        });

        const normalizeSource = (referrer?: string | null) => {
          if (!referrer) return "Direct / unknown";
          try {
            const host = new URL(referrer).hostname.replace(/^www\./, "");
            return host || "Direct / unknown";
          } catch {
            return String(referrer).slice(0, 60) || "Direct / unknown";
          }
        };
        const sources = Object.entries(
          actualPageViews.reduce((acc: Record<string, number>, view) => {
            const source = normalizeSource(view.referrer);
            acc[source] = (acc[source] || 0) + 1;
            return acc;
          }, {}),
        )
          .map(([source, count]) => ({ source, count }))
          .sort((a, b) => Number(b.count) - Number(a.count))
          .slice(0, 8);

        const recentEvents = trackingEvents.slice(0, 12).map((event) => ({
          eventType: event.event_type || "event",
          sourcePage: event.source_page || event.metadata?.pagePath || "/",
          label: event.metadata?.label || event.metadata?.buttonLabel || event.event_type || "Event",
          createdAt: event.created_at,
        }));

        res.json({
          success: true,
          aggregate,
          topPages,
          trend,
          sources,
          recentEvents,
        });
      } catch (error: any) {
        console.error("Traffic metrics error:", error);
        res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.get(
    "/api/platform/mrr-metrics",
    authenticate,
    superAdminOnly,
    async (req, res) => {
      try {
        const stripe = await getStripe();

        // Fetch all active subscriptions
        // Note: For very large accounts, you'd need pagination
        const subscriptions = await stripe.subscriptions.list({
          status: "active",
          limit: 100,
          expand: ["data.customer"],
        });

        let mrr = 0;
        let activeCustomers = 0;
        let chartData: any[] = [];

        // Simplified MRR calculation: Sum of all active subscription items
        subscriptions.data.forEach((sub) => {
          sub.items.data.forEach((item) => {
            const amount = item.price.unit_amount || 0;
            const quantity = item.quantity || 1;
            const interval = item.price.recurring?.interval;
            const intervalCount = item.price.recurring?.interval_count || 1;

            let monthlyAmount = (amount * quantity) / 100; // to dollars

            if (interval === "year") {
              monthlyAmount = monthlyAmount / 12;
            } else if (interval === "week") {
              monthlyAmount = monthlyAmount * 4;
            } else if (interval === "month" && intervalCount > 1) {
              monthlyAmount = monthlyAmount / intervalCount;
            }

            mrr += monthlyAmount;
          });
          activeCustomers++;
        });

        chartData = [{ name: new Date().toLocaleString("en", { month: "short" }), mrr: Math.round(mrr), subscriptions: activeCustomers }];

        res.json({
          success: true,
          data: {
            mrr: Math.round(mrr),
            activeCustomers,
            averageRevenuePerUser:
              activeCustomers > 0 ? Math.round(mrr / activeCustomers) : 0,
            growthRate: null,
            hasGrowthData: false,
            chartData,
            isLive: true,
          },
        });
      } catch (error: any) {
        // Fallback: Calculate metrics from the actual business database when Stripe is not configured
        // CRITICAL: We use supabaseAdmin here to bypass RLS and get platform-wide metrics for the Super Admin
        try {
          const { data: activeBusinesses } = await supabaseAdmin
            .from("businesses")
            .select("plan, subscription_status, commercial_product_slug, commercial_market")
            .eq("status", "active");

          const { data: currentPrices } = await supabaseAdmin
            .from("commercial_market_prices")
            .select("product_id, market, monthly_price, commercial_products!inner(slug)")
            .eq("active", true);
          const currentPriceMap: Record<string, number> = {};
          (currentPrices || []).forEach((entry: any) => {
            const slug = entry.commercial_products?.slug;
            if (slug && entry.market && Number(entry.monthly_price) > 0) currentPriceMap[`${slug}:${entry.market}`] = Number(entry.monthly_price);
          });

          // Get plan pricing from settings or default constants
          const { data: plansData } = await supabaseAdmin
            .from("settings")
            .select("content")
            .eq("id", "plans")
            .maybeSingle();

          const planDefinitions = plansData?.content?.pricing || [];

          // Create a lookup for numeric prices
          const priceMap: Record<string, number> = {};
          planDefinitions.forEach((p: any) => {
            const numericPrice = parseInt(p.price.replace(/[^0-9]/g, "")) || 0;
            priceMap[p.id] = numericPrice;
          });

          let calculatedMrr = 0;
          let activeCustomersCount = 0;

          (activeBusinesses || []).forEach((biz) => {
            if (biz.subscription_status === "active") {
              calculatedMrr += biz.commercial_product_slug
                ? currentPriceMap[`${biz.commercial_product_slug}:${biz.commercial_market || "INTL"}`] || 0
                : priceMap[biz.plan] || 0;
              activeCustomersCount++;
            }
          });
          const chartData = [{ name: new Date().toLocaleString("en", { month: "short" }), mrr: calculatedMrr, subscriptions: activeCustomersCount }];

          res.json({
            success: true,
            data: {
              mrr: calculatedMrr,
              activeCustomers: activeCustomersCount,
              averageRevenuePerUser:
                activeCustomersCount > 0
                  ? Math.round(calculatedMrr / activeCustomersCount)
                  : 0,
              growthRate: 0,
              hasGrowthData: false,
              chartData,
              isLive: false,
              source: "database",
            },
          });
        } catch (fallbackError) {
          console.error("Final fallback failed:", fallbackError);
          res.json({
            success: true,
            data: {
              mrr: 0,
              activeCustomers: 0,
              averageRevenuePerUser: 0,
              growthRate: 0,
              chartData: [],
              isLive: false,
            },
          });
        }
      }
    },
  );

  registerPublicLeadCaptureRoutes({
    app,
    rateLimit,
    validateBody,
    z,
    UUID_SCHEMA,
    TEXT_SCHEMA,
    EMAIL_SCHEMA,
    OPTIONAL_TEXT_SCHEMA,
    supabaseAdmin,
    choosePrimaryWebsite,
    normalizeAffiliateReferralCode,
    sendConfiguredEmail,
  });
  registerCustomerLeadRoutes({
    app,
    authenticate,
    rateLimit,
    validateBody,
    z,
    UUID_SCHEMA,
    TEXT_SCHEMA,
    EMAIL_SCHEMA,
    supabaseAdmin,
    assertBusinessRoleAccess,
    handleAccessError,
  });

  registerPublicLeadInteractionRoutes({
    app,
    rateLimit,
    validateBody,
    z,
    UUID_SCHEMA,
    OPTIONAL_TEXT_SCHEMA,
    supabaseAdmin,
    choosePrimaryWebsite,
  });
  registerCustomerAppointmentRoutes({
    app,
    authenticate,
    rateLimit,
    validateBody,
    z,
    UUID_SCHEMA,
    TEXT_SCHEMA,
    EMAIL_SCHEMA,
    supabaseAdmin,
    assertBusinessRoleAccess,
    handleAccessError,
  });

  app.get(["/api/health-check", "/api/health"], async (_req, res) => {
    res.set("Cache-Control", "no-store");
    const timestamp = new Date().toISOString();
    if (process.env.E2E_TEST === "true") {
      return res.status(200).json({ status: "ok", timestamp, dependencies: { supabase: "test-fixture" } });
    }
    if (serverSupabaseEnvironment.missing.length > 0) {
      return res.status(503).json({
        status: "degraded",
        code: "SUPABASE_CONFIGURATION_MISSING",
        missingEnvironment: serverSupabaseEnvironment.missing,
        timestamp,
      });
    }
    if (serverSupabaseEnvironment.invalid.length > 0) {
      return res.status(503).json({
        status: "degraded",
        code: "SUPABASE_CONFIGURATION_INVALID",
        invalidEnvironment: serverSupabaseEnvironment.invalid,
        timestamp,
      });
    }

    try {
      const { error } = await supabaseAdmin
        .from("settings")
        .select("id")
        .limit(1)
        .abortSignal(AbortSignal.timeout(4000));
      if (error) throw error;
      return res.status(200).json({ status: "ok", timestamp, dependencies: { supabase: "ok" } });
    } catch (error: any) {
      const safeErrorMessage = String(error?.message || "").toLowerCase();
      const credentialsRejected = [401, 403].includes(Number(error?.status || error?.statusCode)) ||
        /invalid api key|invalid jwt|invalid token/.test(safeErrorMessage);
      structuredLog("error", "health_check_supabase_not_ready", {
        dependency: "supabase",
        errorCode: typeof error?.code === "string" ? error.code : "unknown",
        status: Number.isInteger(error?.status) ? error.status : undefined,
      });
      return res.status(503).json({
        status: "degraded",
        code: credentialsRejected ? "SUPABASE_CREDENTIALS_REJECTED" : "SUPABASE_UNAVAILABLE",
        dependency: "supabase",
        timestamp,
      });
    }
  });

  registerSystemStatusRoutes({ app, authenticate, supabaseAdmin });

  registerDashboardSummaryRoutes({ app, authenticate, supabaseAdmin, safeErrorMessage });

  // Affiliate Endpoints
  app.post("/api/affiliate/track-click", async (req, res) => {
    try {
      const referralCode = String(req.body?.referralCode || "").trim();
      const visitorId = String(req.body?.visitorId || "").trim();
      const sourceUrl = String(req.body?.sourceUrl || "").slice(0, 1000);

      if (!referralCode) {
        return res.status(400).json({ error: "Referral code is required" });
      }

      const affiliate = await resolvePlatformAffiliateAttribution(referralCode);

      if (!affiliate) {
        return res.status(404).json({ error: "Affiliate code not found" });
      }

      if (visitorId) {
        const { data: existingClick } = await supabaseAdmin
          .from("affiliate_referrals")
          .select("id")
          .eq("affiliate_id", affiliate.id)
          .eq("event_type", "click")
          .eq("visitor_id", visitorId)
          .maybeSingle();

        if (existingClick) {
          return res.json({ success: true, deduped: true });
        }
      }

      await supabaseAdmin.from("affiliate_referrals").insert({
        affiliate_id: affiliate.id,
        status: "pending",
        event_type: "click",
        source_url: sourceUrl || null,
        visitor_id: visitorId || null,
        commission_status: "pending",
        metadata: {
          userAgent: req.headers["user-agent"] || null,
          referer: req.headers.referer || null,
        },
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post(
    "/api/affiliate/request-payout",
    authenticate,
    async (req: any, res) => {
      const parsed = z.object({ affiliateId: UUID_SCHEMA.optional() }).strict().safeParse(req.body || {});
      if (!parsed.success) return res.status(400).json({ error: "Invalid payout request." });
      try {
        let affiliateQuery = supabaseAdmin
          .from("affiliates")
          .select("id,uid,business_id,status")
          .eq("uid", req.user.id);
        affiliateQuery = parsed.data.affiliateId
          ? affiliateQuery.eq("id", parsed.data.affiliateId)
          : affiliateQuery.is("business_id", null);

        const { data: affiliate, error: affiliateError } = await affiliateQuery.maybeSingle();
        if (affiliateError) throw affiliateError;
        if (!affiliate) return res.status(404).json({ error: "Affiliate record not found" });

        const { data, error } = await supabaseAdmin.rpc("request_affiliate_payout", {
          p_affiliate_id: affiliate.id,
          p_user_id: req.user.id,
        });
        if (error) {
          const message = String(error.message || "");
          if (message.includes("AFFILIATE_NOT_ACTIVE")) return res.status(403).json({ error: "Affiliate account is not active." });
          if (message.includes("PAYOUT_METHOD_REQUIRED")) return res.status(409).json({ error: "Add a payout method before requesting payment." });
          if (message.includes("PAYOUT_ALREADY_PENDING")) return res.status(409).json({ error: "A payout request is already pending." });
          if (message.includes("PAYOUT_MINIMUM_NOT_MET")) return res.status(400).json({ error: "Your available earnings have not reached the payout minimum." });
          throw error;
        }

        const payout = Array.isArray(data) ? data[0] : data;
        return res.json({
          success: true,
          payoutId: payout?.payout_id || null,
          amount: Number(payout?.amount || 0),
        });
      } catch (error: any) {
        console.error("Affiliate payout request failed:", error?.message || error);
        return res.status(500).json({ error: "Payout request could not be completed." });
      }
    },
  );

  // STRIPE CONNECT ROUTES (Single Click Integration)
  app.get(
    "/api/stripe/connect/:businessId",
    authenticate,
    async (req: any, res) => {
      const { businessId } = req.params;
      const clientId =
        (platformSettings?.stripeConnectClientId?.trim() || "") ||
        (process.env.STRIPE_CONNECT_CLIENT_ID?.trim() || "");

      if (!clientId || clientId.startsWith("TODO") || clientId === "") {
        return res.status(400).json({
          error: "Stripe Connect is not configured on this platform. Super Admins must set the 'Connect Client ID' in Platform Settings.",
          isConfigError: true
        });
      }

      const platformSecretKey = process.env.STRIPE_SECRET_KEY;
      if (!platformSecretKey || !platformSecretKey.startsWith("sk_")) {
         return res.status(400).json({
          error: "Platform Stripe Secret Key is not configured. Connect integration requires a valid platform secret key.",
          isConfigError: true
        });
      }

      try {
        await assertBusinessAdminAccess(req.user.id, businessId);
      } catch (err: any) {
        return handleAccessError(res, err);
      }

      const state = signStatePayload({
        businessId,
        userId: req.user.id,
        createdAt: Date.now(),
      });
      const redirectUri = `${publicAppUrl()}/api/stripe/callback`;

      const stripeUrl = `https://connect.stripe.com/oauth/authorize?response_type=code&client_id=${clientId}&scope=read_write&state=${state}&redirect_uri=${redirectUri}`;

      res.json({ url: stripeUrl });
    },
  );

  app.get("/api/stripe/callback", async (req: any, res) => {
    const { code, state } = req.query;

    if (!code || !state) {
      return res.redirect("/dashboard/settings?error=missing_parameters");
    }

    try {
      const decodedState = verifyStatePayload(state as string);
      const { businessId, userId } = decodedState;
      await assertBusinessAdminAccess(userId, businessId);

      const stripe = await getStripe();
      const response = await stripe.oauth.token({
        grant_type: "authorization_code",
        code: code as string,
      });

      const connectedAccountId = response.stripe_user_id;

      if (connectedAccountId) {
        // Use supabaseAdmin to bypass RLS for this update
        await supabaseAdmin
          .from("businesses")
          .update({
            stripe_connected_account_id: connectedAccountId,
            // Clear manual keys if they exist to prefer Connect
            stripe_secret_key: null,
            stripe_publishable_key: null,
          })
          .eq("id", businessId);

        res.redirect("/dashboard/settings?success=stripe_connected");
      } else {
        res.redirect("/dashboard/settings?error=connection_failed");
      }
    } catch (error: any) {
      console.error("Stripe Connect error:", error);
      res.redirect(
        `/dashboard/settings?error=${encodeURIComponent(error.message)}`,
      );
    }
  });

  registerLeadWebhookRoutes({ app, rateLimit, validateBody, z, TEXT_SCHEMA, EMAIL_SCHEMA, OPTIONAL_TEXT_SCHEMA, supabaseAdmin });

  registerCustomDomainResolveRoutes(app, supabaseAdmin, { cache: redis, rateLimit });

  app.post("/api/custom-domain/verify", authenticate, async (req: any, res) => {
    const body = validateBody(
      z.object({
        businessId: z.string().uuid(),
        domain: z.string().trim().min(4).max(253),
      }),
      req,
      res,
    );
    if (!body) return;

    const domain = normalizeDomainInput(body.domain);
    if (!isValidCustomDomain(domain)) {
      return res.status(400).json({
        error: "Enter a valid custom domain, such as example.com or www.example.com.",
      });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId, ["delivery"]);

      const candidates = getDomainLookupCandidates(domain);
      const { data: existingBusinesses, error: existingError } = await supabaseAdmin
        .from("businesses")
        .select("id, custom_domain")
        .in("custom_domain", candidates);

      if (existingError) throw existingError;

      const conflict = (existingBusinesses || []).find(
        (item: any) => item.id !== body.businessId && candidates.includes(normalizeDomainInput(item.custom_domain || "")),
      );
      if (conflict) {
        return res.status(409).json({
          error: "This domain is already connected to another business.",
        });
      }

      if(process.env.MULTI_SITE_DRAFT_LIFECYCLE==="true"){
        const {data:claimed,error:ce}=await supabaseAdmin.from("websites").select("id").in("custom_domain",candidates).eq("is_primary",false).limit(1);
        if(ce)throw ce;if(claimed?.length)return res.status(409).json({error:"This domain is reserved by an independent website."});
      }
      const vercelDomain = await ensureVercelProjectDomain(domain).catch((error: any) => ({
        configured: isVercelDomainsConfigured(),
        error: error?.message || "Vercel domain sync failed",
        status: error?.status || 500,
        instructions: getVercelDnsInstructions(domain),
      }));
      const dnsResult = await checkDomainDns(domain);
      const sslIssued = dnsResult.dnsDetected ? await checkHttpsIssued(domain) : false;
      const customDomainStatus = !dnsResult.dnsDetected
        ? "dns_pending"
        : sslIssued
          ? "connected"
          : "ssl_pending";
      const sslStatus = !dnsResult.dnsDetected ? "not_connected" : sslIssued ? "issued" : "pending";
      const now = new Date().toISOString();
      const customDomainError =
        (vercelDomain as any)?.error ||
        dnsResult.error ||
        (!dnsResult.dnsDetected
          ? "DNS record not detected yet. Update your DNS records and check again."
          : !sslIssued
            ? "DNS was detected. SSL may still be issuing or the domain may need hosting approval."
            : null);

      const { data: updatedBusiness, error: updateError } = await supabaseAdmin
        .from("businesses")
        .update({
          custom_domain: domain,
          custom_domain_status: customDomainStatus,
          custom_domain_permission_confirmed: true,
          custom_domain_suspended: false,
          custom_domain_verified_at: customDomainStatus === "connected" ? now : null,
          custom_domain_last_checked_at: now,
          custom_domain_error: customDomainError,
          ssl_status: sslStatus,
          ssl_checked_at: now,
          domain_dns_records: dnsResult.records,
        })
        .eq("id", body.businessId)
        .select("custom_domain, custom_domain_status, custom_domain_verified_at, custom_domain_last_checked_at, custom_domain_error, ssl_status, ssl_checked_at, domain_dns_records")
        .single();

      if (updateError) throw updateError;

      res.json({
        success: true,
        customDomain: updatedBusiness.custom_domain,
        customDomainStatus: updatedBusiness.custom_domain_status,
        customDomainVerifiedAt: updatedBusiness.custom_domain_verified_at,
        customDomainLastCheckedAt: updatedBusiness.custom_domain_last_checked_at,
        customDomainError: updatedBusiness.custom_domain_error,
        sslStatus: updatedBusiness.ssl_status,
        sslCheckedAt: updatedBusiness.ssl_checked_at,
        domainDnsRecords: updatedBusiness.domain_dns_records || [],
        vercelDomain,
      });
    } catch (error: any) {
      console.error("Custom domain verify error:", error);
      if (
        error?.message === "BUSINESS_ID_REQUIRED" ||
        error?.message === "BUSINESS_NOT_FOUND" ||
        error?.message === "PROFILE_NOT_FOUND" ||
        error?.message === "ACCOUNT_DISABLED" ||
        error?.message === "FORBIDDEN_BUSINESS_ACCESS"
      ) {
        return handleAccessError(res, error);
      }
      res.status(500).json({
        error:
          error?.message?.includes("custom_domain_status") ||
          error?.message?.includes("domain_dns_records")
            ? "Apply the latest Supabase migration before using custom domain checks."
            : safeErrorMessage(error),
      });
    }
  });

  app.delete("/api/custom-domain/vercel", authenticate, async (req: any, res) => {
    const body = validateBody(
      z.object({
        businessId: z.string().uuid(),
        domain: z.string().trim().min(4).max(253),
      }),
      req,
      res,
    );
    if (!body) return;

    const domain = normalizeDomainInput(body.domain);
    if (!isValidCustomDomain(domain)) {
      return res.status(400).json({ error: "Enter a valid custom domain." });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId, ["delivery"]);
      const {data:assigned,error:assignmentError}=await supabaseAdmin.from("businesses").select("custom_domain").eq("id",body.businessId).single();
      if(assignmentError)throw assignmentError;
      if(normalizeDomainInput(assigned?.custom_domain||"")!==domain)return res.status(409).json({error:"Domain is not assigned to this business."});
      if (isVercelDomainsConfigured()) {
        await removeVercelProjectDomain(domain).catch((error: any) => {
          if (Number(error?.status) !== 404) throw error;
        });
      }
      const { error: updateError } = await supabaseAdmin
        .from("businesses")
        .update({
          custom_domain: null,
          custom_domain_status: "not_connected",
          custom_domain_permission_confirmed: false,
          custom_domain_verified_at: null,
          custom_domain_last_checked_at: new Date().toISOString(),
          custom_domain_error: null,
          ssl_status: "not_connected",
          ssl_checked_at: new Date().toISOString(),
          domain_dns_records: [],
        })
        .eq("id", body.businessId).eq("custom_domain",assigned.custom_domain);
      if (updateError) throw updateError;
      res.json({ success: true });
    } catch (error: any) {
      console.error("Custom domain Vercel removal error:", error);
      if (
        error?.message === "BUSINESS_ID_REQUIRED" ||
        error?.message === "BUSINESS_NOT_FOUND" ||
        error?.message === "PROFILE_NOT_FOUND" ||
        error?.message === "ACCOUNT_DISABLED" ||
        error?.message === "FORBIDDEN_BUSINESS_ACCESS"
      ) {
        return handleAccessError(res, error);
      }
      res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  // API 404 Catch-all (to prevent HTML responses for API errors)
  app.all("/api/*", (req, res, next) => {
    // If we've reached here, no other /api route matched
    res.status(404).json({
      error: "API endpoint not found",
      method: req.method,
      path: req.path,
    });
  });

  // Global Error Handler
  app.use((err: any, req: any, res: any, next: any) => {
    captureServerError(err, {
      requestId: req.requestId || "unknown",
      method: req.method,
      path: req.originalUrl?.split("?")[0] || req.path,
      statusCode: err.status || err.statusCode || 500,
    });

    // If headers already sent, delegate to default express error handler
    if (res.headersSent) {
      return next(err);
    }

    const status = err.status || err.statusCode || 500;
    const isPortfolioLead = req.path === "/api/portfolio-leads";
    if (isPortfolioLead && (err.type === "entity.parse.failed" || status === 413)) {
      return res.status(status === 413 ? 400 : 400).json({ error: status === 413 ? "Request body is too large" : "Malformed JSON body" });
    }
    res.status(status).json({
      error: status >= 500 ? "Internal Server Error" : err.name || "Request Error",
      message: process.env.NODE_ENV === "development" ? err.message || "An unexpected error occurred on the server." : status >= 500 ? "The request could not be completed. Please retry or contact support with the request ID." : safeErrorMessage(err),
      requestId: req.requestId || null,
      ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}),
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // On Vercel, static files are handled by the platform via rewrites in vercel.json
    // But we keep this for other production environments (like Cloud Run)
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Only listen if not on Vercel
  if (!process.env.VERCEL) {
    app.listen(PORT, HOST, () => {
      const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
      structuredLog("info", "server_started", { host: displayHost, port: PORT });
    });
  }
}

// Initial start logic
startServer().catch(err => {
  captureServerError(err, { phase: "server_start" });
  process.exit(1);
});

// Export for Vercel
export default app;


// Vercel must leave webhook request streams untouched for signature verification.
export const config = { api: { bodyParser: false } };
