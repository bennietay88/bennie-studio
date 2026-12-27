import type { Express } from "express";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: any) => any;
  supabaseAdmin: any;
  sendConfiguredEmail: (
    purpose: "transactional" | "sales",
    input: { to: string | string[]; subject: string; html: string; text?: string; replyTo?: string },
    idempotencyKey?: string,
  ) => Promise<{ data: { id: string } | null; error: any; provider: "resend" | "hostinger" }>;
  supportEmail: () => string;
};

function escapeHtml(value: unknown): string {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] || character);
}

export function registerCustomerSupportRoutes({
  app, authenticate, rateLimit, supabaseAdmin, sendConfiguredEmail, supportEmail,
}: Dependencies) {
  app.post(
    "/api/support/tickets/:ticketId/notify",
    authenticate,
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 10,
      keyPrefix: "customer-support-ticket-notify",
      key: (req: any) => req.user?.id || "anonymous",
    }),
    async (req: any, res: any) => {
      const ticketId = String(req.params.ticketId || "");
      if (!/^[0-9a-f-]{36}$/i.test(ticketId)) {
        return res.status(400).json({ error: "Invalid support ticket ID" });
      }
      const userId = String(req.user?.id || "");
      const customerEmail = String(req.user?.email || "").trim().toLowerCase();
      if (!userId || !customerEmail) return res.status(401).json({ error: "Sign in to notify support" });

      try {
        const { data: ticket, error: ticketError } = await supabaseAdmin
          .from("support_tickets")
          .select("id,user_id,subject,priority,created_at")
          .eq("id", ticketId)
          .eq("user_id", userId)
          .maybeSingle();
        if (ticketError) throw ticketError;
        if (!ticket) return res.status(404).json({ error: "Support ticket not found" });

        const { data: firstMessage, error: messageError } = await supabaseAdmin
          .from("support_messages")
          .select("content,created_at")
          .eq("ticket_id", ticketId)
          .eq("sender_id", userId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (messageError) throw messageError;
        if (!firstMessage?.content) return res.status(409).json({ error: "Support ticket has no opening message" });

        const recipient = String(supportEmail() || "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
          console.error("Support notification could not be sent: support mailbox is not configured");
          return res.status(503).json({ error: "Support notifications are temporarily unavailable" });
        }

        const subject = `New Bennie Studio support ticket: ${String(ticket.subject || "Customer request").slice(0, 120)}`;
        const openingMessage = String(firstMessage.content).slice(0, 6000);
        const html = `<div style="font-family:Arial,sans-serif;line-height:1.65;color:#172033">
          <h2>New support ticket</h2>
          <p><strong>Ticket:</strong> ${escapeHtml(ticket.id)}</p>
          <p><strong>Customer:</strong> ${escapeHtml(customerEmail)}</p>
          <p><strong>Priority:</strong> ${escapeHtml(ticket.priority || "medium")}</p>
          <p><strong>Subject:</strong> ${escapeHtml(ticket.subject)}</p>
          <p><strong>Opening message:</strong></p>
          <div style="white-space:pre-wrap;border-left:3px solid #64748b;padding:8px 14px">${escapeHtml(openingMessage)}</div>
          <p>Open the Bennie Studio Support Inbox to review and reply. Replies are retained in the customer's Support Center.</p>
        </div>`;
        const result = await sendConfiguredEmail("transactional", {
          to: recipient,
          subject,
          html,
          text: [
            "New Bennie Studio support ticket",
            `Ticket: ${ticket.id}`,
            `Customer: ${customerEmail}`,
            `Priority: ${ticket.priority || "medium"}`,
            `Subject: ${ticket.subject}`,
            "",
            openingMessage,
            "",
            "Open the Bennie Studio Support Inbox to review and reply.",
          ].join("\n"),
        }, `support-ticket-created:${ticket.id}`);

        if (result.error || !result.data?.id) {
          console.error("Support ticket notification provider rejected the message", {
            ticketId,
            provider: result.provider,
          });
          return res.status(503).json({ error: "Your ticket is saved, but the support notification could not be sent. Please email support@bennietay.com as a backup." });
        }
        return res.json({ success: true, notified: true, provider: result.provider });
      } catch (error: any) {
        console.error("Support ticket notification failed", {
          ticketId,
          code: typeof error?.code === "string" ? error.code : "unknown",
        });
        return res.status(503).json({ error: "Your ticket is saved, but support could not be notified automatically. Please email support@bennietay.com as a backup." });
      }
    },
  );
}
