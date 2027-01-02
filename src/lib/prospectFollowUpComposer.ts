import { outreachGaps, PREVIEW_LED_POLICY } from "./previewLedOutreach.js";
/** Select follow-ups from confirmed outbound email history, not a CRM badge. */
export const FOLLOW_UP_SENT = new Set(["sent", "delivered", "opened", "clicked"]);
export const FOLLOW_UP_STOP = new Set(["replied", "call_booked", "won", "lost", "unsubscribed", "converted", "paid"]);
export const FOLLOW_UP_TEMPLATE_STAGES: Record<string, 1 | 2 | 3> = {
  preview_review_first_report:1,preview_review_first_design:2,preview_review_first_offer:3,
  preview_existing_design: 1, preview_no_site_design: 1, preview_existing_close: 2, preview_no_site_close: 2,
  day3_design: 1, day3_audit: 1, day3_portfolio_existing: 1, day3_portfolio_no_site: 1, day3_neutral: 1,
  day8_existing: 2, day8_no_site: 2, day8_neutral: 2, day15_existing: 3, day15_no_site: 3, day15_neutral: 3,
};
export function isStagedFollowUpTemplate(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(FOLLOW_UP_TEMPLATE_STAGES, id);
}
export type ProspectSentMessage = {
  direction?: string | null; channel?: string | null; status?: string | null;
  sent_at?: string | null; created_at?: string | null; reply_to_message_id?: string | null;
  delivery_state?: string | null;
  provider_payload?: { directStage?: number; templateId?: string; outreachPolicy?: string; outreachOffsets?: number[] } | null;
};
export type NextOutreachAction = {
  kind: "intro" | "follow_up" | "wait" | "stop";
  stage?: 1 | 2 | 3;
  dueAt?: string;
  policy?: string;
  offsets?: number[];
  reason?: string;
};
export function chooseProspectFollowUp(
  prospect: { outreach_status?: string | null; status?: string | null; outreach_exhausted_at?: string | null },
  messages: ProspectSentMessage[],
  now = new Date(),
): NextOutreachAction {
  if (prospect.outreach_exhausted_at || [prospect.status, prospect.outreach_status]
    .some((status) => FOLLOW_UP_STOP.has(String(status || "").toLowerCase()))) {
    return { kind: "stop", reason: "This prospect has replied, opted out, converted, or been closed." };
  }
  if (messages.some((message) => message.direction === "inbound" || message.status === "replied")) {
    return { kind: "stop", reason: "The prospect replied. Use Reply instead of a cold follow-up." };
  }
  const sent = messages.filter((message) => message.direction === "outbound" && message.channel === "email"
    && !message.reply_to_message_id && FOLLOW_UP_SENT.has(String(message.status || "").toLowerCase()))
    .sort((a, b) => new Date(a.sent_at || a.created_at || "").getTime() - new Date(b.sent_at || b.created_at || "").getTime());
  if (!sent.length) return { kind: "intro" };
  // Normalize old, missing, and retired policy snapshots to the supported
  // three-email campaign: curiosity, preview/portfolio, close.
  const policy=PREVIEW_LED_POLICY;
  const offsets=undefined;
  const gaps=outreachGaps(policy);
  if (sent.length > gaps.length) return { kind: "stop", reason: "The outreach sequence is complete." };
  const stage = sent.length as 1 | 2 | 3;
  const lastSentTime = new Date(sent[sent.length - 1].sent_at || sent[sent.length - 1].created_at || "").getTime();
  if (!Number.isFinite(lastSentTime)) return { kind: "stop", reason: "The latest sent email date could not be verified." };
  const nextTime = lastSentTime + gaps[stage - 1] * 86_400_000;
  const dueAt = new Date(nextTime).toISOString();
  if (nextTime > now.getTime()) return { kind: "wait", stage, dueAt, policy, offsets, reason: "The next follow-up is not due yet." };
  const pending = messages.some((message) => {
    if (message.direction !== "outbound" || message.channel !== "email" || message.reply_to_message_id) return false;
    const rowStage = Number(message.provider_payload?.directStage)
      || FOLLOW_UP_TEMPLATE_STAGES[String(message.provider_payload?.templateId || "")];
    if (rowStage !== stage) return false;
    const status = String(message.status || "").toLowerCase();
    const delivery = String(message.delivery_state || "").toLowerCase();
    // Drafts are deliberately manual-reviewable. A provider-accepted/sending row
    // or any failed row with an unknown outcome must block the next attempt.
    return ["sending", "queued", "approved"].includes(status)
      || (status === "failed" && delivery !== "failed");
  });
  if (pending) return { kind: "stop", reason: "A previous attempt for this follow-up is pending or has an uncertain delivery outcome. Reconcile it in Sales Inbox before retrying." };
  return { kind: "follow_up", stage, dueAt, policy, offsets };
}
export function chooseProspectFollowUpTemplate(
  stage: 1 | 2 | 3, websiteStatus: boolean | "unknown", asset?: "design" | "audit" | null, policy?: string,
): keyof typeof FOLLOW_UP_TEMPLATE_STAGES {
  if(policy===PREVIEW_LED_POLICY){
    if(stage===1&&asset==="design"&&websiteStatus!=="unknown")return websiteStatus?"preview_existing_design":"preview_no_site_design";
    if(stage===1&&asset==="design")return "day3_design";
    if(stage===1)return websiteStatus==="unknown"?"day3_neutral":websiteStatus?"day3_portfolio_existing":"day3_portfolio_no_site";
    if(stage===2&&websiteStatus!=="unknown")return websiteStatus?"preview_existing_close":"preview_no_site_close";
    if(stage===2)return "day8_neutral";
  }
  if (stage === 1) {
    if (asset === "design") return "day3_design";
    if (asset === "audit") return "day3_audit";
    return websiteStatus === "unknown" ? "day3_neutral" : websiteStatus ? "day3_portfolio_existing" : "day3_portfolio_no_site";
  }
  if (stage === 2) return websiteStatus === "unknown" ? "day8_neutral" : websiteStatus ? "day8_existing" : "day8_no_site";
  return websiteStatus === "unknown" ? "day15_neutral" : websiteStatus ? "day15_existing" : "day15_no_site";
}

/** Only the first follow-up can use a website preview. */
export function requiredFollowUpAssetKind(policy:unknown,stage:1|2|3):"audit"|"design"|undefined {
  // Stage one is the preview follow-up. Individual preparation may generate
  // one on demand; bulk preparation uses the portfolio fallback if absent.
  return stage === 1 ? "design" : undefined;
}
