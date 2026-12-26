import React, { useCallback, useEffect, useState } from "react";
import { Mail, RefreshCw, Send, ShieldCheck, AlertCircle, Inbox, ChevronDown } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Textarea } from "../ui/textarea";
import { supabase } from "../../lib/supabase";
import { toast } from "sonner";

type Mailbox = { resourceId: string; address: string };
type Folder = { path: string; name: string; specialUse?: string | null };
type MailMessage = {
  uid: number;
  path: string;
  date: string;
  unseen: boolean;
  subject: string | null;
  from: { name?: string; address: string } | null;
  to?: Array<{ name?: string; address: string }>;
  flags?: string[];
};
type MailDetail = { message: MailMessage & { messageId?: string | null }; content: { text?: string | null; html?: string | null } };

async function request(path: string, options: RequestInit = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Your admin session has expired. Sign in again.");
  const response = await fetch(path, {
    ...options,
    cache: "no-store",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: "Bearer " + session.access_token,
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Hostinger Mail request failed.");
  return body;
}

function plainContent(detail: MailDetail) {
  if (detail.content?.text) return detail.content.text;
  return String(detail.content?.html || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
}

export function HostingerMailInbox() {
  const [configured, setConfigured] = useState(false);
  const [mailbox, setMailbox] = useState<Mailbox | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folder, setFolder] = useState("INBOX");
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [selected, setSelected] = useState<MailDetail | null>(null);
  const [reply, setReply] = useState("");
  const [replyRequestId, setReplyRequestId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [webhookExists, setWebhookExists] = useState(false);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);

  const loadMessages = useCallback(async (activeMailbox: Mailbox, activeFolder: string, silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const query = new URLSearchParams({ mailboxResourceId: activeMailbox.resourceId, folder: activeFolder, page: "1", perPage: "30" });
      const result = await request("/api/admin/hostinger-mail/messages?" + query.toString());
      setMessages(Array.isArray(result.data) ? result.data : []);
      setLastRefresh(new Date().toISOString());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Inbox refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadStatus = useCallback(async (silent = false) => {
    try {
      const result = await request("/api/admin/hostinger-mail/status");
      setConfigured(Boolean(result.configured));
      setMailbox(result.primaryMailbox || null);
      setFolders(Array.isArray(result.folders) ? result.folders : []);
      setWebhookConfigured(Boolean(result.webhookConfigured));
      setWebhookExists(Boolean(result.webhookExists));
      if (result.configured && result.primaryMailbox) {
        await loadMessages(result.primaryMailbox, folder, silent);
      }
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mailbox status unavailable.");
    } finally {
      setLoading(false);
    }
  }, [folder, loadMessages]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);
  useEffect(() => {
    if (!configured || !mailbox) return;
    const interval = window.setInterval(() => { void loadMessages(mailbox, folder, true); }, 45_000);
    return () => window.clearInterval(interval);
  }, [configured, mailbox, folder, loadMessages]);

  async function openMessage(message: MailMessage) {
    if (!mailbox) return;
    try {
      setSelected(null);
      const query = new URLSearchParams({ mailboxResourceId: mailbox.resourceId, folder });
      const result = await request("/api/admin/hostinger-mail/messages/" + encodeURIComponent(String(message.uid)) + "?" + query.toString());
      setSelected(result as MailDetail);
      setReply("");
      setReplyRequestId(null);
      setMessages((current) => current.map((row) => row.uid === message.uid ? { ...row, unseen: false } : row));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The email could not be opened.");
    }
  }

  async function enableWebhook() {
    setSettingUp(true);
    setError("");
    try {
      const result = await request("/api/admin/hostinger-mail/webhook/setup", { method: "POST", body: JSON.stringify({}) });
      setWebhookConfigured(true);
      setWebhookExists(true);
      toast.success(result.message || "Incoming Hostinger email sync enabled.");
      await loadStatus(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Hostinger webhook setup failed.";
      setError(message);
      toast.error(message);
    } finally { setSettingUp(false); }
  }

  async function sendReply() {
    if (!mailbox || !selected || !reply.trim()) return;
    setSending(true);
    const requestId = replyRequestId || crypto.randomUUID();
    setReplyRequestId(requestId);
    try {
      const result = await request("/api/admin/hostinger-mail/messages/" + encodeURIComponent(String(selected.message.uid)) + "/reply", {
        method: "POST",
        body: JSON.stringify({
          mailboxResourceId: mailbox.resourceId,
          folder,
          bodyText: reply.trim(),
          requestId,
        }),
      });
      toast.success(result.alreadySent ? "This reply was already sent." : "Hostinger accepted your reply.");
      setReply("");
      setReplyRequestId(null);
      await loadMessages(mailbox, folder, true);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Reply could not be sent.";
      setError(message);
      toast.error(message);
    } finally { setSending(false); }
  }

  const primarySender = mailbox?.address.toLowerCase();
  const canReply = Boolean(selected?.message.from?.address && selected.message.from.address.toLowerCase() !== primarySender && folder.toLowerCase().includes("inbox"));

  return (
    <Card className="overflow-hidden rounded-2xl border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-white p-4">
        <div className="flex items-center gap-2">
          <Inbox className="h-5 w-5 text-indigo-600" />
          <div>
            <h3 className="font-semibold text-slate-950">Hostinger Customer Inbox</h3>
            <p className="text-xs text-slate-500">{mailbox?.address || "Connect your Hostinger mailbox"}</p>
          </div>
          {configured && <Badge variant="outline" className="ml-1">Connected</Badge>}
          {webhookConfigured && <Badge className="bg-emerald-600 text-white">Live replies</Badge>}
        </div>
        {configured && mailbox && (
          <div className="flex items-center gap-2">
            <select value={folder} onChange={(e) => { setFolder(e.target.value); setSelected(null); }}
              className="h-9 max-w-[180px] rounded-lg border bg-white px-2 text-sm" aria-label="Mailbox folder">
              {(folders.length ? folders : [{ path: "INBOX", name: "Inbox" }]).map((item) => (
                <option key={item.path} value={item.path}>{item.name || item.path}</option>
              ))}
            </select>
            <Button variant="outline" size="sm" disabled={refreshing} onClick={() => void loadMessages(mailbox, folder)}>
              <RefreshCw className={"mr-1 h-4 w-4 " + (refreshing ? "animate-spin" : "")} />Refresh
            </Button>
          </div>
        )}
      </div>
      {error && <div className="flex items-start gap-2 border-b bg-amber-50 px-4 py-3 text-sm text-amber-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      <CardContent className="p-0">
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Connecting to Hostinger Mail…</div> : !configured ? (
          <div className="space-y-3 p-6">
            <p className="text-sm font-semibold text-slate-900">Connect your Hostinger mailbox</p>
            <p className="text-sm text-slate-600">In Settings → Environment & Configuration → Payment & integration Vault, select HOSTINGER_MAIL_API_TOKEN, save the token from Hostinger Agentic Mail → API, then verify it. The token must include access to the mailbox configured in Hostinger Email Provider Settings.</p>
            <p className="text-xs text-slate-500">After the release, open the admin Environment &amp; Configuration Manager and save the token in Payment &amp; integration Vault.</p>
          </div>
        ) : (
          <div className="grid min-h-[420px] md:grid-cols-[minmax(250px,0.85fr)_minmax(0,1.4fr)]">
            <div className="max-h-[580px] overflow-y-auto border-r">
              {messages.length ? messages.map((message) => (
                <button key={message.uid} type="button" onClick={() => void openMessage(message)}
                  className={"block w-full border-b px-4 py-3 text-left transition hover:bg-slate-50 " + (selected?.message.uid === message.uid ? "bg-indigo-50" : "")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={"truncate text-sm " + (message.unseen ? "font-bold text-slate-950" : "font-medium text-slate-700")}>{message.from?.name || message.from?.address || "Unknown sender"}</span>
                    {message.unseen && <span className="h-2 w-2 rounded-full bg-indigo-600" aria-label="Unread" />}
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-800">{message.subject || "(No subject)"}</p>
                  <p className="mt-1 text-xs text-slate-500">{message.date ? new Date(message.date).toLocaleString() : ""}</p>
                </button>
              )) : <div className="p-6 text-center text-sm text-slate-500">No messages in this folder.</div>}
            </div>
            <div className="min-w-0 p-4">
              {selected ? (
                <div className="space-y-4">
                  <div className="border-b pb-3">
                    <h4 className="break-words text-lg font-semibold text-slate-950">{selected.message.subject || "(No subject)"}</h4>
                    <p className="mt-1 text-sm text-slate-600">From: {selected.message.from?.name ? selected.message.from.name + " " : ""}{selected.message.from?.address || "Unknown"}</p>
                    <p className="text-xs text-slate-500">{selected.message.date ? new Date(selected.message.date).toLocaleString() : ""}</p>
                  </div>
                  <div className="max-h-[330px] overflow-auto whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">{plainContent(selected)}</div>
                  {canReply && (
                    <div className="space-y-2 border-t pt-3">
                      <Textarea rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write your reply…" />
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-500">Reply sent through your Hostinger mailbox.</span>
                        <Button disabled={sending || !reply.trim()} onClick={() => void sendReply()}>
                          <Send className="mr-2 h-4 w-4" />{sending ? "Sending…" : "Send reply"}
                        </Button>
                      </div>
                    </div>
                  )}
                  {!canReply && <p className="text-xs text-slate-500">Replies are available for incoming mail in the Inbox folder.</p>}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-500">
                  <Mail className="h-9 w-9 text-slate-300" />
                  <p className="text-sm">Select a message to read and reply.</p>
                </div>
              )}
            </div>
          </div>
        )}
        {configured && !webhookConfigured && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50 px-4 py-3">
            <div className="flex items-start gap-2 text-xs text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              {webhookExists ? "A matching Hostinger webhook exists but its secret needs to be restored." : "Enable automatic incoming-reply notifications. Hostinger will notify the hosted inbox when new email arrives."}
            </div>
            <Button size="sm" variant="outline" disabled={settingUp} onClick={() => void enableWebhook()}>{settingUp ? "Connecting…" : webhookExists ? "Repair webhook" : "Enable live replies"}</Button>
          </div>
        )}
        {lastRefresh && configured && <div className="border-t px-4 py-2 text-right text-[11px] text-slate-400">Last refreshed {new Date(lastRefresh).toLocaleTimeString()}</div>}
      </CardContent>
    </Card>
  );
}
