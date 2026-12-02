type Dependencies = {app: any; authenticate:any; superAdminOnly:any; supabaseAdmin:any; UUID_SCHEMA:any; validateBody:any; z:any; captureServerError:(error:unknown,context:any)=>void};
export function registerAdminCatalogueReadRoutes({app,authenticate,superAdminOnly,supabaseAdmin,UUID_SCHEMA,validateBody,z,captureServerError}:Dependencies){
  app.get("/api/admin/commercial-catalogue", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const [products, prices, promotions, legacyPlans] = await Promise.all([
      supabaseAdmin.from("commercial_products").select("*").order("sort_order", { ascending: true }),
      supabaseAdmin.from("commercial_market_prices").select("*").order("market", { ascending: true }),
      supabaseAdmin.from("commercial_promotions").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("plans").select("id,name,slug,is_active,sales_motion,price_usd,setup_fee,commitment_months").order("sort_order", { ascending: true }),
    ]);
    if (products.error || prices.error || promotions.error || legacyPlans.error) return res.status(500).json({ error: "Commercial catalogue unavailable" });
    return res.json({ products: products.data || [], prices: prices.data || [], promotions: promotions.data || [], legacyPlans: legacyPlans.data || [] });
  });

  // Keep product availability controllable from Super Admin without editing
  // the production database or changing historical customer entitlements.
  app.patch("/api/admin/commercial-catalogue/products/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid product record" });
    const body = validateBody(z.object({ active: z.boolean() }), req, res);
    if (!body) return;
    const { data: existing, error: lookupError } = await supabaseAdmin.from("commercial_products")
      .select("id,slug,active").eq("id", id).maybeSingle();
    if (lookupError) return res.status(503).json({ error: "Product availability cannot be verified" });
    if (!existing || !["personal-profile", "managed-website", "website-growth", "growth-partner"].includes(existing.slug)) {
      return res.status(404).json({ error: "Managed website product not found" });
    }
    const { data, error } = await supabaseAdmin.from("commercial_products")
      .update({ active: body.active }).eq("id", id).select("id,slug,active").single();
    if (error || !data) return res.status(503).json({ error: "Product availability could not be updated" });
    if (existing.active !== body.active) {
      const { error: auditError } = await supabaseAdmin.from("admin_action_audit_logs").insert({
        actor_user_id: req.user.id,
        actor_email: req.user.email || null,
        action_type: body.active ? "commercial_product.sales_resumed" : "commercial_product.sales_paused",
        target_type: "commercial_product",
        target_id: id,
        target_label: data.slug,
        metadata: { previousActive: existing.active, active: body.active },
      });
      if (auditError) {
        captureServerError(auditError, { phase: "commercial_product_availability_audit" });
        return res.status(503).json({ error: "Product updated but the audit log could not be saved. Refresh before changing it again." });
      }
    }
    return res.json({ product: data });
  });

}

export function registerAdminCataloguePricingRoutes({app,authenticate,superAdminOnly,supabaseAdmin,UUID_SCHEMA,validateBody,z}:Dependencies){
  app.patch("/api/admin/commercial-catalogue/prices/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid price record" });
    const body = validateBody(z.object({
      monthlyPrice: z.number().finite().min(0).nullable().optional(),
      setupFee: z.number().finite().min(0).optional(),
      annualPrice: z.number().finite().min(0).nullable().optional(),
      stripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      stripeAnnualPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      stripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringMonthlyPrice: z.number().finite().min(0).nullable().optional(),
      recurringSetupFee: z.number().finite().min(0).nullable().optional(),
      recurringAnnualPrice: z.number().finite().min(0).nullable().optional(),
      minimumTermMonths: z.number().int().min(0).max(120).optional(),
      recurringStripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringStripeAnnualPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringStripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(),
      recurringConfigStatus: z.enum(["draft", "preview", "live", "disabled"]).optional(),
      active: z.boolean().optional(),
    }), req, res);
    if (!body) return;
    const patch: Record<string, unknown> = {};
    if (body.monthlyPrice !== undefined) patch.monthly_price = body.monthlyPrice;
    if (body.setupFee !== undefined) patch.setup_fee = body.setupFee;
    if (body.annualPrice !== undefined) patch.annual_price = body.annualPrice;
    if (body.stripeMonthlyPriceId !== undefined) patch.stripe_monthly_price_id = body.stripeMonthlyPriceId;
    if (body.stripeAnnualPriceId !== undefined) patch.stripe_annual_price_id = body.stripeAnnualPriceId;
    if (body.stripeSetupPriceId !== undefined) patch.stripe_setup_price_id = body.stripeSetupPriceId;
    if (body.recurringMonthlyPrice !== undefined) patch.recurring_monthly_price = body.recurringMonthlyPrice;
    if (body.recurringSetupFee !== undefined) patch.recurring_setup_fee = body.recurringSetupFee;
    if (body.recurringAnnualPrice !== undefined) patch.recurring_annual_price = body.recurringAnnualPrice;
    if (body.minimumTermMonths !== undefined) patch.minimum_term_months = body.minimumTermMonths;
    if (body.recurringStripeMonthlyPriceId !== undefined) patch.recurring_stripe_monthly_price_id = body.recurringStripeMonthlyPriceId;
    if (body.recurringStripeAnnualPriceId !== undefined) patch.recurring_stripe_annual_price_id = body.recurringStripeAnnualPriceId;
    if (body.recurringStripeSetupPriceId !== undefined) patch.recurring_stripe_setup_price_id = body.recurringStripeSetupPriceId;
    if (body.recurringConfigStatus !== undefined) patch.recurring_config_status = body.recurringConfigStatus;
    if (body.active !== undefined) patch.active = body.active;
    patch.updated_at = new Date().toISOString();
    const { data, error } = await supabaseAdmin.from("commercial_market_prices").update(patch).eq("id", id).select("*").single();
    if (error) return res.status(400).json({ error: "Price record could not be updated" });
    return res.json({ price: data });
  });

  app.post("/api/admin/commercial-catalogue/promotions", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({
      name: z.string().trim().min(2).max(160), code: z.string().trim().max(80).nullable().optional(), market: z.enum(["MY", "SG", "GB", "INTL"]).nullable().optional(), productId: UUID_SCHEMA.nullable().optional(),
      promotionalMonthlyPrice: z.number().finite().min(0).nullable().optional(), promotionalSetupFee: z.number().finite().min(0).nullable().optional(), startsAt: z.string().datetime().nullable().optional(), endsAt: z.string().datetime().nullable().optional(), usageLimit: z.number().int().positive().nullable().optional(), commitmentMonths: z.number().int().positive().nullable().optional(), stripeMonthlyPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(), stripeSetupPriceId: z.string().regex(/^price_[A-Za-z0-9_]+$/).nullable().optional(), active: z.boolean().optional().default(false),
    }), req, res);
    if (!body) return;
    const { data, error } = await supabaseAdmin.from("commercial_promotions").insert({ code: body.code || null, name: body.name, market: body.market || null, product_id: body.productId || null, promotional_monthly_price: body.promotionalMonthlyPrice ?? null, promotional_setup_fee: body.promotionalSetupFee ?? null, starts_at: body.startsAt || null, ends_at: body.endsAt || null, usage_limit: body.usageLimit ?? null, commitment_months: body.commitmentMonths ?? null, stripe_monthly_price_id: body.stripeMonthlyPriceId || null, stripe_setup_price_id: body.stripeSetupPriceId || null, active: body.active }).select("*").single();
    if (error) return res.status(400).json({ error: "Promotion could not be created" });
    return res.status(201).json({ promotion: data });
  });

  app.patch("/api/admin/commercial-catalogue/promotions/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid promotion" });
    const body = validateBody(z.object({ active: z.boolean().optional(), usageLimit: z.number().int().positive().nullable().optional(), endsAt: z.string().datetime().nullable().optional() }), req, res);
    if (!body) return;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.active !== undefined) patch.active = body.active;
    if (body.usageLimit !== undefined) patch.usage_limit = body.usageLimit;
    if (body.endsAt !== undefined) patch.ends_at = body.endsAt;
    const { data, error } = await supabaseAdmin.from("commercial_promotions").update(patch).eq("id", id).select("*").single();
    if (error) return res.status(400).json({ error: "Promotion could not be updated" });
    return res.json({ promotion: data });
  });


}
