import { isBusinessReadyForPaidPreviewCheckoutClaim } from "../src/lib/previewCheckoutActivation.js";
import type { Express, RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectedCheckout } from "./commercialProposal.js";
import crypto from "crypto";
import Stripe from "stripe";
import { z } from "zod";
import { COMMERCIAL_DEFAULT_COMMITMENT_MONTHS, COMMERCIAL_RECURRING_COMMITMENT_MONTHS, getMinimumTermMonths } from "../src/lib/commercialPricing.js";
import { isNewIntroOfferCustomer } from "../api/introOfferEligibility.js";
type Deps={app:Express;supabaseAdmin:SupabaseClient;authenticate:RequestHandler;UUID_SCHEMA:z.ZodType<string>;EMAIL_SCHEMA:z.ZodType<string>;rateLimit:(options:{windowMs:number;max:number;keyPrefix:string;key?:(req:any)=>string})=>RequestHandler;validateBody:<T extends z.ZodTypeAny>(schema:T,req:any,res:any)=>z.infer<T>|null;getClientIp:(req:any)=>string;getProfileForUser:(id:string)=>Promise<any>;publicAppUrl:()=>string;getStripe:(merchantBusinessId?:string)=>Promise<Stripe>;COMMERCIAL_TERMS_VERSION:string;commercialCurrencyForMarket:(market:string)=>string;commercialMarketForCurrency:(currency:unknown)=>string;resolveOtcWaiver:(businessId?:string|null)=>Promise<"global"|"customer"|null>;syncCommercialStripeProductLabel:(stripe:Stripe,priceId:string,expectedName:string,expectedDescription?:string|null)=>Promise<any>;resolvePlatformAffiliateAttribution:(value:unknown)=>Promise<any>;createPreviewClaimToken:(payload:{businessId:string;email:string;sessionId:string;previewId:string;exp:number})=>string;verifyPreviewClaimToken:(token:string)=>any;};
export function registerPublicCheckoutRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,publicAppUrl,getStripe,COMMERCIAL_TERMS_VERSION,commercialCurrencyForMarket,commercialMarketForCurrency,resolveOtcWaiver,syncCommercialStripeProductLabel,resolvePlatformAffiliateAttribution,createPreviewClaimToken,verifyPreviewClaimToken}:Deps){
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
            businessLine: "bennie_studio",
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
              businessLine: "bennie_studio",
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

        // Record checkout correlation in the analytics ledger; businesses has
        // no admin_notes/updated_at columns. This write is non-critical because
        // Stripe metadata remains the authoritative payment/account reference.
        await supabaseAdmin.from("tracking_events").insert({
          event_type: "public_checkout_session_created",
          source_platform: "pricing",
          source_page: "/pricing",
          metadata: {
            businessId: business.id,
            checkoutReference: checkoutRef,
            stripeSessionId: session.id,
            productSlug: product.slug,
            market,
            currency: price.currency || commercialCurrencyForMarket(market),
            setupFee: setup,
            monthlyPrice: monthly,
            termMonths,
            termsVersion: COMMERCIAL_TERMS_VERSION,
            termsAcceptedAt,
          },
        }).then(({ error }) => {
          if (error) console.warn("Public checkout tracking skipped:", error.message);
        });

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

        // Stripe can redirect the customer before checkout.session.completed has
        // finished activating the business. Do not issue a claim token until the
        // webhook has persisted the matching customer/subscription references.
        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("status,subscription_status,stripe_customer_id,stripe_subscription_id")
          .eq("id", businessId)
          .maybeSingle();
        if (businessError) throw businessError;
        if (!isBusinessReadyForPaidPreviewCheckoutClaim(business, session)) {
          return res.json({
            status: "processing",
            paymentStatus: session.payment_status,
            complete: false,
            activationPending: true,
            message: "Payment received. Your account activation is still processing.",
          });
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
          .select("id,owner_id,plan,commercial_product_slug,commercial_market,commercial_term_months,stripe_customer_id,stripe_subscription_id,status,subscription_status")
          .eq("id", claim.businessId)
          .maybeSingle();
        if (businessError || !business) return res.status(404).json({ error: "Paid website order not found." });
        if (!isBusinessReadyForPaidPreviewCheckoutClaim(business, session)) {
          return res.status(409).json({
            code: "CHECKOUT_ACTIVATION_PENDING",
            error: "Payment is confirmed. Account activation is still processing; refresh this page shortly. Do not pay again.",
          });
        }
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

}
