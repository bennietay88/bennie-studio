import { z } from "zod";
import { queryCurrentAiSubscription } from "./aiEntitlement.js";

export function isCreditCheckout(type: unknown, priceId: unknown): boolean {
  return type === "credits" || (typeof priceId === "string" && priceId.toLowerCase().includes("credits"));
}

type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  getClientIp: (req: any) => string;
  validateBody: (schema: any, req: any, res: any) => any;
  UUID_SCHEMA: any;
  EMAIL_SCHEMA: any;
  isTestAccountEmail: (email: unknown) => boolean;
  normalizeCommercialMarket: (value: unknown) => string;
  supabaseAdmin: any;
  resolveOtcWaiver: (businessId?: string | null) => Promise<any>;
  COMMERCIAL_DEFAULT_COMMITMENT_MONTHS: number;
  refreshLaunchFlags: () => Promise<any>;
  getMinimumTermMonths: (price: any, fallback: number) => number;
  COMMERCIAL_RECURRING_COMMITMENT_MONTHS: number;
  commercialCurrencyForMarket: (market: string) => string;
  getStripe: () => Promise<any>;
  COMMERCIAL_TERMS_VERSION: string;
  publicAppUrl: () => string;
  supabase: any;
  platformSettings: any;
  safeErrorMessage: (error: unknown) => string;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
};

export function registerCustomerCheckoutRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, getClientIp, validateBody, UUID_SCHEMA, EMAIL_SCHEMA, isTestAccountEmail, normalizeCommercialMarket, supabaseAdmin, resolveOtcWaiver, COMMERCIAL_DEFAULT_COMMITMENT_MONTHS, refreshLaunchFlags, getMinimumTermMonths, COMMERCIAL_RECURRING_COMMITMENT_MONTHS, commercialCurrencyForMarket, getStripe, COMMERCIAL_TERMS_VERSION, publicAppUrl, supabase, platformSettings, safeErrorMessage, assertBusinessAdminAccess, handleAccessError } = deps;
  app.post(
      "/api/create-checkout-session",
      authenticate,
      rateLimit({
        windowMs: 60 * 1000,
        max: 20,
        keyPrefix: "checkout-session",
        key: (req) => req.user?.id || getClientIp(req),
      }),
      async (req: any, res) => {
      const checkoutBody = validateBody(
        z.object({
          priceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).optional().nullable(),
          businessId: UUID_SCHEMA,
          customerEmail: EMAIL_SCHEMA.optional().nullable(),
          couponId: z.string().trim().max(120).optional().nullable(),
          type: z.enum(["credits", "subscription"]).optional(),
          planId: z.string().trim().min(1).max(80).optional().nullable(),
          productSlug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"]).optional().nullable(),
          billingCycle: z.enum(["monthly", "yearly"]).optional().default("monthly"),
          market: z.enum(["MY", "SG", "GB", "US", "INTL"]).optional().default("INTL"),
          promotionCode: z.string().trim().max(120).optional().nullable(),
          upgradeFrom: z.string().trim().max(80).optional().nullable(),
          termsAccepted: z.boolean().optional(),
        }),
        req,
        res,
      );
      if (!checkoutBody) return;
  
      const { businessId, customerEmail, couponId, planId, productSlug, billingCycle } = checkoutBody;
      // Never allow an isolated test fixture to create a live Stripe Checkout
      // session. Production must use a Preview/test deployment for payment QA.
      if (process.env.NODE_ENV === "production" && isTestAccountEmail(customerEmail || req.user?.email)) {
        return res.status(409).json({
          error: "TEST_CHECKOUT_REQUIRES_PREVIEW",
          message: "Test accounts cannot start checkout on production. Use the Preview environment with Stripe test keys.",
        });
      }
      // New catalogue subscriptions are USD, independently of an existing customer\'s historic billing market.
      const market = productSlug ? "INTL" : normalizeCommercialMarket(checkoutBody.market);
      const legacyMarket = checkoutBody.market === "US" ? "US" : market;
      let priceId = checkoutBody.priceId || "";
      let resolvedProductSlug = productSlug || null;
      let resolvedPromotionId: string | null = null;
      let testDynamicMonthlyAmount: number | null = null;
      let testDynamicSetupAmount: number | null = null;
      let useDynamicCatalogPrices = false;
      let commercialPriceExpectation: { currency: string; monthlyAmount: number; setupAmount: number; minimumTermMonths: number } | null = null;
  
      try {
        await assertBusinessAdminAccess(req.user.id, businessId);
        const { data: checkoutBusiness } = await supabaseAdmin
          .from("businesses")
          .select("id,owner_id,commercial_term_months,commercial_market,onboarding_steps")
          .eq("id", businessId)
          .maybeSingle();
        const businessMarket = checkoutBusiness?.commercial_market
          ? normalizeCommercialMarket(checkoutBusiness.commercial_market)
          : null;
        if (businessMarket && businessMarket !== market && market !== "INTL") {
          return res.status(409).json({
            error: "CHECKOUT_MARKET_MISMATCH",
            message: `This account is configured for ${businessMarket}. Refresh pricing for that market before checkout.`,
            market: businessMarket,
          });
        }
        const customerOtcWaiver=productSlug ? await resolveOtcWaiver(businessId) : null;
        const customerTermOverride = checkoutBusiness?.commercial_term_months == null ? null : Number(checkoutBusiness.commercial_term_months);
        if (customerTermOverride !== null && (!Number.isInteger(customerTermOverride) || customerTermOverride < 1 || customerTermOverride > 120)) {
          return res.status(409).json({ error: "This customer's contract term is invalid. Clear the override before checkout." });
        }
        const launchFlags = await refreshLaunchFlags();
        let configuredSetupPriceId: string | null = null;
        let isOneTimeCheckout = false;
        let minimumTermMonths = COMMERCIAL_DEFAULT_COMMITMENT_MONTHS;
  
        // Current-product checkout never trusts a browser-supplied Stripe coupon.
        // A promotion is valid only when an admin activated it and mapped Stripe prices.
        if (productSlug && couponId) return res.status(400).json({ error: "Use a configured promotion code instead of a Stripe coupon ID." });
  
        if (checkoutBody.type !== "credits") {
          if (productSlug) {
            const { data: currentProduct } = await supabaseAdmin
              .from("commercial_products")
              .select("id,slug,name,sales_motion,entitlement_plan_slug,commercial_market_prices!inner(market,currency,monthly_price,setup_fee,annual_price,billing_interval,stripe_monthly_price_id,stripe_annual_price_id,stripe_setup_price_id,stripe_one_time_price_id,recurring_monthly_price,recurring_setup_fee,recurring_annual_price,recurring_stripe_monthly_price_id,recurring_stripe_annual_price_id,recurring_stripe_setup_price_id,minimum_term_months,recurring_config_status,active)")
              .eq("slug", productSlug)
              .eq("active", true)
              .eq("commercial_market_prices.market", market)
              .eq("commercial_market_prices.active", true)
              .maybeSingle();
            const currentPrice = currentProduct && (Array.isArray(currentProduct.commercial_market_prices) ? currentProduct.commercial_market_prices[0] : currentProduct.commercial_market_prices);
            if (!currentProduct || !currentPrice) return res.status(400).json({ error: "This product is unavailable in the selected market." });
            testDynamicMonthlyAmount = Number(currentPrice.recurring_monthly_price || currentPrice.monthly_price || 0);
            testDynamicSetupAmount = customerOtcWaiver ? 0 : Number(currentPrice.recurring_setup_fee || currentPrice.setup_fee || 0);
            if (currentProduct.sales_motion !== "self_serve") return res.status(400).json({ error: "This product is available by consultation, not self-serve checkout." });
            if (String(billingCycle) === "yearly") return res.status(400).json({ error: "Annual billing is not enabled for launch products. Choose monthly billing." });
            // New public checkout is recurring-only. Legacy one-time prices are
            // retained for historical records but can never be selected here.
            const recurringMode = currentPrice.recurring_config_status === "live";
            // Customer checkout is available only for markets with an activated
            // recurring Stripe configuration. Draft international markets are
            // consultation-only until an operator activates their price IDs.
            useDynamicCatalogPrices = recurringMode && !checkoutBody.promotionCode;
            if (!recurringMode && !useDynamicCatalogPrices) return res.status(400).json({ error: "Recurring checkout is not enabled for this product and market yet." });
            if (useDynamicCatalogPrices && billingCycle === "yearly" && !currentPrice.recurring_annual_price) {
              return res.status(400).json({ error: "Annual billing is not configured for this market yet. Choose monthly billing or book a consultation." });
            }
            isOneTimeCheckout = false;
            // Customer-specific overrides take precedence; otherwise the
            // administrator-configured product/market minimum term is authoritative.
            minimumTermMonths = customerTermOverride || getMinimumTermMonths({ minimumTermMonths: currentPrice.minimum_term_months }, COMMERCIAL_RECURRING_COMMITMENT_MONTHS);
            commercialPriceExpectation = {
              currency: commercialCurrencyForMarket(market),
              monthlyAmount: Number(testDynamicMonthlyAmount || 0),
              setupAmount: Number(testDynamicSetupAmount || 0),
              minimumTermMonths,
            };
            priceId = useDynamicCatalogPrices ? "" : billingCycle === "yearly"
              ? (currentPrice.recurring_stripe_annual_price_id || "")
              : (currentPrice.recurring_stripe_monthly_price_id || "");
            if (!priceId && !useDynamicCatalogPrices) return res.status(400).json({ error: `${billingCycle === "yearly" ? "Annual" : "Monthly"} recurring checkout is not configured for this market yet.` });
            // A Growth upgrade does not repeat the Managed Website setup fee.
            const isUpgrade = productSlug === "website-growth" && checkoutBody.upgradeFrom === "managed-website";
            configuredSetupPriceId = (isUpgrade || customerOtcWaiver) ? null : (currentPrice.recurring_stripe_setup_price_id || null);
            if (checkoutBody.promotionCode) {
              const now = new Date().toISOString();
              const { data: promotion } = await supabaseAdmin.from("commercial_promotions").select("id,market,product_id,promotional_monthly_price,promotional_setup_fee,starts_at,ends_at,usage_limit,usage_count,stripe_monthly_price_id,stripe_setup_price_id,active").eq("code", checkoutBody.promotionCode).eq("active", true).or(`starts_at.is.null,starts_at.lte.${now}`).or(`ends_at.is.null,ends_at.gte.${now}`).maybeSingle();
              const promotionMatches = promotion && (!promotion.market || promotion.market === market) && (!promotion.product_id || promotion.product_id === currentProduct.id) && (!promotion.usage_limit || promotion.usage_count < promotion.usage_limit) && promotion.stripe_monthly_price_id;
              if (!promotionMatches) return res.status(400).json({ error: "This promotion is unavailable for the selected product or market." });
              resolvedPromotionId = promotion.id;
              priceId = billingCycle === "yearly" ? priceId : promotion.stripe_monthly_price_id;
              configuredSetupPriceId = (isUpgrade || customerOtcWaiver) ? null : (promotion.stripe_setup_price_id || configuredSetupPriceId);
            }
            if (Number(currentPrice.recurring_setup_fee || 0) > 0 && !configuredSetupPriceId && !isUpgrade && !customerOtcWaiver && !useDynamicCatalogPrices) {
              return res.status(400).json({ error: `${market} setup-fee checkout is not configured for this product.` });
            }
            resolvedProductSlug = currentProduct.slug;
          } else {
            if (!planId || !priceId) return res.status(400).json({ error: "Select a valid plan before checkout." });
          const { data: legacyBusiness } = await supabaseAdmin
            .from("businesses")
            .select("plan,commercial_product_slug,stripe_subscription_id,created_at")
            .eq("id", businessId)
            .maybeSingle();
          const legacyPlanSlugs = new Set(["launch", "business", "growth", "scale", "starter", "pro", "agency"]);
          const isHistoricalLegacyCustomer = Boolean(
            legacyBusiness &&
            legacyPlanSlugs.has(String(legacyBusiness.plan || "").toLowerCase()) &&
            !legacyBusiness.commercial_product_slug &&
            (legacyBusiness.stripe_subscription_id || legacyBusiness.created_at),
          );
          if (!isHistoricalLegacyCustomer) {
            return res.status(400).json({ error: "Legacy plans are no longer available for new customers. Select Managed Website or Website Growth." });
          }
          const { data: configuredPlan } = await supabaseAdmin
            .from("plans")
            .select("slug,is_active,sales_motion,setup_fee,stripe_price_id,yearly_stripe_price_id,market_price_ids")
            .eq("slug", String(planId).toLowerCase())
            .maybeSingle();
          if (!configuredPlan) return res.status(400).json({ error: "This plan is unavailable or inactive." });
          if (configuredPlan.is_active === false || configuredPlan.sales_motion !== "self_serve") {
            return res.status(400).json({ error: "This plan is available by proposal, not self-serve checkout." });
          }
          const marketPriceIds = configuredPlan.market_price_ids && typeof configuredPlan.market_price_ids === "object"
            ? configuredPlan.market_price_ids[legacyMarket]
            : null;
          const configuredPriceId = billingCycle === "yearly"
            ? marketPriceIds?.yearly || configuredPlan.yearly_stripe_price_id
            : marketPriceIds?.monthly || configuredPlan.stripe_price_id;
          configuredSetupPriceId = marketPriceIds?.setup || null;
          if (!configuredPriceId || configuredPriceId !== priceId) {
            return res.status(400).json({ error: `${billingCycle === "yearly" ? "Yearly" : "Monthly"} checkout is not configured for this plan.` });
          }
          if (Number(configuredPlan.setup_fee || 0) > 0 && !configuredSetupPriceId) {
            return res.status(400).json({ error: `${market} setup-fee checkout is not configured for this plan.` });
          }
          if (configuredSetupPriceId && !/^price_[A-Za-z0-9_]+$/.test(configuredSetupPriceId)) {
            return res.status(400).json({ error: "The setup-fee Stripe Price ID is invalid." });
          }
          }
        }
  
        if ((!priceId && !useDynamicCatalogPrices) || /price_(starter|business|growth|launch|premium|pro|elite|.*_id)$/i.test(priceId)) {
          return res.status(400).json({
            error:
              "This plan still uses a placeholder Stripe Price ID. Add the real price_... value from Stripe in Super Admin > Billing Plans.",
          });
        }
        const creditPrice = typeof priceId === "string" && priceId.toLowerCase().includes("credits");
        if (creditPrice && checkoutBody.type === "subscription") {
          return res.status(400).json({ error: "A credit top-up price cannot be used for a subscription checkout." });
        }
        if (isCreditCheckout(checkoutBody.type, priceId) && !launchFlags.ai_credit_topups_enabled) {
          return res.status(403).json({ error: "AI_CREDIT_TOPUPS_DISABLED", code: "AI_CREDIT_TOPUPS_DISABLED" });
        }
        if (resolvedProductSlug && checkoutBody.type !== "credits" && checkoutBody.termsAccepted !== true) {
          return res.status(400).json({ error: "Confirm the current scope and Terms of Service before checkout." });
        }
  
        let creditSnapshot: {creditOwnerId:string;creditPriceId:string;credits:string} | null = null;
        if (isCreditCheckout(checkoutBody.type, priceId)) {
          // Separate release gate until purchased-credit policy and sandbox are accepted.
          if (process.env.AI_PURCHASED_CREDITS_ENABLED !== "true" || !launchFlags.customer_ai_controls) return res.status(403).json({error:"AI_CREDIT_TOPUPS_DISABLED"});
          if (checkoutBusiness?.owner_id !== req.user.id || couponId || productSlug || planId) return res.status(400).json({error:"AI_CREDIT_CHECKOUT_SCOPE_INVALID"});
          const [{data:setting,error:settingError},{data:balance,error:balanceError},{data:sub,error:subError}] = await Promise.all([
            supabaseAdmin.from("settings").select("content").eq("id","credit_bundles").maybeSingle(),
            supabaseAdmin.from("ai_credit_balances").select("id").eq("user_id",req.user.id).maybeSingle(),
            queryCurrentAiSubscription(supabaseAdmin,req.user.id),
          ]);
          if(settingError||balanceError||subError) throw settingError||balanceError||subError;
          const bundles=Array.isArray(setting?.content?.bundles)?setting.content.bundles:[];
          const bundle=bundles.find((row:any)=>row?.priceId===priceId);
          const credits=Number(bundle?.amount);
          if(!bundle||!Number.isSafeInteger(credits)||credits<1||credits>1_000_000||!balance||Number(sub?.plans?.monthly_credit_limit||0)<=0) return res.status(400).json({error:"AI_CREDIT_CHECKOUT_UNAVAILABLE"});
          creditSnapshot={creditOwnerId:req.user.id,creditPriceId:priceId,credits:String(credits)};
        }
        const stripe = await getStripe();
        if(creditSnapshot){
          const livePrice=await stripe.prices.retrieve(priceId);
          if(!livePrice.active||livePrice.recurring||!Number.isInteger(livePrice.unit_amount)||livePrice.unit_amount<=0) return res.status(400).json({error:"AI_CREDIT_PRICE_INVALID"});
        }
  
        // Fail closed if the configured catalogue no longer matches the live
        // Stripe objects. This prevents a stale/mis-currency price from being
        // exposed by checkout after an admin or Stripe-side catalogue change.
        if (resolvedProductSlug && commercialPriceExpectation && !useDynamicCatalogPrices && !resolvedPromotionId) {
          const assertStripePrice = async (configuredId: string, expected: { amount: number; recurring: boolean }) => {
            const livePrice: any = await stripe.prices.retrieve(configuredId, { expand: ["product"] });
            const expectedCurrency = commercialPriceExpectation!.currency.toLowerCase();
            if (!livePrice.active || livePrice.currency !== expectedCurrency || livePrice.unit_amount !== Math.round(expected.amount * 100)) {
              throw new Error("STRIPE_CATALOG_MISMATCH");
            }
            if (expected.recurring) {
              if (!livePrice.recurring || livePrice.recurring.interval !== "month" || livePrice.recurring.interval_count !== 1) {
                throw new Error("STRIPE_CATALOG_MISMATCH");
              }
            } else if (livePrice.recurring) {
              throw new Error("STRIPE_CATALOG_MISMATCH");
            }
            const product = livePrice.product && typeof livePrice.product === "object" ? livePrice.product : null;
            if (!product || product.active === false) throw new Error("STRIPE_CATALOG_MISMATCH");
            if (resolvedProductSlug) {
              const expectedName = resolvedProductSlug === "managed-website"
                ? "Managed Website"
                : resolvedProductSlug === "growth-partner"
                  ? "Growth Partner"
                  : "Website Growth";
              if (String(product.name || "").trim() !== expectedName) {
                await stripe.products.update(product.id, { name: expectedName });
              }
            }
          };
          await assertStripePrice(priceId, { amount: commercialPriceExpectation.monthlyAmount, recurring: true });
          if (configuredSetupPriceId && commercialPriceExpectation.setupAmount > 0) {
            await assertStripePrice(configuredSetupPriceId, { amount: commercialPriceExpectation.setupAmount, recurring: false });
          }
        }
  
        // Check if business already has a stripe_customer_id and trial info
        const { data: business } = await supabase
          .from("businesses")
          .select("stripe_customer_id, stripe_subscription_id, trial_ends_at, commercial_term_months, onboarding_steps")
          .eq("id", businessId)
          .single();
  
  	      const termsAcceptedAt = checkoutBody.termsAccepted === true ? new Date().toISOString() : "";
  	      const sessionOptions: any = {
          billing_address_collection: resolvedProductSlug ? "required" : "auto",
          ...(resolvedProductSlug ? { tax_id_collection: { enabled: true } } : {}),
          line_items: (useDynamicCatalogPrices || (process.env.NODE_ENV !== "production" && process.env.STRIPE_TEST_DYNAMIC_PRICES === "true")) && resolvedProductSlug && testDynamicMonthlyAmount
            ? [
                { price_data: { currency: commercialCurrencyForMarket(market).toLowerCase(), product_data: { name: resolvedProductSlug === "personal-profile" ? "Personal Profile" : resolvedProductSlug === "managed-website" ? "Managed Website" : resolvedProductSlug === "growth-partner" ? "Growth Partner" : "Website Growth" }, unit_amount: Math.round(testDynamicMonthlyAmount * 100), recurring: { interval: billingCycle === "yearly" ? "year" : "month" } }, quantity: 1 },
                ...(testDynamicSetupAmount && !isOneTimeCheckout && !checkoutBody.upgradeFrom ? [{ price_data: { currency: commercialCurrencyForMarket(market).toLowerCase(), product_data: { name: "Website setup" }, unit_amount: Math.round(testDynamicSetupAmount * 100) }, quantity: 1 }] : []),
              ]
            : [
                { price: priceId, quantity: 1 },
                ...(configuredSetupPriceId ? [{ price: configuredSetupPriceId, quantity: 1 }] : []),
              ],
          mode: isOneTimeCheckout || isCreditCheckout(checkoutBody.type, priceId) ? "payment" : "subscription",
          success_url: `${publicAppUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}&business_id=${encodeURIComponent(businessId)}`,
          cancel_url: `${publicAppUrl()}/checkout/cancel?plan=${encodeURIComponent(resolvedProductSlug || planId || "")}&billing=${billingCycle}`,
          metadata: {
            businessLine: "bennie_studio",
            businessId,
            ...(creditSnapshot || {}),
            planId: planId || "",
            productSlug: resolvedProductSlug || "",
            billingCycle,
            market,
            currency: commercialCurrencyForMarket(market),
            termMonths: resolvedProductSlug && !isOneTimeCheckout ? String(minimumTermMonths) : "",
            promotionId: resolvedPromotionId || "",
            otcWaiver: customerOtcWaiver || "",
            termsVersion: resolvedProductSlug ? COMMERCIAL_TERMS_VERSION : "",
            termsAcceptedAt,
            type:
              isOneTimeCheckout
                ? "one_time_package"
                : isCreditCheckout(checkoutBody.type, priceId)
                  ? "credits"
                : "subscription",
  	        },
  	      };
  
  	      if (sessionOptions.mode === "subscription") {
  	        sessionOptions.payment_method_collection = "always";
            sessionOptions.subscription_data = {
              ...(sessionOptions.subscription_data || {}),
              metadata: {
                ...(sessionOptions.subscription_data?.metadata || {}),
                businessLine: "bennie_studio",
                businessId,
                productSlug: resolvedProductSlug || "",
                market,
                termMonths: resolvedProductSlug ? String(minimumTermMonths) : "",
                termsVersion: resolvedProductSlug ? COMMERCIAL_TERMS_VERSION : "",
                termsAcceptedAt,
              },
            };
  	      }
  
        if (couponId) {
          sessionOptions.discounts = [{ coupon: couponId }];
        }
  
        if (business?.stripe_customer_id) {
          sessionOptions.customer = business.stripe_customer_id;
        } else {
          sessionOptions.customer_email = customerEmail;
        }
  
        // Handle Trial Period
        const now = Math.floor(Date.now() / 1000);
        let trialEnd: number | null = null;
  
        if (business?.trial_ends_at) {
          const dbTrialEnd = Math.floor(
            new Date(business.trial_ends_at).getTime() / 1000,
          );
          // Only use if it's at least 48 hours in the future (Stripe requirement for trial_end usually)
          // Actually Stripe requires at least 1 second in the future, but let's be safe.
          if (dbTrialEnd > now + 60) {
            trialEnd = dbTrialEnd;
          }
        }
  
        // Current commercial products remain paid from day one unless a super admin
        // explicitly grants a one-time trial. Checkout collects payment details so
        // Stripe can begin regular billing automatically when the 14-day trial ends.
        const trialGrant = business?.onboarding_steps?.subscriptionTrialGrant;
        const adminGrantedTrial =
          !business?.stripe_subscription_id &&
          resolvedProductSlug &&
          trialGrant?.status === "pending" &&
          Number(trialGrant?.days) === 14;
        if (adminGrantedTrial) {
          sessionOptions.subscription_data = {
            ...(sessionOptions.subscription_data || {}),
            trial_period_days: 14,
            trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
            metadata: {
              ...(sessionOptions.subscription_data?.metadata || {}),
              adminGrantedTrialDays: "14",
            },
          };
          sessionOptions.metadata.adminGrantedTrialDays = "14";
        } else if (sessionOptions.mode === "subscription" && !business?.stripe_subscription_id && !resolvedProductSlug) {
          if (trialEnd) {
            sessionOptions.subscription_data = {
              ...(sessionOptions.subscription_data || {}),
              trial_end: trialEnd,
            };
          } else if (platformSettings?.defaultTrialDays > 0) {
            sessionOptions.subscription_data = {
              ...(sessionOptions.subscription_data || {}),
              trial_period_days: platformSettings.defaultTrialDays,
            };
          }
        }
  
        const session = await stripe.checkout.sessions.create(sessionOptions);
  
        res.json({ id: session.id, url: session.url });
      } catch (error: any) {
        if (["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        console.error("Error creating checkout session:", error);
  
        if (error.type === "StripeAuthenticationError") {
          return res.status(401).json({
            error:
              "Invalid Stripe API Key. Please check your Stripe Secret Key in the Super Admin settings.",
            code: "STRIPE_INVALID_KEY",
          });
        }
  
        if (error.message === "STRIPE_CONFIG_ERROR") {
          return res.status(400).json({
            error:
              "Stripe is not configured. Please provide a valid Stripe Secret Key (sk_test_...) in the Super Admin settings.",
            code: "STRIPE_CONFIG_MISSING",
          });
        }
        if (error.message === "STRIPE_INVALID_KEY_FORMAT") {
          return res.status(400).json({
            error:
              'Invalid Stripe Secret Key format. Your key should start with "sk_" or "rk_". Please check your settings.',
            code: "STRIPE_INVALID_KEY",
          });
        }
        if (error.message === "STRIPE_CATALOG_MISMATCH") {
          return res.status(503).json({ error: "The selected market pricing is temporarily unavailable. Please try again later or book a consultation.", code: "STRIPE_CATALOG_MISMATCH" });
        }
        res.status(500).json({ error: safeErrorMessage(error) });
      }
    })
}
