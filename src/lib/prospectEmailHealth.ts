/** Email health is separate from the prospect's outreach stage. Historical
 * provider issues remain searchable even if a later message was successful. */
export const PROSPECT_EMAIL_FILTERS = [
  ["all", "All email statuses"],
  ["issues", "Any email issue"],
  ["suppressed", "Suppressed contacts"],
  ["bounced", "Bounced (history)"],
  ["complained", "Spam complaints (history)"],
  ["failed", "Failed or rejected (history)"],
] as const;
export type ProspectEmailFilter = typeof PROSPECT_EMAIL_FILTERS[number][0];
export const normalizeProspectEmail = (email: unknown) => String(email || "").trim().toLowerCase();

const issueStates = ["bounced", "complained", "rejected", "failed", "suppressed"];
export function applyProspectEmailEvidence(query: any, filter: ProspectEmailFilter) {
  if (filter === "all" || filter === "suppressed") return query;
  const states = filter === "issues" ? issueStates : filter === "failed" ? ["failed", "rejected"] : [filter];
  // The provider webhook records delivery_state separately from message status.
  query = query.eq("emailIssue.direction", "outbound").eq("emailIssue.channel", "email")
    .or("status.in.(" + states.join(",") + "),delivery_state.in.(" + states.filter(s => s !== "suppressed").join(",") + ")", { referencedTable: "emailIssue" })
    .limit(1, { referencedTable: "emailIssue" });
  return filter === "issues" ? query : query.not("emailIssue", "is", null);
}
export function matchesProspectEmailIssue(row: { contact_email?: unknown; emailIssue?: unknown[] | null }, blocked: ReadonlySet<string>, filter: "issues" | "suppressed") {
  const email = normalizeProspectEmail(row.contact_email);
  return (Boolean(email) && blocked.has(email)) || (filter === "issues" && Boolean(row.emailIssue?.length));
}

/** Read the whole suppression registry, not just the default PostgREST row cap. */
export async function readProspectSuppressions(db: any) {
  const emails = new Set<string>();
  const size = 200;
  for (let offset = 0; ; offset += size) {
    const result = await db.from("sales_suppressions").select("email").not("email", "is", null).order("id").range(offset, offset + size - 1);
    if (result.error) return { emails: new Set<string>(), error: result.error };
    for (const row of result.data || []) {
      const email = normalizeProspectEmail(row.email);
      if (email) emails.add(email);
    }
    if ((result.data || []).length < size) return { emails, error: null };
  }
}

/** For cross-table suppression matches, walk ordered batches, retain only the
 * requested matching page and count all matches. No URL-sized IN list or
 * page-local filtering. Stop obsolete scans when the user changes filters. */
export async function readMatchingProspectPage<T>(
  load: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  matches: (row: T) => boolean, offset: number, size: number, cancelled: () => boolean,
) {
  const data: T[] = [];
  let count = 0;
  const batch = 200;
  for (let start = 0; !cancelled(); start += batch) {
    const result = await load(start, start + batch - 1);
    if (result.error) return { data: [], count: 0, error: result.error };
    for (const row of result.data || []) {
      if (!matches(row)) continue;
      if (count >= offset && data.length < size) data.push(row);
      count++;
    }
    if ((result.data || []).length < batch) break;
  }
  return { data, count, error: null };
}
