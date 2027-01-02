import React from "react";
import { AlertCircle, CreditCard, DollarSign, Loader2, RefreshCw, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type MrrCurrencyTotal = { currency: string; amount: number };
interface MRRMetrics {
  mrr: number | null;
  currency: string | null;
  mrrByCurrency: MrrCurrencyTotal[];
  unresolvedCustomers: number;
  activeCustomers: number;
  averageRevenuePerUser: number | null;
  growthRate: number | null;
  isLive: boolean;
  source?: string;
}

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function RevenueDashboard() {
  const [metrics, setMetrics] = React.useState<MRRMetrics | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const fetchMetrics = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch("/api/platform/mrr-metrics", { headers: { Authorization: `Bearer ${session?.access_token || ""}` } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) throw new Error(payload.error || "Revenue data could not be loaded");
      setMetrics(payload.data);
    } catch (loadError: any) {
      setError(loadError.message || "Revenue data could not be loaded");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { void fetchMetrics(); }, [fetchMetrics]);

  if (loading) return <div className="flex min-h-[45vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
  if (error || !metrics) return <Card className="rounded-3xl border-rose-200 bg-rose-50"><CardContent className="py-12 text-center"><AlertCircle className="mx-auto h-9 w-9 text-rose-600" /><h2 className="mt-4 text-xl font-black text-slate-950">Revenue data unavailable</h2><p className="mt-2 text-sm font-semibold text-slate-600">{error}</p><Button variant="outline" onClick={() => void fetchMetrics()} className="mt-5 rounded-xl">Try again</Button></CardContent></Card>;

  const hasComparableMrr = metrics.mrr !== null && metrics.currency !== null;
  const hasNoSubscriptions = metrics.activeCustomers === 0 && metrics.unresolvedCustomers === 0 && metrics.mrrByCurrency.length === 0;
  return <div className="space-y-7 pt-4">
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><div className="flex flex-wrap items-center gap-3"><h1 className="text-4xl font-black tracking-tight text-slate-950 dark:text-white">Revenue</h1><Badge variant="outline" className="rounded-full">{metrics.isLive ? "Live Stripe subscriptions" : "Active database subscriptions"}</Badge></div><p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-slate-500">Active recurring subscriptions only. Amounts remain in their original currencies; no estimated exchange rates or mixed-currency totals are shown.</p></div><Button variant="outline" onClick={() => void fetchMetrics()} className="rounded-xl"><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button></div>
    <div className="grid gap-4 sm:grid-cols-3">
      <Metric icon={DollarSign} label={hasComparableMrr ? `Actual MRR · ${metrics.currency}` : "Actual MRR"} value={hasNoSubscriptions ? "No active subscriptions" : hasComparableMrr ? formatCurrency(metrics.mrr as number, metrics.currency as string) : "See currency breakdown"} note={hasComparableMrr ? "All active recurring amounts use the same currency" : "A consolidated total is withheld when currencies are mixed or records need review"} />
      <Metric icon={Users} label="Active subscriptions" value={String(metrics.activeCustomers)} note="Active subscription records; trials excluded" />
      <Metric icon={CreditCard} label="Average MRR per subscription" value={metrics.averageRevenuePerUser === null || !metrics.currency ? "Not comparable" : formatCurrency(metrics.averageRevenuePerUser, metrics.currency)} note={metrics.averageRevenuePerUser === null ? "Requires one complete currency population" : "Actual MRR divided by active subscriptions"} />
    </div>
    {(metrics.mrrByCurrency.length > 1 || metrics.unresolvedCustomers > 0) && <Card className="rounded-3xl border-slate-200 shadow-sm"><CardHeader className="border-b border-slate-100"><CardTitle className="text-base">MRR by original currency</CardTitle></CardHeader><CardContent className="space-y-3 p-5">
      {metrics.mrrByCurrency.length ? metrics.mrrByCurrency.map((row) => <div key={row.currency} className="flex items-center justify-between gap-4 text-sm"><span className="font-bold text-slate-600">{row.currency}</span><span className="font-black tabular-nums text-slate-950">{formatCurrency(row.amount, row.currency)}</span></div>) : <p className="text-sm text-slate-500">No amounts could be verified by currency yet.</p>}
      {metrics.unresolvedCustomers > 0 && <p className="border-t pt-3 text-sm font-semibold text-amber-700">{metrics.unresolvedCustomers} active subscription record(s) need currency or pricing review and are excluded from the breakdown.</p>}
    </CardContent></Card>}
    <Card className="rounded-3xl border-slate-200 shadow-sm"><CardHeader className="border-b border-slate-100"><CardTitle className="text-base">Revenue history</CardTitle></CardHeader><CardContent className="p-8 text-center"><p className="font-black text-slate-700">Not enough historical snapshots yet</p><p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-6 text-slate-500">Month-over-month growth and churn will appear only after comparable subscription snapshots exist. Bennie Studio will not infer a trend from the current balance.</p></CardContent></Card>
  </div>;
}

function Metric({ icon: Icon, label, value, note }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; note: string }) {
  return <Card className="rounded-3xl border-slate-200 shadow-sm"><CardContent className="p-6"><div className="flex items-center justify-between"><p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{label}</p><Icon className="h-5 w-5 text-indigo-600" /></div><p className="mt-4 text-2xl font-black tracking-tight text-slate-950 dark:text-white">{value}</p><p className="mt-2 text-xs font-semibold leading-5 text-slate-500">{note}</p></CardContent></Card>;
}
