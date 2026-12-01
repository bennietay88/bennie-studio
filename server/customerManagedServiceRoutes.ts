type Dependencies = {
  app: any;
  authenticate: any;
  getProfileForUser: (userId: string) => Promise<any>;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  supabaseAdmin: any;
  handoverGraceDays: number;
  handoverGraceUntil: (now: Date) => string;
  getStripe: () => Promise<any>;
  insertBillingLifecycleEvent: (payload: Record<string, any>) => Promise<any>;
  stripeTimestampToIso: (timestamp?: number | null) => string | null;
  safeErrorMessage: (error: unknown) => string;
};

const ACCESS_ERRORS = new Set(["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"]);

export function registerCustomerManagedServiceRoutes({
  app,
  authenticate,
  getProfileForUser,
  assertBusinessAdminAccess,
  handleAccessError,
  supabaseAdmin,
  handoverGraceDays,
  handoverGraceUntil,
  getStripe,
  insertBillingLifecycleEvent,
  stripeTimestampToIso,
  safeErrorMessage,
}: Dependencies) {
  app.post("/api/account/cancel-managed-service", authenticate, async (req: any, res: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!profile.business_id) return res.status(404).json({ error: "No business found for this account" });
      await assertBusinessAdminAccess(req.user.id, profile.business_id);

      const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : null;
      const [{ data: business, error: businessError }, { data: subscription, error: subscriptionError }] = await Promise.all([
        supabaseAdmin.from("businesses")
          .select("id,name,subscription_status,stripe_subscription_id,handover_grace_until,managed_service_cancellation_requested_at")
          .eq("id", profile.business_id).single(),
        supabaseAdmin.from("user_subscriptions")
          .select("id,status,renewal_state,minimum_term_end_date,cancel_at_period_end,stripe_subscription_id,current_period_end,cancellation_requested_at")
          .eq("user_id", req.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (businessError || !business) return res.status(404).json({ error: "Business not found" });
      if (subscriptionError) throw subscriptionError;

      if (String(business.subscription_status || "").toLowerCase() === "canceled") {
        return res.json({ state: "cancelled", handoverGraceUntil: business.handover_grace_until || null, handoverGraceDays });
      }

      const stripeSubscriptionId = subscription?.stripe_subscription_id || business.stripe_subscription_id;
      if (!stripeSubscriptionId) {
        return res.status(409).json({ error: "No managed Stripe subscription is attached to this account. Please contact support before deleting the account." });
      }
      if (!subscription?.id) {
        return res.status(409).json({ error: "The billing record is incomplete. Please contact support so cancellation can be reconciled safely." });
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const today = nowIso.slice(0, 10);
      const minimumTermEndDate = subscription.minimum_term_end_date || null;
      const minimumTermMature = !minimumTermEndDate || minimumTermEndDate <= today;

      await supabaseAdmin.from("businesses").update({ managed_service_cancellation_requested_at: nowIso }).eq("id", business.id);

      if (!minimumTermMature) {
        const { error } = await supabaseAdmin.from("user_subscriptions").update({
          renewal_state: "cancellation_requested",
          cancellation_requested_at: nowIso,
          cancellation_reason: reason,
          cancel_at_period_end: false,
        }).eq("id", subscription.id);
        if (error) throw error;
        await insertBillingLifecycleEvent({
          business_id: business.id,
          event_type: "cancellation_requested",
          status: "open",
          source: "customer",
          metadata: { minimumTermEndDate, reason: reason || null },
        });
        return res.json({
          state: "cancellation_requested",
          minimumTermEndDate,
          message: `Cancellation recorded. The subscription cannot end before ${minimumTermEndDate}.`,
        });
      }

      const stripe = await getStripe();
      const current = await stripe.subscriptions.retrieve(stripeSubscriptionId);
      if (current.status === "canceled") {
        const graceUntil = handoverGraceUntil(now);
        await supabaseAdmin.from("businesses").update({
          subscription_status: "canceled",
          status: "inactive",
          managed_service_cancellation_effective_at: nowIso,
          handover_grace_until: graceUntil,
        }).eq("id", business.id);
        const { error } = await supabaseAdmin.from("user_subscriptions").update({
          status: "canceled",
          renewal_state: "cancelled",
          cancel_at_period_end: true,
          cancellation_effective_at: nowIso,
          cancellation_reason: reason,
          last_stripe_sync_at: nowIso,
        }).eq("id", subscription.id);
        if (error) throw error;
        return res.json({ state: "cancelled", handoverGraceUntil: graceUntil, handoverGraceDays });
      }

      const scheduled: any = current.cancel_at_period_end
        ? current
        : await stripe.subscriptions.update(stripeSubscriptionId, { cancel_at_period_end: true });
      if (!scheduled.cancel_at_period_end) throw new Error("STRIPE_CANCELLATION_NOT_CONFIRMED");

      const { error } = await supabaseAdmin.from("user_subscriptions").update({
        renewal_state: "cancellation_scheduled",
        cancel_at_period_end: true,
        cancellation_requested_at: subscription.cancellation_requested_at || nowIso,
        cancellation_scheduled_at: nowIso,
        cancellation_reason: reason,
        last_stripe_sync_at: nowIso,
      }).eq("id", subscription.id);
      if (error) throw error;

      await insertBillingLifecycleEvent({
        business_id: business.id,
        event_type: "cancellation_scheduled",
        status: "resolved",
        source: "customer",
        metadata: { stripeSubscriptionId, currentPeriodEnd: stripeTimestampToIso(scheduled.current_period_end), reason: reason || null },
        resolved_at: nowIso,
      });

      return res.json({
        state: "cancellation_scheduled",
        currentPeriodEnd: stripeTimestampToIso(scheduled.current_period_end),
        handoverGraceDays,
        message: "Managed service will end at the close of the current eligible billing period. A 14-day website migration window begins when the subscription ends.",
      });
    } catch (error: any) {
      if (ACCESS_ERRORS.has(error?.message)) return handleAccessError(res, error);
      console.error("[Managed Service Cancellation] Failed:", error);
      return res.status(500).json({ error: safeErrorMessage(error) || "Unable to schedule managed-service cancellation" });
    }
  });
}
