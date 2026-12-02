import type { Application } from "express";

export async function claimPendingCustomerBusiness(supabaseAdmin: any, userId: string, email: string) {
  if (!userId || !email) return null;
  const normalizedEmail = String(email).trim().toLowerCase();
  const { data: pendingBusiness, error: pendingError } = await supabaseAdmin
    .from("businesses")
    .select("id")
    .is("owner_id", null)
    .eq("status", "pending")
    .contains("onboarding_steps", { customerContact: { email: normalizedEmail } })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (pendingError) throw pendingError;
  if (!pendingBusiness) return null;
  const { data: claimedBusiness, error: claimError } = await supabaseAdmin
    .from("businesses")
    .update({ owner_id: userId, updated_at: new Date().toISOString() })
    .eq("id", pendingBusiness.id).is("owner_id", null).select("id").maybeSingle();
  if (claimError) throw claimError;
  if (!claimedBusiness) return null;
  const { data: claimedProfile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({ business_id: pendingBusiness.id, role: "business_admin", status: "active", onboarding_completed: false })
    .eq("id", userId).is("business_id", null).select("*").single();
  if (profileError) throw profileError;
  return { businessId: pendingBusiness.id, profile: claimedProfile };
}

export function registerProfileProvisioningRoutes(
  app: Application,
  { authenticate, supabaseAdmin }: { authenticate: any; supabaseAdmin: any },
) {
  app.post("/api/auth/ensure-profile", authenticate, async (req: any, res: any) => {
    const userId = String(req.user?.id || "");
    const email = String(req.user?.email || "").trim().toLowerCase();
    const signupKind = String(req.user?.user_metadata?.signup_kind || "").trim().toLowerCase();
    const initialRole = signupKind === "affiliate" ? "affiliate" : "business_admin";
    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    try {
      const { data: existing, error: existingError } = await supabaseAdmin
        .from("profiles").select("*").eq("id", userId).maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        if (!existing.business_id && email && !["super_admin", "platform_staff", "affiliate"].includes(String(existing.role || ""))) {
          const claimed = await claimPendingCustomerBusiness(supabaseAdmin, userId, email);
          if (claimed?.profile) return res.json({ profile: claimed.profile, created: false, customerBusinessClaimed: true });
        }
        return res.json({ profile: existing, created: false });
      }

      const { data: created, error: createError } = await supabaseAdmin
        .from("profiles")
        .insert({ id: userId, email, role: initialRole })
        .select("*")
        .single();
      if (createError) {
        // Another auth callback may win the insert race; preserve its profile and role.
        const { data: raced } = await supabaseAdmin.from("profiles").select("*").eq("id", userId).maybeSingle();
        if (raced) return res.json({ profile: raced, created: false });
        throw createError;
      }
      if (email && initialRole === "business_admin") {
        const claimed = await claimPendingCustomerBusiness(supabaseAdmin, userId, email);
        if (claimed?.profile) return res.status(201).json({ profile: claimed.profile, created: true, customerBusinessClaimed: true });
      }
      return res.status(201).json({ profile: created, created: true });
    } catch (error) {
      console.error("Profile provisioning failed", error);
      return res.status(503).json({ error: "PROFILE_PROVISIONING_FAILED" });
    }
  });
}
