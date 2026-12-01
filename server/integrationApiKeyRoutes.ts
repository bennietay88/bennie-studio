type Dependencies = {
  app: any;
  authenticate: any;
  supabaseAdmin: any;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  safeErrorMessage: (error: any) => string;
  generateIntegrationApiKey: () => string;
  hashIntegrationApiKey: (key: string) => string;
};

const ACCESS_ERRORS = [
  "BUSINESS_ID_REQUIRED",
  "BUSINESS_NOT_FOUND",
  "PROFILE_NOT_FOUND",
  "FORBIDDEN_BUSINESS_ACCESS",
  "ACCOUNT_DISABLED",
];

const KEY_PROJECTION = "id, business_id, key_prefix, name, last_used_at, expires_at, created_at, is_active";

export function registerIntegrationApiKeyRoutes(deps: Dependencies) {
  const {
    app,
    authenticate,
    supabaseAdmin,
    assertBusinessAdminAccess,
    handleAccessError,
    safeErrorMessage,
    generateIntegrationApiKey,
    hashIntegrationApiKey,
  } = deps;

  app.get("/api/businesses/:businessId/api-keys", authenticate, async (req: any, res: any) => {
    const { businessId } = req.params;
    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
      const { data, error } = await supabaseAdmin
        .from("api_keys")
        .select(KEY_PROJECTION)
        .eq("business_id", businessId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return res.json(data || []);
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.post("/api/businesses/:businessId/api-keys", authenticate, async (req: any, res: any) => {
    const { businessId } = req.params;
    const { name, expiresAt } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "API key name is required" });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
      const rawKey = generateIntegrationApiKey();
      const prefix = rawKey.split(".")[0];
      const { data, error } = await supabaseAdmin
        .from("api_keys")
        .insert({
          business_id: businessId,
          name: name.trim(),
          key_prefix: prefix,
          key_hash: hashIntegrationApiKey(rawKey),
          created_by: req.user.id,
          expires_at: expiresAt || null,
          is_active: true,
        })
        .select(KEY_PROJECTION)
        .single();
      if (error) throw error;
      return res.status(201).json({ ...data, rawApiKey: rawKey });
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });

  app.delete("/api/businesses/:businessId/api-keys/:keyId", authenticate, async (req: any, res: any) => {
    const { businessId, keyId } = req.params;
    try {
      await assertBusinessAdminAccess(req.user.id, businessId);
      const { error } = await supabaseAdmin
        .from("api_keys")
        .update({ is_active: false })
        .eq("id", keyId)
        .eq("business_id", businessId);
      if (error) throw error;
      return res.json({ success: true });
    } catch (error: any) {
      if (ACCESS_ERRORS.includes(error?.message)) return handleAccessError(res, error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });
}
