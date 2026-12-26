export const AI_VISIBILITY_PROVIDERS = [
  "chatgpt",
  "perplexity",
  "google_ai_overview",
  "gemini",
  "claude",
  "other",
] as const;

export type AiVisibilityProvider = typeof AI_VISIBILITY_PROVIDERS[number];

export function normalizeAiVisibilityObservation(input: {
  provider: AiVisibilityProvider;
  query: string;
  observationType: "observed" | "estimated" | "inferred";
  brandMentioned?: boolean | null;
  citedUrls?: string[];
  competitorMentions?: string[];
  sourceUrl?: string;
  note?: string;
}) {
  const citedUrls = [...new Set((input.citedUrls || []).map((value) => value.trim()).filter(Boolean))].slice(0, 20);
  const competitorMentions = [...new Set((input.competitorMentions || []).map((value) => value.trim()).filter(Boolean))].slice(0, 20);
  return {
    provider: input.provider,
    query: input.query.trim(),
    observationType: input.observationType,
    brandMentioned: input.brandMentioned ?? null,
    citedUrls,
    competitorMentions,
    evidence: {
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl.trim() } : {}),
      ...(input.note ? { note: input.note.trim() } : {}),
    },
  };
}
