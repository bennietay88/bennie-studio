import React from "react";
import { ArrowRight, CheckCircle2, FileSearch, Link2, ListTodo, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { SeoIssue, SeoWorkspaceData } from "../types";
import { createSeoTask } from "../api";
import { createAiVisibilityObservation } from "../aiVisibilityApi";
import { generateSeoMonthlyReport } from "../reportApi";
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

export function SeoReportsView({ data }: { data: SeoWorkspaceData }) {
  if (data.reports.length === 0) {
    return <EmptyState title="No monthly SEO report yet" detail="Reports will use measured search and enquiry data, completed work, and evidence-based observations. Until enough data exists, Bennie Studio will show that plainly." />;
  }
  return (
    <div className="space-y-4">
      {data.reports.map((report) => (
        <Card key={report.id} className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.15em] text-indigo-600">Monthly SEO summary</p><CardTitle className="mt-2 text-xl font-black">{report.report_month}</CardTitle></div>
            <Badge variant="outline" className={`rounded-full capitalize ${tone(report.status)}`}>{report.status}</Badge>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Results</p><p className="mt-2 text-sm font-semibold text-slate-700">{Object.keys(report.measured_results || {}).length ? "Measured data recorded" : "Not enough data yet"}</p></div>
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">What changed</p><p className="mt-2 text-sm font-semibold text-slate-700">{report.work_completed?.length || 0} completed items</p></div>
            <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-400">Next</p><p className="mt-2 text-sm font-semibold text-slate-700">{report.next_priorities?.length || 0} priorities</p></div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}


function SeoAiVisibilityView({ projectId, observations, onRefresh }: {
  projectId: string;
  observations: Array<Record<string, any>>;
  onRefresh: () => Promise<void>;
}) {
  const [provider, setProvider] = React.useState("chatgpt");
  const [query, setQuery] = React.useState("");
  const [brandMentioned, setBrandMentioned] = React.useState("yes");
  const [citedUrls, setCitedUrls] = React.useState("");
  const [competitors, setCompetitors] = React.useState("");
  const [sourceUrl, setSourceUrl] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!projectId) {
      toast.error("Select a website SEO project before recording an observation.");
      return;
    }
    setSaving(true);
    try {
      await createAiVisibilityObservation(projectId, {
        provider: provider as "chatgpt" | "perplexity" | "google_ai_overview" | "gemini" | "claude" | "other",
        query: query.trim(),
        observationType: "observed",
        brandMentioned: brandMentioned === "yes",
        citedUrls: citedUrls.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
        competitorMentions: competitors.split(/[,\n]/).map((value) => value.trim()).filter(Boolean),
        ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success("AI visibility observation recorded.");
      setQuery("");
      setCitedUrls("");
      setCompetitors("");
      setSourceUrl("");
      setNote("");
      await onRefresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not save the AI visibility observation.");
    } finally {
      setSaving(false);
    }
  };

  const providerLabels: Record<string, string> = {
    chatgpt: "ChatGPT",
    perplexity: "Perplexity",
    google_ai_overview: "Google AI Overviews",
    gemini: "Gemini",
    claude: "Claude",
    other: "Other",
  };
  const providerLabel = (value: string) => providerLabels[value] || value;

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-black">Record an AI search observation</CardTitle>
          <p className="text-sm leading-6 text-slate-500">Run the query in the selected AI search product, then record exactly what appeared. Bennie Studio does not invent mentions, citations or rankings.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2 text-sm font-bold text-slate-700">
              AI product
              <select value={provider} onChange={(event) => setProvider(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
                <option value="chatgpt">ChatGPT</option>
                <option value="perplexity">Perplexity</option>
                <option value="google_ai_overview">Google AI Overviews</option>
                <option value="gemini">Gemini</option>
                <option value="claude">Claude</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700">
              Query tested
              <input required minLength={2} maxLength={500} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. best web design agency in Kuala Lumpur" className="min-h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700">
              Was the business mentioned?
              <select value={brandMentioned} onChange={(event) => setBrandMentioned(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700">
              Public result / share URL (optional)
              <input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://…" className="min-h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700 md:col-span-2">
              Cited URLs (one per line)
              <textarea rows={3} value={citedUrls} onChange={(event) => setCitedUrls(event.target.value)} placeholder="https://example.com/article" className="w-full rounded-xl border border-slate-300 p-3 font-normal" />
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700 md:col-span-2">
              Competitors mentioned (comma or line separated)
              <textarea rows={2} value={competitors} onChange={(event) => setCompetitors(event.target.value)} placeholder="Competitor A, Competitor B" className="w-full rounded-xl border border-slate-300 p-3 font-normal" />
            </label>
            <label className="space-y-2 text-sm font-bold text-slate-700 md:col-span-2">
              Notes / context
              <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Location, language, personalization state, or anything affecting the result…" className="w-full rounded-xl border border-slate-300 p-3 font-normal" />
            </label>
            <div className="flex items-center justify-between gap-3 md:col-span-2">
              <p className="text-xs leading-5 text-slate-500">Saved as an observed result with the current timestamp. Estimated or inferred data is never mixed into observed results.</p>
              <Button type="submit" disabled={saving || !projectId || !query.trim()} className="rounded-full bg-slate-950 font-bold text-white">{saving ? "Saving…" : "Save observation"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <div><h3 className="text-lg font-black text-slate-950">Recorded observations</h3><p className="text-sm text-slate-500">Latest 100 records for this website.</p></div>
        <Badge variant="secondary">{observations.length} records</Badge>
      </div>
      {observations.length === 0 ? (
        <EmptyState title="No AI visibility observations yet" detail="Record a real response above. The dashboard will keep observed, estimated and inferred results separate." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {observations.map((row, index) => (
            <Card key={String(row.id || index)} className="rounded-3xl border-slate-200 shadow-sm">
              <CardContent className="space-y-3 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="secondary">{providerLabel(String(row.provider || "other"))}</Badge>
                  <Badge variant={row.observation_type === "observed" ? "default" : "outline"}>{row.observation_type || "unknown"}</Badge>
                </div>
                <h4 className="text-base font-black text-slate-950">{row.query}</h4>
                <p className="text-sm font-semibold text-slate-600">Brand mentioned: {row.brand_mentioned === true ? "Yes" : row.brand_mentioned === false ? "No" : "Not recorded"}</p>
                <p className="text-xs text-slate-400">{row.observed_at ? new Date(row.observed_at).toLocaleString() : "Time not recorded"}</p>
                {Array.isArray(row.cited_urls) && row.cited_urls.length > 0 && <div className="space-y-1"><p className="text-xs font-bold uppercase text-slate-500">Cited sources</p>{row.cited_urls.map((url: string) => <a key={url} href={url} target="_blank" rel="noreferrer" className="block break-all text-xs text-indigo-700 underline">{url}</a>)}</div>}
                {Array.isArray(row.competitor_mentions) && row.competitor_mentions.length > 0 && <p className="text-sm text-slate-600">Competitors: {row.competitor_mentions.join(", ")}</p>}
                {row.evidence?.note && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{row.evidence.note}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}


function SeoReportsView({ projectId, reports, onRefresh }: {
  projectId: string;
  reports: Array<Record<string, any>>;
  onRefresh: () => Promise<void>;
}) {
  const [generating, setGenerating] = React.useState(false);
  const generate = async () => {
    if (!projectId) return toast.error("Select an SEO project first.");
    setGenerating(true);
    try {
      await generateSeoMonthlyReport(projectId);
      toast.success("Monthly organic growth report draft generated.");
      await onRefresh();
    } catch (error: any) {
      toast.error(error?.message || "Could not generate the monthly report.");
    } finally {
      setGenerating(false);
    }
  };
  const monthLabel = (value: string) => {
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" }) : value;
  };
  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-black">Monthly organic growth report</CardTitle>
          <p className="text-sm leading-6 text-slate-500">Generate a draft for the last completed calendar month using actual audit, task, local-page and Search Console records. Missing data stays unavailable rather than being estimated.</p>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-slate-600">Reports are saved as drafts for review. Search Console figures appear only after a successful data sync.</div>
          <Button onClick={generate} disabled={generating || !projectId} className="rounded-full bg-slate-950 font-bold text-white">{generating ? "Generating…" : "Generate last month's report"}</Button>
        </CardContent>
      </Card>
      {reports.length === 0 ? (
        <EmptyState title="No monthly reports yet" detail="Generate the first draft to bring together completed work, audit health, local pages, AI visibility observations and measured search performance." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {reports.map((report, index) => (
            <Card key={String(report.id || index)} className="rounded-3xl border-slate-200 shadow-sm">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-black text-slate-950">{monthLabel(String(report.report_month || ""))}</h3>
                  <Badge variant={report.status === "published" ? "default" : "secondary"}>{report.status || "draft"}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Health score</p><p className="mt-1 text-xl font-black">{report.measured_results?.healthScore ?? "—"}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Organic clicks</p><p className="mt-1 text-xl font-black">{report.measured_results?.organicClicks ?? "—"}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Impressions</p><p className="mt-1 text-xl font-black">{report.measured_results?.organicImpressions ?? "—"}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Completed tasks</p><p className="mt-1 text-xl font-black">{report.measured_results?.completedTasks ?? 0}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Local pages</p><p className="mt-1 text-xl font-black">{report.measured_results?.publishedLocalPages ?? 0}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Open issues</p><p className="mt-1 text-xl font-black">{report.measured_results?.openIssues ?? 0}</p></div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Next priorities</p>
                  {(Array.isArray(report.next_priorities) ? report.next_priorities : []).slice(0, 5).map((priority: any, priorityIndex: number) => <p key={priorityIndex} className="text-sm leading-6 text-slate-700">{typeof priority === "string" ? priority : priority.title || priority.action}</p>)}
                </div>
                <p className="text-xs text-slate-400">Generated {report.created_at ? new Date(report.created_at).toLocaleString() : "date unavailable"}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function SeoDataModuleView({ section, data, onRefresh }: { section: string; data: SeoWorkspaceData; onRefresh: () => Promise<void> }) {
  if (section === "reports") return <SeoReportsView projectId={data.project?.id || ""} reports={data.reports} onRefresh={onRefresh} />;
  if (section === "ai-visibility") return <SeoAiVisibilityView projectId={data.project?.id || ""} observations={data.aiVisibility} onRefresh={onRefresh} />;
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
