import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
function download(name:string,content:string,type="text/plain"){
 const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
const safeCsv=(v:unknown)=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function LocalReportingTools(){
 const [records,setRecords]=React.useState<any[]>([]),[total,setTotal]=React.useState<number|null>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false);
 const [business,setBusiness]=React.useState(""),[goal,setGoal]=React.useState(""),[scope,setScope]=React.useState(""),[setup,setSetup]=React.useState(""),[monthly,setMonthly]=React.useState(""),[currency,setCurrency]=React.useState("USD"),[notes,setNotes]=React.useState("");
 async function refresh(){
  setBusy(true);setError("");
  try{
   const {data,error,count}=await supabase.from("async_jobs").select("id,status,created_at,completed_at,execution_policy",{count:"exact"}).eq("execution_policy","local_only").order("created_at",{ascending:false}).limit(500);
   if(error)throw Error("Audit history unavailable.");
   setRecords(data||[]);setTotal(count);
  }catch(e){setError(e instanceof Error?e.message:"Report unavailable.");setRecords([]);setTotal(null);}finally{setBusy(false);}
 }
 const report=["# "+(business.trim()||"Website project"),"## Objective",goal.trim(),"## Proposed scope",scope.trim(),"## Pricing (draft; review before issuing)",setup.trim()?"Setup: "+currency+" "+setup.trim():"Setup: To be confirmed",monthly.trim()?"Monthly: "+currency+" "+monthly.trim():"Monthly: To be confirmed","## Assumptions and next steps",notes.trim(),"Prepared by Bennie Studio. Draft for review; not a binding quotation."].join("\n\n");
 const contentBrief=["# Content brief for "+(business.trim()||"Business"),"## Intended audience and objective",goal.trim(),"## Topics and services",scope.trim(),"## Evidence and claims to verify",notes.trim(),"## Production checklist","- Confirm factual claims and sources","- Draft the page, article or social post","- Review CTA, titles, accessibility and links","- Obtain approval before publishing"].join("\n\n");
 return <section className="space-y-5"><header><h1 className="text-3xl font-semibold">Local reports & preparation</h1><p className="text-sm text-muted-foreground">Prepare and export work on this device. No AI generation, publishing or sending is triggered here.</p></header>
 <div className="rounded-xl border p-4 space-y-3"><h2 className="font-semibold">Internal audit processing history</h2><Button variant="outline" disabled={busy} onClick={()=>void refresh()}>Load audit history</Button>{error&&<p role="alert" className="text-red-600">{error}</p>}{total!==null&&<><p className="text-sm">Showing {records.length} of {total} records (latest 500 maximum).</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{["queued","processing","completed","failed"].map(k=><div key={k} className="rounded border p-3"><p>{k}</p><strong>{records.filter(r=>r.status===k).length}</strong></div>)}</div><Button variant="outline" onClick={()=>download("local-audit-history.csv",["id,status,created_at,completed_at,execution_policy",...records.map(r=>[r.id,r.status,r.created_at,r.completed_at,r.execution_policy].map(safeCsv).join(","))].join("\n"),"text/csv")}>Export displayed audit history</Button></>}</div>
 <div className="rounded-xl border p-4 space-y-3"><h2 className="font-semibold">Proposal and marketing brief builder</h2><p className="text-sm text-muted-foreground">Enter verified details. Generate an editable draft locally and review it before sharing.</p>
 <label className="block text-sm">Business<input className="block w-full rounded border p-2" value={business} onChange={e=>setBusiness(e.target.value)}/></label>
 <label className="block text-sm">Objective / audience<textarea className="block w-full rounded border p-2" value={goal} onChange={e=>setGoal(e.target.value)}/></label>
 <label className="block text-sm">Scope / services / topics<textarea className="block w-full rounded border p-2" value={scope} onChange={e=>setScope(e.target.value)}/></label>
 <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">Currency<select className="block w-full rounded border p-2" value={currency} onChange={e=>setCurrency(e.target.value)}>{["USD","MYR","GBP","EUR","SGD"].map(c=><option key={c}>{c}</option>)}</select></label><label className="text-sm">Setup price<input className="block w-full rounded border p-2" value={setup} onChange={e=>setSetup(e.target.value)}/></label><label className="text-sm">Monthly price<input className="block w-full rounded border p-2" value={monthly} onChange={e=>setMonthly(e.target.value)}/></label></div>
 <label className="block text-sm">Verified evidence, assumptions and next steps<textarea className="block w-full rounded border p-2" value={notes} onChange={e=>setNotes(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2"><Button disabled={!business.trim()||!scope.trim()} onClick={()=>download("website-proposal-draft.md",report)}>Export proposal draft</Button><Button variant="outline" disabled={!business.trim()||!goal.trim()} onClick={()=>download("marketing-content-brief.md",contentBrief)}>Export content brief</Button></div>
 <details><summary className="cursor-pointer text-sm">Preview proposal draft</summary><pre className="mt-2 whitespace-pre-wrap text-sm">{report}</pre></details></div>
 </section>;
}
