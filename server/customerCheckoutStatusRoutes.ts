type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  getClientIp: (req: any) => string;
  uuidSchema: any;
  getStripe: () => Promise<any>;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
};

const ACCESS_ERRORS = new Set([
  "BUSINESS_NOT_FOUND",
  "PROFILE_NOT_FOUND",
  "FORBIDDEN_BUSINESS_ACCESS",
  "ACCOUNT_DISABLED",
]);

export function registerCustomerCheckoutStatusRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, getClientIp, uuidSchema, getStripe, assertBusinessAdminAccess, handleAccessError } = deps;

  app.get(
    "/api/checkout-session/status",
    authenticate,
    rateLimit({
      windowMs: 60 * 1000,
      max: 30,
      keyPrefix: "checkout-status",
      key: (req: any) => req.user?.id || getClientIp(req),
    }),
    async (req: any, res: any) => {
      const sessionId = String(req.query.session_id || "");
      const businessId = String(req.query.business_id || "");
      if (!/^cs_(?:test_|live_)?[A-Za-z0-9]+$/.test(sessionId)) {
        return res.status(400).json({ error: "Invalid checkout confirmation reference." });
      }
      if (!uuidSchema.safeParse(businessId).success) {
        return res.status(400).json({ error: "Invalid checkout business reference." });
      }

      try {
        // Authorize the caller's tenant before asking Stripe for any session data.
        await assertBusinessAdminAccess(req.user.id, businessId);
        const stripe = await getStripe();
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.metadata?.businessId !== businessId) {
          return res.status(404).json({ error: "Checkout confirmation could not be found." });
        }
        return res.json({
          success: true,
          status: session.status,
          paymentStatus: session.payment_status,
          planId: session.metadata?.planId || null,
          billingCycle: session.metadata?.billingCycle || null,
        });
      } catch (error: any) {
        if (ACCESS_ERRORS.has(error?.message)) return handleAccessError(res, error);
        console.warn("Checkout status verification failed:", error?.message || error);
        return res.status(422).json({ error: "Checkout confirmation could not be verified yet. Please retry shortly." });
      }
    },
  );
}
