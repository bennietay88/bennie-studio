import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "../ui/dialog";
import { Input } from "../ui/input";
type Lead={id:string;name:string;email:string;phone?:string;message?:string;source?:string;sourcePage?:string;businessName?:string;websiteUrl?:string;createdAt:string;status:string;directReplyEligible:boolean;isReviewRequest:boolean;submittedDetails:Array<{label:string;value:string}>};
type Review={delivery:string;jobStatus:string;taskStatus:string|null;dueAt:string|null;notes:string;providerIdRecorded:boolean;reportUrl:string|null};
type Mail={id:string;direction:string;subject:string;text:string;status:string;delivery?:string;providerId?:string;createdAt:string;acceptedAt?:string;customerRequestMail?:boolean};
async function request(leadId:string,action:string,body?:Record<string,unknown>){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again to access enquiry email.");
 const res=await fetch("/api/admin/leads/"+encodeURIComponent(leadId)+"/"+action,{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const result=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(result.error||"Email request could not be verified.");
 return result;
}
export function LeadEnquiryDetail({lead,onClose,onAccepted}:{lead:Lead;onClose:()=>void;onAccepted:()=>void}){
 const [review,setReview]=useState<Review|null>(null);
 const [reviewError,setReviewError]=useState("");
 const [reviewLoading,setReviewLoading]=useState(lead.isReviewRequest);
 const [subject,setSubject]=useState("Re: Your Bennie Studio enquiry");
 const [text,setText]=useState("");
 const [messages,setMessages]=useState<Mail[]>([]);
 const [loading,setLoading]=useState(lead.directReplyEligible&&Boolean(lead.email));
 const [historyError,setHistoryError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [blocked,setBlocked]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const [receiptIds,setReceiptIds]=useState<Record<string,string>>({});
 const sending=useRef(false);
 const requestId=useRef<string|null>(null);
 const eligible=lead.directReplyEligible&&Boolean(lead.email)&&!["lost","closed"].includes(lead.status);
 const uncertain=messages.some(m=>m.customerRequestMail&&m.status==="sending");
 const refresh=async()=>{setLoading(true);setHistoryError("");try{const result=await request(lead.id,"mail");if(!Array.isArray(result.messages))throw Error("Email history unavailable.");setMessages(result.messages);}catch(e){setHistoryError(e instanceof Error?e.message:"Email history unavailable.");}finally{setLoading(false);}};
 useEffect(()=>{if(lead.directReplyEligible&&lead.email)void refresh();},[lead.id]);
 const loadReview=async()=>{setReviewLoading(true);setReviewError("");try{const result=await request(lead.id,"review");if(!result.review)throw Error("Review details unavailable.");setReview(result.review);}catch(e){setReviewError(e instanceof Error?e.message:"Review details unavailable.");}finally{setReviewLoading(false);}};
 useEffect(()=>{if(lead.isReviewRequest)void loadReview();},[lead.id,lead.isReviewRequest]);
 const reconcile=async(message:Mail)=>{
  const receiptId=(receiptIds[message.id]??message.providerId??"").trim();
  if(sending.current||!receiptId)return;
  sending.current=true;setBusy(true);setNotice("");
  try{const result=await request(lead.id,"reconcile",{messageId:message.id,providerId:receiptId});if(result.status!=="accepted")throw Error("Provider receipt not verified.");setNotice("Provider receipt verified and recorded. Review history before another reply.");setBlocked(false);setConfirmed(false);requestId.current=null;await refresh();onAccepted();}catch(e){setNotice(e instanceof Error?e.message:"Receipt verification failed.");}finally{sending.current=false;setBusy(false);}
 };
 const send=async()=>{
  if(sending.current||!eligible||!confirmed||!subject.trim()||!text.trim()||loading||historyError||uncertain||blocked)return;
  sending.current=true;setBusy(true);setNotice("");
  try{
   requestId.current??=crypto.randomUUID();
   const result=await request(lead.id,"send",{kind:"reply",requestId:requestId.current,subject:subject.trim(),text:text.trim(),confirm:"SEND CUSTOMER RESPONSE"});
   if(result.status!=="accepted"||!result.providerId)throw Error("Provider acceptance could not be verified.");
   setNotice("Email accepted by provider and recorded. Inbox delivery is not yet confirmed.");setText("");setConfirmed(false);requestId.current=null;await refresh();onAccepted();
  }catch(e){setBlocked(true);setConfirmed(false);setNotice((e instanceof Error?e.message:"Email outcome could not be verified.")+" Check email history before attempting another send.");await refresh();}
  finally{sending.current=false;setBusy(false);}
 };
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent showCloseButton={false} className="max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto">
  <DialogTitle>{lead.businessName||lead.name}</DialogTitle><DialogDescription>Full enquiry and personal email response</DialogDescription>
  <dl className="grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-2">
   <div><dt className="font-semibold">Contact</dt><dd className="break-words">{lead.name}</dd></div>
   <div><dt className="font-semibold">Email</dt><dd className="break-all">{lead.email||"Not provided"}</dd></div>
   <div><dt className="font-semibold">Phone</dt><dd>{lead.phone||"Not provided"}</dd></div>
   <div><dt className="font-semibold">Received</dt><dd>{new Date(lead.createdAt).toLocaleString()}</dd></div>
   <div><dt className="font-semibold">Website</dt><dd className="break-all">{lead.websiteUrl||"Not provided"}</dd></div>
   <div><dt className="font-semibold">Source</dt><dd className="break-all">{lead.source||"Unknown"} {(lead.sourcePage||"").split("?")[0]}</dd></div>
   {lead.submittedDetails.map(({label,value})=><div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>)}
  </dl>
  <section><h3 className="mb-2 font-semibold">Original enquiry</h3><p className="whitespace-pre-wrap break-words rounded-xl border bg-slate-50 p-4 text-sm dark:bg-slate-900">{lead.message||"No message supplied."}</p></section>
  {lead.isReviewRequest&&<section className="space-y-3 rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Requested website review</h3><Button type="button" size="sm" variant="outline" disabled={reviewLoading} onClick={()=>void loadReview()}>Refresh review status</Button></div>
   {reviewLoading?<p role="status" className="text-sm">Loading review details…</p>:reviewError?<p role="alert" className="text-sm text-rose-600">{reviewError}</p>:review&&<><dl className="grid gap-2 text-sm sm:grid-cols-2"><div><dt className="font-semibold">Report generation</dt><dd>{review.jobStatus}</dd></div><div><dt className="font-semibold">Email submission</dt><dd>{review.delivery}</dd></div><div><dt className="font-semibold">Delivery task</dt><dd>{review.taskStatus||"Not recorded"}</dd></div><div><dt className="font-semibold">Provider receipt recorded</dt><dd>{review.providerIdRecorded?"Yes":"No"}</dd></div>{review.dueAt&&<div><dt className="font-semibold">Due</dt><dd>{new Date(review.dueAt).toLocaleString()}</dd></div>}</dl>{review.notes&&<p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-900">{review.notes}</p>}{review.reportUrl?<a href={review.reportUrl} target="_blank" rel="noreferrer" className="inline-flex rounded-lg border px-3 py-2 text-sm font-semibold text-indigo-600">Open existing report</a>:<p className="text-sm text-slate-600">No verified report link is available yet.</p>}{review.taskStatus==="open"&&<p className="text-sm font-medium text-amber-700">Report submission is unresolved. Use the Local Customer Workspace's requested-review repair flow after checking provider history. A personal email reply does not complete report delivery.</p>}</>}
  </section>}
  {lead.directReplyEligible&&lead.email?<section className="space-y-2"><div className="flex items-center justify-between"><h3 className="font-semibold">Email history</h3><Button type="button" variant="outline" size="sm" onClick={()=>void refresh()} disabled={loading||busy}>Refresh history</Button></div>
   {loading?<p role="status" className="text-sm">Loading email history…</p>:historyError?<p role="alert" className="text-sm text-rose-600">{historyError}</p>:messages.length===0?<p className="text-sm text-slate-500">No email history recorded.</p>:<div className="max-h-72 space-y-2 overflow-y-auto">{messages.map(m=><details className="rounded-lg border p-3 text-sm" key={m.id}><summary className="cursor-pointer break-words font-medium">{m.direction==="inbound"?"Received":"Sent"} · {m.subject||"(No subject)"} · {m.delivery||m.status}</summary><p className="mt-2 text-xs text-slate-500">{new Date(m.createdAt).toLocaleString()}</p><p className="mt-2 whitespace-pre-wrap break-words">{m.text}</p>{m.providerId&&<p className="mt-2 break-all text-xs">Provider receipt: {m.providerId}</p>}</details>)}</div>}
   {uncertain&&<div className="space-y-3 rounded-lg border border-amber-300 p-3"><p role="alert" className="text-sm text-amber-700">An unresolved email attempt exists. Find the exact message in Resend and verify its provider receipt before sending again.</p>{messages.filter(m=>m.customerRequestMail&&m.status==="sending").map(m=><div key={m.id} className="space-y-2"><label className="block text-sm">Provider receipt for {m.subject}<Input value={receiptIds[m.id]??m.providerId??""} onChange={e=>setReceiptIds(current=>({...current,[m.id]:e.target.value}))} disabled={busy}/></label><Button type="button" variant="outline" disabled={busy||!(receiptIds[m.id]??m.providerId??"").trim()} onClick={()=>{const value=receiptIds[m.id]??m.providerId??"";void reconcile({...m,providerId:value});}}>Verify receipt</Button></div>)}</div>}
  </section>:null}
  {eligible?<section className="space-y-3 rounded-xl border p-4"><h3 className="font-semibold">Reply by email</h3><p className="break-all text-sm">To: {lead.email}</p>
   <label className="block space-y-1 text-sm font-medium">Subject<Input value={subject} maxLength={160} onChange={e=>{setSubject(e.target.value);setConfirmed(false);}} disabled={busy||blocked}/></label>
   <label className="block space-y-1 text-sm font-medium">Message<textarea className="min-h-40 w-full rounded-md border bg-transparent p-3" value={text} maxLength={12000} onChange={e=>{setText(e.target.value);setConfirmed(false);}} disabled={busy||blocked}/></label>
   <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy||blocked||uncertain||Boolean(historyError)}/> I have reviewed the recipient and message and authorize this personal reply.</label>
   <Button type="button" disabled={busy||blocked||!confirmed||!subject.trim()||!text.trim()||loading||Boolean(historyError)||uncertain} onClick={()=>void send()}>{busy?"Sending…":"Send reply"}</Button>
   {notice&&<p role="status" className="break-words text-sm">{notice}</p>}
  </section>:<p className="rounded-lg border p-3 text-sm">Direct email is unavailable for closed enquiries, missing email addresses or records without verified studio intake evidence. Contact details and original enquiry remain accessible.</p>}
  <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Close</Button>
 </DialogContent></Dialog>;
}
