import type { Express } from "express";
import { z } from "zod";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  authenticate: any;
  getStripe: () => Promise<any>;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  insertBillingLifecycleEvent: (payload: Record<string, any>) => Promise<any>;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
};

export function registerCustomerSubscriptionRoutes({
  app,
  supabaseAdmin,
  authenticate,
  getStripe,
  assertBusinessAdminAccess,
  handleAccessError,
  insertBillingLifecycleEvent,
  validateBody,
  uuidSchema: UUID_SCHEMA,
}: Dependencies) {
  app.post("/api/subscription/cancellation-request", authenticate, async (req: any, res: any) => {
    const body = validateBody(z.object({ businessId: UUID_SCHEMA, reason: z.string().trim().min(3).max(1000) }), req, res);
    if (!body) return;
    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId);
      const { data: businessOwner } = await supabaseAdmin.from("businesses").select("owner_id").eq("id", body.businessId).maybeSingle();
      const subscriptionUserId = businessOwner?.owner_id || req.user.id;
      const { data: subscription, error } = await supabaseAdmin.from("user_subscriptions")
        .select("id,status,minimum_term_end_date,renewal_state,cancel_at_period_end,cancellation_requested_at,cancellation_reason,stripe_subscription_id")
        .eq("user_id", subscriptionUserId)
        .in("status", ["active", "trialing", "past_due"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !subscription) return res.status(404).json({ error: "Active subscription not found" });
      const today = new Date();
      const termEnd = subscription.minimum_term_end_date ? new Date(`${subscription.minimum_term_end_date}T00:00:00Z`) : null;
      const beforeMinimumTerm = Boolean(termEnd && termEnd.getTime() > today.getTime());
      const alreadyRequested = subscription.renewal_state === "cancellation_requested" || subscription.renewal_state === "cancellation_scheduled" || subscription.renewal_state === "cancelled";
      if (alreadyRequested) {
        return res.status(200).json({
          request: { id: subscription.id, renewal_state: subscription.renewal_state, cancellation_requested_at: subscription.cancellation_requested_at, cancellation_reason: subscription.cancellation_reason, cancel_at_period_end: subscription.cancel_at_period_end, minimum_term_end_date: subscription.minimum_term_end_date },
          beforeMinimumTerm: Boolean(termEnd && termEnd.getTime() > today.getTime()),
          idempotent: true,
          message: subscription.renewal_state === "cancellation_scheduled" || subscription.renewal_state === "cancelled" ? "Your cancellation is already scheduled." : "Your cancellation request is already recorded.",
        });
      }
      if (!beforeMinimumTerm && !subscription.stripe_subscription_id && !alreadyRequested) {
        return res.status(409).json({ error: "Subscription is missing its Stripe subscription reference", code: "STRIPE_SUBSCRIPTION_REFERENCE_MISSING" });
      }
      if (!beforeMinimumTerm && subscription.stripe_subscription_id && !alreadyRequested) {
        try {
          const stripe = await getStripe();
          const stripeSubscription = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id);
          if (stripeSubscription.status === "canceled") {
            await supabaseAdmin.from("user_subscriptions").update({ status: "canceled", renewal_state: "cancelled", cancel_at_period_end: true, cancellation_requested_at: today.toISOString(), cancellation_reason: body.reason }).eq("id", subscription.id);
            return res.status(200).json({ beforeMinimumTerm: false, message: "Your subscription is already canceled." });
          }
          const updatedStripe = await stripe.subscriptions.update(subscription.stripe_subscription_id, { cancel_at_period_end: true });
          if (!updatedStripe.cancel_at_period_end) return res.status(502).json({ error: "Stripe did not confirm cancellation at period end", code: "STRIPE_CANCELLATION_NOT_CONFIRMED" });
        } catch (stripeError: any) {
          console.error("Stripe cancellation request failed", stripeError);
          return res.status(502).json({ error: "Cancellation could not be confirmed with Stripe", code: "STRIPE_CANCELLATION_FAILED" });
        }
      }
      const { data: updated, error: updateError } = await supabaseAdmin.from("user_subscriptions").update({
        renewal_state: "cancellation_requested",
        cancellation_requested_at: today.toISOString(),
        cancel_at_period_end: !beforeMinimumTerm,
        cancellation_reason: body.reason,
      }).eq("id", subscription.id).select("id,renewal_state,cancellation_requested_at,cancel_at_period_end,minimum_term_end_date").single();
      if (updateError) return res.status(503).json({ error: "Cancellation request could not be saved" });
      await insertBillingLifecycleEvent({ business_id: body.businessId, event_type: "cancellation_requested", status: "open", source: "customer", metadata: { reason: body.reason, beforeMinimumTerm } });
      return res.status(alreadyRequested ? 200 : 202).json({ request: updated, beforeMinimumTerm, message: beforeMinimumTerm ? "Your request is recorded and will be reviewed against the minimum term." : "Your subscription will end at the current billing period." });
    } catch (error: any) {
      return handleAccessError(res, error);
    }
  });
}
