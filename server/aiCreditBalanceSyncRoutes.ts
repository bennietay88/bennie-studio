import { z } from "zod";

type Dependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  supabaseAdmin: any;
};

const PayloadSchema = z.object({
  businessId: z.string().uuid(),
  userId: z.string().uuid(),
  monthlyCreditLimit: z.coerce.number().int().min(0).max(1_000_000),
  creditsUsed: z.coerce.number().int().min(0).max(1_000_000).optional(),
});

export function registerAiCreditBalanceSyncRoutes(deps: Dependencies) {
  const { app, authenticate, superAdminOnly, supabaseAdmin } = deps;

  app.post("/api/admin/ai-credit-balances/sync", authenticate, superAdminOnly, async (req: any, res: any) => {
    try {
      const payload = PayloadSchema.parse(req.body || {});
      const [{ data: profile, error: profileError }, { data: business, error: businessError }] = await Promise.all([
        supabaseAdmin.from("profiles").select("id,business_id").eq("id", payload.userId).maybeSingle(),
        supabaseAdmin.from("businesses").select("id,owner_id").eq("id", payload.businessId).maybeSingle(),
      ]);
      if (profileError) throw profileError;
      if (businessError) throw businessError;
      if (!profile || !business || (business.owner_id !== payload.userId && profile.business_id !== payload.businessId)) {
        return res.status(400).json({ error: "The selected user does not belong to the selected business." });
      }

      const creditsUsed = payload.creditsUsed ?? 0;
      const creditsRemaining = Math.max(payload.monthlyCreditLimit - creditsUsed, 0);
      const { data: existing, error: existingError } = await supabaseAdmin
        .from("ai_credit_balances")
        .select("id")
        .eq("user_id", payload.userId)
        .maybeSingle();
      if (existingError) throw existingError;

      const balancePayload = {
        user_id: payload.userId,
        business_id: payload.businessId,
        monthly_credit_limit: payload.monthlyCreditLimit,
        credits_used: creditsUsed,
        credits_remaining: creditsRemaining,
        updated_at: new Date().toISOString(),
      };
      const writeBalance = async (record: Record<string, any>) => existing
        ? await supabaseAdmin.from("ai_credit_balances").update(record).eq("id", existing.id).eq("user_id", payload.userId)
        : await supabaseAdmin.from("ai_credit_balances").insert({ ...record, created_at: new Date().toISOString() });

      let result = await writeBalance(balancePayload);
      if (result.error && (result.error.code === "42703" || /business_id/i.test(result.error.message || ""))) {
        const legacyBalancePayload = { ...balancePayload };
        delete (legacyBalancePayload as any).business_id;
        result = await writeBalance(legacyBalancePayload);
      }
      if (result.error) throw result.error;
      return res.json({ success: true, creditsRemaining });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid request body", details: error.issues.map((issue) => issue.message) });
      }
      console.error("AI credit balance sync failed:", error);
      return res.status(500).json({ error: error?.message || "Failed to sync AI credit balance" });
    }
  });
}
