import assert from "node:assert/strict";
import test from "node:test";
import { buildSeoMonthlyReport } from "../server/seo/monthlyReport.js";

test("monthly report aggregates measured Search Console data and work completed", () => {
  const report = buildSeoMonthlyReport({
    businessId: "business-1",
    projectId: "project-1",
    reportMonth: "2026-11-01",
    dateRange: { startDate: "2026-11-01", endDate: "2026-11-30" },
    latestAudit: { health_score: 82, pages_crawled: 12, summary: "Audit complete", completed_at: "2026-11-25T10:00:00Z" },
    issues: [{ id: "i1", severity: "high", title: "Missing title", status: "open", recommended_action: "Add a title" }],
    completedTasks: [{ id: "t1", title: "Fix page titles", completed_at: "2026-11-20T10:00:00Z" }],
    publishedLocalPages: [{ id: "p1", slug: "seo-kuala-lumpur", city: "Kuala Lumpur", main_service: "SEO", published_at: "2026-11-18T10:00:00Z" }],
    searchConsoleRows: [
      { clicks: 10, impressions: 100, ctr: 0.1, position: 4 },
      { clicks: 5, impressions: 50, ctr: 0.1, position: 8 },
    ],
    trackedKeywords: 4,
    aiVisibility: [{ provider: "chatgpt", query: "best SEO agency", observed_at: "2026-11-19T10:00:00Z", observation_type: "observed", brand_mentioned: true }],
  });
  assert.equal(report.measured_results.healthScore, 82);
  assert.equal(report.measured_results.organicClicks, 15);
  assert.equal(report.measured_results.organicImpressions, 150);
  assert.equal(report.measured_results.publishedLocalPages, 1);
  assert.equal(report.measured_results.observedBrandMentions, 1);
  assert.equal(report.search_performance.averagePosition, 5.33);
  assert.equal(report.work_completed.length, 2);
  assert.equal((report.next_priorities[0] as any).title, "Missing title");
});

test("monthly report never invents Search Console metrics when no rows exist", () => {
  const report = buildSeoMonthlyReport({
    businessId: "business-1",
    projectId: "project-1",
    reportMonth: "2026-11-01",
    dateRange: { startDate: "2026-11-01", endDate: "2026-11-30" },
    searchConsoleConnected: false,
  });
  assert.equal(report.measured_results.organicClicks, null);
  assert.equal(report.measured_results.organicImpressions, null);
  assert.equal(report.search_performance.source, "not_connected");
});
