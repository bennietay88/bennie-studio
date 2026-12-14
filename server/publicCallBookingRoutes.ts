import type { Express } from "express";
import { z } from "zod";
import { COMMERCIAL_PILOTS, SALES_PRODUCT_SLUGS } from "../src/lib/commercialExecution.js";
const consultationProducts = [...SALES_PRODUCT_SLUGS, ...COMMERCIAL_PILOTS.map(p => p.id)] as [string, ...string[]];
const reviewLabel = (product: unknown) => product === "custom-wordpress" ? "custom website consultation" : COMMERCIAL_PILOTS.some(p => p.id === product) ? "service consultation" : "managed website review";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  rateLimit: any;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
  textSchema: z.ZodTypeAny;
  emailSchema: z.ZodTypeAny;
  salesCallTimezone: string;
  salesCallDurationMinutes: number;
  buildAvailableSalesCallSlots: (now: Date, bookedSlots: string[]) => string[];
  isAllowedSalesCallSlot: (date: Date) => boolean;
  publicAppUrl: () => string;
  processDueSalesMessages: (limit: number) => Promise<unknown>;
  safeErrorMessage: (error: unknown) => string;
};

export function registerPublicCallBookingRoutes({
  app, supabaseAdmin, rateLimit, validateBody, uuidSchema, textSchema, emailSchema,
  salesCallTimezone, salesCallDurationMinutes, buildAvailableSalesCallSlots,
  isAllowedSalesCallSlot, publicAppUrl, processDueSalesMessages, safeErrorMessage,
}: Dependencies) {
  const UUID_SCHEMA = uuidSchema;
  const TEXT_SCHEMA = textSchema;
  const EMAIL_SCHEMA = emailSchema;
  const SALES_CALL_TIMEZONE = salesCallTimezone;
  const SALES_CALL_DURATION_MINUTES = salesCallDurationMinutes;

  app.get("/api/public/call-availability", rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "call-availability" }), async (_req, res) => {
    const now = new Date();
    const end = new Date(now.getTime() + 15 * 86400000);
    const { data: existing, error } = await supabaseAdmin.from("sales_call_bookings").select("start_at").eq("status", "booked").gte("start_at", now.toISOString()).lte("start_at", end.toISOString());
    if (error) return res.status(503).json({ error: "Call availability is temporarily unavailable" });
    const slots = buildAvailableSalesCallSlots(now, (existing || []).map((item) => item.start_at));
    res.setHeader("Cache-Control", "no-store");
    return res.json({ slots, timezone: SALES_CALL_TIMEZONE, durationMinutes: SALES_CALL_DURATION_MINUTES });
  });

  app.post("/api/public/call-bookings", rateLimit({ windowMs: 60 * 1000, max: 8, keyPrefix: "call-bookings" }), async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const body = validateBody(z.object({ leadId: UUID_SCHEMA.optional(), name: TEXT_SCHEMA, email: EMAIL_SCHEMA, phone: z.string().max(80).optional(), businessName: TEXT_SCHEMA, market: z.enum(["MY", "SG", "GB", "US"]).optional(), industry: z.string().max(160).optional(), websiteUrl: z.string().url().max(500).optional(), startAt: z.string().datetime(), timezone: z.literal(SALES_CALL_TIMEZONE).default(SALES_CALL_TIMEZONE), goals: z.string().max(2000).optional(), previewId: z.string().trim().max(160).optional(), selectedProduct: z.enum(consultationProducts).optional(), sourcePage: z.string().trim().max(500).optional() }), req, res);
    if (!body) return;
    const startAt = new Date(body.startAt);
    if (startAt <= new Date() || startAt > new Date(Date.now() + 15 * 86400000)) return res.status(400).json({ error: "Choose an available time in the next 14 days" });
    if (!isAllowedSalesCallSlot(startAt)) return res.status(400).json({ error: "Choose one of the published call times" });
    if (body.leadId) {
      const { data: lead, error: leadError } = await supabaseAdmin.from("leads").select("id,email").eq("id", body.leadId).maybeSingle();
      if (leadError || !lead || String(lead.email || "").toLowerCase() !== body.email.toLowerCase()) return res.status(400).json({ error: "The lead reference is not valid for this booking" });
    }
    const endAt = new Date(startAt.getTime() + SALES_CALL_DURATION_MINUTES * 60000);
    const { data: conflict } = await supabaseAdmin.from("sales_call_bookings").select("id").eq("status", "booked").lt("start_at", endAt.toISOString()).gt("end_at", startAt.toISOString()).maybeSingle();
    if (conflict) return res.status(409).json({ error: "That time was just booked. Please choose another." });
    const { data: booking, error } = await supabaseAdmin.from("sales_call_bookings").insert({ lead_id: body.leadId || null, name: body.name, email: body.email, phone: body.phone || null, business_name: body.businessName, market: body.market || null, industry: body.industry || null, website_url: body.websiteUrl || null, start_at: startAt.toISOString(), end_at: endAt.toISOString(), timezone: body.timezone, goals: body.goals || null, metadata: { previewId: body.previewId || null, selectedProduct: body.selectedProduct || "managed-website", sourcePage: body.sourcePage || "/book-demo" } }).select("*").single();
    if (error?.code === "23505") return res.status(409).json({ error: "That time was just booked. Please choose another." });
    if (error) return res.status(500).json({ error: "Booking could not be saved" });
    if (body.leadId) await supabaseAdmin.from("leads").update({ status: "meeting", automation_next_action: "Prepare for confirmed growth call", next_follow_up_at: startAt.toISOString() }).eq("id", body.leadId);
    await supabaseAdmin.from("sales_tasks").insert({ lead_id: body.leadId || null, title: `Prepare for call with ${body.businessName}`, task_type: "call_prep", priority: "high", due_at: new Date(startAt.getTime() - 24 * 3600000).toISOString(), metadata: { bookingId: booking.id } });
    const formattedSlot = new Intl.DateTimeFormat("en", { dateStyle: "full", timeStyle: "short", timeZone: body.timezone }).format(startAt);
    const reminderLeadTime = startAt.getTime() - Date.now() > 26 * 3600000 ? 24 * 3600000 : 2 * 3600000;
    await supabaseAdmin.from("sales_messages").insert([
      { lead_id: body.leadId || null, recipient: body.email.toLowerCase(), channel: "email", subject: `Confirmed: Bennie Studio website review`, body_text: `Hi ${body.name.split(/\s+/)[0]},\n\nYour 30-minute ${reviewLabel(body.selectedProduct)} for ${body.businessName} is confirmed for ${formattedSlot} (${body.timezone}).\n\nI will review the context you shared before the call. If your priorities change, reply to this email so I can prepare around the right goal.\n\nReschedule or cancel: ${publicAppUrl()}/manage-call/${booking.confirmation_token}\n\nBennie`, status: "queued", scheduled_at: new Date().toISOString(), provider_payload: { bookingId: booking.id, messageType: "booking_confirmation" } },
      { lead_id: body.leadId || null, recipient: body.email.toLowerCase(), channel: "email", subject: `Reminder: upcoming website review`, body_text: `Hi ${body.name.split(/\s+/)[0]},\n\nA quick reminder that our ${reviewLabel(body.selectedProduct)} for ${body.businessName} is scheduled for ${formattedSlot} (${body.timezone}).\n\nPlease reply if there is a specific service, offer, or enquiry problem you want me to prioritise.\n\nBennie`, status: "queued", scheduled_at: new Date(startAt.getTime() - reminderLeadTime).toISOString(), provider_payload: { bookingId: booking.id, messageType: "booking_reminder" } },
    ]);
    void processDueSalesMessages(10).catch((sendError) => console.warn("Booking confirmation will retry on cron:", safeErrorMessage(sendError)));
    return res.status(201).json({ booking, manageUrl: `${publicAppUrl()}/manage-call/${booking.confirmation_token}` });
  });

  app.get("/api/public/call-bookings/:token", rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "call-booking-manage" }), async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid booking link" });
    const { data, error } = await supabaseAdmin.from("sales_call_bookings").select("id,name,business_name,start_at,end_at,timezone,status,confirmation_token").eq("confirmation_token", req.params.token).maybeSingle();
    if (error || !data) return res.status(404).json({ error: "Booking not found" });
    return res.json({ booking: data });
  });

  app.post("/api/public/call-bookings/:token/reschedule", rateLimit({ windowMs: 60 * 1000, max: 6, keyPrefix: "call-booking-reschedule" }), async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid booking link" });
    const body = validateBody(z.object({ startAt: z.string().datetime() }), req, res);
    if (!body) return;
    const startAt = new Date(body.startAt);
    const endAt = new Date(startAt.getTime() + 30 * 60000);
    if (startAt <= new Date() || startAt > new Date(Date.now() + 15 * 86400000)) return res.status(400).json({ error: "Choose an available time in the next 14 days" });
    if (!isAllowedSalesCallSlot(startAt)) return res.status(400).json({ error: "Choose one of the published call times" });
    const { data: booking } = await supabaseAdmin.from("sales_call_bookings").select("*").eq("confirmation_token", req.params.token).maybeSingle();
    if (!booking || booking.status === "cancelled") return res.status(404).json({ error: "Active booking not found" });
    const { data: conflict } = await supabaseAdmin.from("sales_call_bookings").select("id").neq("id", booking.id).eq("status", "booked").lt("start_at", endAt.toISOString()).gt("end_at", startAt.toISOString()).maybeSingle();
    if (conflict) return res.status(409).json({ error: "That time was just booked. Please choose another." });
    const { data: updated, error } = await supabaseAdmin.from("sales_call_bookings").update({ start_at: startAt.toISOString(), end_at: endAt.toISOString(), status: "booked", updated_at: new Date().toISOString() }).eq("id", booking.id).select("*").single();
    if (error?.code === "23505") return res.status(409).json({ error: "That time was just booked. Please choose another." });
    if (error) return res.status(500).json({ error: "Booking could not be rescheduled" });
    await supabaseAdmin.from("sales_messages").update({ status: "cancelled", updated_at: new Date().toISOString() }).contains("provider_payload", { bookingId: booking.id }).in("status", ["queued", "approved"]);
    const formattedSlot = new Intl.DateTimeFormat("en", { dateStyle: "full", timeStyle: "short", timeZone: booking.timezone }).format(startAt);
    const reminderLeadTime = startAt.getTime() - Date.now() > 26 * 3600000 ? 24 * 3600000 : 2 * 3600000;
    await supabaseAdmin.from("sales_messages").insert([
      { lead_id: booking.lead_id || null, recipient: booking.email.toLowerCase(), channel: "email", subject: "Updated: Bennie Studio website review", body_text: `Hi ${booking.name.split(/\s+/)[0]},\n\nYour ${reviewLabel(booking.metadata?.selectedProduct)} for ${booking.business_name} has been moved to ${formattedSlot} (${booking.timezone}).\n\nBennie`, status: "queued", scheduled_at: new Date().toISOString(), provider_payload: { bookingId: booking.id, messageType: "reschedule_confirmation" } },
      { lead_id: booking.lead_id || null, recipient: booking.email.toLowerCase(), channel: "email", subject: "Reminder: upcoming website review", body_text: `Hi ${booking.name.split(/\s+/)[0]},\n\nA quick reminder that our ${reviewLabel(booking.metadata?.selectedProduct)} for ${booking.business_name} is scheduled for ${formattedSlot} (${booking.timezone}).\n\nPlease reply if there is a specific service, offer, or enquiry problem you want me to prioritise.\n\nBennie`, status: "queued", scheduled_at: new Date(startAt.getTime() - reminderLeadTime).toISOString(), provider_payload: { bookingId: booking.id, messageType: "booking_reminder" } },
    ]);
    if (booking.lead_id) await supabaseAdmin.from("leads").update({ status: "meeting", next_follow_up_at: startAt.toISOString(), automation_next_action: "Prepare for rescheduled growth call" }).eq("id", booking.lead_id);
    void processDueSalesMessages(10).catch(() => undefined);
    return res.json({ booking: updated });
  });

  app.post("/api/public/call-bookings/:token/cancel", rateLimit({ windowMs: 60 * 1000, max: 6, keyPrefix: "call-booking-cancel" }), async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid booking link" });
    const { data: booking, error } = await supabaseAdmin.from("sales_call_bookings").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("confirmation_token", req.params.token).neq("status", "cancelled").select("id,lead_id").maybeSingle();
    if (error || !booking) return res.status(404).json({ error: "Active booking not found" });
    await supabaseAdmin.from("sales_messages").update({ status: "cancelled", updated_at: new Date().toISOString() }).contains("provider_payload", { bookingId: booking.id }).in("status", ["queued", "approved"]);
    if (booking.lead_id) await supabaseAdmin.from("leads").update({ status: "qualified", automation_next_action: "Ask whether a different call time would help", next_follow_up_at: null }).eq("id", booking.lead_id);
    return res.json({ success: true });
  });

}
