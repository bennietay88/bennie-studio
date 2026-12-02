type PlanProjection = "monthly_credit_limit,chatgpt_enabled" | "slug" | "*";

/** Keep API access/display subscription selection aligned with validate_and_deduct_credits. */
export function queryCurrentAiSubscription(
  db: any,
  userId: string,
  now = new Date(),
  planProjection: PlanProjection = "monthly_credit_limit,chatgpt_enabled",
) {
  return db
    .from("user_subscriptions")
    .select(`current_period_end,plans(${planProjection})`)
    .eq("user_id", userId)
    .in("status", ["active", "trialing"])
    .or(`current_period_end.is.null,current_period_end.gte.${now.toISOString()}`)
    .order("current_period_end", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
}
