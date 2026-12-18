import { outreachGaps, PREVIEW_LED_POLICY, REVIEW_FIRST_POLICY, validReviewFirstOffsets } from "./previewLedOutreach.js";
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
  const originalPolicy=sent[0].provider_payload?.outreachPolicy;
  const policy=originalPolicy===PREVIEW_LED_POLICY||originalPolicy===REVIEW_FIRST_POLICY?originalPolicy:undefined;
  const rawOffsets=sent[0].provider_payload?.outreachOffsets;
  const offsets=validReviewFirstOffsets(rawOffsets)?rawOffsets:undefined;
  const gaps=outreachGaps(policy,offsets);
  if (sent.length > gaps.length) return { kind: "stop", reason: "The outreach sequence is complete." };
  const stage = sent.length as 1 | 2 | 3;
  const lastSentTime = new Date(sent[sent.length - 1].sent_at || sent[sent.length - 1].created_at || "").getTime();
  if (!Number.isFinite(lastSentTime)) return { kind: "stop", reason: "The latest sent email date could not be verified." };
  const nextTime = lastSentTime + gaps[stage - 1] * 86_400_000;
  const dueAt = new Date(nextTime).toISOString();
  if (nextTime > now.getTime()) return { kind: "wait", stage, dueAt, policy, offsets, reason: "The next follow-up is not due yet." };
  const pending = messages.some((message) => message.direction === "outbound"
    && ["sending", "queued", "approved"].includes(String(message.status || ""))
    && (Number(message.provider_payload?.directStage) === stage
      || FOLLOW_UP_TEMPLATE_STAGES[String(message.provider_payload?.templateId || "")] === stage));
  if (pending) return { kind: "stop", reason: "This follow-up is already scheduled or sending. Check Sales Inbox." };
  return { kind: "follow_up", stage, dueAt, policy, offsets };
}
export function chooseProspectFollowUpTemplate(
  stage: 1 | 2 | 3, websiteStatus: boolean | "unknown", asset?: "design" | "audit" | null, policy?: string,
): keyof typeof FOLLOW_UP_TEMPLATE_STAGES {
  if(policy===REVIEW_FIRST_POLICY)return stage===1?"preview_review_first_report":stage===2?"preview_review_first_design":"preview_review_first_offer";
  if(policy===PREVIEW_LED_POLICY){
    if(stage===1&&asset==="design"&&websiteStatus!=="unknown")return websiteStatus?"preview_existing_design":"preview_no_site_design";
    if(stage===1&&asset==="design")return "day3_design";
    if(stage===1)return websiteStatus==="unknown"?"day3_neutral":websiteStatus?"day3_portfolio_existing":"day3_portfolio_no_site";
    if(stage===2&&websiteStatus!=="unknown")return websiteStatus?"preview_existing_close":"preview_no_site_close";
    if(stage===2)return "day8_neutral";
  }
  if (policy === PREVIEW_LED_POLICY && websiteStatus !== "unknown") {
    if (stage === 1 && asset === "design") return websiteStatus ? "preview_existing_design" : "preview_no_site_design";
    if (stage === 2) return websiteStatus ? "preview_existing_close" : "preview_no_site_close";
  }
  if (stage === 1) {
    if (asset === "design") return "day3_design";
    if (asset === "audit") return "day3_audit";
    return websiteStatus === "unknown" ? "day3_neutral" : websiteStatus ? "day3_portfolio_existing" : "day3_portfolio_no_site";
  }
  if (stage === 2) return websiteStatus === "unknown" ? "day8_neutral" : websiteStatus ? "day8_existing" : "day8_no_site";
  return websiteStatus === "unknown" ? "day15_neutral" : websiteStatus ? "day15_existing" : "day15_no_site";
}

/** The first two stages cannot substitute a portfolio or an unrelated asset. */
export function requiredFollowUpAssetKind(policy:unknown,stage:1|2|3):"audit"|"design"|undefined {
  if(policy===REVIEW_FIRST_POLICY)return stage===1?"audit":stage===2?"design":undefined;
  return policy===PREVIEW_LED_POLICY&&stage===1?"design":undefined;
}
