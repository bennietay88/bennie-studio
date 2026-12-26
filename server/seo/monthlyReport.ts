type SearchConsoleRow = { clicks?: number; impressions?: number; ctr?: number; position?: number };
type ReportIssue = { id: string; severity: string; title: string; recommended_action?: string; status?: string; module_key?: string };
type ReportTask = { id: string; title: string; module_key?: string; completed_at?: string; priority?: string };
type ReportLocalPage = { id: string; slug: string; city?: string; main_service?: string; published_at?: string };
type AiVisibilityRow = { provider: string; query: string; observed_at: string; observation_type: string; brand_mentioned?: boolean | null; cited_urls?: string[] };

export function buildSeoMonthlyReport(input: {
  businessId: string;
  projectId: string;
  reportMonth: string;
  dateRange: { startDate: string; endDate: string };
  latestAudit?: Record<string, any> | null;
  issues?: ReportIssue[];
  completedTasks?: ReportTask[];
  publishedLocalPages?: ReportLocalPage[];
  searchConsoleRows?: SearchConsoleRow[];
  searchConsoleConnected?: boolean;
  trackedKeywords?: number;
  aiVisibility?: AiVisibilityRow[];
}) {
  const issues = input.issues || [];
  const tasks = input.completedTasks || [];
  const localPages = input.publishedLocalPages || [];
  const searchRows = input.searchConsoleRows || [];
  const visibility = input.aiVisibility || [];
  const clicks = searchRows.reduce((sum, row) => sum + Number(row.clicks || 0), 0);
  const impressions = searchRows.reduce((sum, row) => sum + Number(row.impressions || 0), 0);
  const averagePosition = impressions
    ? searchRows.reduce((sum, row) => sum + Number(row.position || 0) * Number(row.impressions || 0), 0) / impressions
    : null;
  const ctr = impressions ? clicks / impressions : null;
  const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const priorities = [...issues]
    .filter((issue) => !["validated", "dismissed", "implemented"].includes(String(issue.status || "")))
    .sort((a, b) => (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4))
    .slice(0, 5)
    .map((issue) => ({
      issueId: issue.id,
      severity: issue.severity,
      title: issue.title,
      action: issue.recommended_action || "Review this open SEO issue.",
      module: issue.module_key || "technical",
    }));
  const report = {
    business_id: input.businessId,
    project_id: input.projectId,
    report_month: input.reportMonth,
    status: "draft",
    measured_results: {
      healthScore: input.latestAudit?.health_score ?? null,
      pagesCrawled: input.latestAudit?.pages_crawled ?? input.latestAudit?.metrics?.pagesCrawled ?? null,
      openIssues: issues.filter((issue) => !["validated", "dismissed", "implemented"].includes(String(issue.status || ""))).length,
      completedTasks: tasks.length,
      publishedLocalPages: localPages.length,
      trackedKeywords: Number(input.trackedKeywords || 0),
      aiVisibilityObservations: visibility.length,
      observedBrandMentions: visibility.filter((row) => row.observation_type === "observed" && row.brand_mentioned === true).length,
      organicClicks: searchRows.length ? clicks : null,
      organicImpressions: searchRows.length ? impressions : null,
      organicCtr: searchRows.length ? (ctr === null ? null : Number(ctr.toFixed(4))) : null,
      averagePosition: averagePosition === null ? null : Number(averagePosition.toFixed(2)),
      organicLeads: null,
    },
    search_performance: {
      source: searchRows.length ? "Google Search Console" : input.searchConsoleConnected ? "Google Search Console (no rows returned)" : "not_connected",
      dateRange: input.dateRange,
      rowsImported: searchRows.length,
      clicks: searchRows.length ? clicks : null,
      impressions: searchRows.length ? impressions : null,
      ctr: searchRows.length && ctr !== null ? Number(ctr.toFixed(4)) : null,
      averagePosition: averagePosition === null ? null : Number(averagePosition.toFixed(2)),
      note: searchRows.length ? "Measured Search Console data for the selected month." : "No Search Console rows are available for this period; performance is not estimated.",
    },
    work_completed: [
      ...tasks.map((task) => ({ type: "seo_task", id: task.id, title: task.title, module: task.module_key || "seo", completedAt: task.completed_at || null })),
      ...localPages.map((page) => ({ type: "local_page", id: page.id, title: [page.main_service, page.city].filter(Boolean).join(" — ") || page.slug, slug: page.slug, publishedAt: page.published_at || null })),
    ],
    observations: [
      ...(input.latestAudit ? [{
        type: "technical_audit",
        summary: input.latestAudit.summary || null,
        healthScore: input.latestAudit.health_score ?? null,
        completedAt: input.latestAudit.completed_at || null,
      }] : []),
      ...visibility.map((row) => ({
        type: "ai_visibility",
        provider: row.provider,
        query: row.query,
        observationType: row.observation_type,
        brandMentioned: row.brand_mentioned ?? null,
        observedAt: row.observed_at,
        citedUrls: Array.isArray(row.cited_urls) ? row.cited_urls : [],
      })),
    ],
    next_priorities: priorities.length ? priorities : ["Continue monitoring technical health and collect measured Search Console data."],
  };
  return report;
}
