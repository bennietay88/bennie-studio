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

      const { data: existing, error: existingError } = await supabaseAdmin
        .from("ai_credit_balances")
        .select("id,credits_used,credits_remaining,monthly_credit_limit,updated_at")
        .eq("user_id", payload.userId)
        .maybeSingle();
      if (existingError) throw existingError;

      // An allowance-only sync must not silently reset accumulated usage.
      // Explicit admin adjustments retain their established behavior.
      const creditsUsed = payload.creditsUsed ?? Number(existing?.credits_used ?? 0);
      const creditsRemaining = Math.max(payload.monthlyCreditLimit - creditsUsed, 0);
      const balancePayload = {
        user_id: payload.userId,
        monthly_credit_limit: payload.monthlyCreditLimit,
        credits_used: creditsUsed,
        credits_remaining: creditsRemaining,
        updated_at: new Date().toISOString(),
      };

      // This is an optimistic compare-and-swap against the authoritative user
      // balance. A generation debit/refund or another sync wins rather than
      // being overwritten. The production table has no business_id column;
      // membership has already been verified above.
      if (existing) {
        let update = supabaseAdmin.from("ai_credit_balances").update(balancePayload)
          .eq("id", existing.id).eq("user_id", payload.userId);
        for (const column of ["credits_used", "credits_remaining", "monthly_credit_limit", "updated_at"] as const) {
          update = existing[column] == null ? update.is(column, null) : update.eq(column, existing[column]);
        }
        const { data: written, error } = await update.select("id").maybeSingle();
        if (error) throw error;
        if (!written) return res.status(409).json({ error: "AI_CREDIT_BALANCE_CHANGED", message: "Credit usage changed. Refresh the balance before syncing again." });
      } else {
        const { error } = await supabaseAdmin.from("ai_credit_balances")
          .insert({ ...balancePayload, created_at: new Date().toISOString() });
        if (error?.code === "23505") return res.status(409).json({ error: "AI_CREDIT_BALANCE_CHANGED", message: "A balance was created concurrently. Refresh before syncing again." });
        if (error) throw error;
      }
      res.setHeader?.("Cache-Control", "private, no-store");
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
