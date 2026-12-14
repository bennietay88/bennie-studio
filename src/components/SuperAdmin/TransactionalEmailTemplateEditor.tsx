
import React from "react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { transactionalDefinitions, transactionalKeys, validateTransactionalTemplate, renderTransactionalTemplate, demoTransactionalContext } from "../../lib/transactionalEmailTemplates";
import type { TransactionalKey, TransactionalTemplate } from "../../lib/transactionalEmailTemplates";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
type State = {draft:TransactionalTemplate|null;published:TransactionalTemplate|null;revision:string;updatedAt:string|null;updatedBy:string|null;history:{id:string;at:string;by:string;template:TransactionalTemplate}[]};
async function request(path="",method="GET",body?:unknown){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw new Error("Admin session expired");
  const response=await fetch("/api/admin/transactional-email-templates"+path,{method,headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||"Email template request failed");
  return result;
}
export default function TransactionalEmailTemplateEditor(){
  const [key,setKey]=React.useState<TransactionalKey>("onboarding");
  const [records,setRecords]=React.useState<Partial<Record<TransactionalKey,State>>>({});
  const [draft,setDraft]=React.useState<TransactionalTemplate>({...transactionalDefinitions.onboarding.defaults});
  const [busy,setBusy]=React.useState(false);
  const [loaded,setLoaded]=React.useState(false);
  const [mobile,setMobile]=React.useState(false);
  const definition=transactionalDefinitions[key], current=records[key];
  const valid=validateTransactionalTemplate(key,draft);
  const load=async()=>{
    setBusy(true);setLoaded(false);
    try{const result=await request();setRecords(result.templates);setDraft(result.templates[key]?.draft||result.templates[key]?.published||definition.defaults);setLoaded(true);}
    catch(e:any){toast.error(e.message);}finally{setBusy(false);}
  };
  React.useEffect(()=>{void load();},[]);
  const baseline=current?.draft||current?.published||definition.defaults;
  const dirty=JSON.stringify(draft)!==JSON.stringify(baseline);
  const select=(next:TransactionalKey)=>{
    if(dirty&&!window.confirm("Discard unsaved changes?"))return;
    setKey(next);setDraft(records[next]?.draft||records[next]?.published||transactionalDefinitions[next].defaults);
  };
  const save=async(action:string,versionId?:string)=>{
    if(!loaded||!current||busy)return;
    if(action!=="draft"&&!window.confirm("Apply this change to future emails? No email will be sent."))return;
    setBusy(true);
    try{const result=await request("/"+key,"PATCH",{action,revision:current.revision,template:draft,versionId});setRecords(old=>({...old,[key]:result.state}));setDraft(result.state.draft||result.state.published||definition.defaults);toast.success(action==="draft"?"Draft saved":"Published template updated");}
    catch(e:any){toast.error(e.message);}finally{setBusy(false);}
  };
  const test=async()=>{
    if(!valid||busy||!window.confirm("Send a test email to your signed-in admin address only?"))return;
    setBusy(true);
    try{await request("/"+key+"/test","POST",{template:draft});toast.success("Test accepted by email provider");}catch(e:any){toast.error(e.message);}finally{setBusy(false);}
  };
  const preview=valid?renderTransactionalTemplate(key,draft,demoTransactionalContext,"https://app.bennietay.com/"):null;
  return <Card className="mt-6 rounded-3xl"><CardHeader><CardTitle>Customer notification templates</CardTitle><p className="text-sm text-slate-500">Edit onboarding and other customer notifications. Save a draft, preview and publish when ready. Sales messages are in the Sales outreach tab.</p></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap gap-2">{transactionalKeys.map(id=><Button key={id} variant={id===key?"default":"outline"} disabled={busy} onClick={()=>select(id)}>{transactionalDefinitions[id].label}</Button>)}<Button variant="outline" disabled={busy} onClick={()=>{if(!dirty||window.confirm("Discard unsaved changes?"))void load();}}>Reload</Button></div>
      {!loaded?<p role="status">Templates unavailable or loading. Reload to try again.</p>:<div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        {(["subject","heading","body","cta"] as const).map(field=><label key={field} className="block text-sm font-medium">{({subject:"Subject",heading:"Heading",body:"Message",cta:"Button label"})[field]}{field==="body"?<Textarea value={draft[field]} disabled={busy} rows={6} maxLength={1200} onChange={e=>setDraft({...draft,[field]:e.target.value})}/>:<Input value={draft[field]} disabled={busy} maxLength={field==="subject"?160:field==="heading"?120:50} onChange={e=>setDraft({...draft,[field]:e.target.value})}/>}</label>)}
        <p className="text-xs text-slate-500">{draft.body.trim().split(/\s+/).filter(Boolean).length} words · Suggested: 20–50 words. Variables: {definition.variables.map(v=>"{{"+v+"}}").join(", ")}. Button destination and essential notice are protected.</p>
        {!valid&&<p role="alert" className="text-sm text-red-700">Complete all fields; use supported variables and no HTML or custom links.</p>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy||!valid} onClick={()=>void save("draft")}>Save draft</Button><Button disabled={busy||!valid} onClick={()=>void save("publish")}>Publish</Button><Button variant="outline" disabled={busy||!valid} onClick={()=>void test()}>Send test to me</Button><Button variant="outline" disabled={busy} onClick={()=>void save("reset")}>Restore default</Button></div>
        <p className="text-xs text-slate-500">{dirty?"Unsaved changes":current?.draft?"Saved draft (not live)":current?.published?"Published customization":"Default template"} · {current?.updatedAt?new Date(current.updatedAt).toLocaleString():"No changes yet"}</p>
        <details><summary className="cursor-pointer text-sm font-medium">Version history ({current?.history.length||0})</summary>{current?.history.map(v=><div key={v.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b py-2 text-xs"><span>{new Date(v.at).toLocaleString()} · {v.template.subject}<br/>Changed by {v.by}</span><Button size="sm" variant="outline" disabled={busy} onClick={()=>void save("rollback",v.id)}>Rollback</Button></div>)}</details>
      </div>
      <div className="min-w-0 space-y-3"><div className="flex items-center justify-between"><p className="text-sm font-medium">Preview · example data</p><Button variant="outline" size="sm" onClick={()=>setMobile(v=>!v)}>{mobile?"Desktop":"Mobile"}</Button></div>
      {preview?<><p className="break-words text-sm">Subject: {preview.subject}</p><iframe title="Email preview" sandbox="" srcDoc={preview.html} className="mx-auto block h-[420px] max-w-full rounded-xl border bg-white" style={{width:mobile?320:"100%"}}/></>:<p className="text-sm text-slate-500">Fix validation errors to preview.</p>}</div>
      </div>}
    </CardContent></Card>;
}
