import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarClock, ChevronLeft, ChevronRight, Loader2, RefreshCw, ClipboardCheck } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";

type Task = {
  id: string;
  lead_id: string | null;
  prospect_id: string | null;
  title: string;
  task_type: string;
  priority: string;
  notes: string | null;
  due_at: string;
  updated_at: string;
  metadata?: Record<string, unknown> | null;
  lead: { id: string; name: string; email: string; status: string; automation_next_action: string | null } | null;
  prospect: { id: string; name: string; contact_email: string; outreach_status: string; recommended_next_action: string | null } | null;
};

function dueAge(iso: string, now: number) {
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return "Due today";
  return days === 1 ? "1 day overdue" : days + " days overdue";
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function suggestedAction(task: Task) {
  if (task.task_type === "review_request_delivery") {
    return "Open the enquiry, inspect the requested report and verify its actual email delivery state. Resolve delivery from the request workflow; do not close this task until the report is confirmed delivered.";
  }
  if (task.task_type === "new_lead_response") {
    return task.lead?.automation_next_action
      || "Open the enquiry, read the original message and respond personally on the channel the lead requested. Record the response and agree a clear next step.";
  }
  if (["reply", "reply_review", "reply_reconciliation"].includes(task.task_type)) {
    return "Open the CRM conversation and review the inbound reply. Classify the intent, draft a human response, send it through the approved inbox workflow, then record the outcome here.";
  }
  if (task.prospect?.outreach_status === "replied") {
    return "A reply is recorded. Read the conversation, answer the prospect's actual question, and agree the next step. Do not send another introduction or automated follow-up.";
  }
  return task.prospect?.recommended_next_action
    || task.lead?.automation_next_action
    || "Open the CRM record and review the latest conversation and delivery result. Check contact eligibility and suppression before any outreach; record what you did and schedule the next review.";
}

export function OverdueSalesTasks() {
  const [page, setPage] = React.useState(1);
  const [params, setParams] = useSearchParams();
  const highOnly = params.get("priority") === "high";
  const setHighOnly = (value: boolean) => {
    const next = new URLSearchParams(params);
    next.set("priority", value ? "high" : "all");
    setParams(next, { replace: true });
  };
  const [updating, setUpdating] = React.useState("");
  const [currentUserId, setCurrentUserId] = React.useState("");
  const [result, setResult] = React.useState<{ tasks: Task[]; total: number; pageSize: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [refresh, setRefresh] = React.useState(0);
  const [actionDrafts, setActionDrafts] = React.useState<Record<string, string>>({});
  const [dueDrafts, setDueDrafts] = React.useState<Record<string, string>>({});

  React.useEffect(() => { setPage(1); }, [highOnly]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("Your session expired. Sign in again.");
        setCurrentUserId(session.user.id);
        const response = await fetch("/api/admin/revenue-health/overdue-tasks?page=" + page + (highOnly ? "&priority=high" : ""), {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Unable to load overdue sales tasks.");
        if (!active) return;
        const tasks: Task[] = Array.isArray(payload.tasks) ? payload.tasks : [];
        setResult({ ...payload, tasks });
        setActionDrafts(Object.fromEntries(tasks.map((task) => [task.id, ""])));
        setDueDrafts(Object.fromEntries(tasks.map((task) => [task.id, toLocalDateTime(task.due_at)])));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load overdue tasks.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [page, refresh, highOnly]);

  const patchTask = async (task: Task, body: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error("Your session expired. Sign in again.");
    const response = await fetch("/api/admin/sales-tasks/" + encodeURIComponent(task.id), {
      method: "PATCH",
      headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, expectedUpdatedAt: task.updated_at }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Task could not be updated. Refresh and try again.");
  };

  const claimTask = async (task: Task) => {
    if (updating) return;
    setUpdating(task.id);
    setError("");
    try {
      await patchTask(task, { claimToMe: true });
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Task could not be claimed.");
    } finally {
      setUpdating("");
    }
  };

  const actionNote = (task: Task) => {
    const draft = (actionDrafts[task.id] || "").trim();
    if (!draft) throw new Error("Record the action taken before saving or resolving this task.");
    const entry = "[Action taken " + new Date().toLocaleString() + "] " + draft;
    const combined = [task.notes?.trim(), entry].filter(Boolean).join("\n\n");
    if (combined.length > 2000) throw new Error("This task's notes are near the 2,000-character limit. Shorten the action note before saving.");
    return combined;
  };

  const saveAction = async (task: Task) => {
    if (updating) return;
    setUpdating(task.id);
    setError("");
    try {
      const notes = actionNote(task);
      const body: Record<string, unknown> = { notes };
      const dueDraft = dueDrafts[task.id] || "";
      if (task.task_type !== "review_request_delivery" && dueDraft !== toLocalDateTime(task.due_at)) {
        body.dueAt = dueDraft ? new Date(dueDraft).toISOString() : null;
      }
      await patchTask(task, body);
      setActionDrafts((current) => ({ ...current, [task.id]: "" }));
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Action could not be saved.");
    } finally {
      setUpdating("");
    }
  };

  const resolveTask = async (task: Task, status: "completed" | "dismissed") => {
    if (task.task_type === "review_request_delivery") {
      setError("Resolve report delivery from the linked enquiry. This task must not be hidden before delivery is confirmed.");
      return;
    }
    if (updating) return;
    if (!window.confirm(status === "completed" ? "Record this task as completed? The action note will be saved; no message is sent." : "Dismiss this task? The action note will be saved; no message is sent.")) return;
    setUpdating(task.id);
    setError("");
    try {
      await patchTask(task, { status, notes: actionNote(task) });
      setActionDrafts((current) => ({ ...current, [task.id]: "" }));
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Task could not be updated.");
    } finally {
      setUpdating("");
    }
  };

  const now = Date.now();
  const totalPages = Math.max(1, Math.ceil((result?.total || 0) / (result?.pageSize || 50)));

  return <main className="min-w-0 space-y-6 pt-4">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-indigo-600">Sales operations / Follow-up queue</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Overdue follow-ups</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Every overdue task includes a suggested next step and an action log. Review real replies, delivery issues and contact eligibility before outreach. Saving a note or completing a task never sends a message.</p>
      </div>
      <Button type="button" variant="outline" onClick={() => setRefresh((n) => n + 1)}><RefreshCw className="mr-2 h-4 w-4" />Refresh queue</Button>
    </header>
    <Card className="rounded-2xl border-slate-200">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold text-slate-800"><CalendarClock className="mr-2 inline h-5 w-5 text-rose-600" />{result?.total ?? "—"} overdue task{result?.total === 1 ? "" : "s"}</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={highOnly} onChange={event => { setHighOnly(event.target.checked); setPage(1); }} />High priority only</label>
          <p className="text-xs text-slate-500">Oldest due first · {result ? `Page ${page} of ${totalPages}` : "Loading"}</p>
        </div>
        {error && <p role="alert" className="mt-4 text-sm font-semibold text-rose-700">{error}</p>}
        {loading && <div role="status" className="flex items-center gap-2 py-12 text-sm text-slate-600"><Loader2 className="h-5 w-5 animate-spin" />Loading overdue tasks…</div>}
        {!loading && !error && result && result.tasks.length === 0 && <p className="py-12 text-sm text-slate-600">No overdue tasks found with the current filters. Clear the priority filter or use the full task manager below to review upcoming, unscheduled and previously resolved tasks.</p>}
        {!loading && !error && result && <ol className="mt-5 divide-y divide-slate-200" aria-label="Overdue sales tasks">
          {result.tasks.map((task) => {
            const label = task.lead?.name || task.prospect?.name || "Unlinked CRM task";
            const href = task.lead_id
              ? "/admin/inbound_leads?lead=" + encodeURIComponent(task.lead_id) + "&detail=1"
              : task.prospect_id
                ? "/admin/prospect_explorer?prospect=" + encodeURIComponent(task.prospect_id)
                : null;
            const protectedDelivery = task.task_type === "review_request_delivery";
            const assignedToId = typeof task.metadata?.assignedToId === "string" ? task.metadata.assignedToId : "";
            const claimedByMe = Boolean(assignedToId && currentUserId && assignedToId === currentUserId);
            return <li key={task.id} className="min-w-0 py-5">
              <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">{dueAge(task.due_at, now)}</span>
                    <span className="rounded-full border px-2 py-1 text-xs font-semibold uppercase">{task.priority || "Unspecified"} priority</span>
                    <span className="text-xs font-semibold uppercase text-slate-500">{task.lead_id ? "Inbound lead" : task.prospect_id ? "Prospect" : "General task"}</span>
                    <span className="text-xs text-slate-500">{new Date(task.due_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-2 font-semibold text-slate-900">{task.title || "Follow up"} · {label}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {assignedToId
                      ? <span className={claimedByMe ? "rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800" : "rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700"}>{claimedByMe ? "Claimed by you" : "Claimed by another operator"}</span>
                      : <Button type="button" size="sm" variant="outline" disabled={Boolean(updating)} onClick={() => void claimTask(task)}>{updating === task.id ? "Claiming…" : "Claim task"}</Button>}
                  </div>
                  {task.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{task.notes}</p>}
                  <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-indigo-800">Suggested next action</p>
                    <p className="mt-1 text-sm leading-6 text-slate-800">{suggestedAction(task)}</p>
                    {href && <Link to={href} className="mt-2 inline-flex items-center text-sm font-semibold text-indigo-700 hover:underline">Open linked CRM record <ChevronRight className="ml-1 h-4 w-4" /></Link>}
                  </div>
                </div>
                <div className="w-full space-y-3 rounded-xl border border-slate-200 p-4 lg:max-w-md">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Action taken / operator note
                    <textarea
                      value={actionDrafts[task.id] || ""}
                      onChange={event => setActionDrafts(current => ({ ...current, [task.id]: event.target.value }))}
                      maxLength={1000}
                      rows={3}
                      placeholder="Record who you contacted, what was checked, the response, or the next agreed step…"
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-normal normal-case leading-5 text-slate-900"
                    />
                  </label>
                  {!protectedDelivery && <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Reschedule due date (optional)
                    <input
                      type="datetime-local"
                      value={dueDrafts[task.id] || ""}
                      onChange={event => setDueDrafts(current => ({ ...current, [task.id]: event.target.value }))}
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
                    />
                  </label>}
                  <Button type="button" className="w-full" disabled={Boolean(updating) || !(actionDrafts[task.id] || "").trim()} onClick={() => void saveAction(task)}>
                    <ClipboardCheck className="mr-2 h-4 w-4" />{updating === task.id ? "Saving…" : "Save action"}
                  </Button>
                  {protectedDelivery
                    ? <p className="text-xs leading-5 text-amber-700">Report delivery tasks stay open until the linked request records confirmed delivery. Use the CRM request workflow to resolve them.</p>
                    : <div className="flex gap-2">
                        <Button type="button" variant="outline" className="flex-1" disabled={Boolean(updating) || !(actionDrafts[task.id] || "").trim()} onClick={() => void resolveTask(task, "completed")}>Complete</Button>
                        <Button type="button" variant="ghost" className="flex-1" disabled={Boolean(updating) || !(actionDrafts[task.id] || "").trim()} onClick={() => void resolveTask(task, "dismissed")}>Dismiss</Button>
                      </div>}
                </div>
              </div>
            </li>;
          })}
        </ol>}
        {result && totalPages > 1 && <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <Button type="button" variant="outline" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button>
          <span className="text-xs text-slate-600">Page {page} of {totalPages}</span>
          <Button type="button" variant="outline" disabled={loading || page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button>
        </div>}
      </CardContent>
    </Card>
  </main>;
}
