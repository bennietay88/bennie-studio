/** USD targets explicitly set for the December/January commercial plan. */
export function targetForMonth(month: string): number | null {
  return month === "2026-12" ? 2000 : month === "2027-01" ? 5000 : null;
}
export function malaysiaMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).formatToParts(now);
  return parts.find(p=>p.type==="year")?.value+"-"+parts.find(p=>p.type==="month")?.value;
}
export function monthlyFinanceQuery(month: string, now = new Date()) {
  const from = new Date(month+"-01T00:00:00+08:00");
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!Number.isFinite(from.getTime())||malaysiaMonth(now)!==month) throw Error("Invalid current month");
  return new URLSearchParams({from:from.toISOString(),to:now.toISOString()}).toString();
}
export type GoalSummary = { base_currency: string; operating_profit_estimate: number; transaction_count: number; unresolved_fx_count: number; unreconciled_count: number; review_needed_count: number };
export type ReportingRate = { baseUnitsPerUsd:number; date:string; source:string };
export function getGoalState(summary: GoalSummary | null, period: {from:string;to:string}|null, month: string, rate?:ReportingRate) {
  const target = targetForMonth(month);
  const unavailable=(reason:string)=>({target,profitUsd:null,gap:null,reason});
  if (!summary || !period || !Number.isFinite(Date.parse(period.from)) || !Number.isFinite(Date.parse(period.to)) || Date.parse(period.from)!==Date.parse(month+"-01T00:00:00+08:00") || malaysiaMonth(new Date(period.to))!==month || Date.parse(period.to)<Date.parse(period.from) || !Number.isFinite(summary.transaction_count) || summary.transaction_count<=0) return unavailable("No verified current-month ledger data.");
  if (summary.unresolved_fx_count!==0 || summary.unreconciled_count!==0 || summary.review_needed_count!==0) return unavailable("Reconcile finance exceptions before assessing progress.");
  if(!Number.isFinite(summary.operating_profit_estimate)) return unavailable("Profit estimate unavailable.");
  const converted=summary.base_currency!=="USD";
  if(converted&&(!rate||!Number.isFinite(rate.baseUnitsPerUsd)||rate.baseUnitsPerUsd<=0||!rate.source.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(rate.date)||!Number.isFinite(Date.parse(rate.date))||!rate.date.startsWith(month)||rate.date>new Date(Date.parse(period.to)+28800000).toISOString().slice(0,10))) return unavailable("Ledger is in "+summary.base_currency+". Enter a sourced current-month reporting rate for a USD planning estimate.");
  const profitUsd=summary.operating_profit_estimate/(converted?rate!.baseUnitsPerUsd:1);
  if(!Number.isFinite(profitUsd)) return unavailable("Profit estimate unavailable.");
  return {target,profitUsd,gap:target===null?null:Math.max(0,target-profitUsd),reason:converted?"USD planning translation at the operator-entered rate ("+rate!.source+", "+rate!.date+"); not a reconciled USD ledger or verified net income.":"Reconciled ledger estimate only; confirm all external expenses and income are included."};
}
