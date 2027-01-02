import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

const OperationalCommandQueue = React.lazy(() => import("./OperationsControlCenter").then((module) => ({ default: module.OperationsControlCenter })));

type Health = {
  generatedAt: string;
  periodDays: number;
  notes: string[];
  counts: {
    pendingLeadResponses?: number;
    overdueFollowUps?: number;
    activeProspects?: number;
    acceptedProposals?: number;
    activeProjects?: number;
    openDeliveryTasks?: number;
    pendingApprovals?: number;
    openSupportTickets?: number;
    urgentSupportTickets?: number;
    openUpdateRequests?: number;
    postedIncomeRecords?: number;
    unreconciledFinanceRecords?: number;
    failedStripeWebhooks?: number;
  };
};

type QueueTask = {
  id: string;
  title: string;
  task_type: string;
  priority: string;
  status: string;
  due_at?: string | null;
  notes?: string | null;
  lead?: { id: string; name?: string; email?: string } | null;
  prospect?: { id: string; name?: string; contact_email?: string } | null;
};

type MetricCardProps = {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  primary: string;
  detail: string;
  note: string;
  href: string;
  tone?: "normal" | "attention";
  onOpen: (href: string) => void;
};

function MetricCard({ icon: Icon, title, primary, detail, note, href, tone = "normal", onOpen }: MetricCardProps) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{title}</p>
            <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{primary}</p>
          </div>
          <span className={tone === "attention" ? "rounded-xl bg-amber-50 p-2.5 text-amber-700" : "rounded-xl bg-indigo-50 p-2.5 text-indigo-700"}>
            <Icon className="h-5 w-5" />
          </span>
        </div>
        <p className="mt-2 text-sm font-semibold text-slate-700">{detail}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>
        <button type="button" onClick={() => onOpen(href)} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-indigo-700 hover:text-indigo-900">
          Open workspace <ArrowRight className="h-4 w-4" />
        </button>
      </CardContent>
    </Card>
  );
}

function taskDestination(task: QueueTask) {
  if (task.task_type === "new_lead_response" && task.lead?.id) {
    return "/admin/inbound_leads?lead=" + encodeURIComponent(task.lead.id);
  }
  if (task.task_type === "reply_reconciliation") return "/admin/outreach_lab";
  if (task.prospect?.id) return "/admin/prospect_explorer";
  return "/admin/overdue_followups?task=" + encodeURIComponent(task.id);
}

function dueLabel(value?: string | null) {
  if (!value) return "No due date";
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "Due date unavailable";
  const label = new Date(time).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return time < Date.now() ? "Overdue · " + label : label;
}

export default function CommandCentre() {
  const navigate = useNavigate();
  const [health, setHealth] = React.useState<Health | null>(null);
  const [tasks, setTasks] = React.useState<QueueTask[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [healthError, setHealthError] = React.useState("");
  const [tasksError, setTasksError] = React.useState("");
  const [showLifecycleQueue, setShowLifecycleQueue] = React.useState(false);

  const load = React.useCallback(async () => {
    setRefreshing(true);
    setHealthError("");
    setTasksError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired. Sign in again.");
      const headers = { Authorization: `Bearer ${session.access_token}` };
      const [healthResponse, tasksResponse] = await Promise.all([
        fetch("/api/admin/revenue-health", { headers, cache: "no-store" }),
        fetch("/api/admin/revenue-health/tasks?status=open&page=1", { headers, cache: "no-store" }),
      ]);
      const [healthPayload, tasksPayload] = await Promise.all([
        healthResponse.json().catch(() => ({})),
        tasksResponse.json().catch(() => ({})),
      ]);
      if (!healthResponse.ok) throw new Error(healthPayload.error || "Operational health could not be loaded.");
      setHealth(healthPayload as Health);
      if (!tasksResponse.ok) {
        setTasks([]);
        setTasksError(tasksPayload.error || "The sales task queue is temporarily unavailable.");
      } else {
        setTasks(Array.isArray(tasksPayload.tasks) ? tasksPayload.tasks : []);
      }
    } catch (error: any) {
      setHealth(null);
      setTasks([]);
      setHealthError(error?.message || "The Command Centre could not load its operational data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const counts = health?.counts || {};
  const updatedAt = health?.generatedAt ? new Date(health.generatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  const open = (href: string) => navigate(href);

  if (loading) {
    return <div className="flex min-h-[55vh] items-center justify-center gap-3 text-sm font-semibold text-slate-500"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" /> Loading the Command Centre…</div>;
  }

  return (
    <div className="space-y-7 pt-4">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-indigo-600">Bennie Studio · Owner workspace</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Command Centre</h1>
          <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-slate-500">One place to see what needs attention across acquisition, delivery, customer care and financial integrity.</p>
          {updatedAt && <p className="mt-2 text-xs text-slate-400">Operational snapshot updated at {updatedAt}. These counts come from saved application records.</p>}
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={refreshing} className="rounded-xl">
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </section>

      {healthError && <Card className="border-rose-200 bg-rose-50"><CardContent className="flex items-start gap-3 p-4 text-sm text-rose-800"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-bold">Operational health is unavailable</p><p className="mt-1">{healthError}</p></div></CardContent></Card>}

      <section aria-label="Business operating priorities" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={Inbox} title="Acquisition" primary={counts.pendingLeadResponses === undefined ? "—" : String(counts.pendingLeadResponses)} detail={`${counts.overdueFollowUps ?? "—"} follow-ups overdue · ${counts.activeProspects ?? "—"} active prospects`} note={`${counts.acceptedProposals ?? "—"} accepted proposals; acceptance is not proof of payment.`} href="/admin/inbound_leads" tone={(counts.pendingLeadResponses || 0) > 0 || (counts.overdueFollowUps || 0) > 0 ? "attention" : "normal"} onOpen={open} />
        <MetricCard icon={BriefcaseBusiness} title="Delivery" primary={counts.activeProjects === undefined ? "—" : String(counts.activeProjects)} detail={`${counts.openDeliveryTasks ?? "—"} open delivery tasks · ${counts.pendingApprovals ?? "—"} approvals`} note="Open the project and approval workspaces to move customer launches forward." href="/admin/operations_control" tone={(counts.pendingApprovals || 0) > 0 ? "attention" : "normal"} onOpen={open} />
        <MetricCard icon={Users} title="Customer care" primary={counts.openSupportTickets === undefined ? "—" : String(counts.openSupportTickets)} detail={`${counts.urgentSupportTickets ?? "—"} urgent tickets · ${counts.openUpdateRequests ?? "—"} update requests`} note="Prioritise urgent customer issues and work with the support queue." href="/admin/support" tone={(counts.urgentSupportTickets || 0) > 0 ? "attention" : "normal"} onOpen={open} />
        <MetricCard icon={CircleDollarSign} title="Financial integrity" primary={counts.failedStripeWebhooks === undefined ? "—" : String(counts.failedStripeWebhooks)} detail={`${counts.unreconciledFinanceRecords ?? "—"} records need reconciliation`} note={`${counts.postedIncomeRecords ?? "—"} income records are posted; posted records are not necessarily reconciled cash.`} href="/admin/finance" tone={(counts.failedStripeWebhooks || 0) > 0 || (counts.unreconciledFinanceRecords || 0) > 0 ? "attention" : "normal"} onOpen={open} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div><CardTitle className="text-base">Sales and outreach follow-ups</CardTitle><p className="mt-1 text-xs text-slate-500">Open CRM and outreach tasks, sorted by due date.</p></div>
            <Button variant="outline" size="sm" onClick={() => open("/admin/overdue_followups")} className="shrink-0 rounded-lg">All tasks <ArrowRight className="ml-1 h-4 w-4" /></Button>
          </CardHeader>
          <CardContent className="p-0">
            {tasksError && <p role="status" className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">{tasksError}</p>}
            {tasks.length === 0 ? <div className="px-5 py-12 text-center"><CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" /><p className="mt-3 font-bold text-slate-800">No open sales tasks in this queue.</p><p className="mt-1 text-sm text-slate-500">Customer, delivery and finance priorities are still shown above.</p></div> :
              <div className="divide-y divide-slate-100">
                {tasks.slice(0, 7).map((task) => {
                  const label = task.lead?.name || task.prospect?.name || task.prospect?.contact_email || task.lead?.email || "Unassigned record";
                  const overdue = Boolean(task.due_at && Number.isFinite(Date.parse(task.due_at)) && Date.parse(task.due_at) < Date.now());
                  return <button key={task.id} type="button" onClick={() => open(taskDestination(task))} className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
                    <span className={task.priority === "high" ? "mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" : "mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300"} />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{task.title}</span><span className="mt-1 block truncate text-xs text-slate-500">{label}{task.notes ? " · " + task.notes : ""}</span></span>
                    <span className="shrink-0 text-right"><Badge variant="outline" className={overdue || task.priority === "high" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-600"}>{overdue ? "Overdue" : task.priority || "Open"}</Badge><span className="mt-1 block text-[11px] text-slate-400">{dueLabel(task.due_at)}</span></span>
                  </button>;
                })}
              </div>}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 p-5"><CardTitle className="text-base">Quick launch</CardTitle><p className="mt-1 text-xs text-slate-500">Jump directly into the specialist workspace.</p></CardHeader>
          <CardContent className="grid gap-2 p-4">
            <QuickLink icon={Inbox} label="Lead inbox" detail="New customer enquiries" onClick={() => open("/admin/inbound_leads")} />
            <QuickLink icon={Users} label="Prospect outreach" detail="Research and follow-ups" onClick={() => open("/admin/prospect_explorer")} />
            <QuickLink icon={BriefcaseBusiness} label="Projects & delivery" detail="Customer website work" onClick={() => open("/admin/projects")} />
            <QuickLink icon={Mail} label="Mail inbox" detail="Inbound customer and prospect replies" onClick={() => open("/admin/hostinger_mail")} />
            <QuickLink icon={ClipboardList} label="Operations control" detail="Customer health and approvals" onClick={() => open("/admin/operations_control")} />
            <QuickLink icon={ShieldCheck} label="System health" detail="Application and integration status" onClick={() => open("/admin/status")} />
            <QuickLink icon={CalendarClock} label="Daily operations" detail="Appointments and daily workload" onClick={() => open("/admin/daily_operations")} />
          </CardContent>
        </Card>
      </section>

      <details
        className="rounded-xl border border-slate-200 bg-white p-4"
        onToggle={(event) => setShowLifecycleQueue(event.currentTarget.open)}
      >
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Customer and delivery priorities · open shared lifecycle queue</summary>
        <p className="mt-2 text-xs leading-5 text-slate-500">Loads the existing Operations Control queue for customer approvals, delivery projects, billing, support, domains, renewals and update requests.</p>
        {showLifecycleQueue && (
          <div className="mt-4">
            <React.Suspense fallback={<div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading customer operations queue…</div>}>
              <OperationalCommandQueue compact />
            </React.Suspense>
          </div>
        )}
      </details>

      {health?.notes?.length ? <details className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-sm font-bold text-slate-700">How to interpret these numbers</summary><ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-5 text-slate-500">{health.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></details> : null}
    </div>
  );
}

function QuickLink({ icon: Icon, label, detail, onClick }: { icon: React.ComponentType<{ className?: string }>; label: string; detail: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left transition hover:border-slate-200 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
    <span className="rounded-lg bg-slate-100 p-2 text-slate-700"><Icon className="h-4 w-4" /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{label}</span><span className="block truncate text-xs text-slate-500">{detail}</span></span>
    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
  </button>;
}
