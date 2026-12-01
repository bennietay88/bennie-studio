type Dependencies = {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  UUID_SCHEMA: any;
  TEXT_SCHEMA: any;
  EMAIL_SCHEMA: any;
  supabaseAdmin: any;
  assertBusinessRoleAccess: (userId: string, businessId: string, options: any) => Promise<unknown>;
  handleAccessError: (res: any, error: any) => any;
};

export function registerCustomerLeadRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, validateBody, z, UUID_SCHEMA, TEXT_SCHEMA, EMAIL_SCHEMA, supabaseAdmin, assertBusinessRoleAccess, handleAccessError } = deps;

  app.post(
    "/api/business/leads",
    authenticate,
    rateLimit({
      windowMs: 60 * 1000,
      max: 20,
      keyPrefix: "customer-lead-create",
      key: (req: any) => req.user?.id || "anonymous",
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        name: TEXT_SCHEMA,
        email: EMAIL_SCHEMA,
        phone: z.string().trim().max(80).optional().nullable(),
        message: z.string().trim().max(5000).optional().nullable(),
      }).strict(), req, res);
      if (!body) return;

      try {
        await assertBusinessRoleAccess(req.user.id, body.businessId, {
          customerRoles: ["business_admin", "staff"],
          platformPermissions: ["delivery"],
        });

        const { data, error } = await supabaseAdmin
          .from("leads")
          .insert({
            business_id: body.businessId,
            name: body.name,
            email: body.email,
            phone: body.phone || null,
            message: body.message || null,
            source: "manual_entry",
            status: "new",
          })
          .select("id")
          .single();
        if (error) throw error;
        return res.status(201).json({ success: true, leadId: data.id });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Manual customer lead creation failed:", error?.message || error);
        return res.status(500).json({ error: "Failed to add lead" });
      }
    },
  );
}
