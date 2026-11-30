import { queryCurrentAiSubscription } from "./aiEntitlement.js";

type Dependencies = {
  getProfileForUser: (userId: string) => Promise<any>;
  refreshLaunchFlags: () => Promise<any>;
  supabaseAdmin: any;
};

export function createAiAccessGuard({ getProfileForUser, refreshLaunchFlags, supabaseAdmin }: Dependencies) {
  return async (req: any, res: any, next: any) => {
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active") return res.status(403).json({ error: "ACCOUNT_DISABLED", code: "ACCOUNT_DISABLED" });
      const flags = await refreshLaunchFlags();
      const isStaff = ["super_admin", "platform_staff"].includes(String(profile.role));
      if (isStaff) {
        if (!flags.internal_ai_content_engine) return res.status(403).json({ error: "INTERNAL_AI_DISABLED", code: "INTERNAL_AI_DISABLED" });
        req.aiInternal = true;
        return next();
      }
      let isInternalOwner = false;
      if (profile.business_id && profile.role === "business_admin") {
        const { data: owner } = await supabaseAdmin
          .from("businesses")
          .select("internal_access_mode,owner_id")
          .eq("id", profile.business_id)
          .maybeSingle();
        isInternalOwner = owner?.internal_access_mode === "owner" && owner.owner_id === req.user.id;
      }
      if (!flags.customer_ai_controls && !isInternalOwner) {
        return res.status(403).json({ error: "CUSTOMER_AI_DISABLED", code: "CUSTOMER_AI_DISABLED" });
      }
      const { data: subscription, error: subscriptionError } = await queryCurrentAiSubscription(supabaseAdmin, req.user.id);
      if (subscriptionError) throw subscriptionError;
      const plan = subscription?.plans;
      if (!plan || Number(plan.monthly_credit_limit || 0) <= 0) {
        return res.status(403).json({ error: "CUSTOMER_AI_DISABLED", code: "CUSTOMER_AI_DISABLED" });
      }
      req.aiInternal = false;
      return next();
    } catch (error) {
      if (["ACCOUNT_DISABLED", "PROFILE_NOT_FOUND"].includes(String((error as any)?.message))) {
        return res.status(403).json({ error: "ACCOUNT_DISABLED", code: "ACCOUNT_DISABLED" });
      }
      console.error("AI access guard failed", error);
      return res.status(503).json({ error: "AI_ACCESS_CHECK_UNAVAILABLE" });
    }
  };
}
