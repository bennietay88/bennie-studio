const HOSTINGER_MAIL_API_BASE = "https://api.mail.hostinger.com";

export type HostingerMailbox = { resourceId: string; address: string };
export type HostingerFolder = { path: string; name?: string; delimiter?: string; specialUse?: string | null };
export type HostingerMessage = {
  uid: number;
  path: string;
  date: string;
  flags: string[];
  unseen: boolean;
  size: number;
  subject: string | null;
  from: { name: string; address: string } | null;
  to: Array<{ name: string; address: string }>;
  cc: Array<{ name: string; address: string }>;
  bcc: Array<{ name: string; address: string }>;
  messageId: string | null;
  inReplyTo: string | null;
  references?: string[] | string | null;
  headers?: Record<string, string> | null;
  attachments: Array<{ id: string; filename: string; contentType: string; sizeBytes: number; inline: boolean }>;
};
export type HostingerMessageContent = { text?: string | null; html?: string | null };

function decodeHtmlEntity(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    const normalized = code.toLowerCase();
    if (normalized === "nbsp") return " ";
    if (normalized === "amp") return "&";
    if (normalized === "lt") return "<";
    if (normalized === "gt") return ">";
    if (normalized === "quot") return '"';
    if (normalized === "apos" || normalized === "#39") return "'";
    if (normalized.startsWith("#x")) {
      const point = Number.parseInt(normalized.slice(2), 16);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    if (normalized.startsWith("#")) {
      const point = Number.parseInt(normalized.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    return entity;
  });
}

/** Convert provider HTML into readable text without treating markup-only bodies as content. */
export function extractHostingerHtmlText(html: string): string {
  return decodeHtmlEntity(String(html || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|head|title|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|section|article|header|footer|li|tr|h[1-6]|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\\s+([,.;:!?])/g, "$1"))
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

/** Prefer the provider's plain text, then convert its HTML alternative. */
export function extractHostingerMessageText(content: HostingerMessageContent | null | undefined): string {
  const text = String(content?.text || "").replace(/\r\n/g, "\n").trim();
  return text || extractHostingerHtmlText(String(content?.html || ""));
}

export type HostingerMailAccount = { orderResourceId: string; mailboxes: HostingerMailbox[] };
export type HostingerWebhook = {
  id: string;
  accountResourceId: string;
  mailbox: string;
  name: string;
  description: string | null;
  events: string[];
  status: "active" | "paused" | "disabled";
  url: string;
  createdAt: string;
  updatedAt: string;
};
export class HostingerMailApiError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super("HOSTINGER_MAIL_API_ERROR");
    this.name = "HostingerMailApiError";
  }
}

type Envelope<T> = { data: T; pagination?: { page: number; perPage: number; total: number; totalPages: number } };

async function requestEnvelope<T>(token: string, path: string, init: RequestInit = {}): Promise<Envelope<T> | null> {
  if (!token || token.length < 10) throw new Error("HOSTINGER_MAIL_API_TOKEN_MISSING");
  const response = await fetch(HOSTINGER_MAIL_API_BASE + path, {
    ...init,
    redirect: "error",
    signal: init.signal || AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok) {
    const code = typeof payload?.code === "string" ? payload.code.slice(0, 80) : "PROVIDER_ERROR";
    throw new HostingerMailApiError(response.status, code);
  }
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, "data")) {
    throw new Error("HOSTINGER_MAIL_RESPONSE_INVALID");
  }
  return payload as Envelope<T>;
}
async function request<T>(token: string, path: string, init: RequestInit = {}): Promise<T | null> {
  const result = await requestEnvelope<T>(token, path, init);
  return result?.data ?? null;
}

export async function getHostingerMailAccount(token: string): Promise<HostingerMailAccount> {
  const result = await request<HostingerMailAccount>(token, "/api/v1/me");
  if (!result || !Array.isArray(result.mailboxes)) throw new Error("HOSTINGER_MAIL_ACCOUNT_INVALID");
  return result;
}
export function selectHostingerMailbox(mailboxes: HostingerMailbox[], preferredAddress?: string | null): HostingerMailbox {
  const preferred = String(preferredAddress || "").trim().toLowerCase();
  if (preferred) {
    const match = mailboxes.find((item) => String(item.address || "").trim().toLowerCase() === preferred);
    if (!match) throw new Error("HOSTINGER_MAILBOX_NOT_AUTHORIZED");
    return match;
  }
  if (mailboxes.length === 1) return mailboxes[0];
  throw new Error("HOSTINGER_MAILBOX_SELECTION_REQUIRED");
}

export async function assertHostingerMailbox(token: string, mailboxResourceId: string): Promise<HostingerMailbox> {
  if (!/^AC[A-Za-z0-9]+$/.test(mailboxResourceId)) throw new Error("HOSTINGER_MAILBOX_INVALID");
  const account = await getHostingerMailAccount(token);
  const mailbox = account.mailboxes.find((item) => item.resourceId === mailboxResourceId);
  if (!mailbox) throw new Error("HOSTINGER_MAILBOX_NOT_AUTHORIZED");
  return mailbox;
}
function mailboxPath(mailboxResourceId: string) {
  if (!/^AC[A-Za-z0-9]+$/.test(mailboxResourceId)) throw new Error("HOSTINGER_MAILBOX_INVALID");
  return `/api/v1/mailboxes/${encodeURIComponent(mailboxResourceId)}`;
}
function folderPath(mailboxResourceId: string, folder: string) {
  if (!folder || folder.length > 100 || !/^[A-Za-z0-9_. -]+$/.test(folder)) throw new Error("HOSTINGER_FOLDER_INVALID");
  return `${mailboxPath(mailboxResourceId)}/folders/${encodeURIComponent(folder)}`;
}
export async function listHostingerFolders(token: string, mailboxResourceId: string): Promise<HostingerFolder[]> {
  const result = await request<HostingerFolder[]>(token, `${mailboxPath(mailboxResourceId)}/folders`);
  return Array.isArray(result) ? result : [];
}
export async function listHostingerMessages(
  token: string, mailboxResourceId: string, folder: string, page = 1, perPage = 25,
): Promise<{ data: HostingerMessage[]; pagination: Envelope<HostingerMessage[]>["pagination"] }> {
  const base = folderPath(mailboxResourceId, folder);
  const params = new URLSearchParams({ page: String(page), perPage: String(perPage), sort: "-date" });
  const result = await requestEnvelope<HostingerMessage[]>(token, `${base}/messages?${params.toString()}`);
  return { data: Array.isArray(result?.data) ? result.data : [], pagination: result?.pagination || null };
}

export async function searchHostingerMessages(
  token: string, mailboxResourceId: string, folder: string,
  filters: { body?: string; subject?: string; from?: string; since?: string; before?: string },
  page = 1, perPage = 50,
): Promise<{ data: HostingerMessage[]; pagination: Envelope<HostingerMessage[]>["pagination"] }> {
  const base = folderPath(mailboxResourceId, folder);
  const params = new URLSearchParams({ page: String(page), perPage: String(perPage), sort: "-date" });
  const result = await requestEnvelope<HostingerMessage[]>(token, base + "/messages/search?" + params.toString(), {
    method: "POST",
    body: JSON.stringify(filters),
  });
  return { data: Array.isArray(result?.data) ? result.data : [], pagination: result?.pagination || null };
}

type ParsedMimeText = { text: string; html: string };
function mimeHeaders(raw: string) {
  const normalized = raw.replace(/\r\n/g, "\n");
  const split = normalized.indexOf("\n\n");
  if (split < 0) return { headers: "", body: normalized };
  const lines = normalized.slice(0, split).split("\n");
  const unfolded: string[] = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && unfolded.length) unfolded[unfolded.length - 1] += " " + line.trim();
    else unfolded.push(line);
  }
  return { headers: unfolded.join("\n"), body: normalized.slice(split + 2) };
}
function mimeHeader(headers: string, name: string) {
  const line = headers.split("\n").find((item) => item.toLowerCase().startsWith(name.toLowerCase() + ":"));
  return line ? line.slice(name.length + 1).trim() : "";
}
function decodeMimePart(body: string, encoding: string, charset: string) {
  let bytes: Buffer;
  if (/base64/i.test(encoding)) bytes = Buffer.from(body.replace(/\s/g, ""), "base64");
  else if (/quoted-printable/i.test(encoding)) {
    const decoded = body.replace(/=\n/g, "").replace(/=([0-9a-f]{2})/gi, (_match, hex) => String.fromCharCode(parseInt(hex, 16)));
    bytes = Buffer.from(decoded, "binary");
  } else bytes = Buffer.from(body, "utf8");
  try { return new TextDecoder(charset || "utf-8").decode(bytes); }
  catch { return new TextDecoder("utf-8").decode(bytes); }
}
function parseMimeEntity(raw: string, depth = 0): ParsedMimeText {
  if (depth > 8) return { text: "", html: "" };
  const { headers, body } = mimeHeaders(raw);
  const type = mimeHeader(headers, "content-type") || "text/plain";
  if (/attachment/i.test(mimeHeader(headers, "content-disposition"))) return { text: "", html: "" };
  const encoding = mimeHeader(headers, "content-transfer-encoding");
  if (/^multipart\//i.test(type)) {
    const boundary = type.match(/boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
    if (!boundary) return { text: "", html: "" };
    const marker = "--" + (boundary[1] || boundary[2]);
    const parts = body.split(marker).slice(1).filter((part) => !/^--/.test(part.trim()));
    const parsed = parts.map((part) => parseMimeEntity(part.replace(/^\s*\n/, "").replace(/\n--\s*$/, ""), depth + 1));
    return { text: parsed.map((part) => part.text).find(Boolean) || "", html: parsed.map((part) => part.html).find(Boolean) || "" };
  }
  const charset = type.match(/charset\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  const decoded = decodeMimePart(body.replace(/\n$/, ""), encoding, charset?.[1] || charset?.[2] || "utf-8");
  if (/^text\/html/i.test(type)) return { text: "", html: decoded };
  if (/^text\//i.test(type)) return { text: decoded, html: "" };
  return { text: "", html: "" };
}
export function extractHostingerSourceText(source: string): ParsedMimeText {
  return parseMimeEntity(source);
}
async function requestRawMessageSource(token: string, path: string): Promise<string> {
  if (!token || token.length < 10) throw new Error("HOSTINGER_MAIL_API_TOKEN_MISSING");
  const response = await fetch(HOSTINGER_MAIL_API_BASE + path, {
    headers: { Authorization: "Bearer " + token, Accept: "message/rfc822" },
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as any;
    const code = typeof payload?.code === "string" ? payload.code.slice(0, 80) : "PROVIDER_ERROR";
    throw new HostingerMailApiError(response.status, code);
  }
  return Buffer.from(await response.arrayBuffer()).toString("utf8");
}
export async function getHostingerMessage(
  token: string, mailboxResourceId: string, folder: string, uid: number,
): Promise<{ message: HostingerMessage; content: HostingerMessageContent }> {
  if (!Number.isSafeInteger(uid) || uid < 1) throw new Error("HOSTINGER_MESSAGE_UID_INVALID");
  const base = folderPath(mailboxResourceId, folder);
  const message = await request<HostingerMessage>(token, base + "/messages/" + uid);
  if (!message) throw new Error("HOSTINGER_MESSAGE_UNAVAILABLE");

  let content: HostingerMessageContent = {};
  try {
    // Some provider responses can omit rendered text or fail independently of
    // message metadata. Keep the original-source endpoint as a recovery path.
    content = await request<HostingerMessageContent>(token, base + "/messages/" + uid + "/text") || {};
  } catch {
    // The source endpoint below may still return the complete MIME message.
  }

  if (!String(content.text || "").trim() && !String(content.html || "").trim()) {
    try {
      const source = await requestRawMessageSource(token, base + "/messages/" + uid + "/source");
      const parsed = extractHostingerSourceText(source);
      if (parsed.text || parsed.html) content = { ...content, ...parsed };
    } catch {
      // Preserve metadata and return an empty body for explicit manual review.
    }
  }
  return { message, content };
}
export async function listHostingerWebhooks(token: string, mailboxResourceId: string): Promise<HostingerWebhook[]> {
  const result = await requestEnvelope<HostingerWebhook[]>(token, `${mailboxPath(mailboxResourceId)}/webhooks`);
  return Array.isArray(result?.data) ? result.data : [];
}
export async function createHostingerWebhook(token: string, mailboxResourceId: string, url: string): Promise<{ webhook: HostingerWebhook; secret: string }> {
  const result = await request<{ webhook?: HostingerWebhook; secret?: string } | (HostingerWebhook & { secret?: string })>(
    token, `${mailboxPath(mailboxResourceId)}/webhooks`, {
      method: "POST",
      body: JSON.stringify({
        name: "Bennie Studio Mail Sync",
        description: "Sync incoming Hostinger mailbox messages to the Bennie Studio customer inbox.",
        events: ["message.received"],
        status: "paused",
        url,
      }),
    },
  );
  const record: any = result;
  const webhook = (record?.webhook || record) as HostingerWebhook;
  const secret = String(record?.secret || "");
  if (!webhook?.id || secret.length < 10) throw new Error("HOSTINGER_WEBHOOK_RESPONSE_INVALID");
  return { webhook, secret };
}
export async function updateHostingerWebhookStatus(
  token: string, mailboxResourceId: string, webhookId: string, status: "active" | "paused" | "disabled",
): Promise<HostingerWebhook> {
  if (!/^[0-9a-f-]{36}$/i.test(webhookId)) throw new Error("HOSTINGER_WEBHOOK_ID_INVALID");
  const result = await request<HostingerWebhook>(
    token, `${mailboxPath(mailboxResourceId)}/webhooks/${encodeURIComponent(webhookId)}`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
  if (!result?.id || result.id !== webhookId || result.status !== status) {
    throw new Error("HOSTINGER_WEBHOOK_UPDATE_INVALID");
  }
  return result;
}
export async function regenerateHostingerWebhookSecret(token: string, mailboxResourceId: string, webhookId: string): Promise<string> {
  if (!/^[0-9a-f-]{36}$/i.test(webhookId)) throw new Error("HOSTINGER_WEBHOOK_ID_INVALID");
  const result = await request<any>(token, `${mailboxPath(mailboxResourceId)}/webhooks/${encodeURIComponent(webhookId)}/regenerate-secret`, {
    method: "POST", body: JSON.stringify({}),
  });
  const secret = String(result?.secret || "");
  if (secret.length < 10) throw new Error("HOSTINGER_WEBHOOK_RESPONSE_INVALID");
  return secret;
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character] || character));
}
export async function replyToHostingerMessage(input: {
  token: string; mailboxResourceId: string; folder: string; uid: number; bodyText: string;
}) {
  const { message } = await getHostingerMessage(input.token, input.mailboxResourceId, input.folder, input.uid);
  const recipient = String(message.from?.address || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new Error("HOSTINGER_REPLY_RECIPIENT_INVALID");
  const originalSubject = String(message.subject || "Your email enquiry").trim();
  const subject = /^\s*re:/i.test(originalSubject) ? originalSubject : `Re: ${originalSubject}`;
  const safeBody = input.bodyText.trim();
  if (!safeBody || safeBody.length > 50_000) throw new Error("HOSTINGER_REPLY_BODY_INVALID");
  await requestEnvelope<never>(input.token, `${mailboxPath(input.mailboxResourceId)}/send`, {
    method: "POST",
    body: JSON.stringify({
      to: [recipient],
      subject,
      text: safeBody,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.65;white-space:pre-wrap">${escapeHtml(safeBody)}</div>`,
      inReplyTo: { uid: input.uid, folder: input.folder },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  return { acceptedForDelivery: true, recipient, subject };
}
