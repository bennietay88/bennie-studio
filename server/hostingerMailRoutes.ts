import { z } from "zod";
import type { Express } from "express";
import { HostingerMailApiError, assertHostingerMailbox, getHostingerMailAccount, getHostingerMessage, listHostingerMessages, replyToHostingerMessage } from "./hostingerMailApi.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  resolveApiToken: () => Promise<string | undefined>;
};

const mailboxSchema = z.string().regex(/^AC[A-Za-z0-9]+$/);
const folderSchema = z.string().min(1).max(100).regex(/^[A-Za-z0-9_. -]+$/);

function sendProviderError(res: any, error: unknown) {
  if (error instanceof HostingerMailApiError) {
    const status = error.status === 401 ? 409 : error.status === 429 ? 429 : error.status >= 500 ? 503 : 400;
    return res.status(status).json({ error: error.status === 401 ? "Hostinger rejected the API token. Check the saved integration credential." : "Hostinger Mail API request failed.", code: error.code });
  }
  const reason = error instanceof Error ? error.message : "UNKNOWN";
  if (["HOSTINGER_MAIL_API_TOKEN_MISSING", "HOSTINGER_MAIL_ACCOUNT_INVALID"].includes(reason)) {
    return res.status(409).json({ error: "Hostinger Mail API is not configured. Add the API token in the secure Integration Secrets settings." });
  }
  if (reason === "HOSTINGER_MAILBOX_NOT_AUTHORIZED") return res.status(403).json({ error: "This mailbox is outside the scope of the saved Hostinger API token." });
  return res.status(503).json({ error: "Hostinger mailbox operation is temporarily unavailable." });
}

export function registerHostingerMailRoutes({ app, authenticate, getProfileForUser, canManageSalesOperations, resolveApiToken }: Dependencies) {
  const authorize = async (req: any, res: any) => {
    const profile = await getProfileForUser(req.user.id);
    if (!canManageSalesOperations(profile)) {
      res.status(403).json({ error: "Sales access required" });
      return false;
    }
    return true;
  };

  app.get("/api/admin/hostinger-mail/status", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const token = await resolveApiToken();
      if (!token) return res.json({ configured: false, mailboxes: [] });
      const account = await getHostingerMailAccount(token);
      return res.json({ configured: true, mailboxes: account.mailboxes.map(({ resourceId, address }) => ({ resourceId, address })) });
    } catch (error) {
      return sendProviderError(res, error);
    }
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
      await assertHostingerMailbox(token, parsed.data.mailboxResourceId);
      const result = await listHostingerMessages(token, parsed.data.mailboxResourceId, parsed.data.folder, parsed.data.page, parsed.data.perPage);
      return res.json(result);
    } catch (error) {
      return sendProviderError(res, error);
    }
  });

  app.get("/api/admin/hostinger-mail/messages/:uid", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const parsed = z.object({ mailboxResourceId: mailboxSchema, folder: folderSchema.default("INBOX"), uid: z.coerce.number().int().positive().safe() }).safeParse({
        ...req.query, uid: req.params.uid,
      });
      if (!parsed.success) return res.status(400).json({ error: "Invalid Hostinger message reference." });
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      await assertHostingerMailbox(token, parsed.data.mailboxResourceId);
      const result = await getHostingerMessage(token, parsed.data.mailboxResourceId, parsed.data.folder, parsed.data.uid);
      return res.json(result);
    } catch (error) {
      return sendProviderError(res, error);
    }
  });

  app.post("/api/admin/hostinger-mail/messages/:uid/reply", authenticate, async (req: any, res: any) => {
    res.set("Cache-Control", "private, no-store");
    try {
      if (!(await authorize(req, res))) return;
      const parsed = z.object({
        mailboxResourceId: mailboxSchema,
        folder: folderSchema.default("INBOX"),
        bodyText: z.string().trim().min(1).max(50_000),
      }).safeParse({ ...req.body, uid: req.params.uid });
      if (!parsed.success) return res.status(400).json({ error: "Invalid Hostinger reply." });
      const uid = Number(req.params.uid);
      if (!Number.isSafeInteger(uid) || uid < 1) return res.status(400).json({ error: "Invalid Hostinger message reference." });
      const token = await resolveApiToken();
      if (!token) return res.status(409).json({ error: "Hostinger Mail API is not configured." });
      await assertHostingerMailbox(token, parsed.data.mailboxResourceId);
      const result = await replyToHostingerMessage({
        token, mailboxResourceId: parsed.data.mailboxResourceId, folder: parsed.data.folder, uid, bodyText: parsed.data.bodyText,
      });
      return res.status(202).json({ ...result, status: "accepted_for_delivery", note: "Hostinger accepted the reply for dispatch. Check Sent for the saved copy; delivery is not yet confirmed." });
    } catch (error) {
      return sendProviderError(res, error);
    }
  });
}
