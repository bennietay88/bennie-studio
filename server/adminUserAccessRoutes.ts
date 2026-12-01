import type { AdminAccountLifecycleDependencies } from "./adminAccountLifecycleTypes.js";
import { writeAdminUserAudit } from "./adminUserLifecycleAudit.js";

type Dependencies = Pick<
  AdminAccountLifecycleDependencies,
  "app" | "authenticate" | "superAdminOnly" | "UUID_SCHEMA" | "validateBody" | "z" | "supabaseAdmin" | "safeErrorMessage"
>;

export function registerAdminUserAccessRoutes(deps: Dependencies) {
  const { app, authenticate, superAdminOnly, UUID_SCHEMA, validateBody, z, supabaseAdmin, safeErrorMessage } = deps;
  const DEFAULT_PLATFORM_STAFF_PERMISSIONS_SERVER = [
    "prospects",
    "sales",
    "delivery",
    "approvals",
    "support",
    "customer_health",
    "finance",
  ];
  app.patch(
    "/api/admin/users/:userId/status",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const userId = String(req.params.userId || "").trim();
      if (!UUID_SCHEMA.safeParse(userId).success) {
        return res.status(400).json({ error: "Invalid user ID" });
      }
      const body = validateBody(
        z.object({ status: z.enum(["active", "suspended"]) }).strict(),
        req,
        res,
      );
      if (!body) return;
      if (userId === req.user.id && body.status === "suspended") {
        return res.status(409).json({ error: "You cannot suspend your own super admin account." });
      }

      try {
        const { data: targetUser, error: targetError } = await supabaseAdmin
          .from("profiles")
          .select("id,email,full_name,role,status")
          .eq("id", userId)
          .maybeSingle();
        if (targetError) throw targetError;
        if (!targetUser) return res.status(404).json({ error: "User profile not found." });
        if (String(targetUser.status || "").toLowerCase() === "terminated") {
          return res.status(409).json({ error: "A terminated user cannot be restored or suspended. Permanently delete the user or leave the record terminated." });
        }

        const { data: updatedUser, error: updateError } = await supabaseAdmin
          .from("profiles")
          .update({ status: body.status })
          .eq("id", userId)
          .select("id,status")
          .single();
        if (updateError) throw updateError;

        await writeAdminUserAudit(
          supabaseAdmin,
          req,
          body.status === "suspended" ? "user.suspended" : "user.restored",
          { id: userId, label: targetUser.email || targetUser.full_name || userId },
          { previousStatus: targetUser.status || null, status: body.status },
        );

        return res.json({ success: true, user: updatedUser });
      } catch (error: any) {
        console.error("[Admin User Status] Failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) || "Unable to update user status" });
      }
    },
  );

  app.post(
    "/api/admin/users/bulk-suspend",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const body = validateBody(
        z.object({
          userIds: z.array(UUID_SCHEMA).min(1).max(100),
        }).strict(),
        req,
        res,
      );
      if (!body) return;

      const userIds = Array.from(new Set(body.userIds));
      if (userIds.includes(req.user.id)) {
        return res.status(409).json({ error: "Bulk suspend cannot include your own super admin account." });
      }

      try {
        const { data: targets, error: targetError } = await supabaseAdmin
          .from("profiles")
          .select("id,email,full_name,status")
          .in("id", userIds);
        if (targetError) throw targetError;

        const rows = targets || [];
        const terminatedIds = rows
          .filter((row: any) => String(row.status || "").toLowerCase() === "terminated")
          .map((row: any) => row.id);
        const eligibleIds = rows
          .filter((row: any) => String(row.status || "").toLowerCase() !== "terminated")
          .map((row: any) => row.id);

        if (!eligibleIds.length) {
          return res.status(409).json({
            error: "No selected users can be suspended.",
            skippedTerminatedIds: terminatedIds,
          });
        }

        const { data: updated, error: updateError } = await supabaseAdmin
          .from("profiles")
          .update({ status: "suspended" })
          .in("id", eligibleIds)
          .select("id");
        if (updateError) throw updateError;

        const suspendedIds = (updated || []).map((row: any) => row.id);
        await writeAdminUserAudit(
          supabaseAdmin,
          req,
          "users.bulk_suspended",
          { id: suspendedIds.join(","), label: `${suspendedIds.length} users` },
          {
            selectedUserIds: userIds,
            suspendedUserIds: suspendedIds,
            skippedTerminatedIds: terminatedIds,
          },
        );

        return res.json({
          success: true,
          suspendedIds,
          skippedTerminatedIds: terminatedIds,
        });
      } catch (error: any) {
        console.error("[Admin Bulk Suspend] Failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) || "Unable to suspend selected users" });
      }
    },
  );

  app.patch(
    "/api/admin/users/:userId/role",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const userId = String(req.params.userId || "").trim();
      if (!UUID_SCHEMA.safeParse(userId).success) {
        return res.status(400).json({ error: "Invalid user ID" });
      }
      const body = validateBody(
        z.object({
          role: z.enum(["super_admin", "platform_staff", "business_admin", "staff", "affiliate"]),
        }).strict(),
        req,
        res,
      );
      if (!body) return;
      if (userId === req.user.id) {
        return res.status(409).json({ error: "Change another super admin first; you cannot change your own role here." });
      }

      try {
        const { data: targetUser, error: targetError } = await supabaseAdmin
          .from("profiles")
          .select("id,email,full_name,role,status,staff_permissions,business_id,default_account_id")
          .eq("id", userId)
          .maybeSingle();
        if (targetError) throw targetError;
        if (!targetUser) return res.status(404).json({ error: "User profile not found." });
        if (String(targetUser.status || "").toLowerCase() === "terminated") {
          return res.status(409).json({ error: "A terminated user's role cannot be changed." });
        }

        const leavesTenantScope = ["platform_staff", "affiliate"].includes(body.role);
        if (leavesTenantScope) {
          const { count: ownedBusinessCount, error: ownershipError } = await supabaseAdmin
            .from("businesses")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", userId);
          if (ownershipError) throw ownershipError;
          if ((ownedBusinessCount || 0) > 0) {
            return res.status(409).json({
              error: "Transfer or remove this user's business ownership before moving them to a platform or affiliate role.",
              code: "BUSINESS_OWNERSHIP_TRANSFER_REQUIRED",
            });
          }

          const { count: ownedAccountCount, error: accountOwnershipError } = await supabaseAdmin
            .from("account_memberships")
            .select("account_id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("status", "active")
            .eq("role", "owner");
          if (accountOwnershipError) throw accountOwnershipError;
          if ((ownedAccountCount || 0) > 0) {
            return res.status(409).json({
              error: "Transfer this user's customer account ownership before moving them to a platform or affiliate role.",
              code: "ACCOUNT_OWNERSHIP_TRANSFER_REQUIRED",
            });
          }
        }

        const rolePatch = {
          role: body.role,
          staff_permissions:
            body.role === "platform_staff"
              ? DEFAULT_PLATFORM_STAFF_PERMISSIONS_SERVER
              : [],
          ...(leavesTenantScope
            ? { business_id: null, default_account_id: null }
            : {}),
        };

        const { data: updatedUser, error: updateError } = await supabaseAdmin
          .from("profiles")
          .update(rolePatch)
          .eq("id", userId)
          .select("id,role,staff_permissions,business_id,default_account_id")
          .single();
        if (updateError) throw updateError;

        await writeAdminUserAudit(
          supabaseAdmin,
          req,
          "user.role_updated",
          { id: userId, label: targetUser.email || targetUser.full_name || userId },
          {
            previousRole: targetUser.role || null,
            role: body.role,
            previousStaffPermissions: targetUser.staff_permissions || [],
            staffPermissions: rolePatch.staff_permissions,
            previousBusinessId: targetUser.business_id || null,
            previousDefaultAccountId: targetUser.default_account_id || null,
            tenantScopeCleared: leavesTenantScope,
          },
        );

        return res.json({ success: true, user: updatedUser });
      } catch (error: any) {
        console.error("[Admin User Role] Failed:", error);
        return res.status(500).json({ error: safeErrorMessage(error) || "Unable to update user role" });
      }
    },
  );


}
