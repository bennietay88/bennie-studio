type Dependencies = {
  app: any;
  authenticate: any;
  getProfileForUser: (userId: string) => Promise<any>;
  supabaseAdmin: any;
  subscriptionAllowsPermanentDeletion: (status: string | null) => boolean;
  safeErrorMessage: (error: unknown) => string;
};

export function registerCustomerAccountDeletionRoutes({
  app,
  authenticate,
  getProfileForUser,
  supabaseAdmin,
  subscriptionAllowsPermanentDeletion,
  safeErrorMessage,
}: Dependencies) {
  app.delete("/api/account", authenticate, async (req: any, res: any) => {
    try {
      if (req.body?.confirmation !== "DELETE") {
        return res.status(400).json({ error: "Type DELETE to confirm permanent account deletion." });
      }
      const profile = await getProfileForUser(req.user.id);
      const businessId = profile.business_id || null;

      if (businessId) {
        const [{ data: business }, { data: subscription }] = await Promise.all([
          supabaseAdmin.from("businesses").select("id,owner_id,subscription_status").eq("id", businessId).maybeSingle(),
          supabaseAdmin.from("user_subscriptions").select("status,renewal_state")
            .eq("user_id", req.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);

        // A member can delete their own account but must never delete the tenant.
        const ownsBusiness = Boolean(business?.owner_id && business.owner_id === req.user.id);
        if (ownsBusiness) {
          const subscriptionStatus = subscription?.status || null;
          const businessStatus = business?.subscription_status || null;
          if (!subscriptionAllowsPermanentDeletion(subscriptionStatus) || !subscriptionAllowsPermanentDeletion(businessStatus)) {
            return res.status(409).json({
              error: "Managed service is still active. Cancel the managed service first; permanent deletion is available after the subscription ends.",
              subscriptionStatus: subscriptionStatus || businessStatus,
              renewalState: subscription?.renewal_state || null,
            });
          }

          const { error: businessDeleteError } = await supabaseAdmin.from("businesses").delete()
            .eq("id", businessId).eq("owner_id", req.user.id);
          if (businessDeleteError) throw businessDeleteError;
        }
      }

      const { error: profileDeleteError } = await supabaseAdmin.from("profiles").delete().eq("id", req.user.id);
      if (profileDeleteError) throw profileDeleteError;
      const { error: userDeleteError } = await supabaseAdmin.auth.admin.deleteUser(req.user.id);
      if (userDeleteError) throw userDeleteError;
      return res.status(204).send();
    } catch (error: any) {
      console.error("[Account Deletion] Failed:", error);
      return res.status(500).json({ error: safeErrorMessage(error) || "Unable to permanently delete account" });
    }
  });
}
