import React from "react";
import { ArrowRight, CheckCircle2, FileSearch, Link2, ListTodo, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { SeoIssue, SeoWorkspaceData } from "../types";
import { createSeoTask, generateSeoMonthlyReport } from "../api";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";

const tone = (value: string) => {
  if (["critical", "high", "urgent"].includes(value)) return "border-rose-200 bg-rose-50 text-rose-700";
  if (["medium", "pending", "awaiting_approval"].includes(value)) return "border-amber-200 bg-amber-50 text-amber-700";
  if (["completed", "validated", "published", "connected"].includes(value)) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  return "border-slate-200 bg-slate-50 text-slate-600";
};

const EmptyState = ({ title, detail }: { title: string; detail: string }) => (
  <Card className="rounded-[2rem] border-dashed border-slate-300 shadow-none">
    <CardContent className="p-12 text-center">
      <FileSearch className="mx-auto h-9 w-9 text-slate-300" />
      <h3 className="mt-5 text-lg font-black text-slate-900">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-sm font-medium leading-6 text-slate-500">{detail}</p>
    </CardContent>
  </Card>
);

const IssueCard = ({ issue }: { issue: SeoIssue }) => (
  <Card className="rounded-3xl border-slate-200 shadow-sm">
    <CardContent className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h3 className="text-lg font-black tracking-tight text-slate-950">{issue.title}</h3>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.15em] text-slate-400">What we found</p>
          <p className="mt-2 text-sm font-medium leading-6 text-slate-700">{issue.what_we_found}</p>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.15em] text-slate-400">Why it matters</p>
          <p className="mt-2 text-sm font-medium leading-6 text-slate-700">{issue.why_it_matters}</p>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.15em] text-indigo-600">Recommended improvement</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-slate-900">{issue.recommended_action}</p>
        </div>
        <div className="flex gap-2">
          <Badge variant="outline" className={`rounded-full capitalize ${tone(issue.severity)}`}>{issue.severity}</Badge>
          <Badge variant="outline" className={`rounded-full capitalize ${tone(issue.status)}`}>{issue.status.replaceAll("_", " ")}</Badge>
        </div>
      </div>
      {issue.affected_urls.length > 0 && (
        <div className="mt-5 rounded-2xl bg-slate-50 p-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Evidence URL</p>
          <p className="mt-2 break-all text-xs font-semibold text-slate-600">{issue.affected_urls[0]}</p>
        </div>
      )}
    </CardContent>
  </Card>
);

export function SeoOpportunitiesView({ data, onRefresh }: { data: SeoWorkspaceData; onRefresh: () => Promise<void> }) {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const requestImprovement = async (id: string) => {
    setBusyId(id);
    try {
      const result = await createSeoTask(id);
      toast.success(result.task?.approval_state === "pending" ? "Improvement requested for review." : "Improvement added to the work queue.");
      await onRefresh();
    } catch (error: any) {
      toast.error(error.message || "Could not request this improvement.");
    } finally {
      setBusyId(null);
    }
  };

  if (data.opportunities.length === 0) {
    return <EmptyState title="No evidence-backed opportunities yet" detail="Run an audit or connect search data. Recommendations will appear only when Bennie Studio has an observation to support them." />;
  }

  return (
    <div className="space-y-4">
      {data.opportunities.map((item) => (
        <Card key={item.id} className="rounded-3xl border-slate-200 shadow-sm">
          <CardContent className="p-7">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-3xl">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className={`rounded-full capitalize ${tone(item.priority)}`}>{item.priority} priority</Badge>
                  <Badge variant="outline" className="rounded-full capitalize">{item.module_key.replaceAll("_", " ")}</Badge>
                  <Badge variant="outline" className={`rounded-full capitalize ${tone(item.status)}`}>{item.status.replaceAll("_", " ")}</Badge>
                </div>
                <h3 className="mt-4 text-xl font-black tracking-tight text-slate-950">{item.title}</h3>
                <p className="mt-3 text-sm font-medium leading-6 text-slate-600"><strong className="text-slate-900">What we found:</strong> {item.what_we_found}</p>
                <p className="mt-2 text-sm font-medium leading-6 text-slate-600"><strong className="text-slate-900">Why it matters:</strong> {item.why_it_matters}</p>
                <div className="mt-4 rounded-2xl bg-indigo-50 p-4 text-sm font-semibold leading-6 text-indigo-950">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-indigo-600">Recommended action</span><br />
                  {item.recommended_action}
                </div>
              </div>
              <Button
                onClick={() => requestImprovement(item.id)}
                disabled={busyId === item.id || ["planned", "in_progress", "completed"].includes(item.status)}
                className="min-h-12 shrink-0 rounded-full bg-slate-950 px-6 font-bold text-white shadow-lg shadow-slate-200 hover:bg-indigo-700"
              >
                {busyId === item.id ? "Requesting…" : ["planned", "in_progress", "completed"].includes(item.status) ? "Already in workflow" : "Request this improvement"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function SeoTechnicalView({ data }: { data: SeoWorkspaceData }) {
  const pageSpeed = data.latestAudit?.metrics?.pageSpeed as {
    status?: string; strategy?: string; performanceScore?: number | null; seoScore?: number | null;
    accessibilityScore?: number | null; bestPracticesScore?: number | null; lcpMs?: number | null;
    cls?: number | null; tbtMs?: number | null; errorCode?: string;
  } | undefined;
  return (
    <div className="space-y-4">
      {pageSpeed && (
        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base font-black">Mobile PageSpeed Insights</CardTitle>
              <Badge variant="outline" className="rounded-full">{pageSpeed.status === "complete" ? "Lighthouse lab results" : "Unavailable"}</Badge>
            </div>
            <p className="text-xs text-slate-500">Lab diagnostics for the scanned page. These are not CrUX field measurements or guaranteed search rankings.</p>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Performance", pageSpeed.performanceScore === null || pageSpeed.performanceScore === undefined ? "—" : pageSpeed.performanceScore + "/100"],
              ["LCP", pageSpeed.lcpMs == null ? "—" : (pageSpeed.lcpMs / 1000).toFixed(2) + " s"],
              ["CLS", pageSpeed.cls == null ? "—" : pageSpeed.cls.toFixed(3)],
              ["Total blocking time", pageSpeed.tbtMs == null ? "—" : Math.round(pageSpeed.tbtMs) + " ms"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="mt-2 text-xl font-black text-slate-950">{value}</p>
              </div>
            ))}
            {pageSpeed.status !== "complete" && <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">PageSpeed could not return a result ({pageSpeed.errorCode || "unknown error"}). The rest of the SEO audit remains valid.</p>}
          </CardContent>
        </Card>
      )}
      {data.issues.length === 0
        ? <EmptyState title="No technical findings yet" detail="Run the technical audit to collect observable evidence from the current website. No result is invented before the scan completes." />
        : data.issues.map((issue) => <IssueCard key={issue.id} issue={issue} />)}
    </div>
  );
}

export function SeoTasksView({ data }: { data: SeoWorkspaceData }) {
  if (data.tasks.length === 0) {
    return <EmptyState title="No SEO work is queued" detail="Choose an evidence-backed opportunity and request the improvement. It will move into the operational task and approval workflow." />;
  }
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {data.tasks.map((task) => (
        <Card key={task.id} className="rounded-3xl border-slate-200 shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-4">
              <ListTodo className="h-5 w-5 shrink-0 text-indigo-600" />
              <div className="flex flex-wrap justify-end gap-2">
                <Badge variant="outline" className={`rounded-full capitalize ${tone(task.priority)}`}>{task.priority}</Badge>
                <Badge variant="outline" className={`rounded-full capitalize ${tone(task.status)}`}>{task.status.replaceAll("_", " ")}</Badge>
              </div>
            </div>
            <h3 className="mt-5 text-lg font-black text-slate-950">{task.title}</h3>
            <p className="mt-2 text-sm font-medium leading-6 text-slate-600">{task.recommended_action || task.description}</p>
            <div className="mt-5 flex items-center gap-2 text-xs font-bold text-slate-500">
              {task.approval_state === "approved" || task.approval_state === "not_required" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Sparkles className="h-4 w-4 text-amber-600" />}
              Approval: {task.approval_state.replaceAll("_", " ")}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function SeoReportsView({ data, projectId }: { data: SeoWorkspaceData; projectId: string }) {
  const [reports, setReports] = React.useState(data.reports);
  const [reportMonth, setReportMonth] = React.useState(() => {
    const previous = new Date();
    previous.setUTCDate(1);
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    return previous.toISOString().slice(0, 7);
  });
  const [generating, setGenerating] = React.useState(false);

  React.useEffect(() => setReports(data.reports), [data.reports]);

  const generate = async () => {
    setGenerating(true);
    try {
      const result = await generateSeoMonthlyReport(projectId, reportMonth);
      setReports((current) => [result.report as any, ...current.filter((item) => item.id !== result.report.id)]);
      toast.success("Monthly SEO report generated as a draft.");
    } catch (error: any) {
      toast.error(error?.message || "Could not generate the monthly report.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="rounded-3xl border-slate-200 shadow-sm">
        <CardContent className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div>
            <h2 className="text-lg font-black text-slate-950">Monthly organic growth report</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Generate a draft from actual Search Console data, completed tasks, technical audits and recorded AI visibility observations. Missing data is shown as unavailable, never as zero.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-bold uppercase tracking-wide text-slate-500">Report month
              <input type="month" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)} className="block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800" />
            </label>
            <Button onClick={generate} disabled={generating || !/^\d{4}-\d{2}$/.test(reportMonth)} className="rounded-full bg-slate-950 font-bold text-white">
              {generating ? "Generating…" : "Generate draft report"}
            </Button>
          </div>
        </CardContent>
      </Card>
      {reports.length === 0 ? (
        <EmptyState title="No monthly SEO report yet" detail="Choose a reporting month and generate the first evidence-based draft. Search Console data appears only after the correct property is connected and synced." />
      ) : (
        <div className="space-y-4">
          {reports.map((report) => {
            const search = (report.measured_results as any)?.searchConsole as any;
            return (
              <Card key={report.id} className="rounded-3xl border-slate-200 shadow-sm">
                <CardHeader className="flex-row items-center justify-between gap-4">
                  <div><p className="text-xs font-bold uppercase tracking-[0.15em] text-indigo-600">Monthly SEO summary</p><CardTitle className="mt-2 text-xl font-black">{report.report_month}</CardTitle></div>
                  <Badge variant="outline" className={`rounded-full capitalize ${tone(report.status)}`}>{report.status}</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Organic search</p><p className="mt-2 text-sm font-semibold text-slate-700">{search?.available ? `${Number(search.clicks || 0).toLocaleString()} clicks · ${Number(search.impressions || 0).toLocaleString()} impressions` : "Search Console data unavailable"}</p></div>
                    <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">What changed</p><p className="mt-2 text-sm font-semibold text-slate-700">{report.work_completed?.length || 0} completed items</p></div>
                    <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Next</p><p className="mt-2 text-sm font-semibold text-slate-700">{report.next_priorities?.length || 0} priorities</p></div>
                  </div>
                  {report.observations?.length > 0 && <div><h3 className="text-sm font-black text-slate-900">Observations</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{report.observations.slice(0, 5).map((item: any, index: number) => <li key={index}>{item.text}</li>)}</ul></div>}
                  {report.next_priorities?.length > 0 && <div><h3 className="text-sm font-black text-slate-900">Next priorities</h3><ul className="mt-2 space-y-2">{report.next_priorities.slice(0, 5).map((item: any, index: number) => <li key={index} className="rounded-xl border border-slate-100 p-3"><p className="text-sm font-bold text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.recommendedAction}</p></li>)}</ul></div>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SeoDataModuleView({ section, data }: { section: string; data: SeoWorkspaceData }) {
  const config: Record<string, { title: string; detail: string; icon: React.ElementType; rows: Array<Record<string, any>> }> = {
    keywords: { title: "No keywords are tracked yet", detail: "Add keyword themes manually or connect a supported search provider. Rankings will never be fabricated.", icon: Search, rows: data.keywords as any },
    competitors: { title: "No competitors are being monitored", detail: "Add a real competitor domain before Bennie Studio compares observable pages, keywords, links, or visibility.", icon: FileSearch, rows: data.competitors },
    content: { title: "No SEO content is in production", detail: "Content starts from an approved opportunity, then moves through brief, draft, review, approval, publishing, and monitoring.", icon: Sparkles, rows: data.contentItems },
    "local-seo": { title: "No local search pages are configured", detail: "Existing Local SEO work is reused here. Add a real location and service brief before preparing a local page.", icon: Search, rows: data.localSeoPages },
    authority: { title: "No backlink provider is connected", detail: "Authority data appears only after a real backlink source is connected or a verified link is recorded.", icon: Link2, rows: data.backlinks },
    "ai-visibility": { title: "No AI visibility observations yet", detail: "Bennie Studio will distinguish observed, estimated, and inferred visibility. It will not fabricate AI-search mentions.", icon: Sparkles, rows: data.aiVisibility },
  };
  const current = config[section] || config.keywords;
  if (current.rows.length === 0) return <EmptyState title={current.title} detail={current.detail} />;
  const Icon = current.icon;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {current.rows.map((row, index) => (
        <Card key={String(row.id || index)} className="rounded-3xl border-slate-200 shadow-sm">
          <CardContent className="p-6">
            <Icon className="h-5 w-5 text-indigo-600" />
            <h3 className="mt-4 text-lg font-black text-slate-950">{row.keyword || row.name || row.title || row.source_url || row.query || "Observed item"}</h3>
            <p className="mt-2 text-sm font-medium leading-6 text-slate-600">{row.cluster || row.domain || row.status || row.observation_type || "Recorded evidence"}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
