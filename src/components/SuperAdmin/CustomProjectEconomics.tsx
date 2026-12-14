import React from "react";
import {supabase} from "../../lib/supabase";
import {Button} from "../ui/button";
import {Input} from "../ui/input";
import {Textarea} from "../ui/textarea";
import {parseProjectCosts,projectCostSummary,type ProjectCosts} from "../../lib/customProjectEconomics";
type Form={planned_minutes:string;actual_minutes:string;hourly_cost_minor:string;planned_direct_minor:string;actual_direct_minor:string;actual_costs_complete:boolean;evidence:string};
const empty:Form={planned_minutes:"",actual_minutes:"",hourly_cost_minor:"",planned_direct_minor:"",actual_direct_minor:"",actual_costs_complete:false,evidence:""};
type Snapshot={quoteMinor:number;latest:(ProjectCosts&{revision:number;recorded_at:string})|null;summary:ReturnType<typeof projectCostSummary>};
const money=(v:number|null)=>v===null?"Not recorded":new Intl.NumberFormat("en-MY",{style:"currency",currency:"MYR"}).format(v/100);
const parse=(s:string,scale:number)=>s.trim()===""?null:(scale===1?/^\d+$/:/^\d+(?:\.\d{1,2})?$/).test(s.trim())?Math.round(Number(s)*scale):NaN;
export function CustomProjectEconomics({proposalId}:{proposalId:string}){
 const [open,setOpen]=React.useState(false),[data,setData]=React.useState<Snapshot|null>(null),[form,setForm]=React.useState<Form>(empty),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[saved,setSaved]=React.useState(false);
 const url="/api/admin/custom-projects/"+encodeURIComponent(proposalId)+"/economics";
 const headers=async()=>{const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("Sign in again.");return {Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};};
 const receive=(p:Snapshot)=>{
  setData(p);const r=p.latest;
  setForm(r?{planned_minutes:r.planned_minutes===null?"":String(r.planned_minutes),actual_minutes:r.actual_minutes===null?"":String(r.actual_minutes),hourly_cost_minor:r.hourly_cost_minor===null?"":String(r.hourly_cost_minor/100),planned_direct_minor:r.planned_direct_minor===null?"":String(r.planned_direct_minor/100),actual_direct_minor:r.actual_direct_minor===null?"":String(r.actual_direct_minor/100),actual_costs_complete:r.actual_costs_complete,evidence:r.evidence}:empty);
 };
 const load=async()=>{setBusy(true);setError("");setSaved(false);try{const r=await fetch(url,{headers:await headers(),cache:"no-store"});const p=await r.json();if(!r.ok)throw Error(p.error);receive(p);}catch(e:any){setData(null);setError(e.message||"Cost evidence unavailable");}finally{setBusy(false);}};
 const input=parseProjectCosts({planned_minutes:parse(form.planned_minutes,1),actual_minutes:parse(form.actual_minutes,1),hourly_cost_minor:parse(form.hourly_cost_minor,100),planned_direct_minor:parse(form.planned_direct_minor,100),actual_direct_minor:parse(form.actual_direct_minor,100),actual_costs_complete:form.actual_costs_complete,evidence:form.evidence});
 const preview=data&&input?projectCostSummary(data.quoteMinor,input):data?.summary;
 const save=async()=>{if(!data||!input)return;if(!window.confirm("Record this cumulative cost revision? This does not post a finance transaction or change the customer quotation."))return;setBusy(true);setError("");setSaved(false);try{const r=await fetch(url,{method:"POST",headers:await headers(),body:JSON.stringify({expectedRevision:data.latest?.revision??0,costs:input,confirm:true})});const p=await r.json();if(!r.ok)throw Error(p.error||"Save unavailable");receive(p);setSaved(true);}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const importTime=async()=>{setBusy(true);setError("");setSaved(false);try{const r=await fetch("/api/admin/custom-projects/"+encodeURIComponent(proposalId)+"/production/time",{headers:await headers(),cache:"no-store"});const p=await r.json();if(!r.ok)throw Error(p.error||"Recorded time unavailable");if(!p.time?.complete||!Number.isSafeInteger(p.time.totalMinutes))throw Error("Record all seven production stages before importing actual labour minutes.");if(!window.confirm("Use "+p.time.totalMinutes+" recorded minutes as the actual time in this unsaved cost revision?"))return;setForm(f=>({...f,actual_minutes:String(p.time.totalMinutes),actual_costs_complete:false,evidence:(f.evidence+"\nProduction time revision "+p.timing.revision+" ("+p.timing.recorded_at+").").trim().slice(0,2000)}));}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const change=(key:keyof Form,value:string|boolean)=>{setSaved(false);setForm(f=>({...f,[key]:value}));};
 return <section className="mt-2 space-y-3 rounded-lg border p-3 text-sm" aria-label="Project cost and contribution">
 <Button variant="outline" size="sm" type="button" onClick={()=>{setOpen(v=>!v);if(!open)void load();}}>{open?"Hide":"Open"} project cost and margin</Button>
 {open&&<><p className="text-xs text-slate-500">Internal MYR estimates and cumulative actuals. Enter totals to date, not incremental entries. Blank is unknown; enter 0 only if evidenced. Quote-based contribution excludes processor fees, taxes, overhead and other unrecorded costs; it is not cash profit.</p>
 {error&&<p role="alert" className="text-rose-600">{error}</p>}{saved&&<p role="status">Cost revision saved.</p>}
 {data&&<><p className="font-semibold">Quoted project value: {money(data.quoteMinor)}</p><p className="text-xs">Last saved revision: {data.latest?.revision??"none"}{data.latest?" · "+new Date(data.latest.recorded_at).toLocaleString():""}</p>
 <div className="grid gap-2 sm:grid-cols-2">{([["planned_minutes","Planned delivery minutes"],["actual_minutes","Actual delivery minutes to date"],["hourly_cost_minor","Loaded labour cost (RM/hour)"],["planned_direct_minor","Planned direct costs (RM)"],["actual_direct_minor","Actual direct costs to date (RM)"]] as const).map(([key,label])=><label key={key} className="space-y-1"><span>{label}</span><Input type="number" min="0" step={key.endsWith("minutes")?"1":"0.01"} value={form[key]} onChange={e=>change(key,e.target.value)} placeholder="Unknown"/></label>)}</div>
 <Button type="button" variant="outline" size="sm" disabled={busy} onClick={()=>void importTime()}>Use complete recorded production minutes</Button><label className="flex items-start gap-2"><input type="checkbox" checked={form.actual_costs_complete} onChange={e=>change("actual_costs_complete",e.target.checked)}/>All actual direct and labour cost totals have been checked.</label>
 <Textarea aria-label="Cost evidence and basis" placeholder="Time log dates, receipts or approved estimate basis (no secrets or payment details)" maxLength={2000} value={form.evidence} onChange={e=>change("evidence",e.target.value)}/>
 {preview&&<div className="grid gap-2 sm:grid-cols-2">{[["Planned cost",money(preview.plannedCostMinor)],["Planned contribution",money(preview.plannedContributionMinor)],["Planned contribution %",preview.plannedMarginPercent===null?"Unknown":preview.plannedMarginPercent+"%"],["Recorded cost to date",money(preview.actualCostMinor)],["Quote less recorded costs",money(preview.quoteLessRecordedCostsMinor)]].map(([k,v])=><div className="rounded border p-2" key={k}><p className="text-xs text-slate-500">{k}</p><p className="font-semibold">{v}</p></div>)}</div>}
 <Button type="button" disabled={busy||!input} onClick={()=>void save()}>Save cost revision</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button></>}
 {!data&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>{busy?"Loading…":"Reload evidence"}</Button>}</>}
 </section>;
}
