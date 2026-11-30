import type { Express } from "express";
import { z } from "zod";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  validateBody: any;
  EMAIL_SCHEMA: z.ZodTypeAny;
  UUID_SCHEMA: z.ZodTypeAny;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<any>;
  handleAccessError: (res: any, error: unknown) => any;
  getServiceRoleKey: () => string;
  supabaseUrl: string;
  createClient: (...args: any[]) => any;
  safeErrorMessage: (error: unknown) => string;
  getProfileForUser: (userId: string) => Promise<any>;
};

export function registerTeamMemberRoutes({
  app,
  authenticate,
  supabaseAdmin,
  validateBody,
  EMAIL_SCHEMA,
  UUID_SCHEMA,
  assertBusinessRoleAccess,
  handleAccessError,
  getServiceRoleKey,
  supabaseUrl,
  createClient,
  safeErrorMessage,
  getProfileForUser,
}: Dependencies) {
  // Admin Member Routes
  app.post("/api/admin/create-member", authenticate, async (req, res) => {
    const body = validateBody(z.object({
      email: EMAIL_SCHEMA,
      password: z.string().min(12).max(200),
      role: z.enum(["business_admin", "staff"]),
      businessId: UUID_SCHEMA,
    }), req, res);
    if (!body) return;
    const { email, password, role, businessId } = body;
    const userId = (req as any).user.id;

    try {
      // The shared role check allows only this business's admin or a super admin.
      await assertBusinessRoleAccess(userId, businessId, { customerRoles: ["business_admin"] });

      const supabaseServiceKey = getServiceRoleKey();
      if (!supabaseServiceKey) {
        return res.status(500).json({
          error: "Server configuration error: Service role key missing",
        });
      }

      const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // 2. Create user in Auth
      const { data: authUser, error: authError } =
        await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { role, business_id: businessId },
        });

      if (authError) throw authError;

      // 3. Profiles table
      const { error: profileError } = await adminClient
        .from("profiles")
        .upsert({
          id: authUser.user.id,
          email: email.toLowerCase(),
          role: role,
          business_id: businessId,
          onboarding_completed: true,
        });

      if (profileError) throw profileError;

      res.status(200).json({
        success: true,
        message: "Member created successfully",
        userId: authUser.user.id,
      });
    } catch (err: any) {
      if (
        [
          "BUSINESS_ID_REQUIRED",
          "BUSINESS_NOT_FOUND",
          "PROFILE_NOT_FOUND",
          "FORBIDDEN_BUSINESS_ACCESS",
          "ACCOUNT_DISABLED",
        ].includes(err?.message)
      ) {
        return handleAccessError(res, err);
      }
      console.error("Error creating team member:", err);
      res.status(500).json({ error: safeErrorMessage(err) });
    }
  });

  app.patch("/api/admin/team-members/:memberId", authenticate, async (req: any, res) => {
    const memberId = String(req.params.memberId || "");
    const body = validateBody(z.object({ role: z.enum(["business_admin", "staff"]), businessId: UUID_SCHEMA }), req, res);
    if (!body || !UUID_SCHEMA.safeParse(memberId).success) return;
    try {
      await assertBusinessRoleAccess(req.user.id, body.businessId, { customerRoles: ["business_admin"] });
      if (memberId === req.user.id) return res.status(400).json({ error: "You cannot change your own role" });
      const { data: member } = await supabaseAdmin.from("profiles").select("id,business_id,role").eq("id", memberId).maybeSingle();
      if (!member || member.business_id !== body.businessId) return res.status(404).json({ error: "Team member not found" });
      if (member.role === "business_admin" && body.role !== "business_admin") {
        const { count, error: countError } = await supabaseAdmin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("business_id", body.businessId)
          .eq("role", "business_admin");
        if (countError) throw countError;
        if ((count || 0) <= 1) return res.status(409).json({ error: "The final business admin cannot be demoted" });
      }
      const { error } = await supabaseAdmin.from("profiles").update({ role: body.role }).eq("id", memberId).eq("business_id", body.businessId);
      if (error) throw error;
      await supabaseAdmin.from("admin_action_audit_logs").insert({
        actor_user_id: req.user.id,
        actor_email: req.user.email || null,
        action_type: "team_member_role_changed",
        target_type: "profile",
        target_id: memberId,
        metadata: { businessId: body.businessId, fromRole: member.role, toRole: body.role },
      });
      return res.json({ success: true });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      console.error("Team role update failed", error?.message || error);
      return res.status(503).json({ error: "Team role could not be updated" });
    }
  });

  app.delete("/api/admin/team-members/:memberId", authenticate, async (req: any, res) => {
    const memberId = String(req.params.memberId || "");
    const businessId = String(req.body?.businessId || req.query.businessId || "");
    if (!UUID_SCHEMA.safeParse(memberId).success || !UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Valid member and business IDs are required" });
    try {
      await assertBusinessRoleAccess(req.user.id, businessId, { customerRoles: ["business_admin"] });
      if (memberId === req.user.id) return res.status(400).json({ error: "You cannot remove yourself" });
      const { data: member } = await supabaseAdmin.from("profiles").select("id,role").eq("id", memberId).eq("business_id", businessId).maybeSingle();
      if (!member) return res.status(404).json({ error: "Team member not found" });
      if (member.role === "business_admin") {
        const { count, error: countError } = await supabaseAdmin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId)
          .eq("role", "business_admin");
        if (countError) throw countError;
        if ((count || 0) <= 1) return res.status(409).json({ error: "The final business admin cannot be removed" });
      }
      const { error } = await supabaseAdmin.from("profiles").update({ business_id: null, role: "client" }).eq("id", memberId).eq("business_id", businessId);
      if (error) throw error;
      await supabaseAdmin.from("admin_action_audit_logs").insert({
        actor_user_id: req.user.id,
        actor_email: req.user.email || null,
        action_type: "team_member_removed",
        target_type: "profile",
        target_id: memberId,
        metadata: { businessId, previousRole: member.role },
      });
      return res.json({ success: true });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      console.error("Team member removal failed", error?.message || error);
      return res.status(503).json({ error: "Team member could not be removed" });
    }
  });

  app.patch("/api/admin/platform-staff/:memberId/permissions", authenticate, async (req: any, res) => {
    const memberId = String(req.params.memberId || "");
    const body = validateBody(z.object({ permissions: z.array(z.string().trim().min(1).max(80)).max(50) }), req, res);
    if (!body || !UUID_SCHEMA.safeParse(memberId).success) return;
    let caller: any;
    try {
      caller = await getProfileForUser(req.user.id);
    } catch (error: any) {
      if (["PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
      return res.status(503).json({ error: "Unable to verify platform staff access" });
    }
    if (caller?.role !== "super_admin") return res.status(403).json({ error: "Super admin access required" });
    const { data: member } = await supabaseAdmin.from("profiles").select("id,role").eq("id", memberId).maybeSingle();
    if (!member || member.role !== "platform_staff") return res.status(404).json({ error: "Platform staff member not found" });
    const { error } = await supabaseAdmin.from("profiles").update({ staff_permissions: body.permissions }).eq("id", memberId);
    if (error) return res.status(503).json({ error: "Staff permissions could not be updated" });
    return res.json({ success: true, permissions: body.permissions });
  });

}
