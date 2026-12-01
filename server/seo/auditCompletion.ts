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

  const [{ count, error: usageReadError }, { error: projectError }, { data: activity, error: activityReadError }] = await Promise.all([
    supabaseAdmin.from("seo_audit_runs").select("id", { count: "exact", head: true })
      .eq("business_id", run.business_id).eq("project_id", run.project_id).eq("status", "completed")
      .gte("completed_at", dayStart).lt("completed_at", nextDay.toISOString()),
    supabaseAdmin.from("seo_projects").update({ last_audited_at: run.completed_at })
      .eq("id", run.project_id).eq("business_id", run.business_id),
    supabaseAdmin.from("seo_activity_logs").select("id").eq("business_id", run.business_id)
      .eq("project_id", run.project_id).eq("event_type", "seo_audit_completed")
      .eq("object_type", "seo_audit_run").eq("object_id", run.id).limit(1).maybeSingle(),
  ]);
  if (usageReadError) throw usageReadError;
  if (projectError) throw projectError;
  if (activityReadError) throw activityReadError;

  const { error: usageWriteError } = await supabaseAdmin.from("seo_usage").upsert({
    business_id: run.business_id,
    project_id: run.project_id,
    usage_date: usageDate,
    metric_key: "pages_crawled",
    quantity: Number(count || 0),
    metadata: { lastAuditRunId: run.id },
  }, { onConflict: "business_id,project_id,usage_date,metric_key" });
  if (usageWriteError) throw usageWriteError;

  if (!activity) {
    const { error } = await supabaseAdmin.from("seo_activity_logs").insert({
      business_id: run.business_id,
      project_id: run.project_id,
      event_type: "seo_audit_completed",
      object_type: "seo_audit_run",
      object_id: run.id,
      description: run.summary,
      metadata: { healthScore: run.health_score, findingCount: Number(run.metrics?.findingCount || 0) },
    });
    if (error) throw error;
  }
}
