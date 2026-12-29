import { executeBulkOutreach, submitOutreachRequest, persistBulkRemarks, downloadBulkResults, BulkSendError, type BulkOutcome } from "../../lib/bulkOutreachResults";
import { useEffect, useRef, useState } from "react";
import { ExternalOutreachEvidence, type ExternalEvidenceMap } from "./ExternalOutreachEvidence";
import { AlertTriangle, Loader2, Mail, Send, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { MAX_MANUAL_BULK_INTRO, prepareManualBulkIntro } from "../../lib/manualBulkProspectIntros";
import type { ManualBulkIntroPreview } from "../../lib/manualBulkProspectIntros";
import type { ProspectEmailOverrides } from "../../lib/prospectOutreachTemplates";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";

type PreviewRow = ManualBulkIntroPreview & {
  requestId: string;
  delivery: "ready" | "skipped" | "sending" | "submitted" | "queued-local" | "failed";
  error?: string;
  remark?: string;
  code?: string;
};

type Props = {
  open: boolean;
  selectedIds: string[];
  onOpenChange: (open: boolean) => void;
  onCompleted: (sentIds: string[]) => void;
};

export function ManualBulkProspectIntros({ open, selectedIds, onOpenChange, onCompleted }: Props) {
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [finished, setFinished] = useState(false);
  const [externalRecords, setExternalRecords] = useState<ExternalEvidenceMap>({});
  const dispatchLock = useRef(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setRows([]);
    setLoadError("");
    setFinished(false);
    setExternalRecords({});
    if (!selectedIds.length || selectedIds.length > MAX_MANUAL_BULK_INTRO) {
      setLoadError("Select between 1 and " + MAX_MANUAL_BULK_INTRO + " prospects to review at a time.");
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("Admin session expired. Sign in and try again.");
        const headers = { Authorization: "Bearer " + session.access_token };
        const templates = await fetch("/api/admin/sales-automation/templates", { headers, cache: "no-store" });
        if (!templates.ok) throw new Error("Could not verify current email templates. No messages will be sent.");
        const payload = await templates.json();
        const overrides: ProspectEmailOverrides = payload.overrides || {};
        const checked: PreviewRow[] = [];
        const emails = new Set<string>();
        // Use the same limited, authenticated engagement endpoint as follow-ups.
        for (let offset = 0; offset < selectedIds.length; offset += 5) {
          const batch = await Promise.all(selectedIds.slice(offset, offset + 5).map(async (id): Promise<PreviewRow> => {
            const requestId = crypto.randomUUID();
            try {
              const response = await fetch("/api/admin/prospects/" + encodeURIComponent(id) + "/engagement", { headers, cache: "no-store" });
              if (!response.ok) throw new Error("Current prospect history could not be verified.");
              const history = await response.json();
              if (!history.prospect || !Array.isArray(history.messages)) throw new Error("Current prospect history is incomplete.");
              const preview = prepareManualBulkIntro(history.prospect, history.messages, overrides, { draftOnly: true });
              if (history.prospect.marketing_consent === false && history.prospect.consent_timestamp) return { ...preview, kind: "skip", requestId, delivery: "skipped", reason: "Recipient permission was withdrawn. No email attempted." };
              // Defensive fallback for an eligibility-mode result; draft-only previews do not check recipient consent.
              if (preview.kind === "permission_review") return { ...preview, kind: "skip", requestId, delivery: "skipped", reason: preview.reason || "Recipient permission evidence is incomplete. No email attempted." };
              return { ...preview, requestId, delivery: preview.kind === "ready" ? "ready" : "skipped" };
            } catch (error: any) {
              return { prospectId: id, name: "Selected prospect", email: "", kind: "skip",
                reason: error?.message || "Could not verify current prospect history.", requestId, delivery: "skipped" };
            }
          }));
          for (const row of batch) {
            const key = row.email.trim().toLowerCase();
            if (row.kind !== "skip" && key && emails.has(key)) {
              checked.push({ ...row, kind: "skip", delivery: "skipped", reason: "Duplicate recipient email in this selection." });
            } else {
              checked.push(row);
              if (row.kind !== "skip" && key) emails.add(key);
            }
          }
          if (!active) return;
        }
        if (active) setRows(checked);
      } catch (error: any) {
        if (active) setLoadError(error?.message || "Could not prepare bulk introduction previews.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
    // Freeze the selection for this manual review operation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const ready = rows.filter((row) => row.delivery === "ready");
  const skipped = rows.filter((row) => row.delivery === "skipped");
  const submitted = rows.filter((row) => row.delivery === "submitted");
  const queuedLocal = rows.filter(row=>row.delivery==="queued-local");
  const failed = rows.filter((row) => row.delivery === "failed");

  const sendSelected = async () => {
    if (sending || finished || loading || !ready.length || loadError) return;
    if (dispatchLock.current) return;
    dispatchLock.current = true;
    setSending(true);
    const sentIds: string[] = [];
    const results = new Map<string, PreviewRow>(rows.map(row => [row.prospectId,row]));
    const record = (row:PreviewRow,outcome:BulkOutcome) => {
      const updated:PreviewRow={...row,delivery:outcome.delivery,remark:outcome.remark,code:outcome.code,
        ...(outcome.delivery==="skipped"?{kind:"skip" as const,reason:outcome.remark,error:undefined}:outcome.delivery==="failed"?{error:outcome.remark}:{error:undefined})};
      results.set(row.prospectId,updated);
      setRows(current=>current.map(item=>item.prospectId===row.prospectId?updated:item));
      if(outcome.delivery==="submitted")sentIds.push(row.prospectId);
    };
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        for(const row of ready)record(row,{delivery:"skipped",code:"SESSION_EXPIRED",remark:"Not attempted — admin session expired. Sign in again."});
        setLoadError("Session expired. Download the report; remarks could not be saved without authorization.");
        return;
      }
      await executeBulkOutreach(ready,async row=>{
        if (!row.subject || !row.bodyText) throw new BulkSendError("Draft is incomplete.",400,"OUTREACH_PLACEHOLDER_UNRESOLVED");
        return await submitOutreachRequest("/api/admin/prospects/" + encodeURIComponent(row.prospectId) + "/outreach",session.access_token,{
          action: "send", channel: "email", subject: row.subject, bodyText: row.bodyText,
          templateId:"bulk-introduction",observation:row.observation || "",
          reviewUrl:null,replyToMessageId:null,requestId: row.requestId,
          recipientEvidence: externalRecords[row.email.trim().toLowerCase()],
        });
      },row=>setRows(current=>current.map(item=>item.prospectId===row.prospectId?{...item,delivery:"sending"}:item)),record);
      try{await persistBulkRemarks(session.access_token,[...results.values()]);}
      catch(error){setLoadError(error instanceof Error?error.message:"Remarks could not be saved. Download the result report.");}
      if (sentIds.length) toast.info(sentIds.length+" of "+rows.length+" recipients submitted. Review remarks for failed and skipped recipients.");
      else if(Array.from(results.values()).some(row=>row.delivery==="queued-local"))toast.info("Queued for local worker. No provider acceptance yet.");
      else toast.warning("No emails submitted. Review the individual remarks.");
    } catch(error) {
      for(const row of ready)if(results.get(row.prospectId)?.delivery==="ready")record(row,{delivery:"skipped",code:"BATCH_INTERRUPTED",remark:"Not attempted — batch could not complete. Verify authorization or connectivity."});
      setLoadError("Batch processing was interrupted. Download the report and verify uncertain delivery before retrying.");
    } finally {
      setFinished(true);
      onCompleted(sentIds);
      dispatchLock.current=false;
      setSending(false);
    }
  };

  return (
    {/* A tab/window focus change must not dismiss this long-running review surface. */}
    <Dialog open={open} modal={false} disablePointerDismissal={true} onOpenChange={(next) => { if (next) onOpenChange(true); }}>
      <DialogContent showCloseButton={false} className="!flex h-[min(92dvh,920px)] w-[calc(100vw-2rem)] !max-w-4xl min-w-0 flex-col gap-0 overflow-hidden rounded-3xl p-0">
        <DialogHeader className="relative shrink-0 border-b border-slate-200 px-5 py-5 pr-14 sm:px-7">
          <Button type="button" variant="ghost" size="icon" aria-label="Close email composer" disabled={sending} onClick={() => onOpenChange(false)} className="absolute right-4 top-4"><X className="h-4 w-4" /></Button>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-950">
            <Mail className="h-5 w-5 text-indigo-600" /> Send introductions to new prospects
          </DialogTitle>
          <DialogDescription className="leading-6">
            Review up to 25 selected prospects. Recipient permission is managed separately; no CRM consent record or upload is required for manually reviewed introductions. Only contact recipients permitted by applicable rules and provider terms. Only new, uncontacted prospects can qualify. The server rechecks contact history, suppression and duplicate protection before sending.
            Verified existing websites use Set A; verified website absence uses Set B. Without current evidence, a neutral introduction is prepared. Review website status before sending if you want a researched introduction.
            Existing outbound email history, replies, closed records or duplicate recipients are skipped.
            Opening this screen never sends an email.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          {loading && <div className="flex items-center gap-3 rounded-xl bg-indigo-50 p-4 text-sm font-medium text-indigo-900"><Loader2 className="h-5 w-5 animate-spin" /> Checking outreach history and preparing individual previews…</div>}
          {loadError && <div role="alert" className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertTriangle className="h-5 w-5 shrink-0" />{loadError}</div>}
          {!loading && !finished && !!ready.length && <ExternalOutreachEvidence disabled={sending} emails={ready.map(row => row.email)} onChange={setExternalRecords}/>}
          {!!rows.length && (
            <>
              <div className="flex flex-wrap gap-3 text-sm font-medium">
                <span className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-800">{ready.length} drafts prepared</span>
                <span className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700">{skipped.length} skipped</span>
                {!!queuedLocal.length && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-800">{queuedLocal.length} queued locally</span>}
                {!!submitted.length && <span className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{submitted.length} submitted</span>}
                {!!failed.length && <span className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">{failed.length} failed / needs review</span>}
              </div>
              <div className="space-y-3">
                {[...rows.filter(row => row.delivery !== "skipped"), ...rows.filter(row => row.delivery === "skipped")].map((row, index) => (
                  <div key={row.prospectId} className={"rounded-xl border p-4 " +
                    (row.delivery === "skipped" ? "border-slate-200 bg-slate-50" :
                      row.delivery === "failed" ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white")}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{row.name}</p>
                        <p className="break-all text-xs text-slate-500">{row.email || row.prospectId}</p>
                      </div>
                      <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " +
                        (row.delivery === "ready" ? "bg-indigo-100 text-indigo-800" :
                          row.delivery === "submitted" ? "bg-emerald-100 text-emerald-800" :
                            row.delivery === "failed" ? "bg-rose-100 text-rose-800" : "bg-slate-200 text-slate-600")}>
                        {row.delivery === "ready" ? (row.templateId === "preview_existing_intro" ? "Set A · Existing website" : row.templateId === "preview_no_site_intro" ? "Set B · No website" : "Neutral · Website unverified") + " · Draft prepared" :
                          row.delivery === "sending" ? "Sending…" :
                            row.delivery === "queued-local" ? "Queued locally" : row.delivery === "submitted" ? "Submitted" :
                              row.delivery === "failed" ? "Delivery needs review" : "Not attempted / skipped"}
                      </span>
                    </div>
                    {row.kind === "ready" && row.subject && row.bodyText ? (
                      <details className="mt-3" open={index === 0 ? true : undefined}>
                        <summary className="cursor-pointer text-sm font-semibold text-indigo-700">Review subject and full email</summary>
                        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                          <p className="mb-2 text-sm font-semibold text-slate-900">{row.subject}</p>
                          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-6 text-slate-700">{row.bodyText}</pre>
                        </div>
                      </details>
                    ) : row.kind === "skip" ? <p className="mt-2 text-xs leading-5 text-slate-600">Remarks: {row.reason}</p> : null}
                    {row.error && <p className="mt-2 text-xs font-medium text-rose-800">Remarks: {row.error}{row.delivery==="failed"?" Do not resend until provider delivery is checked.":""}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
          {finished && <div role="status" className="flex gap-2 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-900">
            <ShieldCheck className="h-5 w-5 shrink-0" /> Processing finished. Submitted means the provider accepted the request, not confirmed inbox delivery.
            Verify failed or uncertain sends before any retry.
          </div>}
        </div>
        <DialogFooter className="!mx-0 !mb-0 shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
          {finished && <Button variant="outline" onClick={()=>downloadBulkResults(rows,"introductions")}>Download batch results CSV</Button>}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>{finished ? "Close" : "Cancel"}</Button>
          {!finished && !loading && !loadError && !ready.length && !!rows.length && (
            <p className="text-sm text-slate-600">No drafts available. See skipped reasons above.</p>
          )}
          {!finished && <Button onClick={() => void sendSelected()} disabled={loading || sending || !ready.length || !!loadError} className="bg-indigo-600 text-white hover:bg-indigo-700">
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {sending ? "Sending individually…" : "Send " + ready.length + " introduction" + (ready.length === 1 ? "" : "s")}
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
