import React from "react";
import { Activity, ArrowUpRight, CalendarClock, Eye, RefreshCw, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

type VisitorRow = {
  prospect_id:string; name:string; industry?:string; location?:string; contact_email?:string;
  outreach_status?:string; next_follow_up_at?:string; design_preview_url?:string;
  unique_visitors:number; total_visits:number; pricing_clicks:number; demo_clicks:number;
  website_opens:number; first_seen_at:string; last_seen_at:string;
  last_event_type?:string; last_event_at?:string; last_path?:string;
  follow_up_task_id?:string; follow_up_task_due_at?:string;
};
type Props = { onOpenProspect: (prospect:VisitorRow) => void };
const when = (value?:string) => value ? new Date(value).toLocaleString() : "—";

export function PreviewVisitorsPanel({onOpenProspect}:Props) {
  const [rows,setRows]=React.useState<VisitorRow[]>([]);
  const [total,setTotal]=React.useState(0);
  const [loading,setLoading]=React.useState(false);
  const [query,setQuery]=React.useState("");
  const [offset,setOffset]=React.useState(0);
  const [busyId,setBusyId]=React.useState("");
  const [lastError,setLastError]=React.useState("");
  const load=React.useCallback(async()=>{
    setLoading(true);setLastError("");
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)throw new Error("Admin session expired. Sign in again.");
      const params=new URLSearchParams({limit:"50",offset:String(offset),q:query});
      const response=await fetch("/api/admin/prospect-preview-visitors?"+params.toString(),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Preview visitors could not be loaded.");
      setRows(Array.isArray(payload.visitors)?payload.visitors:[]);
      setTotal(Number(payload.total)||0);
    }catch(error:any){setLastError(error?.message||"Preview visitors could not be loaded.");}
    finally{setLoading(false);}
  },[query,offset]);
  React.useEffect(()=>{void load();},[load]);
  const createFollowUp=async(row:VisitorRow)=>{
    if(busyId)return;
    setBusyId(row.prospect_id);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)throw new Error("Admin session expired. Sign in again.");
      const response=await fetch("/api/admin/prospects/"+encodeURIComponent(row.prospect_id)+"/preview-follow-up",{
        method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:"{}"
      });
      const payload=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(payload.error||"Follow-up task could not be created.");
      toast.success("Preview visitor follow-up task saved. No email was sent.");
      await load();
    }catch(error:any){toast.error(error?.message||"Follow-up task could not be created.");}
    finally{setBusyId("");}
  };
  return (
    <Card className="overflow-hidden rounded-3xl border-indigo-100 shadow-sm">
      <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-white sm:flex-row sm:items-center sm:justify-between">
        <div><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5 text-indigo-600"/>Preview Visitors & Prospects</CardTitle><p className="mt-1 text-sm text-slate-500">One prospect per row, with repeat sessions and meaningful preview actions. A visit creates visibility, not an automatic email.</p></div>
        <div className="flex items-center gap-2"><Badge variant="outline">{total} prospects</Badge><Button type="button" size="sm" variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className={"mr-1 h-3.5 w-3.5 "+(loading?"animate-spin":"")}/>Refresh</Button></div>
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        <input aria-label="Search preview visitors" value={query} onChange={event=>{setQuery(event.target.value);setOffset(0);}} placeholder="Search business, niche, location or email" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"/>
        {lastError&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{lastError}</p>}
        {loading&&!rows.length?<p className="py-8 text-center text-sm text-slate-500">Loading preview visitors…</p>:!rows.length?<p className="py-8 text-center text-sm text-slate-500">No prospect preview visits have been recorded yet. Staff inspections are excluded.</p>:(
          <div className="divide-y divide-slate-100">
            {rows.map(row=><div key={row.prospect_id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(180px,.8fr)_auto] lg:items-center">
              <div className="min-w-0">
                <button type="button" className="truncate text-left text-sm font-black text-slate-950 hover:text-indigo-700" onClick={()=>onOpenProspect(row)}>{row.name}</button>
                <p className="mt-1 text-xs font-semibold text-slate-500">{[row.industry,row.location].filter(Boolean).join(" · ")||"Prospect"}{row.contact_email?" · "+row.contact_email:""}</p>
                <p className="mt-1 text-xs text-slate-500">Last visit {when(row.last_seen_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline"><Eye className="mr-1 h-3 w-3"/>{row.total_visits} views · {row.unique_visitors} sessions</Badge>
                {row.pricing_clicks>0&&<Badge className="bg-amber-50 text-amber-800"><MousePointerClick className="mr-1 h-3 w-3"/>{row.pricing_clicks} pricing clicks</Badge>}
                {row.demo_clicks>0&&<Badge className="bg-indigo-50 text-indigo-700">{row.demo_clicks} demo clicks</Badge>}
                {row.website_opens>0&&<Badge variant="outline">{row.website_opens} site opens</Badge>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={()=>onOpenProspect(row)}>Open CRM <ArrowUpRight className="ml-1 h-3.5 w-3.5"/></Button>
                <Button size="sm" disabled={busyId===row.prospect_id||Boolean(row.follow_up_task_id)} onClick={()=>void createFollowUp(row)}>
                  <CalendarClock className="mr-1 h-3.5 w-3.5"/>{busyId===row.prospect_id?"Saving…":row.follow_up_task_id?"Follow-up queued":"Create follow-up"}
                </Button>
              </div>
            </div>)}
          </div>
        )}
        {total>50&&<div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">Showing {offset+1}–{Math.min(offset+rows.length,total)} of {total} prospects with preview activity</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={loading||offset===0} onClick={()=>setOffset(value=>Math.max(0,value-50))}>Previous</Button>
            <Button size="sm" variant="outline" disabled={loading||offset+rows.length>=total} onClick={()=>setOffset(value=>value+50)}>Next</Button>
          </div>
        </div>}
      </CardContent>
    </Card>
  );
}
