import { Check, AlertCircle, ArrowRight, Eye, FileCheck2, LayoutTemplate, ShieldCheck } from "lucide-react";
import { getWebsiteStudioNextAction, type WebsiteStudioMilestone } from "../lib/websiteStudioWorkspace";

type Props = {
  milestones: WebsiteStudioMilestone[];
  hasUnsavedChanges: boolean;
  saving: boolean;
  isLive: boolean;
  pageCount: number;
  sectionCount: number;
  onSelect: (id: WebsiteStudioMilestone["id"]) => void;
  onSaveDraft: () => void;
};

const icons = {
  build: LayoutTemplate,
  preview: Eye,
  quality: ShieldCheck,
  approval: FileCheck2,
};

export function WebsiteStudioWorkflow({
  milestones,
  hasUnsavedChanges,
  saving,
  isLive,
  pageCount,
  sectionCount,
  onSelect,
  onSaveDraft,
}: Props) {
  const nextAction = getWebsiteStudioNextAction(milestones, hasUnsavedChanges, isLive);
  const completed = milestones.filter((step) => step.status === "complete").length;
  const progress = Math.round((completed / milestones.length) * 100);

  return (
    <section
      aria-label="Website Studio workflow"
      className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-br from-white via-white to-indigo-50/70 p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">
            Bennie Studio / Website Studio
          </p>
          <h2 className="mt-1 text-xl font-black tracking-tight text-slate-950 md:text-2xl">
            From first draft to a confident launch.
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
            Build your pages, preview every screen size, resolve quality checks and complete the right approvals before a site goes live.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-black ${hasUnsavedChanges ? "bg-amber-100 text-amber-800" : isLive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
            <span className={`h-2 w-2 rounded-full ${hasUnsavedChanges ? "bg-amber-500" : isLive ? "bg-emerald-500" : "bg-slate-400"}`} />
            {saving ? "Saving draft…" : hasUnsavedChanges ? "Unsaved changes" : isLive ? "Live website" : "All changes saved"}
          </span>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold tabular-nums text-slate-500">
            {pageCount} pages · {sectionCount} sections
          </span>
        </div>
      </div>

      <div className="px-5 pb-2 pt-4 md:px-6">
        <div className="mb-2 flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
          <span>Release progress</span>
          <span className="tabular-nums">{progress}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Website release progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-1.5 overflow-hidden rounded-full bg-slate-100"
        >
          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="mx-3 mb-3 flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 sm:flex-row sm:items-center sm:justify-between md:mx-4">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-600">
            {nextAction.eyebrow}
          </p>
          <p className="mt-1 text-sm font-black text-slate-950">{nextAction.title}</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">{nextAction.description}</p>
        </div>
        <button
          type="button"
          disabled={saving || nextAction.target === "complete"}
          onClick={() => {
            if (nextAction.target === "save") {
              onSaveDraft();
              return;
            }
            if (nextAction.target !== "complete") onSelect(nextAction.target);
          }}
          aria-label={nextAction.title + ": " + nextAction.buttonLabel}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-black text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving && nextAction.target === "save" ? "Saving…" : nextAction.buttonLabel}
          {nextAction.target === "complete" ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
        </button>
      </div>

      <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4 md:p-4">
        {milestones.map((step, index) => {
          const Icon = icons[step.id];
          const isComplete = step.status === "complete";
          const needsAttention = step.status === "attention";
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelect(step.id)}
              className={`group flex min-w-0 items-start gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${needsAttention ? "border-amber-200 bg-amber-50/60 hover:border-amber-300" : isComplete ? "border-emerald-100 bg-emerald-50/40 hover:border-emerald-200" : "border-slate-200 bg-white hover:border-indigo-200"}`}
              aria-label={`${step.title}: ${step.detail}`}
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${needsAttention ? "bg-amber-100 text-amber-700" : isComplete ? "bg-emerald-100 text-emerald-700" : "bg-indigo-50 text-indigo-600"}`}>
                {isComplete ? <Check className="h-5 w-5" /> : needsAttention ? <AlertCircle className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">0{index + 1}</span>
                  <span className="truncate text-sm font-black text-slate-950">{step.title}</span>
                </span>
                <span className="mt-1 block min-h-10 text-xs leading-5 text-slate-500">{step.detail}</span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
            </button>
          );
        })}
      </div>
      <p className="px-5 pb-5 text-xs leading-5 text-slate-400 md:px-6">
        Draft edits stay separate from the public website. Publishing remains protected by quality checks and human approval.
      </p>
    </section>
  );
}
