/** Read-only outreach stage evidence. Day labels designate the current sequence
 * stages; historical messages retain their original sending timestamps. */
export const PROSPECT_STAGE_EVIDENCE = ["cold", "stage1", "stage2", "stage3"] as const;
export const PROSPECT_STAGE_SELECT = "*,"
  + PROSPECT_STAGE_EVIDENCE.map(alias => alias + ":sales_messages!sales_messages_prospect_id_fkey(id)").join(",");
type Evidence = Partial<Record<(typeof PROSPECT_STAGE_EVIDENCE)[number], { id: string }[] | null>>;
export function prospectStageLabel(prospect: Evidence & {outreach_exhausted_at?: string | null; outreach_status?: string | null; converted_business_id?: string | null}): string {
  if (prospect.outreach_exhausted_at) return "Archived";
  if (prospect.converted_business_id || ["won","lost"].includes(String(prospect.outreach_status||"").toLowerCase())) return "Closed";
  if (String(prospect.outreach_status||"").toLowerCase()==="replied") return "Replied";
  if (prospect.stage3?.length) return "Close sent";
  if (prospect.stage2?.length) return "Preview sent";
  if (prospect.stage1?.length) return "Introduction sent";
  if (prospect.cold?.length) return "Introduction sent";
  if (prospect.cold === undefined) return "History unavailable";
  return ["not_started", "queued"].includes(String(prospect.outreach_status || "not_started")) ? "New" : "History unavailable";
}
/** Filter before pagination; drafts and failed deliveries cannot complete a stage. */
export function applyProspectStageEvidence(query: any) {
  for (const alias of PROSPECT_STAGE_EVIDENCE) {
    query = query.eq(alias + ".direction", "outbound").eq(alias + ".channel", "email")
      .is(alias + ".reply_to_message_id", null)
      .in(alias + ".status", ["sent", "delivered", "opened", "clicked"])
      .not(alias + ".sent_at", "is", null)
      .limit(1, { referencedTable: alias });
    if (alias !== "cold") query = query.eq(alias + ".provider_payload->>directStage", alias.slice(-1));
  }
  return query;
}
export function filterProspectStage(query: any, filter: string) {
  if (filter === "new_prospects") return query.is("cold", null).in("outreach_status", ["not_started", "queued"]);
  if (filter === "introduction_sent") return query.not("cold", "is", null).is("stage1", null).is("stage2", null).is("stage3", null);
  if ((filter === "day2_completed" || filter === "day3_completed")) return query.not("stage1", "is", null).is("stage2", null).is("stage3", null);
  if (filter === "day5_completed") return query.not("stage2", "is", null).is("stage3", null);
  if ((filter === "day7_completed" || filter === "day8_completed")) return query.not("stage3", "is", null);
  return query;
}
