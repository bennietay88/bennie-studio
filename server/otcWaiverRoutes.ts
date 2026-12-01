type Dependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  supabaseAdmin: any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  UUID_SCHEMA: any;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  resolveOtcWaiver: (businessId: string) => Promise<any>;
};

export function registerOtcWaiverRoutes(deps: Dependencies) {
  const {
    app, authenticate, superAdminOnly, supabaseAdmin, validateBody, z,
    UUID_SCHEMA, assertBusinessAdminAccess, resolveOtcWaiver,
  } = deps;

  app.get("/api/admin/otc-waivers", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const [waivers, businesses] = await Promise.all([
      supabaseAdmin.from("commercial_otc_waivers").select("scope,business_id,waived,reason,updated_at").order("updated_at", { ascending: false }),
      supabaseAdmin.from("businesses").select("id,name,commercial_market").order("name").limit(500),
    ]);
    if (waivers.error || businesses.error) return res.status(503).json({ error: "OTC waiver controls unavailable" });
    return res.json({ waivers: waivers.data || [], businesses: businesses.data || [] });
  });

  app.patch("/api/admin/otc-waivers/global", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({ waived: z.boolean(), reason: z.string().trim().max(500) }).strict(), req, res);
    if (!body) return;
    if (body.waived && !body.reason) return res.status(400).json({ error: "Enter a reason for enabling the global waiver." });
    const old = await supabaseAdmin.from("commercial_otc_waivers").select("waived").eq("scope", "global").single();
    if (old.error) return res.status(503).json({ error: "Unable to load global waiver" });
    const update = await supabaseAdmin.from("commercial_otc_waivers")
      .update({ waived: body.waived, reason: body.reason, updated_by: req.user.id, updated_at: new Date().toISOString() })
      .eq("scope", "global").select("scope,waived,reason,updated_at").single();
    if (update.error) return res.status(503).json({ error: "Unable to save global waiver" });
    const audit = await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id: req.user.id, actor_email: req.user.email || null,
      action_type: "otc_global_waiver_changed", target_type: "catalogue", target_id: "global",
      target_label: "Global OTC waiver", metadata: { from: old.data.waived, to: body.waived, reason: body.reason },
    });
    if (audit.error) console.error("OTC global waiver audit failed:", audit.error.message);
    return res.json({ waiver: update.data });
  });

  app.patch("/api/admin/otc-waivers/customers/:businessId", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid customer ID" });
    const body = validateBody(z.object({ waived: z.boolean(), reason: z.string().trim().max(500) }).strict(), req, res);
    if (!body) return;
    if (body.waived && !body.reason) return res.status(400).json({ error: "Enter a reason for the customer waiver." });
    const business = await supabaseAdmin.from("businesses").select("id,name").eq("id", id).maybeSingle();
    if (business.error) return res.status(503).json({ error: "Unable to check customer" });
    if (!business.data) return res.status(404).json({ error: "Customer not found" });
    const old = await supabaseAdmin.from("commercial_otc_waivers").select("waived").eq("scope", "customer").eq("business_id", id).maybeSingle();
    if (old.error) return res.status(503).json({ error: "Unable to check previous waiver" });
    const update = await supabaseAdmin.from("commercial_otc_waivers").upsert({
      scope: "customer", business_id: id, waived: body.waived, reason: body.reason,
      updated_by: req.user.id, updated_at: new Date().toISOString(),
    }, { onConflict: "business_id" }).select("scope,business_id,waived,reason,updated_at").single();
    if (update.error) return res.status(503).json({ error: "Unable to save customer waiver" });
    const audit = await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id: req.user.id, actor_email: req.user.email || null,
      action_type: "otc_customer_waiver_changed", target_type: "business", target_id: id, target_label: business.data.name,
      metadata: { from: old.data?.waived || false, to: body.waived, reason: body.reason },
    });
    if (audit.error) console.error("OTC customer waiver audit failed:", audit.error.message);
    return res.json({ waiver: update.data });
  });

  app.get("/api/account/otc-waiver", authenticate, async (req: any, res: any) => {
    const id = String(req.query.businessId || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid customer ID" });
    try {
      await assertBusinessAdminAccess(req.user.id, id);
      const source = await resolveOtcWaiver(id);
      return res.json({ waived: Boolean(source), source });
    } catch {
      return res.status(403).json({ error: "Could not verify customer waiver" });
    }
  });
}
