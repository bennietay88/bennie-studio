import { supabase } from "../../lib/supabase";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Your session has expired. Please sign in again.");
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "AI visibility request failed (" + response.status + ").");
  return payload as T;
}

export type AiVisibilityObservationInput = {
  provider: "chatgpt" | "perplexity" | "google_ai_overview" | "gemini" | "claude" | "other";
  query: string;
  observationType: "observed" | "estimated" | "inferred";
  brandMentioned: boolean;
  citedUrls: string[];
  competitorMentions: string[];
  sourceUrl?: string;
  note?: string;
};

export const createAiVisibilityObservation = (projectId: string, input: AiVisibilityObservationInput) =>
  request<{ success: boolean; observation: Record<string, any> }>(
    "/api/seo/ai-visibility/" + encodeURIComponent(projectId),
    { method: "POST", body: JSON.stringify(input) },
  );
