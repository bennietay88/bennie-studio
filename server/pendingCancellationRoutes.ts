import type { Express, Request, Response } from "express";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  getStripe: () => Promise<any>;
  getProfileForUser: (userId: string) => Promise<any>;
  handoverGraceUntil: (value: string) => string;
  insertBillingLifecycleEvent: (payload: Record<string, any>) => Promise<any>;
  processPendingCancellations: () => Promise<Record<string, unknown>>;
};

type ProcessorDependencies = Omit<Dependencies, "app" | "processPendingCancellations">;

export function createPendingCancellationsProcessor({
  supabaseAdmin,
  getStripe,
  getProfileForUser,
  handoverGraceUntil,
  insertBillingLifecycleEvent,
}: ProcessorDependencies) {
  return async () => {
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
}

export function registerPendingCancellationRoutes({
  app,
  supabaseAdmin,
  processPendingCancellations,
}: Pick<Dependencies, "app" | "supabaseAdmin" | "processPendingCancellations">) {
  const isAuthorized = (req: Request) => {
    const cronSecret = process.env.CRON_SECRET;
    return Boolean(cronSecret && req.headers.authorization === `Bearer ${cronSecret}`);
  };

  const handlePendingCancellations = async (req: Request, res: Response) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });
    try {
      return res.json({ success: true, ...(await processPendingCancellations()) });
    } catch (error: any) {
      console.error("Billing cancellation worker failed", { error: error?.message || error });
      return res.status(500).json({ error: "Billing cancellation worker failed; retry scheduled." });
    }
  };
  app.post("/api/internal/billing/process-cancellations", handlePendingCancellations);
  // Vercel Cron invokes GET; keep POST for manual/internal runners.
  app.get("/api/internal/billing/process-cancellations", handlePendingCancellations);
  app.get("/api/internal/billing/cancellation-status", async (req: Request, res: Response) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: "Unauthorized" });
    const { data, error } = await supabaseAdmin.from("billing_worker_runs")
      .select("id,worker_name,started_at,completed_at,status,scanned_count,processed_count,failed_count,error_summary,metadata")
      .eq("worker_name", "pending-cancellations").order("started_at", { ascending: false }).limit(10);
    if (error) return res.status(503).json({ error: "Worker status unavailable" });
    return res.json({ runs: data || [] });
  });
}
