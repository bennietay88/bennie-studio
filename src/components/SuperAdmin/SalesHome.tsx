import React from "react";
import { lazy } from "../../lib/lazyRoute";
import { ArrowRight, CalendarClock, CheckCircle2, CircleDollarSign, Inbox, Loader2, MessageSquare, Target, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

const LocalOutreachWorkerPanel = lazy(() => import("./LocalOutreachWorkerPanel").then(module => ({default: module.LocalOutreachWorkerPanel})));
const StudioMonetisationPanel = lazy(() => import("./StudioMonetisationPanel").then(module => ({default: module.StudioMonetisationPanel})));
const StudioGrowthPanel = lazy(() => import("./StudioGrowthPanel").then(module => ({default: module.StudioGrowthPanel})));
const CommercialExecutionPanel = lazy(() => import("./CommercialExecutionPanel").then(module => ({default: module.CommercialExecutionPanel})));
const ProspectEmailTemplateEditor = lazy(() => import("./ProspectEmailTemplateEditor").then(module => ({default: module.ProspectEmailTemplateEditor})));

export const SalesHome: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = React.useState(true);
  const [health, setHealth] = React.useState<null | { generatedAt: string; counts: Record<string, number>; notes: string[]; customAcquisition?:{offers:{id:string;name:string;startingPrice:number;enquiries:number;unanswered:number;proposals:number;accepted:number}[];unassignedCustomEnquiries:number;qualifiedProspects:number;websiteEvidenceRecorded:number;eligibilityReviewRecorded:number;unclassifiedProspects:number;missingWebsiteEvidence:number;missingContactReview:number;qualifiedMissingReview:number;activeProspects:number}; nativeConfiguration?:{paymentMode:string;databaseGuard:boolean|null;wordpressEnabled:boolean;recoveryKeyConfigured:boolean} }>(null);
  const [healthError, setHealthError] = React.useState("");
  const [repairing, setRepairing] = React.useState(false);
  const [advancedOpen,setAdvancedOpen]=React.useState(false);
  const [repairResult, setRepairResult] = React.useState("");
  const [showEmailTemplates] = React.useState(() => new URLSearchParams(window.location.search).get("templates") === "1");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in to inspect revenue integrity.");
      const response = await fetch("/api/admin/revenue-health", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not verify sales data.");
      setHealth(payload);
      setHealthError("");
    } catch (error: any) {
      setHealth(null);
      setHealthError(error?.message || "Revenue checks unavailable");
    } finally {
      setLoading(false);
    }
  }, []);

  const repairMissingFollowUps = React.useCallback(async () => {
    if (!window.confirm("Create follow-up tasks only for existing new lead records that have no response task? Historical tracking events will not be used to recreate leads.")) return;
    setRepairing(true);
    setRepairResult("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in first.");
      const response = await fetch("/api/admin/revenue-health/repair-follow-ups", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Task repair failed.");
      setRepairResult(`Follow-up tasks created: ${data.created}. Failures: ${data.failedCount}. No historical event-only leads were recreated.`);
      await load();
    } catch (error: any) {
      setRepairResult(error?.message || "Could not create follow-up tasks.");
    } finally {
      setRepairing(false);
    }
  }, [load]);

  React.useEffect(() => { void load(); }, [load]);

  const overdueFollowUps = health?.counts.overdueFollowUps;

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;

  return <div className="space-y-7 pt-4">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-sm font-semibold text-indigo-600">Sales operations</p><h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-950 dark:text-white">Business Command Centre</h1><p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-slate-500">One view of what arrived, what needs action, what was proposed, and what has actually been accepted. No simulated conversion metrics.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => navigate("/admin/email_templates")} className="rounded-xl">Email templates</Button><Button variant="outline" onClick={() => void load()} className="rounded-xl">Refresh actual data</Button></div></div>

    {health&&<section className="space-y-3" aria-label="Commercial operations priorities"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-semibold">Business operating priorities</h2><p className="text-sm text-slate-500">Current saved work queues. Handle customer-facing actions before routine prospect follow-ups.</p></div><Button variant="outline" onClick={()=>navigate("/admin/crm")}>Unified CRM</Button></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric icon={Inbox} label="Acquisition · urgent tasks" value={String(health.counts.highPriorityOverdueTasks??"—")} note={`${health.counts.pendingLeadResponses??"—"} unanswered new enquiries; ${health.counts.engagedProspects??"—"} engaged prospect records`} action="Review high-priority queue" onClick={()=>navigate("/admin/overdue_followups?priority=high")} alert={(health.counts.highPriorityOverdueTasks??0)>0}/><Metric icon={CalendarClock} label="Fulfilment · active projects" value={String(health.counts.activeProjects??"—")} note={`${health.counts.openDeliveryTasks??"—"} delivery tasks; ${health.counts.pendingApprovals??"—"} approvals or changes`} action="Open delivery workspace" onClick={()=>navigate("/admin/projects")}/><Metric icon={MessageSquare} label="Support · open tickets" value={String(health.counts.openSupportTickets??"—")} note={`${health.counts.urgentSupportTickets??"—"} urgent tickets; ${health.counts.openUpdateRequests??"—"} update requests`} action="Open support desk" onClick={()=>navigate("/admin/support")} alert={(health.counts.urgentSupportTickets??0)>0}/><Metric icon={CircleDollarSign} label="Monetization · posted income records" value={String(health.counts.postedIncomeRecords??"—")} note={`${health.counts.unreconciledFinanceRecords??"—"} records need reconciliation; ${health.counts.failedStripeWebhooks??"—"} failed webhooks. Not verified revenue.`} action="Review finance" onClick={()=>navigate("/admin/finance")} alert={(health.counts.failedStripeWebhooks??0)>0}/></div></section>}
    {health?.customAcquisition&&<section className="space-y-3 rounded-xl border p-4" aria-label="Custom project acquisition"><h2 className="text-xl font-semibold">Custom website acquisition</h2><p className="text-sm text-slate-500">Recorded enquiries and proposals, not a matched conversion cohort or verified payments. Prioritize evidence-based qualification before sending.</p><div className="grid gap-3 sm:grid-cols-3">{health.customAcquisition.offers.map(o=><article key={o.id} className="rounded-lg border p-3"><h3 className="font-semibold">{o.name}</h3><p className="text-sm">From RM {o.startingPrice.toLocaleString("en-MY")}</p><p className="mt-3 text-sm">{o.enquiries} enquiries · {o.unanswered} unanswered</p><p className="text-sm">{o.proposals} proposals · {o.accepted} accepted</p></article>)}</div><p className="text-sm">{health.customAcquisition.unassignedCustomEnquiries} other custom enquiries · {health.customAcquisition.qualifiedProspects} Tier A/B of {health.customAcquisition.activeProspects} active prospects · {health.customAcquisition.websiteEvidenceRecorded} website-verification timestamps · {health.customAcquisition.eligibilityReviewRecorded} contact-review timestamps (not proof of current permission).</p><div className="rounded-lg border p-3 text-sm space-y-1"><p className="font-semibold">Qualification backlog</p><p>{health.customAcquisition.unclassifiedProspects} unclassified · {health.customAcquisition.missingWebsiteEvidence} without website-verification timestamps · {health.customAcquisition.missingContactReview} without contact-review timestamps</p><p>{health.customAcquisition.qualifiedMissingReview} Tier A/B records still need evidence review. Counts overlap; no record is automatically authorized for outreach.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>navigate("/admin/prospect_explorer")}>Review prospect evidence</Button><Button variant="outline" onClick={()=>navigate("/admin/overdue_followups?priority=high")}>Review urgent actions</Button><Button variant="outline" onClick={()=>navigate("/admin/proposals_deals")}>Prepare custom proposals</Button></div></section>}
    {health?.nativeConfiguration&&<section className="space-y-2 rounded-xl border p-4" aria-label="Native commercial configuration"><h2 className="font-semibold">Commercial activation configuration</h2><p className="text-sm">Payment mode: {health.nativeConfiguration.paymentMode} · Database guard: {health.nativeConfiguration.databaseGuard===null?"unavailable":health.nativeConfiguration.databaseGuard?"ready":"not ready"} · WordPress switch: {health.nativeConfiguration.wordpressEnabled?"enabled":"disabled"} · Recovery key: {health.nativeConfiguration.recoveryKeyConfigured?"configured":"missing or invalid"}</p><p className="text-xs text-slate-500">Configuration is not provider acceptance evidence. Verify isolated Stripe, checkout, refund, customer journey and a dedicated WordPress destination before enabling live payments or remote deployment. No credential values are exposed.</p></section>}
    <details className="rounded-xl border p-4" onToggle={event=>setAdvancedOpen(event.currentTarget.open)}><summary className="cursor-pointer font-semibold">Advanced operations and growth controls</summary>{advancedOpen&&<React.Suspense fallback={<p role="status">Loading advanced operations…</p>}><div className="mt-4 space-y-4"><LocalOutreachWorkerPanel/><StudioMonetisationPanel/><StudioGrowthPanel/><CommercialExecutionPanel /></div></React.Suspense>}</details>
    {showEmailTemplates && <section id="prospect-email-templates"><React.Suspense fallback={<p role="status">Loading email templates…</p>}><ProspectEmailTemplateEditor /></React.Suspense></section>}

    {healthError && <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">Sales integrity checks could not be loaded: {healthError}. Complete metrics are unavailable; no partial data is substituted.</div>}
    {health && <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-base font-semibold text-slate-950">Revenue integrity · current queues and 30-day activity</h2><p className="mt-1 text-xs leading-5 text-slate-600">Verified against live CRM, outreach and billing records. Visitor events and payment webhooks are not counted as paying customers.</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">Updated {new Date(health.generatedAt).toLocaleString()}</span></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Actual inbound lead records", health.counts.actualLeads30d, "Persistent CRM records"],
          ["Tracked leads absent from CRM", health.counts.trackedLeadIdsNotInActiveCRM, "Investigate test cleanup or missing records"],
          ["Overdue follow-up records", health.counts.overdueFollowUps, "CRM leads and prospects, counted once"],
          ["Active Stripe-linked services", health.counts.activeStripeLinkedServices, "Not inferred from checkout events"],
        ].map(([label, value, note]) => <div key={String(label)} className="rounded-xl border border-indigo-100 bg-white p-4"><p className="text-xs font-semibold text-slate-600">{label}</p><p className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div>)}
      </div>
      <details className="mt-4 border-t border-indigo-100 pt-3"><summary className="cursor-pointer text-sm font-semibold text-indigo-800">View additional funnel checks</summary>
        <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{[
          ["Preview generated (events)", health.counts.previewsGenerated30d],
          ["Checkout started (events)", health.counts.checkoutStartedEvents30d],
          ["Completed checkout webhooks (not unique customers)", health.counts.checkoutCompletedWebhookEvents30d],
          ["New leads missing follow-up tasks", health.counts.newLeadsWithoutFollowUpTask],
          ["Delivery confirmed (receiving server)", health.counts.deliveryConfirmedOutreach30d],
          ["Provider accepted", health.counts.providerAcceptedOutreach30d],
          ["Accepted, delivery unconfirmed", health.counts.deliveryUnconfirmedOutreach30d],
          ["Outbound emails bounced", health.counts.bouncedOutreach30d],
          ["Inbound reply records (excluding automatic/notices)", health.counts.recordedInboundReplies30d],
          ["Replies requiring classification review", health.counts.unclassifiedInboundReplies30d],
          ["Outbound complaint records", health.counts.complainedOutreach30d],
          ["Automatic replies / notices", health.counts.automaticInboundReplies30d],
          ["Booked sales calls (CRM)", health.counts.bookedCalls],
          ["Proposals recorded", health.counts.proposals],
          ["Converted prospect records", health.counts.convertedProspects],
        ].map(([label, value]) => <div key={String(label)} className="flex justify-between gap-4 border-b border-indigo-100 pb-2"><span className="text-slate-600">{label}</span><strong className="tabular-nums text-slate-950">{value}</strong></div>)}</div>
        <p className="mt-3 text-xs text-slate-600">Do not recreate missing leads from anonymous events. Check for test data removal and actual form deliveries first.</p>
        {health.counts.newLeadsWithoutFollowUpTask > 0 && <button type="button" disabled={repairing} onClick={() => void repairMissingFollowUps()} className="mt-3 rounded-lg border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50">{repairing ? "Checking saved leads…" : `Create ${health.counts.newLeadsWithoutFollowUpTask} missing follow-up task(s)`}</button>}
        {repairResult && <p role="status" className="mt-2 text-sm font-medium text-indigo-800">{repairResult}</p>}
      </details>
    </div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={Inbox} label="New inbound leads" value={String(health?.counts.pendingLeadResponses ?? "—")} note="Actual saved, unresponded enquiries" action="Open inbox" onClick={() => navigate("/admin/inbound_leads")} />
      <Metric icon={CalendarClock} label="Follow-ups overdue" value={overdueFollowUps === undefined ? "—" : String(overdueFollowUps)} note="CRM leads and prospects with overdue follow-up; linked tasks are counted once" action="Review all overdue" onClick={() => navigate("/admin/overdue_followups?priority=all")} alert={(overdueFollowUps ?? 0) > 0} />
      <Metric icon={CircleDollarSign} label="Open proposals" value={String(health?.counts.openProposals ?? "—")} note="Mixed-market amounts are not treated as one currency" action="Open pipeline" onClick={() => navigate("/admin/proposals_deals")} />
      <Metric icon={CheckCircle2} label="Accepted proposals" value={String(health?.counts.acceptedProposals ?? "—")} note="Accepted deals are not assumed to be paid subscriptions" action="Review deals" onClick={() => navigate("/admin/proposals_deals")} />
    </div>

    <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
      <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm"><CardHeader className="border-b border-slate-100 p-5"><CardTitle className="text-base">Today’s next actions</CardTitle></CardHeader><CardContent className="p-5"><div className="space-y-3">
        {(health?.counts.pendingLeadResponses??0) > 0 && <Action icon={Inbox} title={`Review ${health?.counts.pendingLeadResponses} unanswered new enquiries`} copy="Review the website context, respond personally, and set the next follow-up before leaving the record." button="Open lead inbox" onClick={() => navigate("/admin/inbound_leads")} />}
        {(health?.counts.highPriorityOverdueTasks??0)>0 && <Action icon={MessageSquare} title={`${health?.counts.highPriorityOverdueTasks} urgent tasks`} copy="Check actual customer replies, reconcile inbound records and address payment or delivery blockers before routine outreach." button="Review urgent tasks" onClick={()=>navigate("/admin/overdue_followups?priority=high")} />}
        {(health?.counts.engagedProspects??0) > 0 && <Action icon={MessageSquare} title={`${health?.counts.engagedProspects} engaged prospect records`} copy="Move replies and booked calls toward a same-day proposal while context is fresh." button="Review prospects" onClick={() => navigate("/admin/prospect_explorer")} />}
        {(health?.counts.openProposals??0)>0 && <Action icon={CircleDollarSign} title={`${health?.counts.openProposals} open proposals`} copy="Review the deal, confirm the next action and use its existing secure payment workflow." button="Open deals" onClick={()=>navigate("/admin/proposals_deals")} />}
        {(health?.counts.pendingApprovals??0)>0 && <Action icon={CheckCircle2} title={`${health?.counts.pendingApprovals} pending delivery approvals`} copy="Review the linked project and customer feedback before publication." button="Open projects" onClick={()=>navigate("/admin/projects")} />}
        {(health?.counts.openUpdateRequests??0)>0 && <Action icon={MessageSquare} title={`${health?.counts.openUpdateRequests} open website updates`} copy="Review the existing update request queue, ownership and status." button="Open update queue" onClick={()=>navigate("/admin/update_requests")} />}
        {(health?.counts.urgentSupportTickets??0)>0 && <Action icon={Inbox} title={`${health?.counts.urgentSupportTickets} urgent support tickets`} copy="Resolve customer blockers in the existing support desk." button="Open support desk" onClick={()=>navigate("/admin/support")} />}
        {(overdueFollowUps ?? 0) > 0 && <Action icon={CalendarClock} title={`Review ${overdueFollowUps} overdue follow-ups`} copy="Review routine tasks after urgent actions; respect verified recipient eligibility, bounces and opt-outs." button="Review all follow-ups" onClick={() => navigate("/admin/overdue_followups?priority=all")} />}
        {(health?.counts.unreconciledFinanceRecords??0)>0 && <Action icon={CircleDollarSign} title={`${health?.counts.unreconciledFinanceRecords} finance records need reconciliation`} copy="Review the ledger; accepted proposals are not cash receipts." button="Open finance" onClick={()=>navigate("/admin/finance")} />}
        {health && ["pendingLeadResponses","overdueFollowUps","engagedProspects","openProposals","pendingApprovals","openUpdateRequests","urgentSupportTickets","unreconciledFinanceRecords"].every(key=>health.counts[key]===0) && <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center"><Target className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 font-semibold text-slate-700">The pipeline needs prospecting activity.</p><p className="mt-2 text-sm font-semibold text-slate-500">Add qualified prospects, prepare specific reviews, and record every follow-up.</p><Button onClick={() => navigate("/admin/prospect_explorer")} className="mt-5 rounded-xl bg-slate-950 text-white">Build prospect list</Button></div>}
      </div></CardContent></Card>

      <Card className="overflow-hidden rounded-3xl border-slate-200 bg-slate-950 text-white shadow-sm"><CardHeader className="border-b border-white/10 p-5"><CardTitle className="text-base">Target markets</CardTitle></CardHeader><CardContent className="space-y-4 p-5">{[
        ["Singapore", "Renovation, aesthetics, professional services, enrichment"],
        ["United Kingdom", "Trades, home services, clinics, property services"],
        ["Malaysia", "Renovation, home services, aesthetics, professional services"],
      ].map(([market, niches]) => <div key={market} className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2"><Users className="h-4 w-4 text-indigo-300" /><p className="font-semibold">{market}</p></div><p className="mt-2 text-sm font-semibold leading-6 text-slate-300">{niches}</p></div>)}<p className="text-xs font-semibold leading-5 text-slate-400">Market breadth creates prospect volume; the offer, qualification stages, and proposal workflow remain consistent.</p></CardContent></Card>
    </div>

    <Card className="rounded-3xl border-slate-200 shadow-sm"><CardHeader className="border-b border-slate-100 p-5"><CardTitle className="text-base">Measured acquisition activity · last 30 days</CardTitle></CardHeader><CardContent className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">{[
      ["Saved lead records", health?.counts.actualLeads30d??"—"],
      ["Provider accepted messages", health?.counts.providerAcceptedOutreach30d??"—"],
      ["Confirmed receiving-server deliveries", health?.counts.deliveryConfirmedOutreach30d??"—"],
      ["Replies requiring review", health?.counts.unclassifiedInboundReplies30d??"—"],
    ].map(([label, value]) => <div key={String(label)} className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold text-slate-950">{value}</p></div>)}</CardContent></Card>
  </div>;
};

function Metric({ icon: Icon, label, value, note, action, onClick, alert }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; note: string; action: string; onClick: () => void; alert?: boolean }) {
  return <Card className={`rounded-3xl p-0 shadow-sm transition hover:shadow-md ${alert ? "border-rose-200" : "border-slate-200"}`}><CardContent className="p-0"><button type="button" onClick={onClick} aria-label={`${label}: ${value}. ${action}`} className="flex h-full w-full flex-col rounded-3xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><span className="flex w-full items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-500">{label}</span><Icon className={`h-5 w-5 ${alert ? "text-rose-600" : "text-indigo-600"}`} aria-hidden="true" /></span><span className={`mt-4 text-4xl font-black tracking-tight ${alert ? "text-rose-600" : "text-slate-950 dark:text-white"}`}>{value}</span><span className="mt-2 min-h-5 text-xs font-semibold text-slate-500">{note}</span><span className="mt-3 inline-flex items-center text-xs font-black text-indigo-600">{action}<ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" /></span></button></CardContent></Card>;
}

function Action({ icon: Icon, title, copy, button, onClick }: { icon: React.ComponentType<{ className?: string }>; title: string; copy: string; button: string; onClick: () => void }) {
  return <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="h-5 w-5" /></div><div className="flex-1"><p className="font-semibold text-slate-950">{title}</p><p className="mt-1 text-sm font-semibold leading-6 text-slate-500">{copy}</p></div><Button variant="outline" onClick={onClick} className="rounded-xl">{button}</Button></div>;
}
