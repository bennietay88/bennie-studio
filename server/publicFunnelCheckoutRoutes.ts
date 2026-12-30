import type { Express } from "express";
import { z, type ZodTypeAny } from "zod";

type Dependencies = {
  app: Express;
  rateLimit: (options: any) => any;
  z: typeof z;
  UUID_SCHEMA: ZodTypeAny;
  validateBody: (schema: ZodTypeAny, req: any, res: any) => any;
  supabaseAdmin: any;
  getStripe: (businessId?: string) => Promise<any>;
  publicAppUrl: () => string;
  unifiedFunnelTiersEnabled: boolean;
  funnelMayServe: (funnel: any) => Promise<boolean>;
  getUnifiedFunnelAccess: (db: any, businessId: string) => Promise<any>;
  getOrCreateFunnelSession: (input: any) => Promise<any>;
  safeErrorMessage: (error: unknown) => string;
};

/** Public checkout and payment-confirmation routes for published sales funnels. */
export function registerPublicFunnelCheckoutRoutes({
  app,
  rateLimit,
  z,
  UUID_SCHEMA,
  validateBody,
  supabaseAdmin,
  getStripe,
  publicAppUrl,
  unifiedFunnelTiersEnabled,
  funnelMayServe,
  getUnifiedFunnelAccess,
  getOrCreateFunnelSession,
  safeErrorMessage,
}: Dependencies) {
  app.post(
    "/api/public/funnels/:funnelId/checkout",
    rateLimit({ windowMs: 60 * 60 * 1000, max: 8, keyPrefix: "public-funnel-checkout" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success) return res.status(400).json({ error: "Invalid funnel." });
      const body = validateBody(z.object({
        sessionKey: z.string().uuid(),
        stepId: UUID_SCHEMA,
        offerId: UUID_SCHEMA,
      }), req, res);
      if (!body) return;

      try {
        const { data: funnel } = await supabaseAdmin.from("funnels").select("*").eq("id", funnelId).eq("status", "published").maybeSingle();
        if (!funnel) return res.status(404).json({ error: "Funnel not found." });
        if (!(await funnelMayServe(funnel))) {
          return res.status(404).json({ error: "This funnel is not currently available." });
        }
        const access = unifiedFunnelTiersEnabled ? await getUnifiedFunnelAccess(supabaseAdmin, funnel.business_id) : null;
        // Historical simple add-on never includes checkout; the free unified plan cannot sell products.
        if (funnel.template_key === "simple-two-page" ||
          (unifiedFunnelTiersEnabled && (!access?.active || !access.limits.checkout))) {
          return res.status(403).json({ error: "Checkout is not included in this funnel plan." });
        }
        const { data: step } = await supabaseAdmin.from("funnel_steps").select("id,slug,step_type").eq("id", body.stepId).eq("funnel_id", funnel.id).eq("status", "published").maybeSingle();
        if (!step || !["checkout", "order_bump", "upsell", "downsell"].includes(step.step_type)) return res.status(400).json({ error: "Invalid checkout step." });
        const { data: offer } = await supabaseAdmin.from("funnel_offers").select("*").eq("id", body.offerId).eq("funnel_id", funnel.id).eq("step_id", step.id).eq("business_id", funnel.business_id).eq("active", true).maybeSingle();
        if (!offer) return res.status(409).json({ error: "This funnel offer is not active." });
        if (Number(offer.amount || 0) <= 0 && !offer.stripe_price_id) return res.status(409).json({ error: "This offer does not have a valid payment amount." });

        const sessionRecord = await getOrCreateFunnelSession({ funnel, sessionKey: body.sessionKey, stepId: step.id });
        const { data: edges } = await supabaseAdmin.from("funnel_connections").select("*").eq("funnel_id", funnel.id).eq("source_step_id", step.id).order("priority");
        const nextEdge =
          (edges || []).find((edge: any) => edge.condition_type === "purchased")
          || (edges || []).find((edge: any) => edge.condition_type === "always")
          || (edges || [])[0];
        const nextStep = nextEdge ? (await supabaseAdmin.from("funnel_steps").select("slug").eq("id", nextEdge.target_step_id).maybeSingle()).data : null;
        const successSlug = nextStep?.slug || step.slug;

        const stripe = await getStripe(funnel.business_id);
        const mode = offer.settings?.mode === "subscription" ? "subscription" : "payment";
        let lineItem: any;
        if (offer.stripe_price_id) {
          lineItem = { price: offer.stripe_price_id, quantity: 1 };
        } else {
          lineItem = {
            quantity: 1,
            price_data: {
              currency: String(offer.currency || "USD").toLowerCase(),
              unit_amount: Math.round(Number(offer.amount || 0) * 100),
              product_data: { name: offer.name, description: offer.description || undefined },
              ...(mode === "subscription" ? { recurring: { interval: "month" } } : {}),
            },
          };
        }

        const session = await stripe.checkout.sessions.create({
          mode,
          payment_method_types: ["card"],
          line_items: [lineItem],
          success_url: `${publicAppUrl()}/f/${funnel.business_id}/${funnel.slug}/${successSlug}?checkout=returned&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${publicAppUrl()}/f/${funnel.business_id}/${funnel.slug}/${step.slug}?checkout_cancelled=1`,
          metadata: {
            businessLine: "bennie_studio",
            type: "funnel_sale",
            businessId: funnel.business_id,
            funnelId: funnel.id,
            funnelStepId: step.id,
            funnelSessionId: sessionRecord.id,
            offerId: offer.id,
            leadId: sessionRecord.lead_id || "",
          },
          ...(sessionRecord.lead_id ? {} : {}),
        });

        await supabaseAdmin.from("funnel_events").insert({
          business_id: funnel.business_id,
          funnel_id: funnel.id,
          step_id: step.id,
          session_id: sessionRecord.id,
          lead_id: sessionRecord.lead_id || null,
          event_type: "checkout_started",
          currency: offer.currency || "USD",
          metadata: { offerId: offer.id, stripeSessionId: session.id },
        });
        return res.json({ url: session.url, id: session.id });
      } catch (error: any) {
        console.error("Funnel checkout failed:", error?.message || error);
        if (["STRIPE_CONFIG_ERROR", "STRIPE_SECRET_KEY_REQUIRED_BUT_GOT_PUBLISHABLE", "STRIPE_INVALID_KEY_FORMAT"].includes(error?.message)) {
          return res.status(409).json({ error: "Stripe is not configured for this customer yet." });
        }
        return res.status(503).json({ error: "Secure checkout could not be started." });
      }
    },
  );

  app.get("/api/public/funnels/:funnelId/checkout-status/:sessionId",
    rateLimit({ windowMs: 60 * 1000, max: 15, keyPrefix: "public-funnel-checkout-status" }),
    async (req: any, res: any) => {
      const funnelId = String(req.params.funnelId || "");
      const sessionId = String(req.params.sessionId || "");
      if (!UUID_SCHEMA.safeParse(funnelId).success || !/^cs_(test|live)_[a-zA-Z0-9_]{8,}$/.test(sessionId)) {
        return res.status(400).json({ error: "Invalid confirmation reference." });
      }
      try {
        const { data: funnel } = await supabaseAdmin.from("funnels")
          .select("id,business_id").eq("id", funnelId).maybeSingle();
        if (!funnel) return res.status(404).json({ error: "Funnel not found." });
        const stripe = await getStripe(funnel.business_id);
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        const valid = session.metadata?.type === "funnel_sale"
          && session.metadata?.funnelId === funnel.id
          && session.metadata?.businessId === funnel.business_id;
        if (!valid) return res.status(404).json({ error: "Checkout record not found." });
        return res.json({ paid: session.payment_status === "paid", status: session.payment_status });
      } catch (error: any) {
        console.warn("Funnel payment confirmation unavailable:", safeErrorMessage(error));
        return res.status(503).json({ error: "Payment confirmation is temporarily unavailable." });
      }
    });
}
