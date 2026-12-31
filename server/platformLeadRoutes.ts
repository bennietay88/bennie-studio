import { createHash } from "node:crypto";
import { customProjectQuoteInterest } from "../src/lib/customWebsitePackages.js";
import { buildInboundNewsletterMessages, INBOUND_NEWSLETTER_CONSENT, isSupportedNewsletterMarket } from "./inboundNewsletter.js";

type Dependencies = {
  app: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  validateBody: any;
  z: any;
  TEXT_SCHEMA: any;
  EMAIL_SCHEMA: any;
  OPTIONAL_TEXT_SCHEMA: any;
  supabaseAdmin: any;
  isSalesSuppressed: (db: any, email: string) => Promise<boolean>;
  normalizeSalesEmail: (email: string) => string;
  exactEmailPattern: (email: string) => string;
  verifyPreviewTurnstile: (req: any, token?: string | null) => Promise<any>;
  buildInboundLeadSnapshot: (input: { message?: string | null; leadType?: string | null; source?: string | null; phone?: string | null }) => any;
  processDueSalesMessages: (limit?: number, messageIds?: string[]) => Promise<any>;
  waitUntil: (promise: Promise<unknown>) => void;
  structuredLog: (level: "info" | "warn" | "error", event: string, fields?: Record<string, unknown>) => void;
  safeErrorMessage: (error: unknown) => string;
};

export function registerPlatformLeadRoutes({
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
}: Dependencies) {
  // Newsletter-specific limits protect the public form from unsolicited email
  // amplification without throttling legitimate business preview enquiries.
  const newsletterIpLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "newsletter-ip-v1",
    key: (req) => getClientIp(req),
  });
  const newsletterAddressLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, max: 3, keyPrefix: "newsletter-address-v1",
    key: (req) => createHash("sha256").update(String(req.body?.email || "").trim().toLowerCase()).digest("hex"),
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
          location: z.string().trim().max(160).optional().nullable(),
          previewProfile: z.object({ businessName: z.string().trim().max(160).optional(), industry: z.string().trim().max(160).optional(), location: z.string().trim().max(160).optional(), description: z.string().trim().max(500).optional() }).partial().optional(),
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
          customPackage: z.enum(["landing","corporate","ecommerce","brand","growth","online-store"]).optional().nullable(),
          quoteBook: z.literal("studio-usd").optional(),
          customPaymentPlan: z.enum(["full","deposit"]).optional().nullable(),
          acquisitionSource: z.enum(["portfolio","custom-websites"]).optional().nullable(),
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
        location,
        previewProfile,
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
        customPackage,
        customPaymentPlan,
        quoteBook,
        acquisitionSource,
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

      const customQuoteReference = quoteBook === "studio-usd" ? null : customProjectQuoteInterest({ selectedProduct, market, customPackage, customPaymentPlan });
      const resolvedCurrency = quoteBook === "studio-usd" && selectedProduct === "custom-wordpress" ? "USD" : selectedProduct === "custom-wordpress" && market === "MY" ? "MYR" : currency;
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

      // A custom-project enquiry is a separate commercial intent; keep the preview
      // reference in raw_fields but do not reuse the managed preview lead.
      const leadPreviewId = selectedProduct === "custom-wordpress" ? null : previewId;
      if (leadPreviewId) {
        const { data: existingLead, error: duplicateLookupError } = await supabaseAdmin
          .from("leads")
          .select("id")
          .eq("preview_id", leadPreviewId)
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
            location,
            ...(previewProfile ? { previewProfile } : {}),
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
            currency: resolvedCurrency,
            landingPage,
            service,
            selectedProduct,
            customPackage: selectedProduct==="custom-wordpress"?customPackage:null,
            customPaymentPlan: customQuoteReference?.paymentPlan ?? null,
            customQuoteReference,
            acquisitionSource,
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
          preview_id: leadPreviewId || null,
          market: market || null,
          currency: resolvedCurrency || null,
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

        // Do not acknowledge a custom enquiry if its currency/package/reference would be lost.
        // Newsletter consent must also retain the full structured record.
        for (const payload of (leadType === "newsletter_opt_in" || selectedProduct === "custom-wordpress" ? payloads.slice(0, 1) : payloads)) {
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

}
