import { publicSubscriptionAllowed } from "../src/lib/billingLifecycle.js";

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

const DATE_SCHEMA = (z: any) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value: string) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Enter a valid calendar date");
const TIME_SCHEMA = (z: any) => z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time");

function appointmentRecord(input: any, businessId: string, websiteId?: string | null) {
  return {
    business_id: businessId,
    ...(websiteId ? { website_id: websiteId } : {}),
    customer_name: input.customerName,
    customer_email: input.customerEmail,
    service: input.service?.trim() || "General Inquiry",
    date: input.date,
    time: input.time,
    status: input.status || "pending",
  };
}

export function registerCustomerAppointmentRoutes(deps: Dependencies) {
  const { app, authenticate, rateLimit, validateBody, z, UUID_SCHEMA, TEXT_SCHEMA, EMAIL_SCHEMA, supabaseAdmin, assertBusinessRoleAccess, handleAccessError } = deps;

  app.post(
    "/api/business/appointments",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "customer-appointment-create", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        customerName: TEXT_SCHEMA,
        customerEmail: EMAIL_SCHEMA,
        service: z.string().trim().max(200).optional().nullable(),
        date: DATE_SCHEMA(z),
        time: TIME_SCHEMA(z),
        status: z.enum(["pending", "confirmed", "cancelled"]).optional(),
      }).strict(), req, res);
      if (!body) return;

      try {
        await assertBusinessRoleAccess(req.user.id, body.businessId, {
          customerRoles: ["business_admin", "staff"],
          platformPermissions: ["delivery"],
        });
        const { data, error } = await supabaseAdmin
          .from("appointments")
          .insert(appointmentRecord(body, body.businessId))
          .select("id,business_id,customer_name,customer_email,service,date,time,status,created_at,updated_at")
          .single();
        if (error) throw error;
        return res.status(201).json({ appointment: data });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Manual customer appointment creation failed:", error?.message || error);
        return res.status(500).json({ error: "Failed to create appointment" });
      }
    },
  );

  app.patch(
    "/api/business/appointments/:appointmentId",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "customer-appointment-update", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const appointmentId = UUID_SCHEMA.safeParse(req.params?.appointmentId);
      if (!appointmentId.success) return res.status(400).json({ error: "Invalid appointment ID" });
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        status: z.enum(["pending", "confirmed", "cancelled"]),
      }).strict(), req, res);
      if (!body) return;

      try {
        await assertBusinessRoleAccess(req.user.id, body.businessId, {
          customerRoles: ["business_admin", "staff"],
          platformPermissions: ["delivery"],
        });
        const { data, error } = await supabaseAdmin
          .from("appointments")
          .update({ status: body.status })
          .eq("id", appointmentId.data)
          .eq("business_id", body.businessId)
          .select("id,status")
          .maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ error: "Appointment not found" });
        return res.json({ appointment: data });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Customer appointment update failed:", error?.message || error);
        return res.status(500).json({ error: "Failed to update appointment" });
      }
    },
  );

  app.delete(
    "/api/business/appointments/:appointmentId",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "customer-appointment-delete", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const appointmentId = UUID_SCHEMA.safeParse(req.params?.appointmentId);
      if (!appointmentId.success) return res.status(400).json({ error: "Invalid appointment ID" });
      const body = validateBody(z.object({ businessId: UUID_SCHEMA }).strict(), req, res);
      if (!body) return;

      try {
        await assertBusinessRoleAccess(req.user.id, body.businessId, {
          customerRoles: ["business_admin", "staff"],
          platformPermissions: ["delivery"],
        });
        const { data, error } = await supabaseAdmin
          .from("appointments")
          .delete()
          .eq("id", appointmentId.data)
          .eq("business_id", body.businessId)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ error: "Appointment not found" });
        return res.json({ success: true });
      } catch (error: any) {
        if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED"].includes(error?.message)) {
          return handleAccessError(res, error);
        }
        console.error("Customer appointment deletion failed:", error?.message || error);
        return res.status(500).json({ error: "Failed to delete appointment" });
      }
    },
  );

  app.post(
    "/api/public/appointments",
    rateLimit({ windowMs: 60 * 1000, max: 8, keyPrefix: "public-appointment-create" }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        websiteId: UUID_SCHEMA,
        customerName: TEXT_SCHEMA,
        customerEmail: EMAIL_SCHEMA,
        service: z.string().trim().max(200).optional().nullable(),
        date: DATE_SCHEMA(z),
        time: TIME_SCHEMA(z),
      }).strict(), req, res);
      if (!body) return;

      try {
        const { data: site, error: siteError } = await supabaseAdmin
          .from("websites")
          .select("id,business_id,status,is_internal_pilot")
          .eq("id", body.websiteId)
          .eq("business_id", body.businessId)
          .eq("is_internal_pilot", false)
          .maybeSingle();
        if (siteError) throw siteError;
        if (!site || site.status !== "published") return res.status(404).json({ error: "Published website not found" });

        const { data: business, error: businessError } = await supabaseAdmin
          .from("businesses")
          .select("id,status,subscription_status,subscription_grace_until,trial_ends_at,handover_grace_until")
          .eq("id", body.businessId)
          .maybeSingle();
        if (businessError) throw businessError;
        if (!business || business.status !== "active" || !publicSubscriptionAllowed(business, { allowTrial: true })) {
          return res.status(404).json({ error: "Published website not found" });
        }

        const { data, error } = await supabaseAdmin
          .from("appointments")
          .insert(appointmentRecord(body, site.business_id, site.id))
          .select("id")
          .single();
        if (error) throw error;
        return res.status(201).json({ success: true, appointmentId: data.id });
      } catch (error: any) {
        console.error("Public appointment creation failed:", error?.message || error);
        return res.status(503).json({ error: "Appointment could not be booked. Please try again." });
      }
    },
  );
}
