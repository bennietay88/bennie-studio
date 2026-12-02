/** Reconcile side effects from a completed audit so worker retries are safe. */
export async function finalizeSeoAuditCompletion(
  supabaseAdmin: any,
  run: {
    id: string;
    business_id: string;
    project_id: string;
    completed_at: string;
    summary: string;
    health_score: number | null;
    metrics?: Record<string, any> | null;
    pages_crawled?: number | null;
  },
) {
  const completedAt = new Date(run.completed_at);
  if (!Number.isFinite(completedAt.getTime())) throw new Error("SEO_AUDIT_COMPLETION_TIMESTAMP_INVALID");
  const usageDate = completedAt.toISOString().slice(0, 10);
  const dayStart = `${usageDate}T00:00:00.000Z`;
  const nextDay = new Date(`${usageDate}T00:00:00.000Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  const [{ count, error: usageReadError }, { error: projectError }] = await Promise.all([
    supabaseAdmin.from("seo_audit_runs").select("id", { count: "exact", head: true })
      .eq("business_id", run.business_id).eq("project_id", run.project_id).eq("status", "completed")
      .gte("completed_at", dayStart).lt("completed_at", nextDay.toISOString()),
    supabaseAdmin.from("seo_projects").update({ last_audited_at: run.completed_at })
      .eq("id", run.project_id).eq("business_id", run.business_id)

  ]);
  if (usageReadError) throw usageReadError;
  if (projectError) throw projectError;

  const { error: usageWriteError } = await supabaseAdmin.from("seo_usage").upsert({
    business_id: run.business_id,
    project_id: run.project_id,
    usage_date: usageDate,
    metric_key: "pages_crawled",
    quantity: Number(count || 0),
    metadata: { lastAuditRunId: run.id },
  }, { onConflict: "business_id,project_id,usage_date,metric_key" });
  if (usageWriteError) throw usageWriteError;

  // The database locks the completed run before checking and inserting its event.
  const { error: completionError } = await supabaseAdmin.rpc("record_seo_audit_completion_once", {
    p_audit_run_id: run.id,
    p_business_id: run.business_id,
    p_project_id: run.project_id,
  });
  if (completionError) throw completionError;
}
