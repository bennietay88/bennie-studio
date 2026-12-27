import crypto from "node:crypto";
import {customerLifecycle} from "./customerLifecycle.js";
type Dependencies = {
  app: any;
  authenticate: any;
  superAdminOnly: any;
  supabaseAdmin: any;
  UUID_SCHEMA: any;
  z: any;
  validateBody: (schema: any, req: any, res: any) => any;
  getMinimumTermMonths: (input: { minimumTermMonths?: unknown }) => number | null;
};

export function registerAdminContractRoutes(deps: Dependencies) {
  const { app, authenticate, superAdminOnly, supabaseAdmin, UUID_SCHEMA, z, validateBody, getMinimumTermMonths } = deps;

  app.get("/api/admin/customer-lifecycle",authenticate,superAdminOnly,async (_req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    try{return res.json(await customerLifecycle(supabaseAdmin));}
    catch{return res.status(503).json({error:"Customer lifecycle unavailable"});}
  });



  app.post("/api/admin/assets/upload", authenticate, superAdminOnly, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    const body = validateBody(z.object({
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      size: z.number().int().positive().max(5 * 1024 * 1024),
    }).strict(), req, res);
    if (!body) return;
    const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[body.mimeType];
    const path = "uploads/" + String(req.user.id) + "/" + crypto.randomUUID() + "." + extension;
    const { data, error } = await supabaseAdmin.storage.from("website-assets").createSignedUploadUrl(path);
    if (error || !data?.token) return res.status(503).json({ error: "Asset upload could not be prepared." });
    const publicUrl = supabaseAdmin.storage.from("website-assets").getPublicUrl(path).data.publicUrl;
    return res.json({ bucket: "website-assets", path, token: data.token, publicUrl });
  });

  // Internal customer notes are stored outside the tenant-readable businesses table.
  // Only the server-side service-role client can call these RPCs; the route itself
  // additionally requires an authenticated Super Admin.
  app.get("/api/admin/businesses/internal-notes", authenticate, superAdminOnly, async (_req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    const { data, error } = await supabaseAdmin.rpc("admin_business_notes_list");
    if (error) return res.status(503).json({ error: "Internal business notes are temporarily unavailable." });
    const notesByBusinessId = Object.fromEntries(
      (data || []).map((row: any) => [String(row.business_id), String(row.note || "")]),
    );
    return res.json({ notesByBusinessId });
  });

  app.put("/api/admin/businesses/:businessId/internal-notes", authenticate, superAdminOnly, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    const businessId = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business ID." });
    const body = validateBody(z.object({ note: z.string().max(10000) }).strict(), req, res);
    if (!body) return;
    const { error } = await supabaseAdmin.rpc("admin_business_notes_upsert", {
      p_business_id: businessId,
      p_note: body.note,
      p_actor_user_id: req.user.id,
    });
    if (error) return res.status(503).json({ error: "Internal business notes could not be saved." });
    const { error: auditError } = await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id: req.user.id,
      actor_email: req.user.email || null,
      action_type: "business.internal_notes_updated",
      target_type: "business",
      target_id: businessId,
      metadata: { noteLength: body.note.length },
    });
    if (auditError) console.warn("Internal business note audit log skipped:", auditError.message);
    return res.json({ saved: true });
  });

  app.get("/api/admin/contracts/renewals", authenticate, superAdminOnly, async (req: any, res: any) => {
    const horizonDays = Math.min(Math.max(Number(req.query.horizonDays || 60), 1), 365);
    const horizon = new Date(Date.now() + horizonDays * 86400000).toISOString().slice(0, 10);
    const { data, error } = await supabaseAdmin.from("user_subscriptions")
      .select("id,user_id,commercial_product_slug,commercial_market,status,renewal_state,minimum_term_end_date,cancel_at_period_end,last_payment_status,payment_failure_count")
      .lte("minimum_term_end_date", horizon)
      .not("renewal_state", "eq", "cancelled")
      .order("minimum_term_end_date", { ascending: true })
      .limit(200);
    if (error) return res.status(503).json({ error: "Contract renewals are temporarily unavailable" });
    const subscriptions = data || [];
    const userIds = Array.from(new Set(subscriptions.map((item: any) => item.user_id).filter(Boolean)));
    const { data: profiles, error: profileError } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,business_id").in("id", userIds)
      : { data: [], error: null };
    if (profileError) return res.status(503).json({ error: "Renewal customer associations are temporarily unavailable" });
    const businessByUser = new Map<string, string | null>((profiles || []).map((profile: any) => [profile.id, profile.business_id]));
    const businessIds = Array.from(new Set((profiles || []).map((profile: any) => profile.business_id).filter(Boolean)));
    const { data: businesses, error: businessError } = businessIds.length
      ? await supabaseAdmin.from("businesses").select("id,name,plan").in("id", businessIds)
      : { data: [], error: null };
    if (businessError) return res.status(503).json({ error: "Renewal business names are temporarily unavailable" });
    const businessById = new Map<string, any>((businesses || []).map((business: any) => [business.id, business]));
    return res.json({ horizonDays, renewals: subscriptions.map((subscription: any) => {
      const businessId = businessByUser.get(subscription.user_id) || null;
      const business = businessId ? businessById.get(businessId) : null;
      return {
        ...subscription,
        business_id: businessId,
        business_name: business?.name || null,
        business_plan: business?.plan || null,
        attribution_status: business ? "matched" : "unmatched",
      };
    }) });
  });

  app.patch("/api/admin/businesses/:businessId/contract-term", authenticate, superAdminOnly, async (req: any, res: any) => {
    const businessId = String(req.params.businessId || "");
    if (!UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business ID" });
    const body = validateBody(z.object({ termMonths: z.number().int().min(1).max(120).nullable() }).strict(), req, res);
    if (!body) return;
    const { data: current, error: readError } = await supabaseAdmin.from("businesses").select("id,name,commercial_term_months,commercial_product_slug,commercial_market").eq("id", businessId).maybeSingle();
    if (readError) return res.status(503).json({ error: "Business could not be loaded" });
    if (!current) return res.status(404).json({ error: "Business not found" });
    let effectiveTermMonths = body.termMonths;
    if (effectiveTermMonths === null && current.commercial_product_slug && current.commercial_market) {
      const { data: catalogueProduct } = await supabaseAdmin
        .from("commercial_products")
        .select("id,commercial_market_prices!inner(market,minimum_term_months,active)")
        .eq("slug", current.commercial_product_slug)
        .eq("commercial_market_prices.market", current.commercial_market)
        .eq("commercial_market_prices.active", true)
        .maybeSingle();
      const cataloguePrice = catalogueProduct && (Array.isArray((catalogueProduct as any).commercial_market_prices)
        ? (catalogueProduct as any).commercial_market_prices[0]
        : (catalogueProduct as any).commercial_market_prices);
      effectiveTermMonths = getMinimumTermMonths({ minimumTermMonths: cataloguePrice?.minimum_term_months });
    }
    const { data, error } = await supabaseAdmin.from("businesses").update({ commercial_term_months: effectiveTermMonths }).eq("id", businessId).select("id,name,commercial_term_months").single();
    if (error) return res.status(400).json({ error: "Contract term could not be updated" });
    await supabaseAdmin.from("admin_action_audit_logs").insert({
      actor_user_id: req.user.id,
      action_type: "business.contract_term_updated",
      target_type: "business",
      target_id: businessId,
      target_label: current.name || businessId,
      metadata: { previousTermMonths: current.commercial_term_months, requestedTermMonths: body.termMonths, effectiveTermMonths },
    });
    return res.json({ business: data, effectiveTermMonths });
  });
}
