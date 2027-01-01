import { useEffect, useState } from "react";
import BankImportPanel from "./BankImportPanel";
import { malaysiaMonth, monthlyFinanceQuery } from "../../lib/monthlyCommercialTarget";
import { AlertTriangle, CircleDollarSign, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ClickableMetricCard } from "./ClickableMetricCard";

type Transaction = { id: string; transaction_type: string; source_type: string; description: string; currency: string; amount: number; base_currency_amount: number | null; category: string | null; reconciliation_status: string; review_status: string; transaction_date: string };
type Summary = { base_currency: string; gross_revenue: number; refunds: number; net_revenue: number; processor_fees: number; operating_expenses: number; tax_collected: number; net_cash_movement: number; operating_profit_estimate: number; unresolved_fx_value: number; unresolved_fx_count: number; unreconciled_count: number; review_needed_count: number; transaction_count: number };

export function FinanceDashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [attention, setAttention] = useState<any[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [period, setPeriod] = useState<{from:string;to:string} | null>(null);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [baseCurrency, setBaseCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedFinanceView, setSelectedFinanceView] = useState<string | null>(null);
  const [expense, setExpense] = useState({ description: "", amount: "", currency: "USD", category: "Software", vendor: "" });

  const load = async () => {
    setLoading(true);
    setSummary(null);
    setPeriod(null);
    setLoadErrors([]);
    const failures: string[] = [];
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in to access finance records.");
      const authHeaders = { Authorization: `Bearer ${session.access_token}` };
      const [tx, issues, settings, summaryResponse] = await Promise.all([
        supabase.from("finance_transactions").select("id,transaction_type,source_type,description,currency,amount,base_currency_amount,category,reconciliation_status,review_status,transaction_date").order("transaction_date", { ascending: false }).limit(50),
        supabase.from("finance_needs_attention").select("id,severity,title,details,status,created_at").eq("status", "OPEN").order("created_at", { ascending: false }).limit(20),
        supabase.from("finance_settings").select("base_currency").eq("id", "platform").maybeSingle(),
        fetch("/api/admin/finance/summary?"+monthlyFinanceQuery(malaysiaMonth()), { headers: authHeaders, cache: "no-store" }),
      ]);
      if (tx.error) { failures.push("Recent ledger unavailable"); setTransactions([]); } else setTransactions((tx.data || []) as Transaction[]);
      if (issues.error) { failures.push("Attention queue unavailable"); setAttention([]); } else setAttention(issues.data || []);
      if (settings.error) failures.push("Finance settings unavailable");
      else if (settings.data?.base_currency) setBaseCurrency(settings.data.base_currency);
      if (summaryResponse.ok) {
        const payload = await summaryResponse.json();
        if (payload.summary && payload.period?.from && payload.period?.to) {
          setSummary(payload.summary as Summary);
          setPeriod(payload.period);
          if (payload.summary.base_currency) setBaseCurrency(payload.summary.base_currency);
        } else failures.push("Authoritative finance summary unavailable");
      } else failures.push("Authoritative finance summary unavailable");
    } catch (error) {
      setSummary(null);
      setTransactions([]);
      setAttention([]);
      failures.push(error instanceof Error ? error.message : "Finance records unavailable");
    } finally {
      setLoadErrors(failures);
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const totals = {
    income: Number(summary?.gross_revenue || 0),
    refunds: Number(summary?.refunds || 0),
    expenses: Number(summary?.operating_expenses || 0) + Number(summary?.processor_fees || 0),
    fees: Number(summary?.processor_fees || 0),
    unresolvedFx: Number(summary?.unresolved_fx_count || 0),
    unreconciled: Number(summary?.unreconciled_count || 0),
    review: Number(summary?.review_needed_count || 0),
  };

  const addExpense = async () => {
    const amount = Number(expense.amount);
    if (!expense.description.trim() || !Number.isFinite(amount) || amount <= 0) return toast.error("Description and a positive amount are required");
    setSaving(true);
    const { error } = await supabase.from("finance_transactions").insert({ source_type: "EXPENSE", transaction_type: "expense", description: expense.description.trim(), counterparty: expense.vendor.trim() || null, currency: expense.currency, amount, base_currency: expense.currency === baseCurrency ? baseCurrency : null, base_currency_amount: expense.currency === baseCurrency ? amount : null, category: expense.category, status: "posted", reconciliation_status: "UNRECONCILED", document_status: "MISSING", review_status: expense.currency === baseCurrency ? "NOT_REVIEWED" : "REVIEW_REQUIRED" });
    setSaving(false);
    if (error) return toast.error(error.message);
    setExpense({ description: "", amount: "", currency: baseCurrency, category: "Software", vendor: "" });
    toast.success("Expense recorded for review");
    void load();
  };
  const exportCsv = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch("/api/admin/finance/export.csv?"+monthlyFinanceQuery(malaysiaMonth()), { headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {} });
    if (!response.ok) return toast.error("Finance export could not be generated");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "finance-export.csv"; anchor.click(); URL.revokeObjectURL(url);
  };
  const exportAccountantPack = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch("/api/admin/finance/accountant-pack?"+monthlyFinanceQuery(malaysiaMonth()), { headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {} });
    if (!response.ok) return toast.error("Accountant package could not be generated");
    const blob = new Blob([JSON.stringify(await response.json(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "accountant-pack.json"; anchor.click(); URL.revokeObjectURL(url);
  };

  if (loading) return <div className="flex min-h-72 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
  return <div className="space-y-6 py-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-600">Finance operations</p><h1 className="text-4xl font-black tracking-tight text-slate-950">Finance</h1><p className="mt-1 text-sm font-semibold text-slate-500">Operational records prepared for accountant review. Base currency: {baseCurrency}.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" className="rounded-xl" onClick={() => void exportAccountantPack()}>Accountant pack</Button><Button variant="outline" className="rounded-xl" onClick={() => void exportCsv()}>Export CSV</Button><Button variant="outline" className="rounded-xl" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button></div></div>
    {loadErrors.length>0 && <div role="alert" className="rounded-xl border border-amber-300 p-4 text-sm">{loadErrors.join(" · ")}. Missing records are not zero. <Button variant="outline" size="sm" onClick={()=>void load()}>Retry finance</Button></div>}
    {summary?.transaction_count === 0 && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">No transactions in this period. Net income cannot be verified. Record real expenses and reconcile payment and bank records before assessing the revenue target.</div>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <ClickableMetricCard label="Net revenue" value={!summary || summary.transaction_count === 0 ? "Unavailable" : baseCurrency + " " + Number(totals.income - totals.refunds).toFixed(2)} note="Show recorded income and refunds" onClick={() => setSelectedFinanceView("income")} actionLabel="Show transactions" />
      <ClickableMetricCard label="Fees + expenses" value={!summary ? "Unavailable" : baseCurrency + " " + Number(totals.expenses).toFixed(2)} note="Show processor fees and operating expenses" onClick={() => setSelectedFinanceView("expenses")} actionLabel="Show expenses" />
      <ClickableMetricCard label="Profit estimate" value={!summary || summary.transaction_count === 0 ? "Unavailable" : baseCurrency + " " + Number(summary.operating_profit_estimate || 0).toFixed(2)} note="Show ledger entries used in this estimate" onClick={() => setSelectedFinanceView("all")} actionLabel="Show ledger entries" />
      <ClickableMetricCard label="Unresolved FX" value={!summary ? "Unavailable" : totals.unresolvedFx} note="Show transactions without trusted base-currency conversion" attention={totals.unresolvedFx > 0} onClick={() => setSelectedFinanceView("fx")} actionLabel="Show FX items" />
      <ClickableMetricCard label="Unreconciled" value={!summary ? "Unavailable" : totals.unreconciled} note="Show records awaiting reconciliation" attention={totals.unreconciled > 0} onClick={() => setSelectedFinanceView("unreconciled")} actionLabel="Show unreconciled" />
      <ClickableMetricCard label="Review needed" value={!summary ? "Unavailable" : totals.review} note="Show records flagged for review" attention={totals.review > 0} onClick={() => setSelectedFinanceView("review")} actionLabel="Show review items" />
    </div>
    {selectedFinanceView && <div className="rounded-2xl border border-indigo-200 p-4" role="region" aria-live="polite" aria-label="Selected finance details">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black text-slate-900">{({income:"Net revenue transactions",expenses:"Fees and expenses",all:"Ledger entries used for profit estimate",fx:"Unresolved FX items",unreconciled:"Unreconciled transactions",review:"Transactions needing review"} as Record<string,string>)[selectedFinanceView]}</h2><p className="text-xs text-slate-500">Matching rows from the latest {transactions.length} transactions loaded. Refresh for the newest ledger records.</p></div><Button variant="outline" size="sm" onClick={() => setSelectedFinanceView(null)}>Close details</Button></div>
      {(() => { const rows = transactions.filter((tx) => selectedFinanceView === "all" || (selectedFinanceView === "income" ? tx.transaction_type === "income" || tx.transaction_type === "refund" || /refund/i.test(tx.source_type) : selectedFinanceView === "expenses" ? tx.transaction_type === "expense" || /fee/i.test(tx.transaction_type) || /fee/i.test(tx.source_type) : selectedFinanceView === "fx" ? tx.base_currency_amount == null : selectedFinanceView === "unreconciled" ? String(tx.reconciliation_status).toLowerCase() !== "reconciled" : String(tx.review_status).toLowerCase() === "review_required")); return rows.length ? <div className="mt-4 space-y-2">{rows.map(tx => <div key={tx.id} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-bold">{tx.description}</p><p className="text-xs text-slate-500">{tx.source_type} · {tx.category || "Uncategorized"} · {new Date(tx.transaction_date).toLocaleDateString()} · {tx.reconciliation_status.replace(/_/g," ")}</p></div><p className="text-sm font-black">{tx.currency} {Number(tx.amount).toFixed(2)}</p></div>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No matching transactions are present in the currently loaded sample. This does not imply the full ledger contains none.</p>; })()}
    </div>}
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm font-semibold text-indigo-950">{summary && period ? `Authoritative period summary: ${new Date(period.from).toLocaleDateString("en-MY",{timeZone:"Asia/Kuala_Lumpur"})} to ${new Date(period.to).toLocaleDateString("en-MY",{timeZone:"Asia/Kuala_Lumpur"})} (MYT) · ${summary.transaction_count} transactions.` : "Authoritative period summary unavailable."} Foreign-currency rows without trusted conversion are excluded from totals and shown as unresolved FX. Profit is a ledger estimate, not verified net income. {summary && (totals.unresolvedFx>0 || totals.unreconciled>0 || totals.review>0) && "Resolve outstanding items before relying on the profit figure."}</div>
    <BankImportPanel onImported={()=>void load()} />
    <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
      <Card className="rounded-2xl"><CardHeader className="flex-row items-center justify-between"><CardTitle className="flex items-center gap-2"><CircleDollarSign className="h-5 w-5 text-indigo-600" />Recent transactions</CardTitle><Badge variant="outline">{transactions.length} loaded</Badge></CardHeader><CardContent className="space-y-2">{transactions.length === 0 ? <p className="rounded-xl bg-slate-50 p-8 text-center text-sm font-semibold text-slate-500">{loadErrors.some(e=>e.includes("ledger")||e.includes("unavailable")) ? "Ledger records unavailable or incomplete." : "No finance transactions recorded. Import or reconcile actual business income and expenses; do not interpret an empty ledger as zero profit. Stripe payments require a verified webhook."}</p> : transactions.slice(0, 12).map((tx) => <div key={tx.id} className="flex flex-col gap-2 rounded-xl border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-bold text-slate-900">{tx.description}</p><p className="text-xs text-slate-500">{tx.source_type} · {tx.category || "Uncategorized"} · {new Date(tx.transaction_date).toLocaleDateString()}</p></div><div className="text-right"><p className={`font-black ${tx.transaction_type === "income" ? "text-emerald-700" : "text-slate-900"}`}>{tx.base_currency_amount == null ? `${tx.currency} ${Number(tx.amount).toFixed(2)} · FX review` : `${baseCurrency} ${Number(tx.base_currency_amount).toFixed(2)}`}</p><p className="text-[10px] font-black uppercase tracking-wider text-amber-600">{tx.reconciliation_status.replace("_", " ")}</p></div></div>)}</CardContent></Card>
      <div className="space-y-6"><Card className="rounded-2xl"><CardHeader><CardTitle>Record expense</CardTitle></CardHeader><CardContent className="space-y-3"><div><Label>Description</Label><Input value={expense.description} onChange={(e) => setExpense({ ...expense, description: e.target.value })} placeholder="Vercel hosting" /></div><div className="grid grid-cols-2 gap-3"><div><Label>Amount</Label><Input type="number" min="0" step="0.01" value={expense.amount} onChange={(e) => setExpense({ ...expense, amount: e.target.value })} /></div><div><Label>Currency</Label><Select value={expense.currency} onValueChange={(value) => setExpense({ ...expense, currency: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["USD", "MYR", "SGD", "GBP", "EUR"].map((currency) => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent></Select></div></div><div><Label>Vendor (optional)</Label><Input value={expense.vendor} onChange={(e) => setExpense({ ...expense, vendor: e.target.value })} placeholder="Vendor name" /></div><Button className="w-full rounded-xl bg-indigo-600" disabled={saving} onClick={() => void addExpense()}><Plus className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Record expense"}</Button><p className="text-xs text-slate-500">Foreign-currency expenses are flagged for FX review until a trusted rate is supplied.</p></CardContent></Card>
      <Card className="rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-600" />Needs attention</CardTitle></CardHeader><CardContent className="space-y-2">{attention.length === 0 ? <p className="text-sm font-semibold text-emerald-700">No finance exceptions recorded.</p> : attention.slice(0, 6).map((item) => <div key={item.id} className="rounded-xl border border-amber-100 bg-amber-50 p-3"><p className="font-bold text-slate-900">{item.title}</p><p className="mt-1 text-xs text-slate-600">{item.severity} · {item.details || "Review required"}</p></div>)}</CardContent></Card></div>
    </div>
  </div>;
}
