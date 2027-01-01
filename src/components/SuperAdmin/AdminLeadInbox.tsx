import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Archive, CalendarClock, ExternalLink, Inbox, Loader2, Mail, MessageSquare, Phone, RefreshCw, Save, Search } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { toLocalFollowUpInput } from "../../lib/salesAutomation";
import { isLeadFollowUpOverdue } from "../../lib/adminLeadInbox";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { toast } from "sonner";
import { LeadEnquiryDetail } from "./LeadEnquiryDetail";

type AdminLead = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  status: string;
  source?: string;
  sourcePage?: string;
  businessName?: string;
  websiteUrl?: string;
  nextAction?: string;
  nextFollowUpAt?: string;
  lastFollowUpAt?: string;
  lossReason?: string;
  createdAt: string;
  isReviewRequest: boolean;
  reviewDelivery: string;
  firstResponseAt: string;
  directReplyEligible: boolean;
  submittedDetails: Array<{label:string;value:string}>;
};

const LEAD_STATUSES = ["new", "contacted", "qualified", "meeting", "proposal", "won", "lost", "closed"] as const;

const mapLead = (lead: any): AdminLead => ({
  id: lead.id,
  name: lead.name || lead.full_name || "Unnamed enquiry",
  email: lead.email || "",
  phone: lead.phone || lead.phone_number || "",
  message: lead.message || "",
  status: lead.status || "new",
  source: lead.source || lead.source_platform || "Website",
  sourcePage: lead.source_page || lead.raw_fields?.sourcePage || "",
  businessName: lead.raw_fields?.businessName || lead.raw_fields?.companyName || "",
  websiteUrl: lead.raw_fields?.websiteUrl || "",
  nextAction: lead.automation_next_action || "",
  nextFollowUpAt: lead.next_follow_up_at || "",
  lastFollowUpAt: lead.last_follow_up_at || "",
  lossReason: lead.raw_fields?.lossReason || "",
  createdAt: lead.created_at || new Date().toISOString(),
  isReviewRequest: lead.raw_fields?.leadType==="website_audit" || String(lead.source_page||lead.raw_fields?.sourcePage||"").includes("website-audit"),
  reviewDelivery: String(lead.raw_fields?.auditDeliveryStatus||"unknown"),
  firstResponseAt: lead.first_response_at || "",
  submittedDetails: [["Request type","leadType"],["Industry","industry"],["Business type","businessType"],["Country / market","country"],["Market","market"],["Goal","goal"],["Services","services"],["Business description","businessDescription"],["Budget","budget"],["Timeline","timeline"]].flatMap(([label,key])=>{const value=lead.raw_fields?.[key];return typeof value==="string"&&value.trim()?[{label,value}]:[];}),
  directReplyEligible: lead.source!=="sales_preview" && new URLSearchParams(String(lead.source_page||"").split("?")[1]||"").get("sales")!=="1" && lead.source_platform==="bennie_studio" && ((lead.raw_fields?.leadType==="website_audit" && String(lead.source_page||"").split("?")[0]==="/website-audit") || (lead.raw_fields?.leadType==="free_website_preview" && String(lead.source_page||"").split("?")[0]==="/generate-preview")),
});

export function AdminLeadInbox() {
  const [leads, setLeads] = useState<AdminLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string|null>(()=>{const query=new URLSearchParams(window.location.search);return query.get("detail")==="1"?query.get("lead"):null;});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(() => { const requested = new URLSearchParams(window.location.search).get("filter") || "all"; return ["all","new","contacted","qualified","meeting","proposal","won","lost","closed","overdue","reviews"].includes(requested) ? requested : "all"; });
  const focusedLeadId = new URLSearchParams(window.location.search).get("lead");
  const [savingLeadId, setSavingLeadId] = useState("");
  const [archivingLeadId, setDeletingLeadId] = useState("");
  const [pendingResponse, setPendingResponse] = useState<{ id: string; channel: "email" | "phone" | "whatsapp" } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { nextAction: string; nextFollowUpAt: string }>>({});

  const fetchLeads = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired. Please sign in again.");
      const response = await fetch("/api/admin/leads" + (focusedLeadId ? "?lead=" + encodeURIComponent(focusedLeadId) : ""), {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not load inbound leads");
      setLeads((payload.leads || []).map(mapLead));
    } catch (error: any) {
      console.error("Failed to load inbound leads", error);
      toast.error(error?.message || "Could not load inbound leads");
    } finally {
      setLoading(false);
    }
  }, [focusedLeadId]);

  useEffect(() => {
    void fetchLeads();
    const channel = supabase
      .channel("admin-inbound-leads")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, () => {
        void fetchLeads();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchLeads]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesStatus = status === "reviews" ? lead.isReviewRequest : status === "all" || (status === "overdue" ? isLeadFollowUpOverdue(lead) : lead.status === status);
      const matchesSearch = !query || [lead.name, lead.email, lead.phone, lead.businessName, lead.websiteUrl]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      return matchesStatus && matchesSearch;
    }).sort((a, b) => {
      const risk = (item: AdminLead) => item.isReviewRequest && item.reviewDelivery!=="sent" ? 4 : item.isReviewRequest && !item.firstResponseAt ? 3 : isLeadFollowUpOverdue(item) ? 2 : item.status === "new" ? 1 : 0;
      return risk(b) - risk(a) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [leads, search, status, focusedLeadId]);

  const updateLead = async (leadId: string, updates: Record<string, unknown>) => {
    const previous = leads;
    const optimistic = {
      ...(updates.status ? { status: String(updates.status) } : {}),
      ...(updates.nextAction !== undefined ? { nextAction: String(updates.nextAction || "") } : {}),
      ...(updates.nextFollowUpAt !== undefined ? { nextFollowUpAt: String(updates.nextFollowUpAt || "") } : {}),
      ...(updates.channel ? { lastFollowUpAt: new Date().toISOString() } : {}),
    };
    setLeads((current) => current.map((lead) => lead.id === leadId ? { ...lead, ...optimistic } : lead));
    try {
      setSavingLeadId(leadId);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired. Please sign in again.");
      const response = await fetch(`/api/admin/leads/${leadId}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Lead status was not updated");
      setLeads((current) => current.map((lead) => lead.id === leadId ? mapLead(payload.lead) : lead));
      return true;
    } catch (error: any) {
      setLeads(previous);
      toast.error(error?.message || "Lead was not updated");
      return false;
    } finally {
      setSavingLeadId("");
    }
  };

  const saveFollowUp = async (lead: AdminLead) => {
    const draft = drafts[lead.id] || {
      nextAction: lead.nextAction || "",
      nextFollowUpAt: toLocalFollowUpInput(lead.nextFollowUpAt),
    };
    const saved = await updateLead(lead.id, {
      nextAction: draft.nextAction || null,
      nextFollowUpAt: draft.nextFollowUpAt ? new Date(draft.nextFollowUpAt).toISOString() : null,
      note: draft.nextAction ? `Next action set: ${draft.nextAction}` : "Follow-up plan updated",
    });
    if (saved) toast.success("Next action saved");
  };

  const changeStatus = async (lead: AdminLead, nextStatus: string) => {
    if (nextStatus !== "lost") {
      await updateLead(lead.id, { status: nextStatus });
      return;
    }
    const lossReason = window.prompt("Why was this lead lost? Record the actual reason before closing it.", lead.lossReason || "")?.trim() || "";
    if (!lossReason) {
      toast.error("A lost reason is required before closing a lead as lost.");
      return;
    }
    await updateLead(lead.id, { status: "lost", lossReason, note: `Lead closed as lost: ${lossReason}` });
  };

  const logContact = (lead: AdminLead, channel: "email" | "phone" | "whatsapp") => {
    setPendingResponse({ id: lead.id, channel });
  };

  const confirmResponse = async (lead: AdminLead) => {
    if (pendingResponse?.id !== lead.id) return;
    const saved = await updateLead(lead.id, { status: lead.status === "new" ? "contacted" : lead.status,
      channel: pendingResponse.channel, note: `${pendingResponse.channel} response confirmed by operator` });
    if (saved) { setPendingResponse(null); toast.success("Response recorded."); }
  };

  const archiveLead = async (lead: AdminLead) => {
    const confirmed = window.confirm(`Archive this platform enquiry from ${lead.businessName || lead.name || lead.email}? It will leave the active inbox, pending follow-ups will be cancelled, and communication/audit history will be retained.`);
    if (!confirmed) return;

    try {
      setDeletingLeadId(lead.id);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired. Please sign in again.");
      const response = await fetch(`/api/admin/leads/${lead.id}/archive`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Archived from the platform lead inbox." }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not archive enquiry");
      setLeads((current) => current.filter((item) => item.id !== lead.id));
      setDrafts((current) => {
        const next = { ...current };
        delete next[lead.id];
        return next;
      });
      if (selectedLeadId === lead.id) setSelectedLeadId(null);
      toast.success("Enquiry archived. Communication and audit history retained.");
      if (payload.cleanupPending) toast.warning("The enquiry is closed, but some follow-up records need an administrator to review them.");
    } catch (error: any) {
      toast.error(error?.message || "Could not archive enquiry");
    } finally {
      setDeletingLeadId("");
    }
  };

  const selectedLead = leads.find(lead=>lead.id===selectedLeadId);
  const newCount = leads.filter((lead) => lead.status === "new").length;
  const overdueCount = leads.filter((lead) => isLeadFollowUpOverdue(lead)).length;

  return (
    <div className="space-y-6 pt-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-600">Inbound enquiries</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950 dark:text-white">Lead inbox</h1>
          <p className="mt-2 max-w-2xl text-sm font-semibold text-slate-500">
            Every public form submission appears here. Respond first; qualify and move it into your sales process second.
          </p>
        </div>
        <Button variant="outline" onClick={() => void fetchLeads()} className="rounded-xl">
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3" aria-label="Lead inbox views">
        <Card className={`rounded-3xl border-slate-200 shadow-sm transition hover:border-indigo-300 hover:shadow-md ${status === "new" ? "ring-2 ring-indigo-500" : ""}`}>
          <CardContent className="p-0">
            <button type="button" onClick={() => setStatus("new")} aria-pressed={status === "new"} className="w-full rounded-3xl p-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              <p className="text-xs font-bold text-slate-500">New enquiries</p><p className="mt-2 text-4xl font-black text-indigo-600">{newCount}</p><p className="mt-2 text-xs font-semibold text-indigo-600">Show new enquiries</p>
            </button>
          </CardContent>
        </Card>
        <Card className={`rounded-3xl border-slate-200 shadow-sm transition hover:border-rose-300 hover:shadow-md ${status === "overdue" ? "ring-2 ring-rose-500" : ""}`}>
          <CardContent className="p-0">
            <button type="button" onClick={() => setStatus("overdue")} aria-pressed={status === "overdue"} className="w-full rounded-3xl p-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">
              <p className="text-xs font-bold text-slate-500">Overdue follow-ups</p><p className={`mt-2 text-4xl font-black ${overdueCount ? "text-rose-600" : "text-slate-950 dark:text-white"}`}>{overdueCount}</p><p className="mt-2 text-xs font-semibold text-rose-600">Show overdue follow-ups</p>
            </button>
          </CardContent>
        </Card>
        <Card className={`rounded-3xl border-slate-200 shadow-sm transition hover:border-slate-400 hover:shadow-md ${status === "all" ? "ring-2 ring-slate-500" : ""}`}>
          <CardContent className="p-0">
            <button type="button" onClick={() => setStatus("all")} aria-pressed={status === "all"} className="w-full rounded-3xl p-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
              <p className="text-xs font-bold text-slate-500">All enquiries</p><p className="mt-2 text-4xl font-black text-slate-950 dark:text-white">{leads.length}</p><p className="mt-2 text-xs font-semibold text-slate-600">Show all enquiries</p>
            </button>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100 bg-white p-5 dark:bg-slate-900">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2 text-base"><Inbox className="h-5 w-5 text-indigo-600" /> Enquiries</CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or business" className="w-full rounded-xl pl-9 sm:w-72" />
              </div>
              <select aria-label="Filter leads by status" value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <option value="all">All statuses</option>
                <option value="overdue">Overdue follow-ups</option>
                <option value="reviews">Website review requests</option>
                {LEAD_STATUSES.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center gap-3 py-20 text-sm font-semibold text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading enquiries…</div>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center"><Inbox className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 font-bold text-slate-700">No enquiries match this view.</p><p className="mt-1 text-sm text-slate-500">New website submissions will appear here automatically.</p></div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((lead) => {
                const whatsapp = lead.phone ? String(lead.phone).replace(/[^0-9]/g, "") : "";
                return (
                  <article key={lead.id} id={`lead-${lead.id}`} className={`grid min-w-0 gap-4 p-5 hover:bg-slate-50/70 lg:grid-cols-[1.05fr_1.35fr_1fr] lg:items-start dark:hover:bg-slate-800/50 ${focusedLeadId === lead.id ? "ring-2 ring-inset ring-indigo-500" : ""}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-black text-slate-950 dark:text-white">{lead.businessName || lead.name}</h2>{lead.status === "new" && <Badge className="border-0 bg-indigo-50 text-indigo-700">New</Badge>}
                        {isLeadFollowUpOverdue(lead) && <Badge className="border-0 bg-rose-100 text-rose-800">Overdue {Math.max(0, Math.floor((Date.now() - new Date(lead.nextFollowUpAt).getTime()) / 86_400_000))}d</Badge>}
                        {lead.status === "new" && Date.now() - new Date(lead.createdAt).getTime() >= 7 * 86_400_000 && <Badge className="border-0 bg-amber-100 text-amber-900">Unanswered {Math.floor((Date.now() - new Date(lead.createdAt).getTime()) / 86_400_000)}d</Badge>}</div>
                      {lead.isReviewRequest && <div className="mt-2 flex flex-wrap gap-2"><Badge variant="outline">Website review request</Badge><Badge className={lead.reviewDelivery==="sent"?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-900"}>{lead.reviewDelivery==="sent"?"Report submission recorded":"Report email not confirmed"}</Badge><Badge variant="outline">{lead.firstResponseAt?"Personal response logged":"Personal response needed"}</Badge></div>}
                      {lead.businessName && <p className="mt-1 text-xs font-semibold text-slate-500">Contact: {lead.name}</p>}
                      <p className="mt-1 text-xs text-slate-400">{formatDistanceToNow(new Date(lead.createdAt), { addSuffix: true })} · {lead.source}</p>
                      <p className="mt-2 text-xs font-semibold text-slate-600">Next: {lead.nextAction?.trim() || (lead.status === "new" ? "Respond to enquiry and record first contact" : "Review and set next action")}</p>
                      {lead.nextFollowUpAt && <p className="mt-1 text-xs text-slate-600">Follow-up due: <time dateTime={lead.nextFollowUpAt}>{new Date(lead.nextFollowUpAt).toLocaleString()}</time></p>}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 break-words text-sm font-medium leading-6 text-slate-600 dark:text-slate-300">{lead.message || "No message supplied."}</p>
                      <Button type="button" variant="link" className="h-auto px-0 py-1 text-indigo-600" onClick={()=>setSelectedLeadId(lead.id)}>View full enquiry</Button>
                      {lead.websiteUrl && <a href={lead.websiteUrl.startsWith("http") ? lead.websiteUrl : `https://${lead.websiteUrl}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">View website <ExternalLink className="h-3 w-3" /></a>}
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                      {lead.email && <Button type="button" variant="outline" onClick={()=>setSelectedLeadId(lead.id)} aria-label={`Reply to ${lead.name}`} className="rounded-xl"><Mail className="mr-1 h-4 w-4"/> Reply</Button>}
                      {lead.phone && <a onClick={() => logContact(lead, "phone")} aria-label={`Call ${lead.name}`} href={`tel:${lead.phone}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:border-indigo-200 hover:text-indigo-600"><Phone className="h-4 w-4" /></a>}
                      {whatsapp && <a onClick={() => logContact(lead, "whatsapp")} aria-label={`WhatsApp ${lead.name}`} href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:border-emerald-200 hover:text-emerald-600"><MessageSquare className="h-4 w-4" /></a>}
                      <Button type="button" size="icon" variant="outline" disabled={archivingLeadId === lead.id} onClick={() => void archiveLead(lead)} className="h-10 w-10 rounded-xl border-slate-200 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700" aria-label={`Archive enquiry from ${lead.name}`} title="Archive enquiry">{archivingLeadId === lead.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}</Button>
                      <select aria-label={`Status for ${lead.name}`} value={lead.status} onChange={(event) => void changeStatus(lead, event.target.value)} className="h-10 min-w-32 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold capitalize text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        {LEAD_STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                      </div>
                      {pendingResponse?.id === lead.id && <Button type="button" variant="outline" disabled={savingLeadId === lead.id} onClick={() => void confirmResponse(lead)}>Confirm response sent</Button>}
                      <Input
                        aria-label={`Next action for ${lead.name}`}
                        value={drafts[lead.id]?.nextAction ?? lead.nextAction ?? ""}
                        onChange={(event) => setDrafts((current) => ({ ...current, [lead.id]: { nextAction: event.target.value, nextFollowUpAt: current[lead.id]?.nextFollowUpAt ?? toLocalFollowUpInput(lead.nextFollowUpAt) } }))}
                        placeholder="Next action"
                        className="h-10 rounded-xl"
                      />
                      <div className="flex gap-2">
                        <div className="relative flex-1"><CalendarClock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input type="datetime-local" aria-label={`Follow-up date for ${lead.name}`} value={drafts[lead.id]?.nextFollowUpAt ?? toLocalFollowUpInput(lead.nextFollowUpAt)} onChange={(event) => setDrafts((current) => ({ ...current, [lead.id]: { nextAction: current[lead.id]?.nextAction ?? lead.nextAction ?? "", nextFollowUpAt: event.target.value } }))} className="h-10 rounded-xl pl-9 text-xs" /></div>
                        <Button type="button" size="icon" variant="outline" disabled={savingLeadId === lead.id} onClick={() => void saveFollowUp(lead)} className="h-10 w-10 rounded-xl" aria-label={`Save follow-up for ${lead.name}`}>{savingLeadId === lead.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}</Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      {selectedLead && <LeadEnquiryDetail key={selectedLead.id} lead={selectedLead} onClose={()=>setSelectedLeadId(null)} onAccepted={()=>void fetchLeads()}/>}
    </div>
  );
}
