import type { SupabaseClient } from "@supabase/supabase-js";

export function handleProfileAccessError(res: any, err: any) {
  if (err?.message === "PROFILE_NOT_FOUND") return res.status(403).json({ error: "Profile not found" });
  if (err?.message === "ACCOUNT_DISABLED") return res.status(403).json({ error: "Account access is disabled" });
  return null;
}
export function createBusinessAccess(supabaseAdmin: SupabaseClient) {
  const getProfileForUser = async (userId: string) => {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, role, business_id, staff_permissions, status")
      .eq("id", userId)
      .single();
    if (error || !data) throw new Error("PROFILE_NOT_FOUND");
    if (String(data.status || "").toLowerCase() !== "active") {
      throw new Error("ACCOUNT_DISABLED");
    }
    return data;
  };

  const assertBusinessAccess = async (userId: string, businessId: string) => {
    if (!businessId) throw new Error("BUSINESS_ID_REQUIRED");

    const profile = await getProfileForUser(userId);
    if (profile.role === "super_admin" || profile.role === "platform_staff") return profile;

    const { data: business, error } = await supabaseAdmin
      .from("businesses")
      .select("id, owner_id")
      .eq("id", businessId)
      .single();

    if (error || !business) throw new Error("BUSINESS_NOT_FOUND");
    if (business.owner_id !== userId && profile.business_id !== businessId) {
      throw new Error("FORBIDDEN_BUSINESS_ACCESS");
    }
    return profile;
  };

  const assertBusinessRoleAccess = async (
    userId: string,
    businessId: string,
    options: {
      customerRoles?: string[];
      platformPermissions?: string[];
    } = {},
  ) => {
    const profile = await assertBusinessAccess(userId, businessId);
    if (profile.role === "super_admin") return profile;

    if (profile.role === "platform_staff") {
      const allowed = options.platformPermissions || [];
      const permissions = Array.isArray(profile.staff_permissions) ? profile.staff_permissions : [];
      if (allowed.some((permission) => permissions.includes(permission))) return profile;
      throw new Error("FORBIDDEN_BUSINESS_ACCESS");
    }

    const customerRoles = options.customerRoles || [];
    if (customerRoles.includes(profile.role) && profile.business_id === businessId) return profile;
    throw new Error("FORBIDDEN_BUSINESS_ACCESS");
  };

  const assertBusinessAdminAccess = (
    userId: string,
    businessId: string,
    platformPermissions: string[] = [],
  ) =>
    assertBusinessRoleAccess(userId, businessId, {
      customerRoles: ["business_admin"],
      platformPermissions,
    });

  const handleAccessError = (res: any, err: any) => {
    if (err?.message === "BUSINESS_ID_REQUIRED") {
      return res.status(400).json({ error: "Missing businessId" });
    }
    if (err?.message === "BUSINESS_NOT_FOUND") {
      return res.status(404).json({ error: "Business not found" });
    }
    const profileError = handleProfileAccessError(res, err);
    if (profileError) return profileError;
    if (err?.message === "FORBIDDEN_BUSINESS_ACCESS") {
      return res.status(403).json({ error: "Forbidden: business access required" });
    }
     return res.status(500).json({ error: err?.message || "Access check failed" });
  };


  return { getProfileForUser, assertBusinessAccess, assertBusinessRoleAccess, assertBusinessAdminAccess, handleAccessError };
}
