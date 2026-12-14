import React from "react";
import { CalendarClock, CheckCircle2, Copy, ExternalLink, Mail, MessageSquare, Search, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { salesEmailPermissionBlockReason, describeSalesEmailPermissionBlockReason } from "../../lib/salesAutomation";
import { hasWebsiteProof } from "../../lib/outreachSegmentation";
import { hasUnresolvedEmailPlaceholders } from "./EmailTemplateHub";
import { renderProspectIntroduction, type ProspectEmailOverrides } from "../../lib/prospectOutreachTemplates";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";

const OUTREACH_STATUSES = ["not_started", "queued", "contacted", "replied", "call_booked", "won", "lost"];
const buildDraft = (prospect: any, channel: "email" | "whatsapp") => {
  const name = prospect.name || "there";
  const finding = String(prospect.notes || "").trim().split("\n")[0] || "[add a verified website observation]";
  if (channel === "whatsapp") {
    return `Hi ${name} team, I noticed ${finding} on your website. A useful first change would be to put the main quote or contact action beside the relevant service and make it easy to reach on mobile. Bennie Studio can build and manage that improvement. Would a scope and price be useful? — Bennie`;
  }
  return `Subject: One useful website change for ${name}\n\nHi ${name} team,\n\nI noticed ${finding} on your website.\n\nA useful first change would be to make the main quote or contact action clearer beside the service details. Bennie Studio can implement and maintain it.\n\nWould a scope and price be useful?\n\nBennie\nBennie Studio`;
};

export function OutreachLab() {
  const [prospects, setProspects] = React.useState<any[]>([]);
  const [selectedId, setSelectedId] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [total, setTotal] = React.useState(0);
  const [dueTotal, setDueTotal] = React.useState<number | null>(null);
  const [engagedTotal, setEngagedTotal] = React.useState<number | null>(null);
  const PAGE_SIZE = 50;
  const [channel, setChannel] = React.useState<"email" | "whatsapp">("email");
  const [draft, setDraft] = React.useState("");
  const [currentTemplates,setCurrentTemplates]=React.useState<ProspectEmailOverrides|null>(null);
  const [templateError,setTemplateError]=React.useState("");
  const templateId="introduction";
  const [search, setSearch] = React.useState("");
  const [view, setView] = React.useState<"due" | "engaged" | "all">("all");
  const [finding, setFinding] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [suppressedEmails, setSuppressedEmails] = React.useState<Set<string>>(new Set());
  const [suppressionUnavailable, setSuppressionUnavailable] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const confirmationId = React.useRef(crypto.randomUUID());

  const fetchProspects = React.useCallback(async () => {
    setLoading(true);
    const now = new Date().toISOString();
    let listQuery = supabase.from("prospects").select("*", { count: "exact" }).is("outreach_exhausted_at", null)
      .order("next_follow_up_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (view === "due") listQuery = listQuery.lte("next_follow_up_at", now).in("outreach_status", ["contacted", "queued"]).eq("marketing_consent", true);
    if (view === "engaged") listQuery = listQuery.in("outreach_status", ["replied", "call_booked"]);
    const term = search.trim().replace(/[,%()\\]/g, " ").replace(/\s+/g, " ");
    if (term) {
      const pattern = `%${term}%`;
      listQuery = listQuery.or(`name.ilike.${pattern},domain.ilike.${pattern},industry.ilike.${pattern},location.ilike.${pattern}`);
    }
    const from = page * PAGE_SIZE;
    const [prospectResult, dueResult, engagedResult] = await Promise.all([
      listQuery.range(from, from + PAGE_SIZE - 1),
      supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).lte("next_follow_up_at", now).in("outreach_status", ["contacted", "queued"]).eq("marketing_consent", true),
      supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).in("outreach_status", ["replied", "call_booked"]),
    ]);
    if (prospectResult.error) {
      toast.error(prospectResult.error.message || "Could not load prospects");
      setProspects([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setProspects(prospectResult.data || []);
    setTotal(prospectResult.count || 0);
    setDueTotal(dueResult.error ? null : dueResult.count || 0);
    setEngagedTotal(engagedResult.error ? null : engagedResult.count || 0);
    const emails = [...new Set((prospectResult.data || []).map((row) => String(row.contact_email || "").toLowerCase().trim()).filter(Boolean))];
    const suppressedResult = emails.length
      ? await supabase.from("sales_suppressions").select("email").in("email", emails)
      : { data: [], error: null };
    if (suppressedResult.error) toast.error("Suppression status unavailable; outreach is disabled until it can be checked.");
    setSuppressedEmails(new Set((suppressedResult.data || []).map((row: any) => String(row.email || "").toLowerCase().trim())));
    setSuppressionUnavailable(Boolean(suppressedResult.error));
    setLoading(false);
  }, [page, search, view]);

  React.useEffect(() => { void fetchProspects(); }, [fetchProspects]);

  const selected = prospects.find((prospect) => prospect.id === selectedId);
  const selectedSuppressed = suppressionUnavailable || Boolean(selected?.contact_email && suppressedEmails.has(String(selected.contact_email).toLowerCase().trim()));
  const permissionReason = selected && channel === "email" ? salesEmailPermissionBlockReason(selected) : null;
  const researchRequired = selected && !hasWebsiteProof(selected);
  const filtered = prospects;
  const due = dueTotal;

  React.useEffect(() => {
    if (!selected) return;
    setFinding(hasWebsiteProof(selected) ? String(selected.website_finding || "") : "");
    confirmationId.current = crypto.randomUUID();
  }, [selectedId]);

  React.useEffect(()=>{
    let active=true;
    setCurrentTemplates(null);setTemplateError("");
    if(!selectedId||channel!=="email")return;
    void (async()=>{
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!session?.access_token)throw Error("Sign in again.");
        const response=await fetch("/api/admin/sales-automation/templates",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
        if(!response.ok)throw Error("Current template library could not be verified.");
        const data=await response.json();
        if(!data.overrides||data.evidencePackVersion!=="evidence-reply-v1")throw Error("Active evidence-first templates are unavailable.");
        if(active)setCurrentTemplates(data.overrides);
      }catch(error){if(active)setTemplateError(error instanceof Error?error.message:"Template unavailable.");}
    })();
    return ()=>{active=false;};
  },[selectedId,channel]);
  React.useEffect(()=>{
    if(!selected)return;
    if(channel==="whatsapp"){setDraft(buildDraft({...selected,notes:finding},channel));return;}
    if(!currentTemplates){setDraft("");return;}
    const prepared=renderProspectIntroduction(selected,currentTemplates);
    setDraft("Subject: "+prepared.subject+"\n\n"+prepared.body_text);
  },[selectedId,channel,finding,currentTemplates]);

  const updateProspect = async (prospectId: string, updates: Record<string, any>) => {
    const { data, error } = await supabase.from("prospects").update({ ...updates, updated_at: new Date().toISOString() }).eq("id", prospectId).select("*").single();
    if (error) throw error;
    setProspects((current) => current.map((item) => item.id === prospectId ? data : item));
    return data;
  };

  const saveOutreach = async (action: "prepare" | "contacted") => {
    if (!selected) throw new Error("Choose a prospect first.");
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`/api/admin/prospects/${selected.id}/outreach`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
      body: JSON.stringify({ action, channel, observation: finding.trim(), bodyText: draft, requestId: confirmationId.current }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save outreach.");
    setProspects((current) => current.map((item) => item.id === data.prospect.id ? data.prospect : item));
    return data;
  };

  const markContacted = async () => {
    setWorking(true);
    try {
      if (channel === "email") throw new Error("Email sends are logged automatically. Confirm only manual WhatsApp outreach here.");
      await saveOutreach("contacted");
      toast.success("Sent message confirmed and follow-up recorded.");
    } catch (error: any) { toast.error(error.message); } finally { setWorking(false); }
  };

  const copyDraft = async () => {
    if (selectedSuppressed) throw new Error("This recipient is suppressed; contact is blocked.");
    await saveOutreach("prepare");
    await navigator.clipboard.writeText(draft);
    toast.success("Draft copied. Review it before sending.");
  };

  const openContact = async () => {
    if (!selected || !draft.trim()) return;
    if (selectedSuppressed) return toast.error("This recipient is suppressed. Outreach is blocked.");
    if (hasUnresolvedEmailPlaceholders(draft)) return toast.error("Complete every [bracketed detail] before contacting a prospect.");
    if (finding.trim().length < 10) return toast.error("Add one specific, verified website observation before opening outreach.");
    if (channel === "email") {
      if(!currentTemplates)return toast.error("Current email template must be loaded first.");
      if(!["not_started","queued"].includes(String(selected.outreach_status||"not_started")))return toast.error("Use Prospect Outreach for existing conversations and follow-ups.");
      if (permissionReason) return toast.error(describeSalesEmailPermissionBlockReason(permissionReason));
      if (researchRequired) return toast.error("Record a verified website finding before sending.");
      const [subjectLine, ...bodyLines] = draft.split("\n");
      const subject = subjectLine.replace(/^Subject:\s*/i, "");
      if (!subject.trim()) return toast.error("A subject is required.");
      try {
        setWorking(true);
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("Sign in to continue.");
        const response = await fetch(`/api/admin/prospects/${selected.id}/outreach`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ action: "send", channel: "email", observation: finding.trim(), subject,
            bodyText: bodyLines.join("\n").trim(), templateId, requestId: confirmationId.current }),
        });
        const outcome = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(outcome.error || "Email was not sent.");
        confirmationId.current = crypto.randomUUID();
        toast.success(outcome.queuedLocal ? "Queued for local worker; email not submitted yet." : outcome.alreadySent ? "This email was already recorded." : "Email sent and follow-up recorded.");
        await fetchProspects();
      } catch (error: any) { toast.error(error.message); }
      finally { setWorking(false); }
      return;
    }
    const prepared = await saveOutreach("prepare");
    const phone = prepared.recipient;
    if (!phone) return toast.error("This prospect has no WhatsApp number.");
    window.location.assign(`https://wa.me/${phone}?text=${encodeURIComponent(draft)}`);
    toast.info("WhatsApp opened. Confirm below only after you send it.");
  };

  return (
    <div className="space-y-7 pt-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">Human-approved outreach</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950 dark:text-white">Outreach workbench</h1>
          <p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-slate-500">Prepare a specific message from an observable website finding, open it in your chosen channel, then record the follow-up. Email sends only when you click Send email. WhatsApp requires manual confirmation.</p>
        </div>
        <div className="flex gap-3">
          <Badge variant="outline" className="rounded-xl px-4 py-2 text-sm"><CalendarClock className="mr-2 h-4 w-4 text-rose-500" /> {due ?? "Unavailable"} permission-flagged due</Badge>
          <Badge variant="outline" className="rounded-xl px-4 py-2 text-sm"><CheckCircle2 className="mr-2 h-4 w-4 text-emerald-500" /> {engagedTotal ?? "Unavailable"} replied / booked</Badge>
        </div>
      </div>

      <Card className="rounded-xl p-4"><p className="font-semibold">Current evidence-first email library</p><p className="mt-1 text-sm text-slate-600">Introductions use the saved current template. For existing conversations, follow-ups or personal replies, use Prospect Outreach.</p><div className="mt-3 flex gap-4 text-sm font-semibold text-indigo-700"><a href="/admin/email_templates">Manage current templates</a><a href="/admin/prospect_explorer">Prospect Outreach</a></div></Card>

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 p-5"><CardTitle className="text-base">Choose a prospect</CardTitle><div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Prospect view">{([['due','Due now'],['engaged','Engaged'],['all','All']] as const).map(([value,label]) => <button key={value} type="button" onClick={() => { setPage(0); setView(value); }} className={`min-h-9 rounded-xl px-3 text-xs font-black ${view === value ? "bg-slate-950 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>{label}</button>)}</div></CardHeader>
          <CardContent className="p-5">
            <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} placeholder="Search business, niche or market" className="rounded-xl pl-9" /></div>
            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{loading ? "Loading…" : `${total} matching prospects`}</span>
              <span>Page {page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
            </div>
            <div className="mt-2 flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={loading || page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
              <Button type="button" variant="outline" size="sm" disabled={loading || (page + 1) * PAGE_SIZE >= total} onClick={() => setPage((current) => current + 1)}>Next</Button>
            </div>
            <div className="mt-4 max-h-[560px] space-y-2 overflow-auto pr-1">
              {loading ? <p className="py-12 text-center text-sm font-semibold text-slate-500">Loading prospects…</p> : filtered.length === 0 ? <p className="py-12 text-center text-sm font-semibold text-slate-500">No prospects match this view.</p> : filtered.map((prospect) => (
                <button key={prospect.id} type="button" onClick={() => setSelectedId(prospect.id)} className={`w-full rounded-2xl border p-4 text-left transition ${selectedId === prospect.id ? "border-indigo-300 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-200"}`}>
                  <div className="flex items-start justify-between gap-3"><div><p className="font-black text-slate-950">{prospect.name}</p><p className="mt-1 text-xs font-semibold text-slate-500">{prospect.industry || "Niche not set"} · {prospect.location || "Market not set"}</p></div><Badge variant="outline" className="capitalize">{String(prospect.outreach_status || "not_started").replaceAll("_", " ")}</Badge></div>
                  {prospect.next_follow_up_at && <p className={`mt-3 text-xs font-bold ${new Date(prospect.next_follow_up_at) <= new Date() ? "text-rose-600" : "text-slate-500"}`}>Follow up {new Date(prospect.next_follow_up_at).toLocaleString()}</p>}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 p-5"><CardTitle className="flex items-center justify-between gap-3 text-base"><span>Prepare and log outreach</span>{selected?.domain && <a href={selected.domain.startsWith("http") ? selected.domain : `https://${selected.domain}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-black text-indigo-600">Open website <ExternalLink className="h-3.5 w-3.5" /></a>}</CardTitle></CardHeader>
          <CardContent className="p-5">
            {!selected ? (
              <div className="grid min-h-[420px] place-items-center rounded-3xl border-2 border-dashed border-slate-200 text-center"><div><ShieldCheck className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-4 font-black text-slate-700">Select a prospect to prepare outreach.</p></div></div>
            ) : (
              <div className="space-y-5">
                {selectedSuppressed && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{suppressionUnavailable ? "Suppression status cannot be verified. Sending is blocked until data is available." : "This address is suppressed. Further sales outreach is blocked."}</p>}
                {channel === "email" && <p className="text-sm text-slate-600">{permissionReason ? describeSalesEmailPermissionBlockReason(permissionReason) : researchRequired ? "Research required: save a current verified finding in Outreach Intelligence." : "Recipient eligibility will be rechecked at dispatch."}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Channel</label><Select value={channel} onValueChange={(value) => setChannel(value as "email" | "whatsapp")}><SelectTrigger className="mt-2 rounded-xl"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="email">Email</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem></SelectContent></Select></div>
                  <div><label className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Pipeline status</label><Select value={selected.outreach_status || "not_started"} onValueChange={(value) => void updateProspect(selected.id, { outreach_status: value }).catch((error) => toast.error(error.message))}><SelectTrigger className="mt-2 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{OUTREACH_STATUSES.map((status) => <SelectItem key={status} value={status}>{status.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select></div>
                </div>
                <div className="space-y-2"><label htmlFor="verified-outreach-finding" className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Verified website observation</label><Textarea id="verified-outreach-finding" value={finding} onChange={(event) => setFinding(event.target.value)} placeholder="Example: The first screen does not state the service area or show a quotation CTA." className="min-h-24 rounded-2xl border-amber-200 bg-amber-50 p-4 font-semibold leading-6 text-amber-950" /><p className="text-xs font-semibold leading-5 text-slate-500">Use one fact you checked on the live website. Never invent rankings, traffic, revenue, or conversion loss.</p></div>
                {channel==="email"&&<div className="text-sm text-slate-600">{templateError?<p role="alert" className="text-rose-700">{templateError}</p>:currentTemplates?"Current saved introduction template":"Loading current saved template…"}</div>}
                <div className="space-y-2"><label htmlFor="outreach-draft" className="text-xs font-bold uppercase tracking-wider text-slate-500">Editable {channel === "email" ? "email" : "WhatsApp"} draft</label><Textarea id="outreach-draft" value={draft} onChange={(event) => setDraft(event.target.value)} className="min-h-[300px] rounded-2xl bg-slate-50 p-5 font-medium leading-7" aria-label="Outreach draft" />{hasUnresolvedEmailPlaceholders(draft) && <p className="text-xs font-semibold text-amber-700">Replace every [bracketed detail] with verified facts before sending.</p>}</div>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => void copyDraft().catch((error) => toast.error(error.message))} className="min-h-11 rounded-xl"><Copy className="mr-2 h-4 w-4" /> Copy</Button>
                  <Button type="button" disabled={working || selectedSuppressed || (channel === "email" && Boolean(permissionReason || researchRequired || !currentTemplates || !["not_started","queued"].includes(String(selected.outreach_status||"not_started"))))} onClick={() => void openContact().catch((error) => toast.error(error.message))} className="min-h-11 rounded-xl bg-slate-950 px-6 text-white hover:bg-indigo-600">{channel === "email" ? <Mail className="mr-2 h-4 w-4" /> : <MessageSquare className="mr-2 h-4 w-4" />} {channel === "email" ? "Send email" : "Open WhatsApp"} <Send className="ml-2 h-4 w-4" /></Button>
                  {channel === "whatsapp" && <Button type="button" variant="outline" disabled={working || selectedSuppressed || finding.trim().length < 10 || hasUnresolvedEmailPlaceholders(draft)} onClick={() => void markContacted()} className="min-h-11 rounded-xl">I sent it — log follow-up</Button>}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
