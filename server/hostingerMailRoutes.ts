import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Express } from "express";
import { HostingerMailApiError, assertHostingerMailbox, getHostingerMailAccount, selectHostingerMailbox, getHostingerMessage, listHostingerFolders, listHostingerMessages, listHostingerWebhooks, createHostingerWebhook, regenerateHostingerWebhookSecret, updateHostingerWebhookStatus, replyToHostingerMessage, type HostingerFolder } from "./hostingerMailApi.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  resolveApiToken: () => Promise<string | undefined>;
  resolveWebhookSecret: () => Promise<string | undefined>;
  saveWebhookSecret: (secret: string, actorId: string) => Promise<void>;
  loadHostingerSettings: () => Promise<NodeJS.ProcessEnv>;
  publicAppUrl: () => string;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
};
const mailboxSchema = z.string().regex(/^AC[A-Za-z0-9]+$/);
const folderSchema = z.string().min(1).max(100).regex(/^[A-Za-z0-9_. -]+$/);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value: unknown) => String(value || "").trim().toLowerCase();

function sendProviderError(res: any, error: unknown) {
  if (error instanceof HostingerMailApiError) {
    const status = error.status === 401 ? 409 : error.status === 429 ? 429 : error.status >= 500 ? 503 : 400;
    return res.status(status).json({
      error: error.status === 401 ? "Hostinger rejected the API token or its mailbox scope." : "Hostinger Mail API request failed.",
      code: error.code,
    });
  }
  const reason = error instanceof Error ? error.message : "UNKNOWN";
  if (["HOSTINGER_MAIL_API_TOKEN_MISSING", "HOSTINGER_MAIL_ACCOUNT_INVALID"].includes(reason)) {
    return res.status(409).json({ error: "Hostinger Mail API is not configured. Add and verify HOSTINGER_MAIL_API_TOKEN in the Integration Secrets Vault." });
  }
  if (reason === "HOSTINGER_MAILBOX_NOT_AUTHORIZED") return res.status(403).json({ error: "This mailbox is outside the scope of the saved Hostinger API token." });
  if (reason === "HOSTINGER_MAILBOX_SELECTION_REQUIRED") return res.status(409).json({ error: "This Hostinger API token has multiple mailboxes; configure the primary mailbox address to select one." });
  if (reason === "HOSTINGER_MAIL_RESPONSE_INVALID") return res.status(503).json({ error: "Hostinger returned an unexpected response. Please retry." });
  return res.status(503).json({ error: "Hostinger mailbox operation is temporarily unavailable." });
}
function requireMfa(req: any) {
  try {
    const token = String(req.headers.authorization || "").split(" ")[1];
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return claims.aal === "aal2" && claims.sub === req.user.id;
  } catch { return false; }
}
function normalizeFolderName(folder: HostingerFolder) {
  return String(folder.path || folder.name || "");
}

export function requiresAal2ForHostingerWebhookSetup(env: NodeJS.ProcessEnv = process.env) {
  // Default remains secure. Set to "false" only for the temporary production recovery window.
  return env.HOSTINGER_WEBHOOK_SETUP_REQUIRE_AAL2 !== "false";
}

export function registerHostingerMailRoutes({
  app, authenticate, supabaseAdmin, getProfileForUser, canManageSalesOperations,
  resolveApiToken, resolveWebhookSecret, saveWebhookSecret, loadHostingerSettings, publicAppUrl, rateLimit,
}: Dependencies) {
  const authorize = async (req: any, res: any) => {
    const profile = await getProfileForUser(req.user.id);
    if (!canManageSalesOperations(profile)) {
      res.status(403).json({ error: "Sales access required" });
      return false;
    }
    return true;
  };
  const getPrimaryMailbox = async (token: string) => {
    const account = await getHostingerMailAccount(token);
    let configuredAddress = "";
    // The Mail API token is sufficient for inbox access. Legacy SMTP credentials
    // are optional and are consulted only to disambiguate accounts with multiple mailboxes.
    if (account.mailboxes.length > 1) {
      try {
        const settings = await loadHostingerSettings();
        configuredAddress = normalizeEmail(settings.HOSTINGER_SMTP_USER || settings.HOSTINGER_FROM_EMAIL);
      } catch {
        // Do not make mailbox API access depend on the separate SMTP password.
      }
    }
    const mailbox = selectHostingerMailbox(account.mailboxes, configuredAddress);
    return { mailbox, mailboxes: account.mailboxes };
  };

  app.get("/api/admin/hostinger-mail/status", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const token = await resolveApiToken();
      if (!token) return res.json({ configured: false, mailboxes: [], primaryMailbox: null, webhookConfigured: false });
      const { mailbox, mailboxes } = await getPrimaryMailbox(token);
      const [webhooks, webhookSecret] = await Promise.all([
        listHostingerWebhooks(token, mailbox.resourceId),
        resolveWebhookSecret(),
      ]);
      const webhookUrl = publicAppUrl().replace(/\/$/, "") + "/api/webhooks/hostinger-mail";
      const matchingWebhook = webhooks.find((item) => item.url === webhookUrl) || null;
      const webhook = matchingWebhook?.status === "active" ? matchingWebhook : null;
      const folders = await listHostingerFolders(token, mailbox.resourceId);
      return res.json({
        configured: true,
        mailboxes: mailboxes.map(({ resourceId, address }) => ({ resourceId, address })),
        primaryMailbox: { resourceId: mailbox.resourceId, address: mailbox.address },
        folders: folders.map((folder) => ({ path: normalizeFolderName(folder), name: folder.name || normalizeFolderName(folder), specialUse: folder.specialUse || null })),
        webhookConfigured: Boolean(webhook && webhookSecret),
        webhookExists: Boolean(matchingWebhook),
      });
    } catch (error) {
      return sendProviderError(res, error);
    }
  });

  app.post("/api/admin/hostinger-mail/webhook/setup", authenticate, rateLimit({
    windowMs: 60_000,
    max: 3,
    keyPrefix: "hostinger-webhook-setup",
    key: (req: any) => String(req.user?.id || "anonymous"),
  }), async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const profile = await getProfileForUser(req.user.id);
      if (profile?.status !== "active" || profile?.role !== "super_admin") return res.status(403).json({ error: "Super admin required" });
      if (requiresAal2ForHostingerWebhookSetup() && !requireMfa(req)) {
        return res.status(403).json({ error: "Production super-admin MFA (AAL2) is required to connect Hostinger webhooks." });
      }
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Add HOSTINGER_MAIL_API_TOKEN in the Integration Secrets Vault first." });
      const { mailbox } = await getPrimaryMailbox(token);
      const webhookUrl = publicAppUrl().replace(/\/$/, "") + "/api/webhooks/hostinger-mail";
      const [webhooks, existingSecret] = await Promise.all([
        listHostingerWebhooks(token, mailbox.resourceId),
        resolveWebhookSecret(),
      ]);
      let webhook = webhooks.find((item) => item.url === webhookUrl) || null;
      let secret = existingSecret;

      // Reuse the existing provider registration (including paused/disabled hooks).
      // Regenerate and persist its signing key before activating it so inbound events
      // are never enabled with an unknown secret.
      if (webhook) {
        // Rotate a missing secret while the endpoint is paused, then persist it before reactivation.
        if (!secret && webhook.status === "active") {
          webhook = await updateHostingerWebhookStatus(token, mailbox.resourceId, webhook.id, "paused");
        }
        if (!secret) secret = await regenerateHostingerWebhookSecret(token, mailbox.resourceId, webhook.id);
        if (!secret) return res.status(503).json({ error: "Hostinger webhook secret could not be restored." });
        await saveWebhookSecret(secret, req.user.id);
        if (webhook.status !== "active") {
          webhook = await updateHostingerWebhookStatus(token, mailbox.resourceId, webhook.id, "active");
        }
      } else {
        const created = await createHostingerWebhook(token, mailbox.resourceId, webhookUrl);
        webhook = created.webhook;
        secret = created.secret;
        await saveWebhookSecret(secret, req.user.id);
        if (webhook.status !== "active") {
          webhook = await updateHostingerWebhookStatus(token, mailbox.resourceId, webhook.id, "active");
        }
      }
      if (!webhook || webhook.status !== "active" || !secret) {
        return res.status(503).json({ error: "Hostinger webhook could not be configured." });
      }
      return res.status(200).json({
        configured: true,
        mailbox: mailbox.address,
        webhookId: webhook.id,
        webhookUrl,
        message: "Incoming Hostinger messages will now be sent to Bennie Studio.",
      });
    } catch (error) {
      return sendProviderError(res, error);
    }
  });

  app.get("/api/admin/hostinger-mail/folders", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      const { mailbox } = await getPrimaryMailbox(token);
      const folders = await listHostingerFolders(token, mailbox.resourceId);
      return res.json({ folders: folders.map((folder) => ({ path: normalizeFolderName(folder), name: folder.name || normalizeFolderName(folder), specialUse: folder.specialUse || null })) });
    } catch (error) { return sendProviderError(res, error); }
  });

  app.get("/api/admin/hostinger-mail/messages", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const parsed = z.object({
        mailboxResourceId: mailboxSchema,
        folder: folderSchema.default("INBOX"),
        page: z.coerce.number().int().min(1).max(1000).default(1),
        perPage: z.coerce.number().int().min(1).max(100).default(25),
      }).safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ error: "Invalid Hostinger mailbox or folder selection." });
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      const { mailbox } = await getPrimaryMailbox(token);
      if (mailbox.resourceId !== parsed.data.mailboxResourceId) return res.status(403).json({ error: "Only the configured business mailbox can be opened here." });
      const result = await listHostingerMessages(token, parsed.data.mailboxResourceId, parsed.data.folder, parsed.data.page, parsed.data.perPage);
      return res.json(result);
    } catch (error) { return sendProviderError(res, error); }
  });

  app.get("/api/admin/hostinger-mail/messages/:uid", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const parsed = z.object({
        mailboxResourceId: mailboxSchema,
        folder: folderSchema.default("INBOX"),
        uid: z.coerce.number().int().positive().safe(),
      }).safeParse({ ...req.query, uid: req.params.uid });
      if (!parsed.success) return res.status(400).json({ error: "Invalid Hostinger message reference." });
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      const { mailbox } = await getPrimaryMailbox(token);
      if (mailbox.resourceId !== parsed.data.mailboxResourceId) return res.status(403).json({ error: "Only the configured business mailbox can be opened here." });
      const result = await getHostingerMessage(token, parsed.data.mailboxResourceId, parsed.data.folder, parsed.data.uid);
      return res.json(result);
    } catch (error) { return sendProviderError(res, error); }
  });

  app.post("/api/admin/hostinger-mail/messages/:uid/reply", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const parsed = z.object({
        mailboxResourceId: mailboxSchema,
        folder: folderSchema.default("INBOX"),
        bodyText: z.string().trim().min(1).max(50_000),
        requestId: z.string().uuid(),
      }).safeParse(req.body);
      const uid = Number(req.params.uid);
      if (!parsed.success || !Number.isSafeInteger(uid) || uid < 1) return res.status(400).json({ error: "Invalid Hostinger reply." });
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      const { mailbox } = await getPrimaryMailbox(token);
      if (mailbox.resourceId !== parsed.data.mailboxResourceId) return res.status(403).json({ error: "Only the configured business mailbox can be used to reply." });

      const idempotencyKey = "hostinger-reply:" + parsed.data.requestId;
      const { data: existing, error: existingError } = await supabaseAdmin.from("sales_messages")
        .select("id,status,provider_message_id").eq("idempotency_key", idempotencyKey).maybeSingle();
      if (existingError) throw new Error("HOSTINGER_REPLY_HISTORY_UNAVAILABLE");
      if (existing?.status === "sent") return res.json({ sent: true, alreadySent: true, messageId: existing.id });
      if (existing) return res.status(409).json({ error: "This reply has already been attempted. Check the Sent folder before retrying." });

      const { message } = await getHostingerMessage(token, mailbox.resourceId, parsed.data.folder, uid);
      const recipient = normalizeEmail(message.from?.address);
      if (!emailPattern.test(recipient)) return res.status(400).json({ error: "The original email does not contain a valid sender address." });
      const { data: inbound, error: inboundError } = await supabaseAdmin.from("sales_messages").select("*")
        .eq("direction", "inbound").contains("provider_payload", {
          hostingerMailboxResourceId: mailbox.resourceId,
          hostingerFolder: parsed.data.folder,
          hostingerUid: String(uid),
        }).maybeSingle();
      if (inboundError) throw new Error("HOSTINGER_REPLY_HISTORY_UNAVAILABLE");

      const localId = randomUUID();
      const now = new Date().toISOString();
      const outbound = {
        id: localId,
        idempotency_key: idempotencyKey,
        enrollment_id: inbound?.enrollment_id || null,
        prospect_id: inbound?.prospect_id || null,
        lead_id: inbound?.lead_id || null,
        direction: "outbound",
        channel: "email",
        recipient,
        subject: /^\s*re:/i.test(String(message.subject || "")) ? String(message.subject) : "Re: " + String(message.subject || "Your email enquiry"),
        body_text: parsed.data.bodyText.trim(),
        status: "sending",
        sent_at: null,
        provider_message_id: null,
        reply_to_message_id: inbound?.id || null,
        provider_name: "hostinger",
        provider_mailbox: mailbox.address,
        from_address: mailbox.address,
        reply_to_address: null,
        attempted_at: now,
        delivery_state: "unknown",
        provider_payload: {
          provider: "hostinger",
          hostingerMailboxResourceId: mailbox.resourceId,
          hostingerFolder: parsed.data.folder,
          hostingerReplyToUid: uid,
          ...(inbound?.provider_payload?.provider === "hostinger" ? { hostingerInboundMessageId: inbound.provider_message_id } : {}),
        },
      };
      const { error: insertError } = await supabaseAdmin.from("sales_messages").insert(outbound);
      if (insertError) {
        if (insertError.code === "23505") return res.status(409).json({ error: "This reply was already queued or sent. Check the conversation before retrying." });
        throw new Error("HOSTINGER_REPLY_HISTORY_UNAVAILABLE");
      }

      try {
        await replyToHostingerMessage({
          token, mailboxResourceId: mailbox.resourceId, folder: parsed.data.folder, uid, bodyText: parsed.data.bodyText,
        });
        // Find the sent copy so the next incoming reply can be correlated by RFC Message-ID.
        let rfcMessageId: string | null = null;
        let sentUid: number | null = null;
        let sentFolder: string | null = null;
        try {
          const folders = await listHostingerFolders(token, mailbox.resourceId);
          const sent = folders.find((folder) => /sent/i.test(normalizeFolderName(folder)) || /sent/i.test(String(folder.specialUse || "")));
          if (sent) {
            const sentPath = normalizeFolderName(sent);
            const sentRows = await listHostingerMessages(token, mailbox.resourceId, sentPath, 1, 50);
            const cutoff = Date.now() - 5 * 60_000;
            const sentCopy = sentRows.data.find((item) =>
              item.to?.some((to) => normalizeEmail(to.address) === recipient)
              && String(item.subject || "") === outbound.subject
              && Date.parse(item.date) >= cutoff
              && Boolean(item.messageId)
            );
            if (sentCopy) {
              rfcMessageId = String(sentCopy.messageId);
              sentUid = sentCopy.uid;
              sentFolder = sentPath;
            }
          }
        } catch { /* The reply is already submitted; message ID reconciliation can be retried from Sent later. */ }

        const acceptedAt = new Date().toISOString();
        const { error: updateError } = await supabaseAdmin.from("sales_messages").update({
          status: "sent",
          sent_at: acceptedAt,
          provider_message_id: sentUid ? `hostinger:${mailbox.resourceId}:${sentFolder}:${sentUid}` : `hostinger:reply:${parsed.data.requestId}`,
          provider_accepted_at: acceptedAt,
          delivery_state: "delivery_unconfirmed",
          delivery_uncertainty_reason: "Hostinger accepted the API request. Recipient inbox delivery is not confirmed.",
          provider_payload: {
            ...outbound.provider_payload,
            ...(rfcMessageId ? { rfcMessageId } : {}),
            ...(sentUid && sentFolder ? { hostingerSentUid: String(sentUid), hostingerSentFolder: sentFolder } : {}),
          },
          updated_at: acceptedAt,
        }).eq("id", localId);
        if (updateError) throw new Error("HOSTINGER_REPLY_ACCEPTED_HISTORY_UPDATE_FAILED");
        return res.status(202).json({
          sent: true,
          status: "accepted_for_delivery",
          messageId: localId,
          deliveryConfirmed: false,
          note: "Hostinger accepted the reply. Inbox delivery has not been confirmed.",
        });
      } catch (error) {
        // Never retry automatically: a network failure may occur after Hostinger accepted the send.
        await supabaseAdmin.from("sales_messages").update({
          status: "failed",
          delivery_state: "uncertain",
          delivery_uncertainty_reason: "The Hostinger API outcome could not be confirmed. Check the Sent folder before retrying.",
          error: "HOSTINGER_SEND_OUTCOME_UNCERTAIN",
          updated_at: new Date().toISOString(),
        }).eq("id", localId);
        return res.status(503).json({ error: "The reply outcome is uncertain. Check Hostinger Sent before attempting another reply." });
      }
    } catch (error) { return sendProviderError(res, error); }
  });
}
