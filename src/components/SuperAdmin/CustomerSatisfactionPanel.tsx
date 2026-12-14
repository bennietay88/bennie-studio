import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {useAuth} from "../../contexts/AuthContext";
type Metric={kind:string;responses:number;satisfied:number;average:number|null;needs_review:number;csat_percent:number|null};
type Review={id:string;source_kind:string;source_id:string;rating:number;feedback:string;submitted_at:string};
export function CustomerSatisfactionPanel(){
 const {profile}=useAuth();
 const [data,setData]=React.useState<{summary:Metric[];needsReview:Review[]}|null>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false);
 const headers=async()=>{const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");return {Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};};
 const load=async()=>{setBusy(true);setError("");try{const r=await fetch("/api/admin/customer-satisfaction",{headers:await headers(),cache:"no-store"});const p=await r.json();if(!r.ok)throw Error(p.error);setData(p);}catch(e:any){setData(null);setError(e.message||"Feedback unavailable");}finally{setBusy(false);}};
 React.useEffect(()=>{if(profile?.role==="super_admin")void load();},[profile?.role]);
 if(profile?.role!=="super_admin")return null;
 const review=async(id:string)=>{if(!window.confirm("Confirm you reviewed the feedback and recorded any needed support or project follow-up. This does not contact the customer."))return;
  setBusy(true);try{const r=await fetch("/api/admin/customer-satisfaction/"+id+"/review",{method:"POST",headers:await headers(),body:JSON.stringify({confirm:true})});const p=await r.json();if(!r.ok)throw Error(p.error);await load();}catch(e:any){setError(e.message);setBusy(false);}};
 return <section className="space-y-3 rounded-xl border p-4" aria-label="Customer satisfaction results"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Customer satisfaction</h2><Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh feedback</Button></div>
 <p className="text-sm text-slate-500">All-time recorded responses. CSAT = ratings 4–5 ÷ all ratings. No response is not a zero rating; sandbox project feedback is excluded. Survey response rate is not inferred from page views.</p>
 {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
 <div className="grid gap-3 sm:grid-cols-2">{data?.summary.map(m=><div key={m.kind} className="rounded-lg border p-3"><h3 className="font-semibold">{m.kind==="support_ticket"?"Support resolution":"Custom website handover"}</h3><p className="my-2 text-2xl font-semibold">{m.csat_percent===null?"No responses yet":m.csat_percent+"% CSAT"}</p><p className="text-sm">{m.responses} responses · Average {m.average??"—"}/5 · {m.needs_review} require review</p></div>)}</div>
 {data&&<><h3 className="font-semibold">Ratings 1–3 requiring follow-up</h3>{data.needsReview.length===0?<p className="text-sm text-slate-500">No unreviewed low ratings.</p>:data.needsReview.map(r=><article className="space-y-2 rounded-lg border p-3" key={r.id}><p className="font-semibold">{r.rating}/5 · {r.source_kind==="support_ticket"?"Support ticket":"Custom project"}</p><p className="text-xs break-all text-slate-500">Record {r.source_id} · {new Date(r.submitted_at).toLocaleString()}</p><p className="whitespace-pre-wrap break-words text-sm">{r.feedback||"No written feedback."}</p><Button variant="outline" disabled={busy} onClick={()=>void review(r.id)}>Mark reviewed</Button></article>)}<p className="text-xs text-slate-500">Showing up to 50 oldest unreviewed low ratings; totals above cover all saved responses.</p></>}
 </section>;
}
