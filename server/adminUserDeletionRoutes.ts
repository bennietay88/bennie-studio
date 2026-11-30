import type { AdminAccountLifecycleDependencies } from "./adminAccountLifecycleTypes.js";
import { writeAdminUserAudit } from "./adminUserLifecycleAudit.js";

type Dependencies = Pick<
  AdminAccountLifecycleDependencies,
  "app" | "authenticate" | "superAdminOnly" | "UUID_SCHEMA" | "validateBody" | "z" | "supabaseAdmin" | "subscriptionAllowsPermanentDeletion" | "safeErrorMessage"
>;

export function registerAdminUserDeletionRoutes(deps: Dependencies) {
  const { app, authenticate, superAdminOnly, UUID_SCHEMA, validateBody, z, supabaseAdmin, subscriptionAllowsPermanentDeletion, safeErrorMessage } = deps;
  app.delete(
    "/api/admin/users/:userId",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      const userId = String(req.params.userId || "").trim();
      if (!UUID_SCHEMA.safeParse(userId).success) {
        return res.status(400).json({ error: "Invalid user ID" });
      }
      if (userId === req.user.id) {
        return res.status(409).json({ error: "You cannot permanently delete your own super admin account." });
      }

      const body = validateBody(
        z.object({ confirmation: z.string().trim().min(1).max(320) }).strict(),
        req,
        res,
      );
      if (!body) return;

      try {
        const { data: targetUser, error: targetError } = await supabaseAdmin
          .from("profiles")
          .select("id,email,full_name,role,status")
          .eq("id", userId)
          .maybeSingle();
        if (targetError) throw targetError;
        if (!targetUser) return res.status(404).json({ error: "User profile not found." });

        if (String(targetUser.status || "").toLowerCase() !== "terminated") {
          return res.status(409).json({ error: "Terminate this user before permanently deleting the account." });
        }

        const requiredConfirmation = String(targetUser.email || userId).trim();
        if (body.confirmation !== requiredConfirmation) {
          return res.status(400).json({ error: "Type the exact user email to confirm permanent deletion." });
        }

        const [
          { data: subscriptions, error: subscriptionError },
          { data: ownedBusinesses, error: businessError },
          { data: apiKeys, error: apiKeyError },
        ] = await Promise.all([
          supabaseAdmin
            .from("user_subscriptions")
            .select("status,renewal_state,stripe_subscription_id")
            .eq("user_id", userId),
          supabaseAdmin
            .from("businesses")
            .select("id,name,status,subscription_status,stripe_subscription_id")
            .eq("owner_id", userId),
          supabaseAdmin
            .from("api_keys")
            .select("id")
            .eq("created_by", userId),
        ]);
        if (subscriptionError) throw subscriptionError;
        if (businessError) throw businessError;
        if (apiKeyError) throw apiKeyError;

        // Permanent deletion must never orphan a live external subscription. Internal
        // trial/test states without a Stripe subscription are safe to clean up after
        // the terminated auth user is removed.
        const protectedSubscription = (subscriptions || []).find(
          (subscription: any) =>
            !subscriptionAllowsPermanentDeletion(subscription.status)
            && Boolean(String(subscription.stripe_subscription_id || "").trim()),
        );
        if (protectedSubscription) {
          return res.status(409).json({
            error: "This user still has live Stripe billing. Cancel the managed service before permanent deletion.",
            subscriptionStatus: protectedSubscription.status || null,
            renewalState: protectedSubscription.renewal_state || null,
            requiresBillingCancellation: true,
          });
        }

        const isProtectedBusinessState = (business: any) => {
          const businessStatus = String(business.status || "").toLowerCase();
          return (
            ["active", "trial", "trialing"].includes(businessStatus)
            || !subscriptionAllowsPermanentDeletion(business.subscription_status)
          );
        };

        const protectedBusiness = (ownedBusinesses || []).find(
          (business: any) =>
            isProtectedBusinessState(business)
            && Boolean(String(business.stripe_subscription_id || "").trim()),
        );
        if (protectedBusiness) {
          return res.status(409).json({
            error: "This user still owns a business with live Stripe billing. Cancel or transfer that subscription before deleting the user.",
            businessId: protectedBusiness.id,
            businessName: protectedBusiness.name || null,
            businessStatus: protectedBusiness.status || null,
            subscriptionStatus: protectedBusiness.subscription_status || null,
            requiresBillingCancellation: true,
          });
        }

        const internalProtectedBusinessIds = (ownedBusinesses || [])
          .filter(
            (business: any) =>
              isProtectedBusinessState(business)
              && !Boolean(String(business.stripe_subscription_id || "").trim()),
          )
          .map((business: any) => business.id);

        const ownedBusinessIds = (ownedBusinesses || []).map((business: any) => business.id);
        const apiKeyIds = (apiKeys || []).map((key: any) => key.id);

        if (ownedBusinessIds.length) {
          const { error: detachBusinessError } = await supabaseAdmin
            .from("businesses")
            .update({ owner_id: null })
            .in("id", ownedBusinessIds);
          if (detachBusinessError) throw detachBusinessError;
        }

        if (apiKeyIds.length) {
          const { error: detachKeysError } = await supabaseAdmin
            .from("api_keys")
            .update({ created_by: null })
            .in("id", apiKeyIds);
          if (detachKeysError) {
            if (ownedBusinessIds.length) {
              await supabaseAdmin.from("businesses").update({ owner_id: userId }).in("id", ownedBusinessIds);
            }
            throw detachKeysError;
          }
        }

        const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (authDeleteError) {
          if (ownedBusinessIds.length) {
            await supabaseAdmin.from("businesses").update({ owner_id: userId }).in("id", ownedBusinessIds);
          }
          if (apiKeyIds.length) {
            await supabaseAdmin.from("api_keys").update({ created_by: userId }).in("id", apiKeyIds);
          }
          throw authDeleteError;
        }

        // A terminated test/trial user can leave an internally protected business
        // state behind even though there is no external subscription to cancel.
        // Reconcile those records only after auth deletion succeeds.
        if (internalProtectedBusinessIds.length) {
          const { error: reconcileBusinessError } = await supabaseAdmin
            .from("businesses")
            .update({ status: "inactive", subscription_status: "canceled" })
            .in("id", internalProtectedBusinessIds);
          if (reconcileBusinessError) {
            console.warn(
              `[Admin User Deletion] User deleted but internal business reconciliation failed: ${reconcileBusinessError.message}`,
            );
          }
        }

        await writeAdminUserAudit(
          supabaseAdmin,
          req,
          "user.deleted",
          { id: userId, label: targetUser.email || targetUser.full_name || userId },
          {
            previousRole: targetUser.role || null,
            previousStatus: targetUser.status || null,
            detachedBusinessIds: ownedBusinessIds,
            detachedApiKeyIds: apiKeyIds,
            reconciledInternalBusinessIds: internalProtectedBusinessIds,
            authUserDeleted: true,
          },
        );

        return res.json({
          success: true,
          deletedUserId: userId,
          detachedBusinessIds: ownedBusinessIds,
          reconciledInternalBusinessIds: internalProtectedBusinessIds,
        });
      } catch (error: any) {
        console.error("[Admin User Deletion] Failed:", error);
        return res.status(500).json({
          error: safeErrorMessage(error) || "Unable to permanently delete user",
        });
      }
    },
  );

  app.post(
    "/api/admin/users/:userId/terminate",
    authenticate,
    superAdminOnly,
    async (req: any, res: any) => {
      try {
        const userId = String(req.params.userId || "").trim();
        if (!UUID_SCHEMA.safeParse(userId).success) {
          return res.status(400).json({ error: "Invalid user ID" });
        }
        if (userId === req.user.id) {
          return res.status(409).json({ error: "You cannot terminate your own super admin account." });
        }

        const { data: targetUser, error: targetError } = await supabaseAdmin
          .from("profiles")
          .select("id,email,full_name,role,business_id,status")
          .eq("id", userId)
          .maybeSingle();

        if (targetError) throw targetError;
        if (!targetUser) return res.status(404).json({ error: "User profile not found." });

        const associatedBusinessId = targetUser.business_id || null;
        const { data: updatedUser, error: updateError } = await supabaseAdmin
          .from("profiles")
          .update({
            status: "terminated",
            business_id: null,
          })
          .eq("id", userId)
          .select("id,status,business_id")
          .single();

        if (updateError) throw updateError;

        let businessDeactivated = false;
        if (associatedBusinessId) {
          const { error: businessError } = await supabaseAdmin
            .from("businesses")
            .update({ status: "inactive" })
            .eq("id", associatedBusinessId);
          if (businessError) {
            console.warn(
              `[Admin User Termination] User terminated but business deactivation failed for ${associatedBusinessId}: ${businessError.message}`,
            );
          } else {
            businessDeactivated = true;
          }
        }

        const { error: auditError } = await supabaseAdmin
          .from("admin_action_audit_logs")
          .insert({
            actor_user_id: req.user.id,
            actor_email: req.user.email || null,
            action_type: "user.terminated",
            target_type: "user",
            target_id: userId,
            target_label: targetUser.email || targetUser.full_name || userId,
            metadata: {
              associatedBusinessId,
              businessDeactivated,
              previousStatus: targetUser.status || null,
              previousRole: targetUser.role || null,
            },
          });
        if (auditError) {
          console.warn("[Admin User Termination] Audit log skipped:", auditError.message);
        }

        return res.json({
          success: true,
          user: updatedUser,
          associatedBusinessId,
          businessDeactivated,
        });
      } catch (error: any) {
        console.error("[Admin User Termination] Failed:", error);
        return res.status(500).json({
          error: safeErrorMessage(error) || "Unable to terminate user",
        });
      }
    },
  );


}
