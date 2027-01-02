import React from "react";
import {
  ArrowRight, BarChart3, CalendarDays, CheckCircle2, FileEdit, Globe,
  Inbox, Loader2, RefreshCw, ShieldCheck, Sparkles, TrendingUp,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useFeatures } from "../hooks/useFeatures";
import { choosePrimaryWebsite } from "../lib/primaryWebsite";
import { supabase } from "../lib/supabase";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type DashboardSummary = {
  stats?: { leads?: number; websites?: number; appointments?: number };
  recentLeads?: Array<{ id: string; name?: string; status?: string; created_at?: string }>;
  recentAppointments?: Array<{ id: string; customer_name?: string; service?: string; date?: string; time?: string; status?: string }>;
  measuredResults?: { enquiries?: number; bookings?: number; pageViews?: number; whatsAppClicks?: number; callClicks?: number; topEnquiryPage?: string | null };
  conversionInsights?: { totalActions?: number; recommendedImprovement?: string; topCta?: string };
};

type Website = { id: string; status?: string; updated_at?: string; pages?: unknown[]; seo?: Record<string, any> };
type Approval = { id: string; title?: string; status: string; requested_at?: string };
type UpdateRequest = { id: string; title?: string; status: string; created_at?: string };

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function count(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString() : "—";
}

function prettyDate(value?: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not recorded";
}

function Metric({ icon: Icon, label, value, detail, href, onOpen }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  detail: string;
  href: string;
  onOpen: (path: string) => void;
}) {
  return <Card className="border-slate-200 shadow-sm"><CardContent className="p-5">
    <div className="flex items-start justify-between gap-3"><p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">{label}</p><span className="rounded-xl bg-indigo-50 p-2 text-indigo-700"><Icon className="h-5 w-5" /></span></div>
    <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{value}</p>
    <p className="mt-1 min-h-8 text-xs leading-5 text-slate-500">{detail}</p>
    <button type="button" onClick={() => onOpen(href)} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-indigo-700 hover:text-indigo-900">View details <ArrowRight className="h-4 w-4" /></button>
  </CardContent></Card>;
}

export default function CustomerGrowthHome() {
  const { profile, business } = useAuth();
  const { isFeatureEnabled, isFeatureVisible } = useFeatures();
  const navigate = useNavigate();
  const businessId = profile?.businessId || "";
  const canEditWebsite = ["business_admin", "staff"].includes(String(profile?.role || "")) &&
    isFeatureEnabled("ai_synthesis") && isFeatureVisible("ai_synthesis");

  const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
  const [website, setWebsite] = React.useState<Website | null>(null);
  const [approvals, setApprovals] = React.useState<Approval[]>([]);
  const [updates, setUpdates] = React.useState<UpdateRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [partialError, setPartialError] = React.useState("");
  const [websiteLoadFailed, setWebsiteLoadFailed] = React.useState(false);

  const load = React.useCallback(async () => {
    setRefreshing(true);
    setError("");
    setPartialError("");
    if (!businessId) {
      setSummary(null);
      setWebsite(null);
      setApprovals([]);
      setUpdates([]);
      setError("This account is not assigned to a business workspace. Contact Bennie Studio support for help.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your session has expired. Sign in again.");
      const [summaryResponse, websiteResult, approvalResult, updateResult] = await Promise.all([
        fetch(`/api/dashboard/summary/${encodeURIComponent(businessId)}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        }),
        supabase.from("websites").select("id,status,updated_at,pages,seo,is_primary")
          .eq("business_id", businessId).order("is_primary", { ascending: false })
          .order("updated_at", { ascending: false }).limit(2),
        supabase.from("customer_approvals").select("id,title,status,requested_at")
          .eq("business_id", businessId).in("status", ["pending", "changes_requested"])
          .order("requested_at", { ascending: false }).limit(4),
        supabase.from("monthly_update_requests").select("id,title,status,created_at")
          .eq("business_id", businessId)
          .not("status", "in", '("completed","declined","cancelled","canceled","closed")')
          .order("created_at", { ascending: false }).limit(4),
      ]);
      const summaryPayload = await summaryResponse.json().catch(() => ({}));
      if (!summaryResponse.ok) throw new Error(summaryPayload.error || "Your business summary could not be loaded.");
      setSummary(summaryPayload as DashboardSummary);

      const partials: string[] = [];
      if (websiteResult.error) {
        partials.push("Website status");
        setWebsite(null);
        setWebsiteLoadFailed(true);
      } else {
        try { setWebsite(choosePrimaryWebsite(websiteResult.data || []) as Website | null); setWebsiteLoadFailed(false); }
        catch { setWebsite(null); setWebsiteLoadFailed(true); partials.push("Website selection"); }
      }
      if (approvalResult.error) { setApprovals([]); partials.push("Website approvals"); }
      else setApprovals((approvalResult.data || []) as Approval[]);
      if (updateResult.error) { setUpdates([]); partials.push("Update requests"); }
      else setUpdates((updateResult.data || []) as UpdateRequest[]);
      if (partials.length) setPartialError(`${partials.join(", ")} could not be loaded. Other information is still available.`);
    } catch (loadError: any) {
      setSummary(null);
      setError(loadError?.message || "Your Growth Home could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [businessId]);

  React.useEffect(() => { void load(); }, [load]);

  const open = (path: string) => navigate(path);
  const isLive = ["live", "published"].includes(String(website?.status || "").toLowerCase());
  const measured = summary?.measuredResults;
  const latestLeads = summary?.recentLeads?.slice(0, 4) || [];
  const appointments = (summary?.recentAppointments || [])
    .filter((appointment) => appointment.date && new Date(appointment.date + "T23:59:59").getTime() >= Date.now())
    .filter((appointment) => !["cancelled", "declined"].includes(String(appointment.status || "").toLowerCase()))
    .sort((a, b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`))
    .slice(0, 3);
  const noWebsite = !website && !websiteLoadFailed;
  const actions = [
    ...(approvals.length ? [{ title: "Review your website", detail: `${approvals.length} approval or change request(s) need your attention.`, href: "/dashboard/approvals", label: "Review now" }] : []),
    ...(updates.length ? [{ title: "Check your update requests", detail: `${updates.length} website update request(s) are still active.`, href: "/dashboard/update-requests", label: "View requests" }] : []),
    ...((summary?.recentLeads || []).some((lead) => String(lead.status || "").toLowerCase() === "new")
      ? [{ title: "Respond to a new enquiry", detail: "A recent enquiry is marked as new. Open your inbox to review it.", href: "/dashboard/leads", label: "Open enquiries" }]
      : []),
    ...(noWebsite ? [{ title: "Set up your website", detail: "Open Website Studio to view your setup and launch progress.", href: "/dashboard/my-website", label: "Open Website Studio" }] : []),
  ];

  if (loading) return <div className="flex min-h-[55vh] items-center justify-center gap-3 text-sm font-semibold text-slate-500"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" /> Preparing your Growth Home…</div>;

  return <div className="space-y-7 pt-4">
    <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.18em] text-indigo-600">Your business workspace</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{greeting()}{business?.name ? `, ${business.name}` : ""}.</h1>
        <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-slate-500">See how your website is performing, what customers are asking for and what deserves attention next.</p>
      </div>
      <Button variant="outline" onClick={() => void load()} disabled={refreshing} className="rounded-xl">
        {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Refresh
      </Button>
    </section>

    {error && <Card className="border-rose-200 bg-rose-50"><CardContent className="flex items-start gap-3 p-4 text-sm text-rose-800"><span className="font-bold">Growth Home unavailable.</span><span>{error}</span></CardContent></Card>}
    {partialError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{partialError}</p>}

    {summary && <>
      <section aria-label="Measured business results" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={Inbox} label="Enquiries this month" value={count(measured?.enquiries)} detail="Saved customer enquiries recorded this month." href="/dashboard/leads" onOpen={open} />
        <Metric icon={Globe} label="Tracked page views" value={count(measured?.pageViews)} detail="Consent-aware website views recorded by the platform." href="/dashboard/insights" onOpen={open} />
        <Metric icon={TrendingUp} label="Recorded conversion actions" value={count(summary.conversionInsights?.totalActions)} detail="Recorded clicks, form submissions and booking activity; not estimated sales." href="/dashboard/insights" onOpen={open} />
        <Metric icon={CalendarDays} label="Appointments" value={count(summary.stats?.appointments)} detail="Saved appointments in your business workspace." href="/dashboard/appointments" onOpen={open} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="overflow-hidden border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div><p className="text-xs font-black uppercase tracking-[0.14em] text-indigo-600">Website Studio</p><CardTitle className="mt-1 text-lg">{business?.name || "Your website"}</CardTitle></div>
            <Badge className={isLive ? "border-0 bg-emerald-100 text-emerald-800" : "border-0 bg-amber-100 text-amber-800"}>{website?.status || "Website setup"}</Badge>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><Globe className="h-6 w-6" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900">{website ? `${website.pages?.length || 0} pages in your website` : websiteLoadFailed ? "Website status is temporarily unavailable" : "Your website workspace is ready"}</p>
                <p className="mt-1 text-sm leading-5 text-slate-500">{website ? `Last updated ${prettyDate(website.updated_at)}. Open Website Studio to review your current version and launch progress.` : websiteLoadFailed ? "The website record could not be checked. Refresh to try again; your existing site has not been changed." : "Complete the business setup or speak with Bennie Studio to start your website."}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => open("/dashboard/my-website")} className="rounded-xl"><Globe className="mr-2 h-4 w-4" /> Open Website Studio</Button>
              {canEditWebsite && <Button variant="outline" onClick={() => open("/dashboard/website")} className="rounded-xl"><FileEdit className="mr-2 h-4 w-4" /> Edit website</Button>}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 p-5"><CardTitle className="text-lg">What needs your attention</CardTitle><p className="mt-1 text-sm text-slate-500">Only actions supported by your saved customer records appear here.</p></CardHeader>
          <CardContent className="space-y-3 p-5">
            {actions.length ? actions.map((action) => <div key={action.title} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
              <div className="min-w-0"><p className="text-sm font-bold text-slate-900">{action.title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{action.detail}</p></div>
              <button type="button" onClick={() => open(action.href)} className="shrink-0 text-xs font-black text-indigo-700 hover:text-indigo-900">{action.label} <ArrowRight className="inline h-3 w-3" /></button>
            </div>) : <div className="py-5 text-center"><CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" /><p className="mt-2 font-bold text-slate-800">Nothing urgent needs your attention.</p><p className="mt-1 text-sm text-slate-500">You can review your enquiries or explore performance insights.</p></div>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 p-5"><CardTitle className="text-base">Recent enquiries</CardTitle><Link to="/dashboard/leads" className="text-sm font-bold text-indigo-700">View all <ArrowRight className="inline h-4 w-4" /></Link></CardHeader>
          <CardContent className="p-0">
            {latestLeads.length ? <div className="divide-y divide-slate-100">{latestLeads.map((lead) => <div key={lead.id} className="flex items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{lead.name || "Customer enquiry"}</p><p className="mt-1 text-xs text-slate-500">{prettyDate(lead.created_at)}</p></div><Badge variant="outline">{lead.status || "received"}</Badge></div>)}</div> : <div className="px-5 py-10 text-center text-sm text-slate-500">No saved enquiries yet. Your new enquiries will appear here.</div>}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 p-5"><CardTitle className="text-base">Upcoming appointments</CardTitle><Link to="/dashboard/appointments" className="text-sm font-bold text-indigo-700">View calendar <ArrowRight className="inline h-4 w-4" /></Link></CardHeader>
          <CardContent className="p-0">
            {appointments.length ? <div className="divide-y divide-slate-100">{appointments.map((appointment) => <div key={appointment.id} className="flex items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{appointment.customer_name || "Customer appointment"}</p><p className="mt-1 text-xs text-slate-500">{appointment.service || "Appointment"} · {prettyDate(appointment.date)} {appointment.time || ""}</p></div><Badge variant="outline">{appointment.status || "scheduled"}</Badge></div>)}</div> : <div className="px-5 py-10 text-center text-sm text-slate-500">No upcoming appointments are recorded.</div>}
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-white p-2 text-indigo-700 shadow-sm"><Sparkles className="h-5 w-5" /></span><div><p className="font-bold text-slate-900">Understand what is driving enquiries</p><p className="mt-1 text-sm text-slate-500">Explore measured traffic, enquiry actions and opportunities. We do not estimate missing results.</p></div></div>
        <Button variant="outline" onClick={() => open("/dashboard/insights")} className="shrink-0 rounded-xl"><BarChart3 className="mr-2 h-4 w-4" /> Performance insights</Button>
      </section>
    </>}

    {!summary && !error && <div role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Business results are unavailable.</div>}
    <div className="flex items-center gap-2 text-xs text-slate-400"><ShieldCheck className="h-4 w-4" /> Your customer information is scoped to your business workspace.</div>
  </div>;
}
