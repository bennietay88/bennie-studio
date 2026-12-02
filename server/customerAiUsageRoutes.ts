import { queryCurrentAiSubscription } from "./aiEntitlement.js";

import type { Express } from "express";

type Dependencies = {
  app: Express;
  authenticate: any;
  aiAccessGuard: any;
  supabaseAdmin: any;
  refreshLaunchFlags: () => Promise<any>;
};

export function virtualAiCreditBalance(planCreditLimit: unknown, now = new Date()) {
  const parsedLimit = Number(planCreditLimit);
  const monthlyCreditLimit = Number.isFinite(parsedLimit) ? Math.max(0, Math.floor(parsedLimit)) : 0;
  const resetDate = new Date(now);
  const dayOfMonth = resetDate.getUTCDate();
  resetDate.setUTCDate(1);
  resetDate.setUTCMonth(resetDate.getUTCMonth() + 1);
  const lastDayOfMonth = new Date(Date.UTC(resetDate.getUTCFullYear(), resetDate.getUTCMonth() + 1, 0)).getUTCDate();
  resetDate.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth));
  return {
    monthly_credit_limit: monthlyCreditLimit,
    credits_used: 0,
    credits_remaining: monthlyCreditLimit,
    reset_date: resetDate.toISOString(),
  };
}

export function registerCustomerAiUsageRoutes({ app, authenticate, aiAccessGuard, supabaseAdmin, refreshLaunchFlags }: Dependencies) {
  app.get("/api/ai/usage", authenticate, aiAccessGuard, async (req: any, res: any) => {
    const userId = req.user.id;
    try {
      const { data: balance, error: balanceError } = await supabaseAdmin
        .from("ai_credit_balances")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (balanceError) return res.status(503).json({ error: "Failed to fetch usage balance" });

      const { data: subscription, error: subscriptionError } = await queryCurrentAiSubscription(
        supabaseAdmin,
        userId,
        new Date(),
        "*",
      );
      if (subscriptionError) return res.status(503).json({ error: "Failed to verify usage plan" });

      // Display the same active or trial plan allowance checked by aiAccessGuard.
      const defaultBalance = virtualAiCreditBalance((subscription as any)?.plans?.monthly_credit_limit);

      const { data: daily, error: dailyError } = await supabaseAdmin
        .from("ai_daily_usage")
        .select("*")
        .eq("user_id", userId)
        .eq("usage_date", new Date().toISOString().split("T")[0])
        .maybeSingle();

      const { data: logs, error: logsError } = await supabaseAdmin
        .from("ai_generation_logs")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10);

      if (dailyError || logsError) return res.status(503).json({ error: "Failed to fetch usage data" });
      res.setHeader?.("Cache-Control", "private, no-store");
      res.json({
        topupsEnabled: Boolean((await refreshLaunchFlags()).ai_credit_topups_enabled && process.env.AI_PURCHASED_CREDITS_ENABLED === "true"),
        balance: { ...(balance || defaultBalance), purchased_credits_remaining: Number(balance?.purchased_credits_remaining || 0), available_credits: Number((balance || defaultBalance).credits_remaining || 0) + Number(balance?.purchased_credits_remaining || 0) },
        plan: (subscription as any)?.plans || null,
        dailyUsage: daily || { request_count: 0, credits_used: 0, chatgpt_action_count: 0 },
        recentLogs: logs || []
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch usage data" });
    }
  });
}
