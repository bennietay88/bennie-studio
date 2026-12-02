import React from "react";
import { supabase } from "../lib/supabase";
import { listCustomerAiRequests, getCustomerAiRequest, cancelCustomerAiRequest, type CustomerAiQueueStatus } from "../lib/customerAiQueueClient";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";

const labels:Record<CustomerAiQueueStatus["status"],string>={
 queued:"Queued",processing:"Processing",completed:"Completed",failed:"Failed",
 cancelled:"Cancelled",refund_pending:"Refund pending",expired:"Expired",
};
export function CustomerAiRequestHistory({userId}:{userId:string}){
 const [open,setOpen]=React.useState(false);
 const [rows,setRows]=React.useState<CustomerAiQueueStatus[]>([]);
 const [selected,setSelected]=React.useState<CustomerAiQueueStatus|null>(null);
 const [busy,setBusy]=React.useState(false);
 const [error,setError]=React.useState("");
 const request=React.useRef<AbortController|null>(null);
 const generation=React.useRef(0);
 React.useEffect(()=>()=>{generation.current++;request.current?.abort();},[userId]);
 const token=async()=>{
  const {data:{session}}=await supabase.auth.getSession();
  if(!session||session.user.id!==userId)throw Error("AUTH_REQUIRED");
  return session.access_token;
 };
 const perform=async(action:"list"|"view"|"cancel",id?:string)=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  const seq=++generation.current;setBusy(true);setError("");
  try{
   const accessToken=await token();
   if(action==="list"){
    const history=await listCustomerAiRequests(accessToken,controller.signal);
    if(seq===generation.current){setRows(history);setSelected(null);}
   }else if(id){
    const job=action==="cancel"?await cancelCustomerAiRequest(id,accessToken):await getCustomerAiRequest(id,accessToken,controller.signal);
    if(seq===generation.current){
     setRows(previous=>previous.map(row=>row.id===id?{...row,status:job.status,result:null}:row));
     setSelected(action==="view"?job:null);
    }
   }
  }catch(e){if(seq===generation.current&&!controller.signal.aborted){setError(action==="cancel"?"The request could not be cancelled. It may have started. Refresh its status.":"Unable to retrieve AI requests. Try refreshing.");}}
  finally{if(seq===generation.current)setBusy(false);}
 };
 const close=()=>{generation.current++;request.current?.abort();setOpen(false);setRows([]);setSelected(null);setError("");setBusy(false);};
 return <Card className="max-w-2xl mt-8 rounded-3xl">
  <CardHeader><CardTitle>AI request history</CardTitle><CardDescription>Recover a recent background generation or cancel a request that has not started. Results are available for a limited time.</CardDescription></CardHeader>
  <CardContent className="space-y-3">
   {!open?<Button variant="outline" onClick={()=>{setOpen(true);void perform("list");}}>Open request history</Button>:<>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void perform("list")}>Refresh requests</Button><Button variant="ghost" onClick={close}>Close</Button></div>
    {busy?<p role="status" className="text-sm">Checking requests…</p>:null}
    {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
    {!rows.length&&!busy&&!error?<p className="text-sm text-slate-500">No recent background AI requests.</p>:null}
    {rows.map(row=><div key={row.id} className="border rounded-xl p-3 space-y-2">
      <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{(row.featureKey||"AI generation").replaceAll("_"," ")}</strong><span className="text-sm">{labels[row.status]}</span></div>
      <p className="text-xs break-all text-slate-500">{row.id}</p>
      {row.createdAt?<p className="text-xs text-slate-500">{new Date(row.createdAt).toLocaleString()}</p>:null}
      <div className="flex flex-wrap gap-2">
       {row.status==="queued"?<Button variant="outline" size="sm" disabled={busy} onClick={()=>void perform("cancel",row.id)}>Cancel queued request</Button>:null}
       {row.status==="completed"?<Button variant="outline" size="sm" disabled={busy} onClick={()=>void perform("view",row.id)}>View result</Button>:null}
      </div>
     </div>)}
    {selected?.status==="completed"&&selected.result?<section aria-label="Recovered AI result"><h3 className="font-semibold mb-2">Recovered result</h3><pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border p-3 text-sm">{typeof selected.result.output==="string"?selected.result.output:JSON.stringify(selected.result.output,null,2)}</pre><Button className="mt-2" variant="ghost" onClick={()=>setSelected(null)}>Hide result</Button></section>:null}
   </>}
  </CardContent>
 </Card>;
}
