import {EVIDENCE_REPLY_TEMPLATES} from "../../lib/evidenceReplyTemplates";
import {CUSTOM_PROJECT_OUTREACH_DRAFTS} from "../../lib/customProjectOutreachDrafts";
import React from "react";
import { PREVIEW_LED_POLICY, PREVIEW_LED_TEMPLATES, REVIEW_FIRST_POLICY, validReviewFirstOffsets } from "../../lib/previewLedOutreach";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES } from "../../lib/conciseProspectEmailTemplates";
import { REPLY_FIRST_TEMPLATES } from "../../lib/replyFirstOutreachTemplates";
import { Check, Copy, Eye, RefreshCw, RotateCcw, Save, Search, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import {
  getEditableProspectTemplate,
  PORTFOLIO_URL,
  PROSPECT_EMAIL_TEMPLATE_DEFINITIONS,
  renderProspectEmailTemplate,
  validateProspectEmailTemplate,
} from "../../lib/prospectOutreachTemplates";
import type { ProspectEmailTemplate, ProspectEmailTemplateKey, ProspectEmailOverrides } from "../../lib/prospectOutreachTemplates";
import { Link } from "react-router-dom";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const EXAMPLE = {
  first_name: "Alex",
  business_name: "Example Service Company",
  asset_url: "https://app.bennietay.com/p/s_a1B2c3D4e5F6g7H8i9J0",
  portfolio_url: PORTFOLIO_URL,
  specific_observation: "Your project photos are easy to find.",
  source_url: "https://www.facebook.com/example-service-company",
  industry: "landscaping",
};

async function requestTemplates(method: "GET" | "PATCH", payload?: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Admin session expired. Sign in again.");
  const response = await fetch("/api/admin/sales-automation/templates", {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Template request failed.");
  return result;
}

async function previewRequest(path:string){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw Error("Sign in again.");
 const r=await fetch(path,{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.error||"Actual prospect preview unavailable.");
 return data;
}
export function ProspectEmailTemplateEditor() {
  const [selected, setSelected] = React.useState<ProspectEmailTemplateKey>("intro");
  const [overrides, setOverrides] = React.useState<ProspectEmailOverrides>({});
  const [draft, setDraft] = React.useState<ProspectEmailTemplate>(
    getEditableProspectTemplate("intro"),
  );
  const [updatedAt, setUpdatedAt] = React.useState("");
  const [sequenceStatus, setSequenceStatus] = React.useState("");
  const [policy,setPolicy]=React.useState("");
  const [reviewDays,setReviewDays]=React.useState<number[]>([2,5,7]);
  const [loading, setLoading] = React.useState(true);
  const [loadError,setLoadError]=React.useState("");
  const [query,setQuery]=React.useState("");
  const [group,setGroup]=React.useState("all");
  const messageRef=React.useRef<HTMLTextAreaElement>(null);
  const editorRef=React.useRef<HTMLDivElement>(null);
  const [saving, setSaving] = React.useState(false);
  const [packBackup,setPackBackup]=React.useState<Record<string,unknown>|null>(null);
  const [packVersion,setPackVersion]=React.useState("");
  const [prospectQuery,setProspectQuery]=React.useState("");
  const [prospectResults,setProspectResults]=React.useState<Array<{id:string;name:string;industry:string|null}>>([]);
  const [actual,setActual]=React.useState<{context:import("../../lib/prospectOutreachTemplates").ProspectEmailContext;assets:{audit:string|null;design:string|null};eligibility:string;verifiedWebsite:boolean}|null>(null);
  const [actualBusy,setActualBusy]=React.useState(false);
  const [actualError,setActualError]=React.useState("");
  const [exampleIndustry, setExampleIndustry] = React.useState("training");
  const examples: Record<string, { industry: string; business_name: string; specific_observation: string }> = {
    training: { industry: "Vocational training provider", business_name: "Example Training", specific_observation: "Course dates are listed on a separate page." },
    landscaping: { industry: "Landscaping", business_name: "Example Landscapes", specific_observation: "Your project photos are easy to find." },
    dental: { industry: "Dental clinic", business_name: "Example Dental", specific_observation: "Your treatment pages list appointment contact details." },
    accounting: { industry: "Accounting", business_name: "Example Accounting", specific_observation: "Your service pages describe tax and bookkeeping support." },
    general: { industry: "", business_name: "Example Business", specific_observation: "Your business directory entry lists several services." },
  };
  const example = { ...EXAMPLE, ...examples[exampleIndustry], recommended_improvement:"making the enquiry process clearer for customers" };

  const definition = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.id === selected)!;
  const saved = getEditableProspectTemplate(selected, overrides);
  const modified = draft.subject !== saved.subject || draft.body !== saved.body;
  const problem = validateProspectEmailTemplate(selected, draft);
  const isCustomized = Boolean(overrides[selected]);

  const preview = React.useMemo(() => problem ? {subject:draft.subject,body_text:draft.body} : renderProspectEmailTemplate(selected, example, {
    ...overrides,
    [selected]: draft,
  }), [selected, draft, overrides, exampleIndustry, problem]);

  const actualPreview=actual?problem?{subject:draft.subject,body_text:draft.body}:renderProspectEmailTemplate(selected,{...actual.context,asset_url:((selected.includes("audit")||selected.includes("report"))?actual.assets.audit:actual.assets.design)||undefined},{...overrides,[selected]:draft}):null;
  async function searchActual(){
    setActualBusy(true);setActualError("");setActual(null);setProspectResults([]);
    try{const r=await previewRequest("/api/admin/sales-automation/template-prospects?q="+encodeURIComponent(prospectQuery));setProspectResults(r.prospects||[]);}
    catch(e){setActualError(e instanceof Error?e.message:"Search unavailable");}finally{setActualBusy(false);}
  }
  async function loadActual(id:string){
    setActualBusy(true);setActualError("");setActual(null);
    try{setActual(await previewRequest("/api/admin/sales-automation/template-context/"+encodeURIComponent(id)));}
    catch(e){setActualError(e instanceof Error?e.message:"Preview unavailable");}finally{setActualBusy(false);}
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setLoadError("");setUpdatedAt("");
    try {
      const data = await requestTemplates("GET");
      setOverrides(data.overrides || {});
      setPackBackup(data.evidencePackBackup||null);setPackVersion(data.evidencePackVersion||"");
      setUpdatedAt(data.updatedAt || "");
      setSequenceStatus(data.status || "");
      setPolicy(data.outreachPolicy||"");
      setReviewDays(data.reviewFirstOffsets||[2,5,7]);
      setDraft(getEditableProspectTemplate(selected, data.overrides || {}));
    } catch (error: any) {
      setLoadError(error.message || "Unable to load templates.");
    } finally {
      setLoading(false);
    }
  }, [selected]);

  React.useEffect(() => { void refresh(); }, []); // Load once, not whenever the selected variant changes.

  const selectTemplate = (id: ProspectEmailTemplateKey) => {
    if (modified && !window.confirm("Discard unsaved template changes?")) return;
    setSelected(id);
    setDraft(getEditableProspectTemplate(id, overrides));
    if(window.matchMedia("(max-width: 1023px)").matches)editorRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
  };

  const save = async () => {
    if (problem) return toast.error(problem);
    if (!modified || !updatedAt) return;
    setSaving(true);
    try {
      const next = { ...overrides };
      // Resetting to the shipped version deletes the override rather than pinning it.
      if (draft.subject === definition.defaultTemplate.subject && draft.body === definition.defaultTemplate.body) {
        delete next[selected];
      } else next[selected] = { ...draft };
      const result = await requestTemplates("PATCH", { expectedUpdatedAt: updatedAt, overrides: next });
      setOverrides(result.overrides || next);
      setUpdatedAt(result.updatedAt);
      setDraft(getEditableProspectTemplate(selected, result.overrides || next));
      toast.success("Template saved. Future drafts and due emails will use this text.");
    } catch (error: any) {
      toast.error(error.message || "Unable to save template.");
    } finally {
      setSaving(false);
    }
  };

  const applyReplyFirstPack = async () => {
    if (!updatedAt || saving) return;
    if (!window.confirm("Replace the current template variants with the reply-first copy? This changes email text only, not cadence, policy or send eligibility. Existing custom copy will be replaced. No email is sent by this action.")) return;
    setSaving(true);
    try {
      for (const [id, template] of Object.entries(REPLY_FIRST_TEMPLATES)) {
        const error = validateProspectEmailTemplate(id as ProspectEmailTemplateKey, template);
        if (error) throw new Error(id + ": " + error);
      }
      const result = await requestTemplates("PATCH", { expectedUpdatedAt: updatedAt, overrides: REPLY_FIRST_TEMPLATES });
      setOverrides(result.overrides); setUpdatedAt(result.updatedAt); setPolicy(result.outreachPolicy || "");
      setDraft(getEditableProspectTemplate(selected, result.overrides));
      toast.success("Reply-first templates saved. No deployment or cadence change.");
    } catch (error: any) { toast.error(error.message || "Could not save reply-first templates."); }
    finally { setSaving(false); }
  };
  const saveReviewCadence=async()=>{
    if(!updatedAt||saving||!validReviewFirstOffsets(reviewDays))return;
    const activate=policy!==REVIEW_FIRST_POLICY;
    if(activate&&!window.confirm("Use review → preview → managed offer for new direct outreach? Existing sequences and sending permissions are unchanged."))return;
    setSaving(true);
    try{
      const result=await requestTemplates("PATCH",{expectedUpdatedAt:updatedAt,overrides,reviewFirstOffsets:reviewDays,activateReviewFirst:activate});
      setOverrides(result.overrides||{});setUpdatedAt(result.updatedAt);setPolicy(result.outreachPolicy||"");setReviewDays(result.reviewFirstOffsets||[2,5,7]);
      toast.success("Outreach cadence saved for new direct campaigns.");
    }catch(error:any){toast.error(error.message||"Could not save cadence.");}finally{setSaving(false);}
  };
  const applyEvidencePack=async()=>{
    if(!updatedAt||saving||packBackup)return;
    if(!window.confirm("Back up all saved customisations, replace the 26 templates and use Day 0 / 4 / 10 for new direct outreach? Existing campaign timing is retained; future drafts can use the new copy. No email will be sent."))return;
    setSaving(true);
    try{
      const result=await requestTemplates("PATCH",{expectedUpdatedAt:updatedAt,overrides:EVIDENCE_REPLY_TEMPLATES,activateEvidencePack:true});
      setOverrides(result.overrides);setUpdatedAt(result.updatedAt);setPolicy(result.outreachPolicy||"");setPackBackup(result.evidencePackBackup||null);setPackVersion(result.evidencePackVersion||"");setDraft(getEditableProspectTemplate(selected,result.overrides));toast.success("Saved customisations backed up. Evidence-first templates and Day 0 / 4 / 10 activated.");
    }catch(error:any){toast.error(error.message||"Could not activate evidence-first templates.");}finally{setSaving(false);}
  };
  const downloadBackup=()=>{
    if(!packBackup)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(packBackup,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="bennie-outreach-template-backup.json";link.click();URL.revokeObjectURL(url);
  };
  const applyConcisePack=async()=>{
    if(!window.confirm("Replace all saved prospect templates with the Hook → Epiphany → Offer copy? This does not change cadence, outreach policy, or send any email."))return;
    setSaving(true);
    try {
      const result=await requestTemplates("PATCH",{expectedUpdatedAt:updatedAt,overrides:CONCISE_PROSPECT_EMAIL_TEMPLATES});
      setOverrides(result.overrides);setUpdatedAt(result.updatedAt);setPolicy(result.outreachPolicy||"");setDraft(getEditableProspectTemplate(selected,result.overrides));
      toast.success("Hook → Epiphany → Offer templates saved. Outreach policy and cadence unchanged.");
    }catch(error:any){toast.error(error.message||"Could not save concise templates.");}finally{setSaving(false);}
  };
  const applyPack=async()=>{
    if(!window.confirm("Replace all saved templates and enable the shorter cadence for new direct outreach? Existing sent history is retained. No emails are sent."))return;
    setSaving(true);
    try{const result=await requestTemplates("PATCH",{expectedUpdatedAt:updatedAt,overrides:PREVIEW_LED_TEMPLATES,activatePreviewLed:true});setOverrides(result.overrides);setUpdatedAt(result.updatedAt);setPolicy(result.outreachPolicy||"");setDraft(getEditableProspectTemplate(selected,result.overrides));toast.success("Preview-led pack applied. No emails sent.");}catch(error:any){toast.error(error.message||"Could not apply pack.");}finally{setSaving(false);}
  };
  const category=(id:string)=>id==="intro"||id.endsWith("_intro")?"intro":id==="preview_review_first_report"||id==="day3_audit"?"review":id.includes("design")||id.includes("portfolio")||id==="day3_neutral"?"preview":id.includes("offer")||id.startsWith("day8")?"offer":"close";
  const groups=[["all","All"],["intro","Introduction"],["review","Website review"],["preview","Design / examples"],["offer","Offer"],["close","Final follow-up"]];
  const visible=PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.filter(t=>(group==="all"||category(t.id)===group)&&[t.label,t.stage,t.description,t.id,getEditableProspectTemplate(t.id,overrides).subject].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const primaryIds=["intro","preview_review_first_report","preview_review_first_design","preview_review_first_offer"];
  const variables=[["first_name","First name"],["business_name","Business name"],["verified_observation","Verified observation"],["recommended_improvement","Recommended improvement"],["asset_url","Review / preview link"],["portfolio_url","Portfolio link"],["industry_angle","Industry context"],["industry_name","Industry"],["source_name","Discovery source"]];
  const insert=(token:string)=>{const node=messageRef.current;const start=node?.selectionStart??draft.body.length;const end=node?.selectionEnd??start;const value="{{"+token+"}}";setDraft(old=>({...old,body:old.body.slice(0,start)+value+old.body.slice(end)}));requestAnimationFrame(()=>{node?.focus();node?.setSelectionRange(start+value.length,start+value.length);});};
  const disabled=loading||saving||!updatedAt||!!loadError;
  return <Card className="rounded-xl border-border">
   <CardHeader className="space-y-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="text-xl">Outreach template library</CardTitle><p className="mt-1 text-sm text-muted-foreground">Choose a message, edit the copy and check the recipient preview. Saving changes future eligible drafts; it never sends email.</p></div><Button variant="outline" onClick={()=>{if(!modified||window.confirm("Discard unsaved changes and reload?"))void refresh();}} disabled={loading||saving}><RefreshCw className="mr-2 h-4 w-4"/>Reload</Button></div>
   <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span>{PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.length} variants · {Object.keys(overrides).length} customized</span><span>Sequence: {sequenceStatus||"Unavailable"}</span><span>{policy===REVIEW_FIRST_POLICY?"Review-first · Day 0 / "+reviewDays.join(" / "):policy===PREVIEW_LED_POLICY?"Preview-led · Day 0 / 4 / 10":"Legacy sequence"}</span><Link to="/admin/outreach_lab" className="font-semibold text-indigo-600">Open outreach →</Link></div></CardHeader>
   <CardContent className="space-y-5">
   {loadError&&<div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800"><strong>Could not load the saved template library.</strong><p className="mt-1">{loadError} Editing and saving are disabled until the database is verified. No email has been sent.</p><Button variant="outline" className="mt-3" onClick={()=>void refresh()}>Try again</Button></div>}
   <section className="rounded-lg border p-4 space-y-2"><h3 className="font-semibold">Evidence-first outreach · Day 0 / 4 / 10</h3><p className="text-sm text-muted-foreground">Replace all 26 saved variants in one guarded update. A database backup of the prior customisations and policy is retained before replacement. No sends or sequence activation.</p><div className="flex flex-wrap gap-2"><Button disabled={disabled||Boolean(packBackup)||!["paused","draft"].includes(sequenceStatus)} onClick={()=>void applyEvidencePack()}>Back up and apply 26 templates</Button>{packBackup&&<Button variant="outline" onClick={downloadBackup}>Download original template backup</Button>}</div>{packVersion&&<p className="text-xs">Applied pack: {packVersion}</p>}</section>
   {loading?<p role="status" className="py-8 text-sm text-muted-foreground">Loading saved templates…</p>:<><div className="grid items-start gap-5 lg:grid-cols-[minmax(210px,0.7fr)_minmax(0,1.7fr)]">
    <aside className="min-w-0 space-y-3"><label className="block text-xs font-semibold">Search templates<div className="relative mt-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" placeholder="Name, subject, purpose" value={query} onChange={e=>setQuery(e.target.value)}/></div></label><label className="block text-xs font-semibold">Message purpose<select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={group} onChange={e=>setGroup(e.target.value)}>{groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    {policy===REVIEW_FIRST_POLICY&&group==="all"&&!query.trim()&&<div className="rounded-lg border bg-muted/30 p-3"><p className="mb-2 text-xs font-semibold">Current sequence</p>{primaryIds.map((id,index)=>{const item=PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find(t=>t.id===id)!;return <button type="button" disabled={saving} key={id} onClick={()=>selectTemplate(item.id)} className={"block w-full rounded-md p-2 text-left text-xs "+(selected===id?"bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200":"hover:bg-muted")}><span className="font-semibold">Day {index===0?0:reviewDays[index-1]} · </span>{["Introduction","Send review","Send preview","Make offer"][index]}</button>})}</div>}
    <p className="text-xs text-muted-foreground">{visible.length} matching templates</p><div className="max-h-[380px] space-y-1 overflow-y-auto rounded-lg border p-1" aria-label="Template variants">{visible.map(item=><button type="button" key={item.id} disabled={saving} aria-pressed={selected===item.id} onClick={()=>selectTemplate(item.id)} className={"w-full rounded-md px-3 py-2.5 text-left text-sm "+(selected===item.id?"bg-indigo-50 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-100":"hover:bg-muted")}><span className="block font-medium">{item.label}</span><span className="mt-1 block text-xs text-muted-foreground">{item.stage} · {overrides[item.id]?"Saved":"Default"}</span></button>)}{!visible.length&&<p className="p-3 text-sm text-muted-foreground">No matching messages.</p>}</div></aside>
    <div ref={editorRef} className="min-w-0 space-y-4 scroll-mt-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-lg font-semibold">{definition.label}</h3><p className="mt-1 text-sm text-muted-foreground">{definition.description}</p></div><span className="text-xs font-semibold text-muted-foreground">{modified?"Unsaved":isCustomized?"Saved customization":"Default"}</span></div>
    <div className="grid gap-4 2xl:grid-cols-2"><div className="space-y-4"><label className="block space-y-1 text-sm font-semibold" htmlFor="prospect-template-subject">Subject<Input id="prospect-template-subject" disabled={disabled} value={draft.subject} onChange={e=>setDraft(old=>({...old,subject:e.target.value}))} maxLength={160}/></label><div><label htmlFor="prospect-template-message" className="text-sm font-semibold">Message</label><Textarea ref={messageRef} id="prospect-template-message" disabled={disabled} className="mt-1 min-h-[300px] resize-y text-sm leading-6" value={draft.body} onChange={e=>setDraft(old=>({...old,body:e.target.value}))} maxLength={8000}/><p className="mt-1 text-xs text-muted-foreground">{preview.body_text.trim().split(/\s+/).filter(Boolean).length} words in preview</p></div>
    <div><p className="mb-2 text-xs font-semibold">Insert a personalized field</p><div className="flex flex-wrap gap-1.5">{variables.map(([id,label])=><Button key={id} type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>insert(id)} title={"Insert {{"+id+"}}"}>+ {label}</Button>)}</div><p className="mt-2 text-xs text-muted-foreground">Required for this message: {definition.requiredTokens?.length?definition.requiredTokens.map(t=>variables.find(v=>v[0]===t)?.[1]||t).join(", "):"No special evidence fields"}. Do not invent observations or links.</p></div>
    {problem&&<p role="alert" className="text-sm font-medium text-rose-700">{problem}</p>}
    <div className="flex flex-wrap gap-2"><Button onClick={()=>void save()} disabled={disabled||!modified||Boolean(problem)}><Save className="mr-2 h-4 w-4"/>{saving?"Saving…":"Save template"}</Button><Button variant="outline" disabled={disabled} onClick={()=>setDraft({...definition.defaultTemplate})}><RotateCcw className="mr-2 h-4 w-4"/>Restore default draft</Button><Button variant="outline" disabled={disabled} onClick={()=>setDraft({...EVIDENCE_REPLY_TEMPLATES[selected]})}>Load recommended draft</Button>{CUSTOM_PROJECT_OUTREACH_DRAFTS[selected]&&<Button variant="outline" disabled={disabled} onClick={()=>{if(!modified||window.confirm("Replace the unsaved draft with custom-project copy?"))setDraft({...CUSTOM_PROJECT_OUTREACH_DRAFTS[selected]!});}}>Load custom-project draft</Button>}</div></div>
    <div className="rounded-lg border bg-muted/30 p-4"><div className="flex items-center justify-between gap-2"><h4 className="flex items-center gap-2 text-sm font-semibold"><Eye className="h-4 w-4"/>Recipient preview</h4>{!problem&&<Check className="h-4 w-4 text-emerald-600"/>}</div><label className="mt-3 block text-xs font-semibold">Fictional example<select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={exampleIndustry} onChange={e=>setExampleIndustry(e.target.value)}><option value="training">Training provider</option><option value="landscaping">Landscaping</option><option value="dental">Dental clinic</option><option value="accounting">Accounting</option><option value="general">General business</option></select></label><p className="mt-4 text-xs text-muted-foreground">To: Alex · {example.business_name}</p><p className="mt-2 break-words text-sm font-semibold">{preview.subject}</p><div className="mt-3 whitespace-pre-wrap break-words rounded-md bg-background p-4 text-sm leading-6">{preview.body_text}</div><p className="mt-3 text-xs text-muted-foreground">{problem?"Invalid draft — displaying your exact text without substitution. Fix the validation error before saving.":"Fictional preview only. Missing verified observations and recommendations must be completed before sending."}</p><Button variant="outline" className="mt-3" onClick={()=>void navigator.clipboard.writeText("Subject: "+preview.subject+"\n\n"+preview.body_text).then(()=>toast.success("Preview copied.")).catch(()=>toast.error("Could not copy preview."))}><Copy className="mr-2 h-4 w-4"/>Copy preview</Button>
    <div className="mt-5 space-y-2 border-t pt-4"><h4 className="font-semibold">Actual prospect preview</h4><p className="text-xs text-muted-foreground">Read-only preview with saved, verified evidence. No email is sent or approved.</p><div className="flex gap-2"><Input aria-label="Search actual prospect" placeholder="Business name" value={prospectQuery} onChange={e=>setProspectQuery(e.target.value)}/><Button variant="outline" disabled={actualBusy||prospectQuery.trim().length<2} onClick={()=>void searchActual()}>Search</Button></div>{actualError&&<p role="alert" className="text-sm text-rose-700">{actualError}</p>}{prospectResults.length>0&&<select aria-label="Choose actual prospect" className="w-full rounded-md border bg-background p-2 text-sm" defaultValue="" disabled={actualBusy} onChange={e=>{if(e.target.value)void loadActual(e.target.value);}}><option value="">Select prospect</option>{prospectResults.map(p=><option key={p.id} value={p.id}>{p.name} · {p.industry||"Unknown industry"}</option>)}</select>}{actual&&actualPreview&&<div className="rounded-md border p-3 space-y-2"><p className="font-semibold text-sm">{actual.context.business_name}</p><p className="text-xs text-muted-foreground">{actual.eligibility} · {actual.verifiedWebsite?"Website evidence verified":"No current verified website finding"}</p><p className="font-semibold break-words text-sm">{actualPreview.subject}</p><p className="whitespace-pre-wrap break-words text-sm">{actualPreview.body_text}</p>{/\{\{/.test(actualPreview.subject+actualPreview.body_text)&&<p className="text-xs text-rose-700">Complete missing evidence fields in the individual composer before sending.</p>}</div>}</div>
    </div></div></div></div>
    <details className="rounded-lg border p-4"><summary className="cursor-pointer text-sm font-semibold"><Settings2 className="mr-2 inline h-4 w-4"/>Advanced: cadence and entire template packs</summary><div className="mt-4 space-y-4"><div><h3 className="font-semibold">Review-first cadence</h3><p className="text-sm text-muted-foreground">Day 0 introduction, then actual review, design and offer. Eligibility and approval rules are unchanged.</p><div className="my-3 grid gap-2 sm:grid-cols-3">{["Review report","Website preview","Managed offer"].map((label,i)=><label key={label} className="text-sm">{label}<Input type="number" min={1} max={30} value={reviewDays[i]} onChange={e=>setReviewDays(old=>old.map((d,j)=>i===j?Number(e.target.value):d))}/></label>)}</div><Button disabled={disabled||!validReviewFirstOffsets(reviewDays)||(policy!==REVIEW_FIRST_POLICY&&!["paused","draft"].includes(sequenceStatus))} onClick={()=>void saveReviewCadence()}>{policy===REVIEW_FIRST_POLICY?"Save cadence":"Activate review-first cadence"}</Button></div><div className="border-t pt-4"><h3 className="font-semibold">Replace saved template pack</h3><p className="mb-3 text-sm text-muted-foreground">These actions replace multiple customized messages after confirmation. They do not send email.</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled} onClick={()=>void applyReplyFirstPack()}>Apply reply-first pack</Button><Button variant="outline" disabled={disabled} onClick={()=>void applyConcisePack()}>Apply concise copy pack</Button><Button variant="outline" disabled={disabled||!["paused","draft"].includes(sequenceStatus)} onClick={()=>void applyPack()}>Apply Day 0 / 4 / 10 pack</Button></div></div></div></details></>}
   </CardContent></Card>;
}
