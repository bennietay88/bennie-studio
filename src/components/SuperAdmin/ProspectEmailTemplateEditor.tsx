import React from "react";
import { PREVIEW_LED_POLICY, PREVIEW_LED_TEMPLATES, REVIEW_FIRST_POLICY, validReviewFirstOffsets } from "../../lib/previewLedOutreach";
import { CONCISE_PROSPECT_EMAIL_TEMPLATES } from "../../lib/conciseProspectEmailTemplates";
import { REPLY_FIRST_TEMPLATES } from "../../lib/replyFirstOutreachTemplates";
import { Check, Copy, Eye, RefreshCw, RotateCcw, Save } from "lucide-react";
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
import { Badge } from "../ui/badge";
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
  const [saving, setSaving] = React.useState(false);
  const [exampleIndustry, setExampleIndustry] = React.useState("training");
  const examples: Record<string, { industry: string; business_name: string; specific_observation: string }> = {
    training: { industry: "Vocational training provider", business_name: "Example Training", specific_observation: "Course dates are listed on a separate page." },
    landscaping: { industry: "Landscaping", business_name: "Example Landscapes", specific_observation: "Your project photos are easy to find." },
    dental: { industry: "Dental clinic", business_name: "Example Dental", specific_observation: "Your treatment pages list appointment contact details." },
    accounting: { industry: "Accounting", business_name: "Example Accounting", specific_observation: "Your service pages describe tax and bookkeeping support." },
    general: { industry: "", business_name: "Example Business", specific_observation: "Your business directory entry lists several services." },
  };
  const example = { ...EXAMPLE, ...examples[exampleIndustry] };

  const definition = PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.find((item) => item.id === selected)!;
  const saved = getEditableProspectTemplate(selected, overrides);
  const modified = draft.subject !== saved.subject || draft.body !== saved.body;
  const problem = validateProspectEmailTemplate(selected, draft);
  const isCustomized = Boolean(overrides[selected]);

  const preview = React.useMemo(() => renderProspectEmailTemplate(selected, example, {
    ...overrides,
    [selected]: draft,
  }), [selected, draft, overrides, exampleIndustry]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestTemplates("GET");
      setOverrides(data.overrides || {});
      setUpdatedAt(data.updatedAt || "");
      setSequenceStatus(data.status || "");
      setPolicy(data.outreachPolicy||"");
      setReviewDays(data.reviewFirstOffsets||[2,5,7]);
      setDraft(getEditableProspectTemplate(selected, data.overrides || {}));
    } catch (error: any) {
      toast.error(error.message || "Unable to load templates.");
    } finally {
      setLoading(false);
    }
  }, [selected]);

  React.useEffect(() => { void refresh(); }, []); // Load once, not whenever the selected variant changes.

  const selectTemplate = (id: ProspectEmailTemplateKey) => {
    if (modified && !window.confirm("Discard unsaved template changes?")) return;
    setSelected(id);
    setDraft(getEditableProspectTemplate(id, overrides));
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
  return (
    <Card className="rounded-3xl border-slate-200">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl">Prospect email templates</CardTitle>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              Edit the actual subjects and messages sent by Bennie Studio. Choose a variant, change the copy,
              check its preview, then save directly to the database. No GitHub commit, build or deployment is needed. A prospect-specific design or verified review is selected automatically.
            </p>
          </div>
          <Button variant="outline" onClick={() => {
            if (modified && !window.confirm("Discard unsaved changes and reload?")) return;
            void refresh();
          }} disabled={loading || saving} className="rounded-xl">
            <RefreshCw className="mr-2 h-4 w-4" /> Reload
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">{policy===REVIEW_FIRST_POLICY?"Review-first: Day 0 · "+reviewDays.map(d=>"Day "+d).join(" · "):policy===PREVIEW_LED_POLICY?"New direct outreach: Day 0 · Day 4 · Day 10":"Legacy: Day 0 · Day 3 · Day 5 · Day 8"}</Badge>
          <Badge variant="outline">{PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.length} editable variants</Badge>
          <Badge variant="outline">Live database configuration</Badge>
          <Button type="button" variant="outline" disabled={loading||saving||!["paused","draft"].includes(sequenceStatus)} onClick={()=>void applyPack()}>Apply Day 0 / 4 / 10 sequence</Button>
          <Button type="button" variant="outline" disabled={loading||saving} onClick={()=>setDraft({...CONCISE_PROSPECT_EMAIL_TEMPLATES[selected]})}>Use Hook → Epiphany → Offer copy</Button>
          <Button type="button" variant="outline" disabled={loading||saving||!updatedAt} onClick={()=>void applyConcisePack()}>Apply revised sequence to all</Button>
          <Badge variant="outline">Sequence: {sequenceStatus || "Loading"}</Badge>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4 space-y-3"><h3 className="font-semibold">Review-first cadence for new direct campaigns</h3><p className="text-sm text-slate-500">Day 0 introduction. Real review and current design are required for the next two stages. Drafts remain subject to approval and existing eligibility checks.</p><div className="grid gap-2 sm:grid-cols-3">{["Review report","Website preview","Managed offer"].map((label,i)=><label key={label} className="text-sm">{label}<Input type="number" min={1} max={30} value={reviewDays[i]} onChange={e=>setReviewDays(old=>old.map((d,j)=>i===j?Number(e.target.value):d))}/></label>)}</div><Button disabled={loading||saving||!updatedAt||!validReviewFirstOffsets(reviewDays)||(policy!==REVIEW_FIRST_POLICY&&!["paused","draft"].includes(sequenceStatus))} onClick={()=>void saveReviewCadence()}>{policy===REVIEW_FIRST_POLICY?"Save cadence":"Activate review-first cadence"}</Button></div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3"><h3 className="font-semibold text-slate-900">Reply-first outreach</h3><p className="text-sm text-slate-600">Lead with a relevant benefit and one low-friction question; share a real preview or clearly labelled example; then invite the prospect to discuss a managed monthly plan. Test performance against positive replies, qualified conversations and paid subscriptions.</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={loading || saving || !updatedAt} onClick={() => setDraft({...REPLY_FIRST_TEMPLATES[selected]})}>Load recommended copy for this template</Button><Button type="button" disabled={loading || saving || !updatedAt} onClick={() => void applyReplyFirstPack()}>Apply reply-first copy pack</Button></div><p className="text-xs text-slate-500">Load is a draft only. Apply replaces saved copy after confirmation; it does not send emails or alter the schedule.</p></div>
        <p className="text-xs leading-5 text-slate-500">
          Changes affect future first-email drafts and emails when they become due. Previously sent messages stay unchanged.
          This editor never starts, pauses or schedules outreach.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? <p className="py-12 text-center text-sm text-slate-500">Loading email templates…</p> : (
          <div className="grid gap-5 xl:grid-cols-[minmax(220px,0.65fr)_minmax(0,1.45fr)]">
            <div className="space-y-2" aria-label="Email template variants">
              {PROSPECT_EMAIL_TEMPLATE_DEFINITIONS.map((item) => (
                <button key={item.id} type="button" disabled={saving} onClick={() => selectTemplate(item.id)}
                  className={"w-full rounded-2xl border px-4 py-3 text-left transition-colors " +
                    (selected === item.id ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:bg-slate-50")}>
                  <span className="block text-[11px] font-bold uppercase tracking-wide text-indigo-600">{item.stage}</span>
                  <span className="mt-1 block text-sm font-bold text-slate-900">{item.label}</span>
                  <span className="mt-1 block text-xs text-slate-500">{overrides[item.id] ? "Customized" : "Default"}</span>
                </button>
              ))}
            </div>
            <div className="min-w-0 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-950">{definition.label}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-500">{definition.description}</p>
                </div>
                <Badge variant="outline">{modified ? "Unsaved changes" : isCustomized ? "Saved customization" : "Default copy"}</Badge>
              </div>
              <div className="space-y-2">
                <label htmlFor="prospect-template-subject" className="text-sm font-bold text-slate-700">Subject line</label>
                <Input id="prospect-template-subject" className="rounded-xl" value={draft.subject}
                  onChange={(event) => setDraft((current) => ({ ...current, subject: event.target.value }))} maxLength={160} />
              </div>
              <div className="space-y-2">
                <label htmlFor="prospect-template-message" className="text-sm font-bold text-slate-700">Email message</label>
                <Textarea id="prospect-template-message" className="min-h-[320px] rounded-xl font-mono text-[13px] leading-6"
                  value={draft.body} onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
                  maxLength={8000} />
                <p className="text-xs text-slate-500">{preview.body_text.trim().split(/\s+/).filter(Boolean).length} words (rendered preview). Aim for one short message and one reply question.</p>
                <p className="text-xs leading-5 text-slate-500">
                  Variables: <code>{"{{industry_angle}}"}</code>, <code>{"{{first_name}}"}</code>, <code>{"{{business_name}}"}</code>,
                  <code>{"{{portfolio_url}}"}</code>, <code>{"{{asset_url}}"}</code>, <code>{"{{industry_name}}"}</code>, <code>{"{{source_name}}"}</code>.
                  {" "}<code>{"{{specific_observation}}"}</code> is available for the first email.
                  {" "}Design and review templates must include the asset URL; portfolio templates must include the portfolio URL.
                </p>
                {problem && <p className="text-sm font-semibold text-rose-700">{problem}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void save()} disabled={saving || !updatedAt || !modified || Boolean(problem)} className="rounded-xl bg-indigo-600 text-white">
                  {saving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Save template
                </Button>
                <Button variant="outline" className="rounded-xl" disabled={saving}
                  onClick={() => setDraft({ ...definition.defaultTemplate })}>
                  <RotateCcw className="mr-2 h-4 w-4" /> Restore default
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={() => {
                  void navigator.clipboard.writeText("Subject: " + preview.subject + "\n\n" + preview.body_text)
                    .then(() => toast.success("Preview copied.")).catch(() => toast.error("Could not copy preview."));
                }}>
                  <Copy className="mr-2 h-4 w-4" /> Copy preview
                </Button>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <Eye className="h-4 w-4" /> Recipient preview (example data only)
                  {!problem && <Check className="ml-auto h-4 w-4 text-emerald-600" />}
                </div>
                <label className="mt-4 block text-xs font-semibold text-slate-600" htmlFor="outreach-preview-industry">Preview industry (fictional example)</label>
                <select id="outreach-preview-industry" className="mt-1 rounded-lg border border-slate-300 bg-white p-2 text-sm" value={exampleIndustry} onChange={event => setExampleIndustry(event.target.value)}>
                  <option value="training">Training provider</option><option value="landscaping">Landscaping</option><option value="dental">Dental clinic</option><option value="accounting">Accounting</option><option value="general">General business</option>
                </select>
                <p className="mt-4 text-sm font-semibold text-slate-500">To: Alex · {example.business_name}</p>
                <p className="mt-1 break-words text-sm font-black text-slate-950">Subject: {preview.subject}</p>
                <div className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-white p-4 text-sm leading-7 text-slate-800">
                  {preview.body_text}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  This preview does not send an email. Verified preview/audit links are substituted only for eligible prospects.
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
