import { supabase } from "../../lib/supabase";

export async function generateSeoMonthlyReport(projectId: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Your session has expired. Please sign in again.");
  const response = await fetch("/api/seo/reports/generate", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ projectId }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Could not generate the SEO monthly report.");
  return payload.report as Record<string, any>;
}
