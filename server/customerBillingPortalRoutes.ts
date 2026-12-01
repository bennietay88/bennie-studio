import type { Express } from "express";
import { z } from "zod";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<unknown>;
  handleAccessError: (res: any, error: unknown) => any;
  supabaseAdmin: any;
  getStripe: () => Promise<any>;
  publicAppUrl: () => string;
  safeErrorMessage: (error: unknown) => string;
};

export function registerCustomerBillingPortalRoutes({
  app,
  authenticate,
  rateLimit,
  getClientIp,
  validateBody,
  uuidSchema,
  assertBusinessAdminAccess,
  handleAccessError,
  supabaseAdmin,
  getStripe,
  publicAppUrl,
  safeErrorMessage,
}: Dependencies) {
  const UUID_SCHEMA = uuidSchema;
  app.post(
    "/api/create-portal-session",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 10, keyPrefix: "customer-billing-portal", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res: any) => {
    const body = validateBody(z.object({ businessId: UUID_SCHEMA }).strict(), req, res);
    if (!body) return;

    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId);
      const { data: business, error: businessError } = await supabaseAdmin
        .from("businesses")
        .select("id,stripe_customer_id")
        .eq("id", body.businessId)
        .maybeSingle();
      if (businessError) throw businessError;
      if (!business) return res.status(404).json({ error: "Business not found." });
      if (!business.stripe_customer_id) return res.status(400).json({ error: "No active subscription found" });

      const stripe = await getStripe();
      const returnUrl = `${publicAppUrl()}/dashboard/settings`;
      // Keep cancellation inside Bennie Studio so minimum-term and handover
      // rules cannot be bypassed through a generic Stripe portal homepage.
      const session = await stripe.billingPortal.sessions.create({
        customer: business.stripe_customer_id,
        return_url: returnUrl,
        flow_data: {
          type: "payment_method_update",
          after_completion: {
            type: "redirect",
            redirect: { return_url: returnUrl },
          },
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      if (["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes((error as any)?.message)) {
        return handleAccessError(res, error);
      }
      console.error("Error creating portal session:", error);
      if ((error as any).message === "STRIPE_CONFIG_ERROR") {
        return res.status(400).json({
          error:
            "Stripe is not configured. Please provide a valid Stripe Secret Key (sk_test_...) in the application settings menu (top right).",
          code: "STRIPE_CONFIG_MISSING",
        });
      }
      if ((error as any).message === "STRIPE_INVALID_KEY_FORMAT") {
        return res.status(400).json({
          error:
            'Invalid Stripe Secret Key format. Your key should start with "sk_" or "rk_". Please check your settings.',
          code: "STRIPE_INVALID_KEY",
        });
      }
      res.status(500).json({ error: safeErrorMessage(error) });
    }
    },
  );
}
