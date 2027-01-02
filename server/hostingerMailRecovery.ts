import { extractHostingerMessageText, getHostingerMessage } from "./hostingerMailApi.js";
import { recordSalesReply } from "./salesOperations.js";
import { structuredLog } from "./observability.js";

type Row = {
  id: string;
  recipient: string;
  subject: string | null;
  sent_at: string | null;
  provider_message_id: string;
  provider_payload: Record<string, any> | null;
  body_text: string | null;
};

type RecoveryDependencies = {
  db: any;
  resolveApiToken: () => Promise<string | undefined>;
  limit?: number;
  now?: () => string;
  loadMessage?: typeof getHostingerMessage;
  saveReply?: typeof recordSalesReply;
};

export type HostingerRecoverySummary = {
  status: "completed" | "partial" | "not_configured";
  scanned: number;
  attempted: number;
  recovered: number;
  pending: number;
  skipped: number;
  failed: number;
  manualReview: number;
};

const normaliseEmail = (value: unknown) => String(value || "").trim().toLowerCase();
const unavailableSummary = (): HostingerRecoverySummary => ({
  status: "not_configured",
  scanned: 0,
  attempted: 0,
  recovered: 0,
  pending: 0,
  skipped: 0,
  failed: 0,
  manualReview: 0,
});

function safeFailureCode(error: unknown): string {
  const value = String((error as any)?.code || (error as any)?.message || "");
  return /^[A-Z0-9_]{1,80}$/.test(value) ? value : "HOSTINGER_RECOVERY_FAILED";
}

/**
 * Recover stored Hostinger inbound placeholders after a transient provider-body
 * failure. The stable hostinger mailbox/folder/UID coordinates and the original
 * sales_messages idempotency key make this safe to run repeatedly.
 *
 * This worker never sends email and never guesses a CRM thread. recordSalesReply
 * retains its existing provider-thread correlation and manual-reconciliation rules.
 */
export async function recoverHostingerInboundBodies({
  db,
  resolveApiToken,
  limit = 10,
  now = () => new Date().toISOString(),
  loadMessage = getHostingerMessage,
  saveReply = recordSalesReply,
}: RecoveryDependencies): Promise<HostingerRecoverySummary> {
  let token: string | undefined;
  try {
    token = await resolveApiToken();
  } catch (error) {
    structuredLog("warn", "hostinger_inbound_recovery_token_unavailable", {
      reason: safeFailureCode(error),
    });
    return { ...unavailableSummary(), status: "partial", failed: 1 };
  }
  if (!token) return unavailableSummary();

  const batchLimit = Math.min(20, Math.max(1, Math.floor(limit)));
  const { data, error } = await db
    .from("sales_messages")
    .select("id,recipient,subject,sent_at,provider_message_id,provider_payload,body_text")
    .eq("direction", "inbound")
    .eq("channel", "email")
    .eq("provider_payload->>provider", "hostinger")
    .or("provider_payload->>hostingerRecoveryStatus.is.null,provider_payload->>hostingerRecoveryStatus.eq.retry")
    .like("body_text", "[Hostinger email received; body retrieval failed%")
    .order("sent_at", { ascending: false })
    .limit(batchLimit);
  if (error) throw error;

  const rows = Array.isArray(data) ? data as Row[] : [];
  const summary: HostingerRecoverySummary = {
    status: "completed",
    scanned: rows.length,
    attempted: 0,
    recovered: 0,
    pending: 0,
    skipped: 0,
    failed: 0,
    manualReview: 0,
  };

  const updateRecoveryState = async (
    row: Row,
    metadata: Record<string, any>,
    outcome: "retry" | "manual_review",
    reason: string,
  ) => {
    const attempts = Math.max(0, Number(metadata.hostingerRecoveryAttempts) || 0) + 1;
    const status = outcome === "manual_review" || attempts >= 5 ? "manual_review" : "retry";
    const { error: updateError } = await db.from("sales_messages").update({
      provider_payload: {
        ...metadata,
        hostingerRecoveryAttempts: attempts,
        hostingerRecoveryStatus: status,
        hostingerRecoveryLastAttemptAt: now(),
        hostingerRecoveryLastReason: reason,
      },
      updated_at: now(),
    }).eq("id", row.id).eq("direction", "inbound")
      .like("body_text", "[Hostinger email received; body retrieval failed%");
    if (updateError) throw updateError;
    if (status === "manual_review") summary.manualReview += 1;
  };

  // Small bounded concurrency prevents a recovery batch from overwhelming the
  // mailbox API or consuming the daily automation function's execution budget.
  for (let offset = 0; offset < rows.length; offset += 2) {
    const batch = rows.slice(offset, offset + 2);
    await Promise.all(batch.map(async (row) => {
      const metadata = row.provider_payload && typeof row.provider_payload === "object"
        ? row.provider_payload
        : {};
      const mailboxResourceId = String(metadata.hostingerMailboxResourceId || "");
      const folder = String(metadata.hostingerFolder || "INBOX");
      const uid = Number(metadata.hostingerUid);
      const providerMessageId = String(row.provider_message_id || "");

      if (
        !/^AC[A-Za-z0-9]+$/.test(mailboxResourceId)
        || !/^[A-Za-z0-9_. -]{1,100}$/.test(folder)
        || !Number.isSafeInteger(uid)
        || uid < 1
        || !providerMessageId.startsWith("hostinger:")
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normaliseEmail(row.recipient))
      ) {
        summary.skipped += 1;
        await updateRecoveryState(row, metadata, "manual_review", "HOSTINGER_RECOVERY_COORDINATES_INVALID");
        return;
      }

      summary.attempted += 1;
      try {
        const fetched = await loadMessage(token!, mailboxResourceId, folder, uid);
        const body = extractHostingerMessageText(fetched.content).slice(0, 50_000);
        if (!body) {
          summary.pending += 1;
          await updateRecoveryState(row, metadata, "retry", "HOSTINGER_INBOUND_BODY_UNAVAILABLE");
          return;
        }

        const sender = normaliseEmail(fetched.message.from?.address || row.recipient);
        if (sender !== normaliseEmail(row.recipient)) {
          // The saved identity is authoritative. Do not let changed or mismatched
          // provider metadata rewrite the sender on an existing CRM record.
          summary.skipped += 1;
          await updateRecoveryState(row, metadata, "manual_review", "HOSTINGER_RECOVERY_RECIPIENT_MISMATCH");
          return;
        }

        const references = fetched.message.references
          || metadata.references
          || [];
        const inReplyTo = fetched.message.inReplyTo
          || metadata.inReplyTo
          || metadata.in_reply_to
          || "";
        const headers: Record<string, string> = {
          ...(metadata.headers && typeof metadata.headers === "object" ? metadata.headers : {}),
          ...(fetched.message.headers && typeof fetched.message.headers === "object" ? fetched.message.headers : {}),
        };
        if (inReplyTo) headers["in-reply-to"] = String(inReplyTo);
        if (references) headers.references = Array.isArray(references) ? references.join(" ") : String(references);
        const rfcMessageId = String(fetched.message.messageId || metadata.rfcMessageId || "");

        const event = {
          provider: "hostinger",
          created_at: fetched.message.date || row.sent_at || now(),
          data: {
            email_id: providerMessageId,
            from: sender,
            subject: fetched.message.subject || row.subject || "Email reply",
            in_reply_to: inReplyTo,
            references,
            headers,
            provider_payload: {
              ...metadata,
              provider: "hostinger",
              ...(rfcMessageId ? { rfcMessageId } : {}),
            },
          },
        };

        // Same provider + mailbox/folder/UID key as the original webhook event:
        // recordSalesReply upgrades the placeholder rather than creating a duplicate.
        await saveReply(db, event, async () => body, now());
        summary.recovered += 1;
      } catch (error) {
        summary.failed += 1;
        const reason = safeFailureCode(error);
        try {
          await updateRecoveryState(row, metadata, "retry", reason);
        } catch {
          structuredLog("warn", "hostinger_inbound_recovery_state_store_failed", {
            reason: "HOSTINGER_RECOVERY_STATE_STORE_FAILED",
          });
        }
        structuredLog("warn", "hostinger_inbound_recovery_item_failed", { reason });
      }
    }));
  }

  if (summary.pending || summary.skipped || summary.failed || summary.manualReview) summary.status = "partial";
  if (summary.scanned) {
    structuredLog("info", "hostinger_inbound_recovery_completed", {
      ...summary,
    });
  }
  return summary;
}
