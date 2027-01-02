import { timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import { HostingerMailApiError, getHostingerMailAccount, selectHostingerMailbox, getHostingerMessage, extractHostingerMessageText, listHostingerMessages, searchHostingerMessages } from "./hostingerMailApi.js";
import { structuredLog } from "./observability.js";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  resolveWebhookSecret: () => Promise<string | undefined>;
  resolveApiToken: () => Promise<string | undefined>;
  loadHostingerSettings: () => Promise<NodeJS.ProcessEnv>;
  recordSalesReply: (db: any, event: any, getBody: () => Promise<string>, now: string) => Promise<unknown>;
};
const normalizeEmail = (value: unknown) => String(value || "").trim().toLowerCase();
const safeEqual = (provided: string, expected: string) => {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
const firstString = (...values: unknown[]) => values.find((value) => typeof value === "string" && value.trim()) as string | undefined;

function hostingerTimestamp(value: unknown) {
  if (typeof value === "number") return new Date(value > 10_000_000_000 ? value : value * 1000);
  const parsed = new Date(String(value || ""));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Resolve a preview-only webhook to its mailbox UID without guessing.
 * When sender and subject repeat, use the event timestamp to choose a uniquely
 * nearest message. Require a one-second separation so coarse/equal timestamps
 * remain safely ambiguous instead of attaching a reply to the wrong CRM record.
 */
export function selectHostingerInboundCandidate<T extends { uid: number; date: string }>(
  candidates: T[],
  eventTime: Date | null,
): T | null {
  if (candidates.length === 1) return candidates[0];
  if (!eventTime || candidates.length < 2) return null;
  const ranked = candidates
    .map((candidate) => {
      const timestamp = new Date(candidate.date).getTime();
      return { candidate, delta: Number.isFinite(timestamp) ? Math.abs(timestamp - eventTime.getTime()) : Number.POSITIVE_INFINITY };
    })
    .filter((entry) => entry.delta <= 30 * 60_000)
    .sort((a, b) => a.delta - b.delta);
  if (ranked.length === 1) return ranked[0].candidate;
  if (ranked.length > 1 && ranked[1].delta - ranked[0].delta > 1_000) return ranked[0].candidate;
  return null;
}

export function registerHostingerMailWebhook({
  app, supabaseAdmin, resolveWebhookSecret, resolveApiToken, loadHostingerSettings, recordSalesReply,
}: Dependencies) {
  const handleWebhook = async (req: any, res: any) => {
    const expectedSecret = await resolveWebhookSecret();
    if (!expectedSecret) {
      structuredLog("error", "hostinger_webhook_sync_failed", { reason: "HOSTINGER_WEBHOOK_SECRET_MISSING" });
      return res.status(503).json({ error: "Hostinger mail webhook is not configured." });
    }
    const suppliedToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!suppliedToken || !safeEqual(suppliedToken, expectedSecret)) return res.status(401).json({ error: "Unauthorized" });

    try {
      const payload = req.body && typeof req.body === "object" ? req.body : {};
      const eventType = String(payload.event || payload.type || payload.data?.event || "");
      if (eventType !== "message.received") return res.json({ received: true, ignored: true });

      const token = await resolveApiToken();
      if (!token) throw new Error("HOSTINGER_MAIL_API_TOKEN_MISSING");
      const account = await getHostingerMailAccount(token);
      const detail = payload.message && typeof payload.message === "object" ? payload.message
        : payload.data?.message && typeof payload.data.message === "object" ? payload.data.message
        : payload.data && typeof payload.data === "object" ? payload.data : {};
      const mailboxAddress = normalizeEmail(firstString(payload.mailbox, payload.data?.mailbox, detail.mailbox));
      let configuredMailbox = "";
      // A single mailbox in the API token scope is unambiguous. Only consult the
      // separate SMTP settings when several mailboxes exist and the event has no mailbox.
      if (!mailboxAddress && account.mailboxes.length > 1) {
        try {
          const hostingerSettings = await loadHostingerSettings();
          configuredMailbox = String(hostingerSettings.HOSTINGER_SMTP_USER || hostingerSettings.HOSTINGER_FROM_EMAIL || "").trim().toLowerCase();
        } catch {
          // The inbound API route must not depend on the legacy SMTP password.
        }
      }
      const mailbox = selectHostingerMailbox(account.mailboxes, mailboxAddress || configuredMailbox);

      const senderValue = detail.from ?? payload.from ?? payload.data?.from ?? "";
      const senderText = typeof senderValue === "string"
        ? senderValue
        : String(senderValue?.address || senderValue?.email || "");
      const senderAddress = senderText.includes("<")
        ? senderText.match(/<([^>]+)>/)?.[1] || senderText
        : senderText;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(senderAddress))) {
        return res.json({ received: true, ignored: true, reason: "unusable_sender" });
      }
      const subject = String(detail.subject || payload.subject || "Email reply").slice(0, 500);
      const eventTime = hostingerTimestamp(detail.timestamp || detail.date || payload.timestamp || payload.created_at);
      const suppliedUid = Number(detail.uid || detail.messageUid || detail.message_uid || detail.mailboxUid || 0);
      let uid = Number.isSafeInteger(suppliedUid) && suppliedUid > 0 ? suppliedUid : 0;
      let folder = String(detail.folder || "INBOX");

      if (!uid) {
        // Webhook payloads intentionally contain only a preview. Resolve the actual UID
        // against the mailbox before fetching the complete message body.
        const suppliedMessageId = firstString(detail.messageId, detail.message_id, payload.messageId, payload.message_id);
        const preview = firstString(detail.preview, detail.snippet, detail.bodyPreview, detail.body_preview,
          payload.preview, payload.snippet, payload.bodyPreview, payload.body_preview);
        const recent = await listHostingerMessages(token, mailbox.resourceId, folder, 1, 100);
        let candidates = recent.data.filter((message) =>
          normalizeEmail(message.from?.address) === normalizeEmail(senderAddress)
          && String(message.subject || "").trim() === subject.trim()
        );
        if (suppliedMessageId) {
          const byId = candidates.filter((message) => String(message.messageId || "") === suppliedMessageId);
          if (byId.length === 1) candidates = byId;
        }
        if (candidates.length > 1 && preview) {
          const byPreview = candidates.filter((message) =>
            String((message as any).preview || (message as any).snippet || (message as any).bodyPreview || "").trim() === preview.trim()
          );
          if (byPreview.length === 1) candidates = byPreview;
        }
        if (candidates.length > 1 && eventTime) {
          const from = new Date(eventTime.getTime() - 31 * 60_000).toISOString();
          const before = new Date(eventTime.getTime() + 31 * 60_000).toISOString();
          try {
            const narrowed = await searchHostingerMessages(token, mailbox.resourceId, folder, {
              from: normalizeEmail(senderAddress), subject, since: from.slice(0, 10), before: before.slice(0, 10),
              ...(preview ? { body: preview } : {}),
            }, 1, 100);
            const matching = narrowed.data.filter((message) =>
              normalizeEmail(message.from?.address) === normalizeEmail(senderAddress)
              && String(message.subject || "").trim() === subject.trim()
            );
            if (matching.length) candidates = matching;
          } catch {
            // Keep the mailbox list as a safe fallback; never select a result by arrival order.
          }
        }
        const messageIdMatches = suppliedMessageId
          ? candidates.filter((message) => String(message.messageId || "") === suppliedMessageId)
          : [];
        const matched = messageIdMatches.length === 1
          ? messageIdMatches[0]
          : selectHostingerInboundCandidate(candidates, eventTime);
        if (!matched) {
          // Never guess when sender/subject/time still identify multiple mailbox items.
          throw new Error("HOSTINGER_INBOUND_MESSAGE_MATCH_AMBIGUOUS");
        }
        uid = matched.uid;
      }

      // The webhook itself includes useful metadata. Persist a reviewable inbound
      // record even when the provider cannot return the rendered body. Returning
      // 503 asks Hostinger to retry; recordSalesReply's idempotency key upgrades
      // the placeholder if a later retry can retrieve the full content.
      let message: any = {
        messageId: firstString(detail.messageId, detail.message_id, payload.messageId, payload.message_id) || null,
        inReplyTo: detail.inReplyTo || detail.in_reply_to || null,
        references: detail.references || [],
        headers: detail.headers || {},
        from: { address: senderAddress },
        subject,
        date: eventTime?.toISOString() || new Date().toISOString(),
      };
      let fullText = "";
      let bodyFailureReason = "";
      try {
        const fetched = await getHostingerMessage(token, mailbox.resourceId, folder, uid);
        message = fetched.message;
        fullText = extractHostingerMessageText(fetched.content);
        if (!fullText) bodyFailureReason = "HOSTINGER_INBOUND_BODY_UNAVAILABLE";
      } catch (error: any) {
        const providerError = error instanceof HostingerMailApiError ? error : null;
        const providerCode = providerError && /^[A-Z0-9_]{1,80}$/.test(providerError.code)
          ? providerError.code
          : "PROVIDER_ERROR";
        const reason = String(error?.message || "");
        bodyFailureReason = providerError
          ? `HOSTINGER_MAIL_API_${providerError.status}_${providerCode}`
          : /^[A-Z0-9_]{1,80}$/.test(reason) ? reason : "HOSTINGER_MESSAGE_FETCH_FAILED";
      }
      const messageId = String(message.messageId || detail.messageId || detail.message_id || "");
      const emailId = `hostinger:${mailbox.resourceId}:${folder}:${uid}`;
      const refs = message.references || (message.headers && (message.headers.references || message.headers.References)) || detail.references || [];
      const inReplyTo = message.inReplyTo || (message.headers && (message.headers["in-reply-to"] || message.headers["In-Reply-To"])) || detail.inReplyTo || detail.in_reply_to || "";
      const headers: Record<string, string> = { ...(message.headers || {}) };
      if (inReplyTo) headers["in-reply-to"] = String(inReplyTo);
      if (refs) headers.references = Array.isArray(refs) ? refs.join(" ") : String(refs);
      if (messageId) headers["message-id"] = messageId;

      const receivedAt = hostingerTimestamp(message.date)?.toISOString()
        || eventTime?.toISOString()
        || new Date().toISOString();
      const event = {
        provider: "hostinger",
        type: "email.received",
        created_at: receivedAt,
        data: {
          email_id: emailId,
          message_id: messageId,
          from: message.from?.address || senderAddress,
          subject: message.subject || subject,
          in_reply_to: inReplyTo,
          references: refs,
          headers,
          provider_payload: {
            hostingerMailboxResourceId: mailbox.resourceId,
            hostingerMailboxAddress: mailbox.address,
            hostingerFolder: folder,
            hostingerUid: String(uid),
            hostingerThreadId: String(detail.thread_id || detail.threadId || ""),
            hostingerMessageId: messageId,
          },
        },
      };
      const now = new Date().toISOString();
      const preview = firstString(detail.preview, detail.snippet, detail.bodyPreview, detail.body_preview,
        payload.preview, payload.snippet, payload.bodyPreview, payload.body_preview);
      const storedBody = fullText
        ? fullText.slice(0, 50_000)
        : `[Hostinger email received; body retrieval failed (${bodyFailureReason || "HOSTINGER_INBOUND_BODY_UNAVAILABLE"}). Preview: ${String(preview || "unavailable").slice(0, 1800)}. Open the Hostinger inbox to read the original message.]`;
      await recordSalesReply(supabaseAdmin, event, async () => storedBody, now);

      // recordSalesReply is also used for Resend replies; preserve Hostinger's native
      // mailbox coordinates for the full unified inbox and threaded Reply action.
      const idempotencyKey = `hostinger:inbound:${emailId}`;
      const { data: inbound, error: lookupError } = await supabaseAdmin.from("sales_messages")
        .select("id,provider_payload").eq("idempotency_key", idempotencyKey).maybeSingle();
      if (lookupError) throw new Error("HOSTINGER_INBOUND_PERSISTENCE_UNAVAILABLE");
      if (inbound) {
        const { error } = await supabaseAdmin.from("sales_messages").update({
          provider_payload: {
            ...(inbound.provider_payload || {}),
            ...event.data.provider_payload,
            provider: "hostinger",
            rfcMessageId: messageId || inbound.provider_payload?.rfcMessageId || null,
          },
          updated_at: now,
        }).eq("id", inbound.id);
        if (error) throw new Error("HOSTINGER_INBOUND_PERSISTENCE_UNAVAILABLE");
      }
      if (bodyFailureReason) {
        structuredLog("warn", "hostinger_inbound_body_unavailable_persisted", {
          reason: bodyFailureReason,
          mailboxResourceId: mailbox.resourceId,
          uid,
          previewAvailable: Boolean(preview),
        });
        return res.status(503).json({ error: "Incoming email was recorded for review; message body retrieval should be retried." });
      }
      return res.json({ received: true, complete: true });
    } catch (error: any) {
      const reason = String(error?.message || "unknown").slice(0, 100);
      const safeReason = /^[A-Z0-9_]{1,100}$/.test(reason) ? reason : "HOSTINGER_UNKNOWN_ERROR";
      const apiError = error instanceof HostingerMailApiError ? error : null;
      const providerCode = apiError && /^[A-Z0-9_]{1,80}$/.test(apiError.code) ? apiError.code : undefined;
      structuredLog("error", "hostinger_webhook_sync_failed", {
        reason: safeReason,
        ...(apiError ? { providerStatus: apiError.status, providerCode: providerCode || "PROVIDER_ERROR" } : {}),
      });
      // Return retryable errors when the full message could not be safely resolved.
      return res.status(503).json({
        error: reason === "HOSTINGER_INBOUND_MESSAGE_MATCH_AMBIGUOUS"
          ? "Could not safely match the incoming message to a mailbox item."
          : "Incoming Hostinger message could not be fully synchronized.",
      });
    }
  };

  // Keep the legacy provider URL working while the dashboard provisions the canonical URL.
  app.post("/api/webhooks/hostinger-mail", handleWebhook);
  app.post("/api/webhooks/hostinger/mail", handleWebhook);
}
