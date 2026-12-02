import { createWebsiteAuditService } from "../server/websiteAuditService.js";
import { createAuditJobService } from "../server/auditJobService.js";
import { registerPreviewIntakeRoutes } from "../server/previewIntakeRoutes.js";
import { registerPublicCheckoutRoutes } from "../server/publicCheckoutRoutes.js";
import { registerSalesExecutionRoutes, registerSalesAdministrationRoutes } from "../server/salesAutomationRoutes.js";
import { registerStripeWebhookRoutes } from "../server/stripeWebhookRoutes.js";
import { registerPublicFunnelRoutes } from "../server/publicFunnelRoutes.js";
import { registerFinanceRoutes } from "../server/financeRoutes.js";
import { createBusinessAccess } from "../server/businessAccess.js";
import { createAuthenticateRequest } from "../server/authenticateRequest.js";
import { getPilotRelease, registerCommercialReleaseRoutes } from "../server/commercialReleaseRoutes.js";
import { registerStripeConnectRoutes } from "../server/stripeConnectRoutes.js";
import { registerOtcWaiverRoutes } from "../server/otcWaiverRoutes.js";
import { registerAdminContractRoutes } from "../server/adminContractRoutes.js";
import { proposalExpired, proposalCharge, quoteSignature, approvedPilot, proposalCanShare, proposalPaymentMatches, nextPilotStage } from "../server/commercialProposal.js";
import { registerCustomDomainResolveRoutes } from "../server/customDomainResolveRoutes.js";
import { choosePrimaryWebsite } from "../src/lib/primaryWebsite.js";
import { registerWebsiteAddonRoutes } from "../server/websiteAddonRoutes.js";
import { registerInternalRoleTestRoutes } from "../server/internalRoleTestRoutes.js";
import { registerInternalAiDraftRoutes } from "../server/internalAiDraftRoutes.js";
import { registerCustomerSubscriptionRoutes } from "../server/customerSubscriptionRoutes.js";
import { registerCustomerAiGenerationRoutes } from "../server/customerAiGenerationRoutes.js";
import { registerCustomerAiUsageRoutes } from "../server/customerAiUsageRoutes.js";
import { createAiAccessGuard } from "../server/aiAccessGuard.js";
import { registerSeoAdminRoutes } from "../server/seo/adminRoutes.js";
import { registerSeoCustomerRoutes } from "../server/seo/customerRoutes.js";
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
import { createFinanceTransactionWriter } from "../server/financeTransactionWriter.js";
import { registerAdminCatalogueReadRoutes, registerAdminCataloguePricingRoutes } from "../server/adminCommercialCatalogueRoutes.js";
import { defaultApiCachePolicy } from "../server/apiCachePolicy.js";
import { registerWebsitePortfolioRoutes } from "../server/websitePortfolioRoutes.js";
import { registerPrimaryCustomDomainRoutes } from "../server/primaryCustomDomainRoutes.js";
import { fetchPublishedPreviewContent, isPreviewPublicRead } from "../server/previewPublicContent.js";
import { registerPlatformLeadRoutes } from "../server/platformLeadRoutes.js";
import { registerPublicPreviewPublisherRoutes } from "../server/publicPreviewPublisherRoutes.js";
import { registerPublicProspectPreviewRoutes } from "../server/publicProspectPreviewRoutes.js";
import express from "express";
import compression from "compression";
import cors from "cors";
import path from "path";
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
import { normalizeWebsiteAuditResult } from "../src/lib/websiteAudit.js";
import { getPlatformHosts, normalizeDomainInput } from "../src/lib/tenantDomains.js";
import { auditReportPath, createAuditShareCode } from "../server/auditShareLinks.js";
import { completeAsyncJob, createAsyncJob, getAsyncJob, getReadableAsyncJob, getJobWorkerSecret, publishJobToQstash } from "../server/jobQueue.js";
import {
  captureServerError,
  initServerObservability,
  requestLogger,
  structuredLog,
} from "../server/observability.js";
import { loadSeoWorkspace, resolveSeoAccess } from "../server/seo/service.js";
import { registerPublicPortfolioLeadRoutes } from "../server/publicPortfolioLeadRoutes.js";
import { registerPublicCallBookingRoutes } from "../server/publicCallBookingRoutes.js";
import {
  buildAvailableSalesCallSlots,
  isAllowedSalesCallSlot,
  SALES_CALL_DURATION_MINUTES,
  SALES_CALL_TIMEZONE,
} from "../server/salesCallSlots.js";
import { canTransitionLifecycle } from "../src/lib/operatingSystem.js";
import { buildInboundLeadSnapshot } from "../server/leadGeneration.js";
import { canManageSalesOperations, isSalesSuppressed, exactEmailPattern, normalizeSalesEmail, recordSalesDeliveryEvent, recordSalesReply, runSalesDelivery, salesRecordId, suppressSalesRecipient } from "../server/salesOperations.js";
import { registerOutreachCompletionRoutes } from "../server/outreachCompletionRoutes.js";
import { registerProspectConsentImportRoutes } from "../server/prospectConsentImportRoutes.js";
import { registerProspectLifecycleRoutes } from "../server/prospectLifecycleRoutes.js";
import { registerProspectImportRoutes } from "../server/prospectImportRoutes.js";
import { registerProspectConversionRoutes } from "../server/prospectConversionRoutes.js";
import { attachUploaderOutreachDeclaration, parseProspectCsv } from "../src/lib/prospectImport.js";
import { parseRecipientConsentCsv } from "../src/lib/recipientConsentImport.js";
import { scoreProspect } from "../src/lib/prospectScoring.js";
import { COMMERCIAL_DEFAULT_COMMITMENT_MONTHS, COMMERCIAL_RECURRING_COMMITMENT_MONTHS, getMinimumTermMonths } from "../src/lib/commercialPricing.js";
import { DEFAULT_LAUNCH_FLAGS, normalizeLaunchFlags, type LaunchFlags } from "../src/lib/launchFlags.js";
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
import { registerAdminRevenueHealthRoutes } from "../server/adminRevenueHealthRoutes.js";
import { registerAdminTerminationExportRoutes } from "../server/adminTerminationExportRoutes.js";
import { HANDOVER_GRACE_DAYS, handoverGraceUntil, subscriptionAllowsPermanentDeletion } from "../src/lib/billingLifecycle.js";
import { registerSimpleFunnelAddonRoutes } from "../server/simpleFunnelAddon.js";
import { registerUnifiedFunnelTierRoutes } from "../server/unifiedFunnelTiers.js";
// Dark-launch until the new entitlement migration has been installed and verified.
const UNIFIED_FUNNEL_TIERS_ENABLED = process.env.UNIFIED_FUNNEL_TIERS_ENABLED === "true";
import { runFinalLaunchCrawler } from "../server/finalLaunchQa.js";
import { shouldRunMonthlyReportSchedule } from "../src/lib/monthlyGrowthReportWorkflow.js";
import { registerPlatformMetricsRoutes } from "../server/platformMetricsRoutes.js";
import { registerCustomerAiQueueRoutes, recoverCustomerAiQueue } from "../server/customerAiRequestQueue.js";
import { checkMonthlyEnquiryRoutes } from "../server/enquiryRouteChecks.js";
import { generateMonthlyGrowthReportDrafts } from "../server/monthlyGrowthReports.js";
import { registerMonthlyGrowthReportRoutes } from "../server/monthlyGrowthReportRoutes.js";
import { registerEmailProviderRoutes } from "../server/emailProviderRoutes.js";
import { registerEmailTestRoutes } from "../server/emailTestRoutes.js";
import { registerDashboardSummaryRoutes } from "../server/dashboardSummaryRoutes.js";
import { normalizeAffiliateReferralCode, registerAffiliateRoutes, resolvePlatformAffiliateAttribution as findPlatformAffiliateAttribution } from "../server/affiliateRoutes.js";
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

  const resolvePlatformAffiliateAttribution = (value: unknown) =>
    findPlatformAffiliateAttribution(supabaseAdmin, value);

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

  registerAffiliateRoutes({ app, supabaseAdmin, authenticate, superAdminOnly, rateLimit, z, UUID_SCHEMA });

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

  const insertFinanceTransaction = createFinanceTransactionWriter(supabaseAdmin);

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

  // The shared JSON parser explicitly bypasses Stripe webhook bytes.
  registerStripeWebhookRoutes({app,supabaseAdmin,refreshPlatformSettings,getStripe,UUID_SCHEMA,previewClaimSecret,safeErrorMessage,stripeTimestampToIso,billingGraceUntil,resolveBusinessForStripe,syncUserSubscriptionByStripe,insertBillingLifecycleEvent,insertFinanceTransaction,UNIFIED_FUNNEL_TIERS_ENABLED,getPlatformSettings:()=>platformSettings,sendFunnelEmail:input=>sendFunnelEmail(input)});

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
    // Sales recovery uses Resend for direct and queued delivery; transactional mail is unaffected.
    if (!message.reply_to_message_id && message.provider_payload?.recipientPermissionVerified !== true) throw new Error("CONTACT_PERMISSION_NOT_VERIFIED");
    const selectedProvider = "resend" as "resend" | "hostinger";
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

  const { assertPublicAuditUrl, fetchAuditResource, safeStatus, runWebsiteAudit, buildPreviewProfileFromWebsite } = createWebsiteAuditService(supabaseAdmin);

  registerPreviewIntakeRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,getProfileForUser,publicAppUrl,PUBLIC_URL_SCHEMA,buildPreviewProfileFromWebsite});

  registerPublicProspectPreviewRoutes({ app, rateLimit, supabaseAdmin, publicAppUrl });

  registerPublicPreviewPublisherRoutes({
    app,
    rateLimit,
    getClientIp,
    validateBody,
    z,
    uuidSchema: UUID_SCHEMA,
    emailSchema: EMAIL_SCHEMA,
    supabaseAdmin,
    publicAppUrl,
  });

  const { processQueuedJob } = createAuditJobService({supabaseAdmin,fetchAuditResource,safeStatus,runWebsiteAudit,getPlatformSettings:()=>platformSettings,publicAppUrl,loadHostingerSettings,getResendProvider,escapeHtml,sendConfiguredEmail,safeErrorMessage});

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
      let customerAiRecovery: any = { available: false };
      try { customerAiRecovery = await recoverCustomerAiQueue(supabaseAdmin); }
      catch (error) { captureServerError(error,{phase:"customer_ai_queue_recovery"}); }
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
      return res.json({ customerAiRecovery, recoveredStaleJobs, exhaustedStaleJobs, dispatched: (queued || []).length, dispatchedSeo, failedSeoDispatches, completed, failedAttempts, unconfirmed, monthlyReportDrafts, checkedEnquiryRoutes });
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

  registerAdminTerminationExportRoutes({
    app,
    authenticate,
    superAdminOnly,
    uuidSchema: UUID_SCHEMA,
    supabaseAdmin,
    sanitizeFileName,
    buildWebsiteHtmlSnapshot,
    safeErrorMessage,
  });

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
  const generateCustomerAi = registerCustomerAiGenerationRoutes({ app, authenticate, aiAccessGuard, rateLimit, getClientIp, validateBody, uuidSchema: UUID_SCHEMA, supabaseAdmin, getProfileForUser, assertBusinessAccess, handleAccessError, getFallbackSynthesis });
  registerCustomerAiQueueRoutes({app,supabaseAdmin,authenticate,aiAccessGuard,generate:generateCustomerAi,rateLimit,getProfileForUser,assertBusinessAccess,handleAccessError});

  registerPublicPortfolioLeadRoutes({
    app,
    rateLimit,
    getClientIp,
    buildInboundLeadSnapshot,
    supabaseAdmin,
    getPlatformSettings: () => platformSettings,
    sendConfiguredEmail,
  });

  registerPlatformLeadRoutes({
    app,
    rateLimit,
    getClientIp,
    validateBody,
    z,
    TEXT_SCHEMA,
    EMAIL_SCHEMA,
    OPTIONAL_TEXT_SCHEMA,
    supabaseAdmin,
    isSalesSuppressed,
    normalizeSalesEmail,
    exactEmailPattern,
    verifyPreviewTurnstile,
    buildInboundLeadSnapshot,
    processDueSalesMessages,
    waitUntil,
    structuredLog,
    safeErrorMessage,
  });

  registerAdminRevenueHealthRoutes({
    app,
    authenticate,
    superAdminOnly,
    rateLimit,
    getClientIp,
    getProfileForUser,
    canManageSalesOperations,
    supabaseAdmin,
    structuredLog,
  });

  // Commercial data integrity is read-only. Never recreate historical leads from
  // anonymous tracking events: those events do not contain a verified enquiry.
  registerCommercialReleaseRoutes({
    app,
    supabaseAdmin,
    getStripe: () => getStripe(),
    authenticate,
    superAdminOnly,
    rateLimit,
    z,
    validateBody,
    previewClaimSecret,
  });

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

  // Explicit owner approval; approval signature binds the exact scoped quote.
  app.post("/api/admin/proposals/:proposalId/approve-pilot", authenticate, superAdminOnly, async(req:any,res:any)=>{
    if(!UUID_SCHEMA.safeParse(req.params.proposalId).success||req.body?.confirm!==true)return res.status(400).json({error:"Explicit approval required"});
    const {data:row,error}=await supabaseAdmin.from("proposals").select("*").eq("id",req.params.proposalId).maybeSingle();
    if(error||!row||row.status!=="Draft"||!row.config?.pilotId||!proposalCharge(row)||proposalExpired(row)||row.checkout_url)return res.status(409).json({error:"Review a current, unpaid scoped pilot draft first."});
    const release=await getPilotRelease(supabaseAdmin,row.config.pilotId,previewClaimSecret());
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
      if(pilot){const release=await getPilotRelease(supabaseAdmin,proposal.config.pilotId,previewClaimSecret());if(!release?.enabled||release.approvedAt!==proposal.config.releaseApprovedAt||profile.role!=="super_admin"||!approvedPilot(proposal,previewClaimSecret()))return res.status(403).json({error:"Pilot payments are not approved for these release terms."});}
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
        if(proposal.config?.pilotId){const release=await getPilotRelease(supabaseAdmin,proposal.config.pilotId,previewClaimSecret());if(!release?.enabled||release.approvedAt!==proposal.config.releaseApprovedAt)return res.status(409).json({error:"This service quote needs updated commercial approval."});}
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

  registerProspectImportRoutes({
    app,
    authenticate,
    supabaseAdmin,
    getProfileForUser,
    canManageSalesOperations,
    validateBody,
    z,
    uuidSchema: UUID_SCHEMA,
    publicUrlSchema: PUBLIC_URL_SCHEMA,
    parseProspectCsv,
    attachUploaderOutreachDeclaration,
    scoreProspect,
    publishJobToQstash,
    getJobWorkerSecret,
    qstashConfigured: Boolean(process.env.QSTASH_TOKEN),
    processQueuedJob,
    publicAppUrl,
    processRateLimit: rateLimit({
      windowMs: 60 * 1000,
      max: 6,
      keyPrefix: "admin-import-audit-process",
      key: (req) => req.user?.id || getClientIp(req),
    }),
    waitUntil,
  });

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

  registerProspectConversionRoutes({
    app,
    authenticate,
    UUID_SCHEMA,
    validateBody,
    z,
    getProfileForUser,
    canManageSalesOperations,
    supabaseAdmin,
    salesRecordId,
    normalizeSalesEmail,
    deliverCustomerOnboardingInvite,
    customerOnboardingUrl,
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

  registerSalesExecutionRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,getProfileForUser,publicAppUrl,processDueSalesMessages,sendDirectSalesEmail,sendFunnelEmail:input=>sendFunnelEmail(input),UNIFIED_FUNNEL_TIERS_ENABLED});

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
  registerSalesAdministrationRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,getProfileForUser,publicAppUrl,processDueSalesMessages,sendDirectSalesEmail,sendFunnelEmail:input=>sendFunnelEmail(input),UNIFIED_FUNNEL_TIERS_ENABLED});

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
        // Fetch the received message before correlation so RFC thread headers are available.
        const receiver = process.env.RESEND_RECEIVING_API_KEY ? new Resend(process.env.RESEND_RECEIVING_API_KEY) : (await getResendProvider()).client;
        const received = await receiver.emails.receiving.get(event.data.email_id);
        const incoming = received.data as any;
        if (incoming) {
          const headers: Record<string, string> = {};
          for (const [key, value] of Object.entries(incoming.headers || {})) {
            if (typeof value === "string") headers[key.toLowerCase()] = value;
          }
          event.data.headers = { ...event.data.headers, ...headers };
          event.data.in_reply_to = headers["in-reply-to"] || event.data.in_reply_to;
          event.data.references = headers.references || event.data.references;
        }
        await recordSalesReply(supabaseAdmin, event, async () => {
          if (received.error || !incoming) {
            structuredLog("warn", "sales_reply_body_unavailable", { reason: "receiving_api_key_or_retrieval" });
            return "[Reply body unavailable. Review this message in Resend before responding.]";
          }
          return incoming.text || incoming.html?.replace(/<[^>]+>/g, " ") || "";
        }, now);
        if (received.error || !incoming) return res.status(503).json({ error: "Reply stored for review; body retrieval requires retry." });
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

  registerOtcWaiverRoutes({
    app, authenticate, superAdminOnly, supabaseAdmin, validateBody, z,
    UUID_SCHEMA, assertBusinessAdminAccess, resolveOtcWaiver,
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

  registerAdminCatalogueReadRoutes({app,authenticate,superAdminOnly,supabaseAdmin,UUID_SCHEMA,validateBody,z,captureServerError});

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

  // Keep renewal projections and negotiated commitment overrides together in the commercial admin boundary.
  registerAdminContractRoutes({ app, authenticate, superAdminOnly, supabaseAdmin, UUID_SCHEMA, z, validateBody, getMinimumTermMonths });

  registerAdminCataloguePricingRoutes({app,authenticate,superAdminOnly,supabaseAdmin,UUID_SCHEMA,validateBody,z,captureServerError});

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

  registerPublicFunnelRoutes({app,supabaseAdmin,getStripe,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,safeErrorMessage,authenticate,publicAppUrl,sendFunnelEmail,getProfileForUser,UNIFIED_FUNNEL_TIERS_ENABLED});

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

  registerPublicCheckoutRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,getProfileForUser,publicAppUrl,getStripe,COMMERCIAL_TERMS_VERSION,commercialCurrencyForMarket,commercialMarketForCurrency,resolveOtcWaiver,syncCommercialStripeProductLabel,resolvePlatformAffiliateAttribution,createPreviewClaimToken,verifyPreviewClaimToken});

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

  registerPlatformMetricsRoutes({app,authenticate,superAdminOnly,supabaseAdmin,getStripe,safeErrorMessage});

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

  registerStripeConnectRoutes({
    app,
    authenticate,
    getStripe,
    getConnectClientId: () => platformSettings?.stripeConnectClientId?.trim() || process.env.STRIPE_CONNECT_CLIENT_ID?.trim() || "",
    hasStripeSecret: () => Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_")),
    publicAppUrl,
    signStatePayload,
    verifyStatePayload,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    UUID_SCHEMA,
    logFailure: () => structuredLog("error", "stripe_connect_callback_failed"),
  });

  registerLeadWebhookRoutes({ app, rateLimit, validateBody, z, TEXT_SCHEMA, EMAIL_SCHEMA, OPTIONAL_TEXT_SCHEMA, supabaseAdmin });

  registerCustomDomainResolveRoutes(app, supabaseAdmin, { cache: redis, rateLimit });

  registerPrimaryCustomDomainRoutes({
    app,
    authenticate,
    validateBody,
    z,
    supabaseAdmin,
    assertBusinessAdminAccess,
    handleAccessError,
    safeErrorMessage,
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
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL && process.env.E2E_TEST !== "true") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // On Vercel, static files are handled by the platform via rewrites in vercel.json
    // But we keep this for other production environments (like Cloud Run)
    app.use(express.static(distPath, { redirect: false }));
    app.get("*", (req, res, next) => {
      // Match the built public route documents used by Vercel. Only safe
      // slug segments are eligible; unknown and private routes use the SPA.
      const routePath = req.path.replace(/\/+$/, "");
      if (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(routePath)) {
        return res.sendFile(path.join(distPath, "index.html"));
      }
      const routeDocument = path.join(distPath, routePath.slice(1), "index.html");
      res.sendFile(routeDocument, (error) => {
        if (!error) return;
        if (res.headersSent) return next(error);
        // Express types the callback as Error, while send attaches HTTP and
        // filesystem metadata. Narrow the optional properties at runtime.
        const missingFile = ("code" in error && error.code === "ENOENT")
          || ("status" in error && error.status === 404)
          || ("statusCode" in error && error.statusCode === 404);
        if (missingFile) return res.sendFile(path.join(distPath, "index.html"));
        return next(error);
      });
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
