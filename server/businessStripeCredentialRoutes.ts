import type { Express, RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

type Dependencies = {
  app: Express;
  authenticate: RequestHandler;
  rateLimit: (options: {
    windowMs: number;
    max: number;
    keyPrefix: string;
    key?: (req: any) => string;
  }) => RequestHandler;
  supabaseAdmin: SupabaseClient;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  UUID_SCHEMA: z.ZodType<string>;
  validateBody: <T extends z.ZodTypeAny>(schema: T, req: any, res: any) => z.infer<T> | null;
  getClientIp: (req: any) => string;
};

const credentialSchema = z.object({
  stripeSecretKey: z.string().trim().min(10).max(4096).regex(/^(sk|rk)_(live|test)_[\x21-\x7E]+$/).optional(),
  stripeWebhookSecret: z.string().trim().min(10).max(4096).regex(/^whsec_[\x21-\x7E]+$/).optional(),
}).strict().refine(
  (value) => Boolean(value.stripeSecretKey || value.stripeWebhookSecret),
  "Provide at least one Stripe credential.",
);

export function registerBusinessStripeCredentialRoutes(deps: Dependencies) {
  const {
    app, authenticate, rateLimit, supabaseAdmin,
    assertBusinessAdminAccess, handleAccessError, UUID_SCHEMA,
    validateBody, getClientIp,
  } = deps;

  const route = "/api/businesses/:businessId/stripe-credentials";
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 5,
    keyPrefix: "business-stripe-credential-write",
    key: (req) => req.user?.id || getClientIp(req),
  });

  app.put(route, authenticate, limiter, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    const businessId = String(req.params?.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) {
      return res.status(400).json({ error: "Invalid business ID." });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
    } catch (error) {
      return handleAccessError(res, error);
    }

    // Never log, echo, or return submitted credential values.
    const body = validateBody(credentialSchema, req, res);
    if (!body) return;

    const updates: Array<{ key: string; value: string }> = [];
    if (body.stripeSecretKey) updates.push({ key: "STRIPE_SECRET_KEY", value: body.stripeSecretKey });
    if (body.stripeWebhookSecret) updates.push({ key: "STRIPE_WEBHOOK_SECRET", value: body.stripeWebhookSecret });

    try {
      for (const item of updates) {
        const { error } = await supabaseAdmin.rpc("set_business_integration_secret", {
          p_business_id: businessId,
          p_key: item.key,
          p_secret: item.value,
          p_actor: req.user.id,
          p_enabled: true,
        });
        if (error) throw new Error("CREDENTIAL_STORE_FAILED");
      }
      return res.json({ ok: true, updated: updates.map((item) => item.key) });
    } catch {
      return res.status(503).json({ error: "Stripe credentials could not be saved securely. No credential value was returned." });
    }
  });

  app.delete(route, authenticate, limiter, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    const businessId = String(req.params?.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) {
      return res.status(400).json({ error: "Invalid business ID." });
    }
    const key = req.body?.key;
    if (key !== "STRIPE_SECRET_KEY" && key !== "STRIPE_WEBHOOK_SECRET") {
      return res.status(400).json({ error: "Select a valid Stripe credential." });
    }
    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
    } catch (error) {
      return handleAccessError(res, error);
    }
    try {
      const { error } = await supabaseAdmin.rpc("set_business_integration_secret", {
        p_business_id: businessId,
        p_key: key,
        p_secret: null,
        p_actor: req.user.id,
        p_enabled: false,
      });
      if (error) throw new Error("CREDENTIAL_RESET_FAILED");
      return res.json({ ok: true });
    } catch {
      return res.status(503).json({ error: "Stripe credential could not be disabled securely." });
    }
  });
}
