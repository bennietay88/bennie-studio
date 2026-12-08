type Dependencies = {
  app: any;
  authenticate: any;
  getStripe: () => Promise<any>;
  getConnectClientId: () => string;
  hasStripeSecret: () => boolean | Promise<boolean>;
  publicAppUrl: () => string;
  signStatePayload: (payload: Record<string, any>) => string;
  verifyStatePayload: (state: string) => any;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  supabaseAdmin: any;
  UUID_SCHEMA: any;
  logFailure: () => void;
};

const settingsPath = "/dashboard/settings";

export function registerStripeConnectRoutes(deps: Dependencies) {
  const {
    app,
    authenticate,
    getStripe,
    getConnectClientId,
    hasStripeSecret,
    publicAppUrl,
    signStatePayload,
    verifyStatePayload,
    assertBusinessAdminAccess,
    handleAccessError,
    supabaseAdmin,
    UUID_SCHEMA,
    logFailure,
  } = deps;

  app.get("/api/stripe/connect/:businessId", authenticate, async (req: any, res: any) => {
    const businessId = String(req.params?.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business ID" });
    const clientId = getConnectClientId();
    if (!clientId || clientId.startsWith("TODO")) {
      return res.status(400).json({
        error: "Stripe Connect is not configured on this platform. Super Admins must set the 'Connect Client ID' in Platform Settings.",
        isConfigError: true,
      });
    }
    if (!(await hasStripeSecret())) {
      return res.status(400).json({
        error: "Platform Stripe Secret Key is not configured. Connect integration requires a valid platform secret key.",
        isConfigError: true,
      });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
    } catch (error) {
      return handleAccessError(res, error);
    }

    const state = signStatePayload({ businessId, userId: req.user.id, createdAt: Date.now() });
    const redirectUri = `${publicAppUrl()}/api/stripe/callback`;
    const stripeUrl = new URL("https://connect.stripe.com/oauth/authorize");
    stripeUrl.searchParams.set("response_type", "code");
    stripeUrl.searchParams.set("client_id", clientId);
    stripeUrl.searchParams.set("scope", "read_write");
    stripeUrl.searchParams.set("state", state);
    stripeUrl.searchParams.set("redirect_uri", redirectUri);
    return res.json({ url: stripeUrl.toString() });
  });

  app.get("/api/stripe/callback", async (req: any, res: any) => {
    const code = typeof req.query?.code === "string" ? req.query.code : "";
    const state = typeof req.query?.state === "string" ? req.query.state : "";
    if (!code || !state) return res.redirect(`${settingsPath}?error=missing_parameters`);

    try {
      const decodedState = verifyStatePayload(state);
      const businessId = String(decodedState?.businessId || "");
      const userId = String(decodedState?.userId || "");
      if (!UUID_SCHEMA.safeParse(businessId).success || !UUID_SCHEMA.safeParse(userId).success) {
        return res.redirect(`${settingsPath}?error=connection_failed`);
      }
      await assertBusinessAdminAccess(userId, businessId);

      const stripe = await getStripe();
      const response = await stripe.oauth.token({ grant_type: "authorization_code", code });
      const connectedAccountId = String(response?.stripe_user_id || "");
      if (!connectedAccountId) return res.redirect(`${settingsPath}?error=connection_failed`);

      const { data: updatedBusiness, error } = await supabaseAdmin.from("businesses").update({
        stripe_connected_account_id: connectedAccountId,
        stripe_secret_key: null,
        stripe_publishable_key: null,
      }).eq("id", businessId).select("id").maybeSingle();
      if (error || !updatedBusiness) throw error || new Error("Business update did not match a row");
      return res.redirect(`${settingsPath}?success=stripe_connected`);
    } catch {
      logFailure();
      return res.redirect(`${settingsPath}?error=connection_failed`);
    }
  });
}
