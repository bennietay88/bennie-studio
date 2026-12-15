/** USD targets explicitly set for the December/January commercial plan. */
export function targetForMonth(month: string): number | null {
  return month === "2026-12" ? 2000 : month === "2027-01" ? 5000 : null;
}
export function malaysiaMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).formatToParts(now);
  return parts.find(p=>p.type==="year")?.value+"-"+parts.find(p=>p.type==="month")?.value;
}
export type GoalSummary = { base_currency: string; operating_profit_estimate: number; transaction_count: number; unresolved_fx_count: number; unreconciled_count: number; review_needed_count: number };
export function getGoalState(summary: GoalSummary | null, period: {from:string;to:string}|null, month: string) {
  const target = targetForMonth(month);
  if (!summary || !period || period.from.slice(0,10)!==month+"-01" || !period.to.startsWith(month) || !Number.isFinite(summary.transaction_count) || summary.transaction_count<=0) return {target,profitUsd:null,gap:null,reason:"No verified current-month ledger data."};
  if (summary.unresolved_fx_count!==0 || summary.unreconciled_count!==0 || summary.review_needed_count!==0) return {target,profitUsd:null,gap:null,reason:"Reconcile finance exceptions before assessing progress."};
  if(summary.base_currency!=="USD") return {target,profitUsd:null,gap:null,reason:"Ledger is in "+summary.base_currency+". A trusted USD conversion is required."};
  if(!Number.isFinite(summary.operating_profit_estimate)) return {target,profitUsd:null,gap:null,reason:"Profit estimate unavailable."};
  return {target,profitUsd:summary.operating_profit_estimate,gap:target===null?null:Math.max(0,target-summary.operating_profit_estimate),reason:"Reconciled ledger estimate only; confirm all external expenses and income are included."};
}
