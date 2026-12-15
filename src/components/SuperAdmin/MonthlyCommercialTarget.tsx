import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { getGoalState, malaysiaMonth, monthlyFinanceQuery, type GoalSummary } from "../../lib/monthlyCommercialTarget";
export default function MonthlyCommercialTarget() {
  const month=malaysiaMonth();
  const [data,setData]=useState<{summary:GoalSummary;period:{from:string;to:string}}|null>(null);
  const [loading,setLoading]=useState(true);
  const [refresh,setRefresh]=useState(0);
  const [rate,setRate]=useState({value:"",date:"",source:""});
  useEffect(()=>{let active=true;setLoading(true);setData(null);(async()=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.access_token)throw Error("No session");
    const res=await fetch("/api/admin/finance/summary?"+monthlyFinanceQuery(month),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
    if(!res.ok)throw Error("Finance unavailable");
    const payload=await res.json();
    if(active&&payload.summary&&payload.period)setData(payload);
  })().catch(()=>{if(active)setData(null)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false};},[month,refresh]);
  const state=getGoalState(data?.summary??null,data?.period??null,month,{baseUnitsPerUsd:Number(rate.value),date:rate.date,source:rate.source});
  const money=(v:number|null)=>v===null?"Unavailable":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(v);
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:bg-slate-950 dark:border-slate-700" aria-label="Monthly net income target">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold text-indigo-600">Owner revenue target · {month} (MYT)</p><h2 className="text-xl font-bold">Monthly commercial performance</h2></div><div className="flex gap-3"><button type="button" className="text-sm font-semibold underline" onClick={()=>setRefresh(v=>v+1)}>Refresh</button><Link className="font-semibold text-indigo-600 underline" to="/admin/finance">Reconcile finance</Link></div></div>
    <div className="grid gap-3 sm:grid-cols-3">{[["Net income target",state.target===null?"Not configured":money(state.target)],[data?.summary.base_currency&&data.summary.base_currency!=="USD"?"USD planning estimate":"USD ledger profit estimate",loading?"Loading…":money(state.profitUsd)],["Estimated gap",loading?"Loading…":money(state.gap)]].map(([label,value])=><div key={label} className="rounded-xl border p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>)}</div>
    {!loading&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{state.reason}</p>}
    {data?.summary.base_currency&&data.summary.base_currency!=="USD"&&<details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">USD planning conversion (optional)</summary><p className="my-2 text-xs text-slate-500">Use a documented reporting rate. This does not post an FX transaction, resolve ledger exceptions or change the base currency.</p><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">{data.summary.base_currency} per USD<input className="mt-1 w-full rounded-md border bg-transparent p-2" type="number" min="0" step="any" value={rate.value} onChange={e=>setRate({...rate,value:e.target.value})}/></label><label className="text-sm">Rate date<input className="mt-1 w-full rounded-md border bg-transparent p-2" type="date" value={rate.date} onChange={e=>setRate({...rate,date:e.target.value})}/></label><label className="text-sm">Rate source<input className="mt-1 w-full rounded-md border bg-transparent p-2" value={rate.source} onChange={e=>setRate({...rate,source:e.target.value})}/></label></div></details>}
    <div className="flex flex-wrap gap-4 text-sm font-semibold"><Link className="text-indigo-600 underline" to="/admin/overdue_followups?priority=high">Urgent sales tasks</Link><Link className="text-indigo-600 underline" to="/admin/proposals_deals">Proposals</Link><Link className="text-indigo-600 underline" to="/admin/revenue_command">Sales activity</Link></div>
  </section>;
}
