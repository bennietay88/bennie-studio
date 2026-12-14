import React from "react";
import {supabase} from "../lib/supabase";
import {Button} from "./ui/button";
import {Input} from "./ui/input";
import {Textarea} from "./ui/textarea";

export function SatisfactionForm({ticketId,proposalToken}:{ticketId?:string;proposalToken?:string}){
 const [rating,setRating]=React.useState(0),[feedback,setFeedback]=React.useState(""),[email,setEmail]=React.useState(""),[submitted,setSubmitted]=React.useState(false),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[eligible,setEligible]=React.useState(!ticketId);
 const url=ticketId?"/api/customer/support/"+encodeURIComponent(ticketId)+"/satisfaction":"/api/public/custom-projects/"+encodeURIComponent(proposalToken||"")+"/satisfaction";
 const headers=async()=>{if(!ticketId)return {"Content-Type":"application/json"};const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");return {"Content-Type":"application/json",Authorization:"Bearer "+session.access_token};};
 React.useEffect(()=>{if(!ticketId)return;let active=true;
  (async()=>{const r=await fetch(url,{headers:await headers(),cache:"no-store"});const p=await r.json();if(!r.ok)throw Error(p.error||"Feedback unavailable");if(active){setEligible(p.eligible);setSubmitted(Boolean(p.response));}})().catch(e=>{if(active)setError(e.message);});return()=>{active=false;};
 },[ticketId,url]);
 const submit=async()=>{setBusy(true);setError("");try{const r=await fetch(url,{method:"POST",headers:await headers(),body:JSON.stringify({rating,feedback,email})});const p=await r.json();if(!r.ok)throw Error(p.error||"Feedback could not be saved");setSubmitted(true);}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 if(submitted)return <p role="status" className="rounded-xl border p-4 text-sm">Thank you. Your satisfaction feedback has been recorded.</p>;
 if(!eligible)return error?<p role="alert" className="text-sm">{error}</p>:null;
 return <section className="space-y-3 rounded-xl border bg-white p-4 text-slate-900" aria-label="Customer satisfaction">
  <h3 className="font-semibold">How satisfied are you with {ticketId?"our support":"your delivered website"}?</h3><p className="text-xs text-slate-500">Optional feedback. It does not change your payment or support entitlement.</p>
  <div className="flex flex-wrap gap-2" role="group" aria-label="Satisfaction rating">{[1,2,3,4,5].map(n=><Button type="button" key={n} variant={rating===n?"default":"outline"} aria-pressed={rating===n} aria-label={n+" out of 5"} onClick={()=>setRating(n)}>{n}</Button>)}</div>
  <p className="text-xs">1 = very dissatisfied · 5 = very satisfied</p>
  {!ticketId&&<Input type="email" aria-label="Email used for the proposal" placeholder="Confirm proposal email" value={email} onChange={e=>setEmail(e.target.value)}/>}
  <Textarea aria-label="Optional feedback" placeholder="What could we improve? Please do not include passwords or sensitive information." value={feedback} maxLength={1000} onChange={e=>setFeedback(e.target.value)}/>
  <Button type="button" disabled={busy||rating===0||(!ticketId&&!email.trim())} onClick={()=>void submit()}>{busy?"Saving…":"Submit feedback"}</Button>{error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
 </section>;
}
