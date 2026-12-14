import { resolveIntegrationSecret } from "./runtimeIntegrationSecrets.js";
import express, { type Express } from "express";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StripeCommercialPlanCandidate } from "../src/lib/stripeCommercialPlanMapping.js";
import type { z } from "zod";
import { collectedCheckout, quoteSignature, approvedPilot, proposalPaymentMatches } from "./commercialProposal.js";
import {recordNativeProjectPayment} from "./nativeCustomProjectRoutes.js";
import { handleWebsiteAddonWebhook, cancelWebsiteAddonsWithParent } from "./websiteAddonRoutes.js";
import { handleSimpleFunnelAddonWebhook, cancelSimpleFunnelWithParent } from "./simpleFunnelAddon.js";
import { handleUnifiedFunnelTierWebhook, cancelUnifiedFunnelWithParent } from "./unifiedFunnelTiers.js";
import { applyStripeCreditTopup } from "./stripeCreditTopups.js";
import { COMMERCIAL_DEFAULT_COMMITMENT_MONTHS } from "../src/lib/commercialPricing.js";
import { legacyPlanToPublicPlanSlug } from "../src/constants/deliveryStandards.js";
import { handoverGraceUntil } from "../src/lib/billingLifecycle.js";
import { runFunnelAutomations } from "./funnelAutomation.js";
import { queueFunnelTrigger, processFunnelTriggerQueue } from "./funnelTriggerQueue.js";
import { resolveStripeCommercialPlan } from "../src/lib/stripeCommercialPlanMapping.js";
import { recordPaidServicePeriod } from "./paidServicePeriods.js";

type WebhookDependencies = {
 app: Express;
 supabaseAdmin: SupabaseClient;
 refreshPlatformSettings: () => Promise<any>;
 getPlatformSettings: () => any;
 getStripe: (merchantBusinessId?: string) => Promise<Stripe>;
 UUID_SCHEMA: z.ZodType<string>;
 previewClaimSecret: () => string;
 safeErrorMessage: (error: any) => string;
 stripeTimestampToIso: (value?: number | null) => string | null;
 billingGraceUntil: (preferredUnix?: number | null) => string | null;
 resolveBusinessForStripe: (input: {subscriptionId?:string|null;customerId?:string|null}) => Promise<any>;
 syncUserSubscriptionByStripe: (input: any) => Promise<any>;
 insertBillingLifecycleEvent: (payload: Record<string,any>) => Promise<any>;
 insertFinanceTransaction: (payload: Record<string,any>) => Promise<any>;
 sendFunnelEmail: (input:{to:string;subject:string;html:string}) => Promise<void>;
 UNIFIED_FUNNEL_TIERS_ENABLED: boolean;
};
/** Register exactly once, using the dedicated raw-body parser. Current platform settings are read
 * at delivery time, not captured when the application starts. */
export function registerStripeWebhookRoutes({app,supabaseAdmin,refreshPlatformSettings,getStripe,UUID_SCHEMA,previewClaimSecret,safeErrorMessage,stripeTimestampToIso,billingGraceUntil,resolveBusinessForStripe,syncUserSubscriptionByStripe,insertBillingLifecycleEvent,insertFinanceTransaction,sendFunnelEmail,UNIFIED_FUNNEL_TIERS_ENABLED,getPlatformSettings}:WebhookDependencies) {
  // Stripe webhook uses raw bytes; the shared JSON parser bypasses this path.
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
        getPlatformSettings()?.stripeWebhookSecret,
        await resolveIntegrationSecret(supabaseAdmin, "STRIPE_WEBHOOK_SECRET"),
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
      if (!(await recordNativeProjectPayment({db:supabaseAdmin,secret:previewClaimSecret(),finance:insertFinanceTransaction},event,Boolean(businessIdParam))) && !(await handleWebsiteAddonWebhook(supabaseAdmin, getStripe, event)) && !(UNIFIED_FUNNEL_TIERS_ENABLED && await handleUnifiedFunnelTierWebhook(supabaseAdmin, event)) && !(await handleSimpleFunnelAddonWebhook(supabaseAdmin, event))) switch (event.type) {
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
          if ((type === "credits" || type === "one_time_package") && session.payment_status !== "paid") break;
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
              category: type === "credits" ? "AI credit top-ups" : type === "one_time_package" ? "Website services" : type === "funnel_sale" ? "Funnel revenue" : "Subscription revenue",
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
                // The source-linked finance transaction above is the canonical receipt.
              } else if (type === "credits") {
                const topup = await applyStripeCreditTopup(
                  supabaseAdmin,
                  session,
                  event.id,
                  (sessionId) => stripe.checkout.sessions.listLineItems(sessionId),
                );
                if (topup.granted) {
                  console.log(`Successfully added ${topup.credits} credits to business ${businessId}`);
                }
              } else {
                // Existing Subscription logic
                const { data: plansData } = await supabaseAdmin
                  .from("plans")
                  .select("*");
                const plans: (StripeCommercialPlanCandidate & {monthly_credit_limit?:number|null})[] = plansData || [];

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
          if (session.metadata?.type === "credits" && session.payment_status === "paid") {
            const businessId = String(session.metadata.businessId || "");
            if (!UUID_SCHEMA.safeParse(businessId).success) throw Error("CREDIT_TOPUP_BUSINESS_INVALID");
            await insertFinanceTransaction({
              business_id: businessId, source_type: "STRIPE_PAYMENT", source_id: session.id,
              source_event_id: event.id, transaction_type: "income",
              stripe_customer_id: typeof session.customer === "string" ? session.customer : null,
              stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null,
              transaction_date: new Date((session.created || event.created) * 1000).toISOString(),
              posted_date: new Date().toISOString(), description: "Stripe checkout credits",
              currency: session.currency || "USD", amount: Number(session.amount_total || 0) / 100,
              payment_method: "stripe_checkout", payment_processor: "stripe", status: "posted",
              category: "AI credit top-ups", metadata: { stripeSessionId: session.id, checkoutType: "credits" },
            });
            const topup = await applyStripeCreditTopup(
              supabaseAdmin,
              session,
              event.id,
              (sessionId) => stripe.checkout.sessions.listLineItems(sessionId),
            );
            if (topup.granted) {
              console.log(`Successfully added ${topup.credits} credits to business ${session.metadata.businessId}`);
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
      const { error: completionError } = await supabaseAdmin.from("stripe_webhook_events").update({ status: "completed", completed_at: new Date().toISOString(), processing_started_at: null, error_message: null, failed_at: null }).eq("stripe_event_id", event.id).eq("status", "processing");
      if (completionError) throw completionError;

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

}
