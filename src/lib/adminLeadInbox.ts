export type LeadInboxStatus = "new" | "contacted" | "qualified" | "meeting" | "proposal" | "won" | "lost" | "closed";
export type LeadInboxRecord = {
  status: string;
  nextFollowUpAt?: string | null;
};

const TERMINAL_LEAD_STATUSES = new Set(["won", "lost", "closed"]);

/** A lead is overdue only when its follow-up timestamp is valid, in the past,
 * and the lead is still active. Keep counts, filters, and badges on one rule.
 */
export function isLeadFollowUpOverdue(lead: LeadInboxRecord, now = Date.now()): boolean {
  if (TERMINAL_LEAD_STATUSES.has(String(lead.status || "").toLowerCase())) return false;
  const dueAt = lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).getTime() : Number.NaN;
  return Number.isFinite(dueAt) && dueAt <= now;
}
