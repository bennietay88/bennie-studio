import { executeBulkOutreach, submitOutreachRequest, persistBulkRemarks, downloadBulkResults, BulkSendError, type BulkOutcome } from "../../lib/bulkOutreachResults";
import { useEffect, useRef, useState } from "react";
import { ExternalOutreachEvidence, type ExternalEvidenceMap } from "./ExternalOutreachEvidence";
import { AlertTriangle, Loader2, Mail, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { MAX_MANUAL_BULK_FOLLOW_UP, prepareManualBulkFollowUp, safeProspectFollowUpAsset, withManualBulkFollowUpAsset } from "../../lib/manualBulkProspectFollowUps";
import type { ManualBulkFollowUpPreview } from "../../lib/manualBulkProspectFollowUps";
import type { ProspectEmailOverrides } from "../../lib/prospectOutreachTemplates";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";

type PreviewRow = ManualBulkFollowUpPreview & {
  requestId: string;
  delivery: "ready" | "skipped" | "sending" | "submitted" | "queued-local" | "failed";
  error?: string;
  remark?: string;
  code?: string;
  canPreparePreview?: boolean;
};

type Props = {
  open: boolean;
  selectedIds: string[];
  onOpenChange: (open: boolean) => void;
  onCompleted: (sentIds: string[]) => void;
};

export function ManualBulkProspectFollowUps({ open, selectedIds, onOpenChange, onCompleted }: Props) {
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [finished, setFinished] = useState(false);
  const [generatingPreviewId,setGeneratingPreviewId]=useState<string|null>(null);
  const previewRun=useRef<AbortController|null>(null);
  const [progress,setProgress]=useState("");
  const [templateOverrides,setTemplateOverrides]=useState<ProspectEmailOverrides>({});
  const [externalRecords, setExternalRecords] = useState<ExternalEvidenceMap>({});
  const dispatchLock = useRef(false);

  useEffect(() => {
    if (!open) { setProgress(""); return; }
    let active = true;
    setRows([]);
    setLoadError("");
    setFinished(false);
    setExternalRecords({});
    if (!selectedIds.length || selectedIds.length > MAX_MANUAL_BULK_FOLLOW_UP) {
      setLoadError("Select between 1 and " + MAX_MANUAL_BULK_FOLLOW_UP + " prospects to review at a time.");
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
        const templatePayload = await templates.json();
        const overrides: ProspectEmailOverrides = templatePayload.overrides || {};
        setTemplateOverrides(overrides);
        const checked: PreviewRow[] = [];
        const emails = new Set<string>();
        // Small batches avoid overwhelming the engagement endpoint.
        for (let offset = 0; offset < selectedIds.length; offset += 5) {
          const slice = selectedIds.slice(offset, offset + 5);
          const result = await Promise.all(slice.map(async (id) => {
            const requestId = crypto.randomUUID();
            try {
              const response = await fetch("/api/admin/prospects/" + encodeURIComponent(id) + "/engagement", { headers, cache: "no-store" });
              if (!response.ok) throw new Error("Current prospect history could not be verified.");
              const payload = await response.json();
              if (!payload.prospect || !Array.isArray(payload.messages)) throw new Error("Current prospect history is incomplete.");
              const preview = prepareManualBulkFollowUp(payload.prospect, payload.messages, overrides, new Date(), { draftOnly: true });
              if (payload.prospect.marketing_consent === false && payload.prospect.consent_timestamp) return { ...preview, kind: "skip", requestId, delivery: "skipped", reason: "Recipient permission was withdrawn. No email attempted." } as PreviewRow;
              return { ...preview, requestId, delivery: preview.kind === "ready" ? "ready" : "skipped" } as PreviewRow;
            } catch (error: any) {
              return { prospectId: id, name: "Selected prospect", email: "", kind: "skip", reason: error?.message || "Could not verify current prospect history.", requestId, delivery: "skipped" } as PreviewRow;
            }
          }));
          for (const row of result) {
            const email = row.email.trim().toLowerCase();
            if (row.kind === "ready" && emails.has(email)) {
              checked.push({ ...row, kind: "skip", delivery: "skipped", reason: "Duplicate recipient email in this selection." });
            } else {
              checked.push(row);
              if (row.kind === "ready" && email) emails.add(email);
            }
          }
          if (!active) return;
        }
        if (active) setRows(checked.map(row => {
          if (row.delivery !== "ready" || row.stage !== 1 || row.designUrl) return row;
          return { ...row, kind:"skip" as const, delivery:"skipped" as const, canPreparePreview:true,
            reason:"Choose Preview all & send or Portfolio all & send." };
        }));
      } catch (error: any) {
        if (active) setLoadError(error?.message || "Could not prepare bulk follow-up previews.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; previewRun.current?.abort(); previewRun.current=null; setGeneratingPreviewId(null); };
    // Capture the selection when the dialog opens. The parent does not change the
    // selection until the operation has fully finished.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const ready = rows.filter((row) => row.delivery === "ready");
  const skipped = rows.filter((row) => row.delivery === "skipped");
  const submitted = rows.filter((row) => row.delivery === "submitted");
  const queuedLocal = rows.filter(row=>row.delivery==="queued-local");
  const failed = rows.filter((row) => row.delivery === "failed");

  const missingPreviews=rows.filter(row=>row.canPreparePreview && row.stage===1);
  const prepareOne=async(row:PreviewRow,signal:AbortSignal):Promise<string>=>{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)throw new Error("Admin session expired. Sign in and try again.");
      signal.throwIfAborted();
      const headers={Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};
      const response=await fetch("/api/admin/prospects/"+encodeURIComponent(row.prospectId)+"/preview/generate",{method:"POST",headers,body:"{}",cache:"no-store",signal});
      let result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"Preview could not be requested.");
      let previewUrl=String(result.previewUrl||"");
      const jobId=result.jobId;
      if(!previewUrl&&jobId){
        for(let attempt=0;attempt<80;attempt++){
          await new Promise(resolve=>window.setTimeout(resolve,3000));
          const statusResponse=await fetch("/api/jobs/"+encodeURIComponent(jobId),{headers:{Authorization:headers.Authorization},cache:"no-store",signal});
          result=await statusResponse.json().catch(()=>({}));
          if(!statusResponse.ok)throw new Error(result.error||"Preview progress could not be checked.");
          if(result.status==="failed")throw new Error("Preview generation failed. Check the local preview worker and try again.");
          if(result.status==="completed"){previewUrl=String(result.result?.previewUrl||"");break;}
        }
      }
      if(previewUrl)previewUrl=safeProspectFollowUpAsset({id:row.prospectId,name:row.name,design_preview_url:previewUrl},"design")?.url || "";
      if(!previewUrl)throw new Error("Preview is still processing. Refresh this list after the worker finishes.");
      signal.throwIfAborted();
      return previewUrl;
  };

  const sendRows = async (allRows:PreviewRow[],sendable:PreviewRow[]) => {
    if(sending||finished||loading||!sendable.length||loadError||dispatchLock.current)return;
    dispatchLock.current=true;
    setSending(true);
    const sentIds:string[]=[];
    const results=new Map<string,PreviewRow>(allRows.map(row=>[row.prospectId,row]));
    const record=(row:PreviewRow,outcome:BulkOutcome)=>{
      const updated:PreviewRow={...row,delivery:outcome.delivery,remark:outcome.remark,code:outcome.code,
        ...(outcome.delivery==="skipped"?{kind:"skip" as const,reason:outcome.remark,error:undefined}:outcome.delivery==="failed"?{error:outcome.remark}:{error:undefined})};
      results.set(row.prospectId,updated);
      setRows(current=>current.map(item=>item.prospectId===row.prospectId?updated:item));
      if(outcome.delivery==="submitted")sentIds.push(row.prospectId);
    };
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token){
        for(const row of sendable)record(row,{delivery:"skipped",code:"SESSION_EXPIRED",remark:"Not attempted — admin session expired. Sign in again."});
        setLoadError("Session expired. Download the report; remarks could not be saved without authorization.");
        return;
      }
      await executeBulkOutreach(sendable,async row=>{
        if(!row.templateId||!row.subject||!row.bodyText)throw new BulkSendError("Draft is incomplete.",400,"OUTREACH_PLACEHOLDER_UNRESOLVED");
        return await submitOutreachRequest("/api/admin/prospects/"+encodeURIComponent(row.prospectId)+"/outreach",session.access_token,{
          action:"send",channel:"email",subject:row.subject,bodyText:row.bodyText,
          templateId:row.templateId,observation:"",
          reviewUrl:null,replyToMessageId:null,requestId:row.requestId,
          recipientEvidence:externalRecords[row.email.trim().toLowerCase()],
        });
      },row=>setRows(current=>current.map(item=>item.prospectId===row.prospectId?{...item,delivery:"sending"}:item)),record);
      try{await persistBulkRemarks(session.access_token,[...results.values()]);}
      catch(error){setLoadError(error instanceof Error?error.message:"Remarks could not be saved. Download the result report.");}
      if(sentIds.length)toast.info(sentIds.length+" of "+allRows.length+" recipients submitted. Review remarks for failed and skipped recipients.");
      else if(Array.from(results.values()).some(row=>row.delivery==="queued-local"))toast.info("Queued for local worker. No provider acceptance yet.");
      else toast.warning("No emails submitted. Review the individual remarks.");
    }catch(error){
      for(const row of sendable)if(results.get(row.prospectId)?.delivery==="ready")record(row,{delivery:"skipped",code:"BATCH_INTERRUPTED",remark:"Not attempted — batch could not complete. Verify authorization or connectivity."});
      setLoadError("Batch processing was interrupted. Download the report and verify uncertain delivery before retrying.");
    }finally{
      setFinished(true);
      onCompleted(sentIds);
      dispatchLock.current=false;
      setSending(false);
    }
  };

  const previewAllAndSend=async()=>{
    if(sending||loading||finished||loadError||dispatchLock.current||generatingPreviewId)return;
    const batch=missingPreviews;
    const run=new AbortController();
    previewRun.current=run;
    let workingRows=[...rows];
    let prepared=0,failedCount=0;
    try{
      for(const row of batch){
        if(run.signal.aborted)break;
        const started=Date.now();
        setGeneratingPreviewId(row.prospectId);
        setProgress("Creating preview "+(prepared+failedCount+1)+" of "+batch.length+" · "+row.name);
        try{
          const previewUrl=await prepareOne(row,run.signal);
          const draft=withManualBulkFollowUpAsset(row,"design",previewUrl,templateOverrides);
          const updated:PreviewRow={...row,...draft,kind:draft.kind,delivery:draft.kind==="ready"?"ready":"failed",
            designUrl:previewUrl,canPreparePreview:false,reason:draft.reason,error:undefined};
          workingRows=workingRows.map(item=>item.prospectId===row.prospectId?updated:item);
          prepared++;
        }catch(error){
          if(run.signal.aborted)break;
          failedCount++;
          const reason=error instanceof Error?error.message:"Preview could not be prepared.";
          const updated:PreviewRow={...row,kind:"skip",delivery:"failed",error:reason,reason,canPreparePreview:true};
          workingRows=workingRows.map(item=>item.prospectId===row.prospectId?updated:item);
        }
        setRows([...workingRows]);
        if(prepared+failedCount<batch.length&&!run.signal.aborted){
          await new Promise(resolve=>window.setTimeout(resolve,Math.max(0,3100-(Date.now()-started))));
        }
      }
    }finally{
      if(previewRun.current===run)previewRun.current=null;
      setGeneratingPreviewId(null);
    }
    setRows([...workingRows]);
    setProgress((run.signal.aborted?"Stopped before sending. ":"")+prepared+" preview(s) created · "+failedCount+" failed.");
    if(!run.signal.aborted){
      const sendable=workingRows.filter(row=>row.delivery==="ready");
      if(sendable.length)await sendRows(workingRows,sendable);
    }
  };

  const portfolioAllAndSend=async()=>{
    if(sending||loading||finished||loadError||dispatchLock.current||generatingPreviewId)return;
    const portfolioRows=rows.map(row=>{
      if(row.stage!==1||!(row.delivery==="ready"||row.canPreparePreview))return row;
      const draft=withManualBulkFollowUpAsset(row,"portfolio",undefined,templateOverrides);
      return {...row,...draft,kind:draft.kind,delivery:draft.kind==="ready"?"ready":"skipped",
        designUrl:undefined,canPreparePreview:false,reason:draft.reason,error:undefined};
    });
    setRows(portfolioRows);
    const sendable=portfolioRows.filter(row=>row.delivery==="ready");
    if(sendable.length)await sendRows(portfolioRows,sendable);
  };


    if (generatingPreviewId) return;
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
        if (!row.templateId || !row.subject || !row.bodyText) throw new BulkSendError("Draft is incomplete.",400,"OUTREACH_PLACEHOLDER_UNRESOLVED");
        return await submitOutreachRequest("/api/admin/prospects/" + encodeURIComponent(row.prospectId) + "/outreach",session.access_token,{
          action: "send", channel: "email", subject: row.subject, bodyText: row.bodyText,
          templateId:row.templateId,observation:"",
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
    <Dialog open={open} modal={true} disablePointerDismissal={true} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent showCloseButton={false} className="!flex h-[min(92dvh,920px)] w-[calc(100vw-2rem)] !max-w-4xl min-w-0 flex-col gap-0 overflow-hidden rounded-3xl p-0">
        <DialogHeader className="relative shrink-0 border-b border-slate-200 px-5 py-5 pr-14 sm:px-7">
          <Button type="button" variant="ghost" size="icon" aria-label="Close email composer" disabled={sending} onClick={() => onOpenChange(false)} className="absolute right-4 top-4"><X className="h-4 w-4" /></Button>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-950"><Mail className="h-5 w-5 text-indigo-600" /> Send selected follow-ups</DialogTitle>
          <DialogDescription className="leading-6">
            Choose Preview all & send to create missing first-follow-up previews, or Portfolio all & send to use the portfolio link instead. Each action sends eligible drafts automatically after preparation. The server rechecks follow-up timing, recipient eligibility, suppression and duplicate protection before delivery.
            Prospects without a confirmed earlier email, not yet due, already replied, or closed are skipped.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          {loading && <div className="flex items-center gap-3 rounded-xl bg-indigo-50 p-4 text-sm font-medium text-indigo-900"><Loader2 className="h-5 w-5 animate-spin" /> Verifying sent history and preparing individual previews…</div>}
          {loadError && <div role="alert" className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertTriangle className="h-5 w-5 shrink-0" /> {loadError}</div>}
          {!loading && !finished && !!rows.length && <ExternalOutreachEvidence disabled={sending} emails={rows.filter(row=>row.delivery==="ready"||row.canPreparePreview).map(row=>row.email).filter(Boolean)} onChange={setExternalRecords}/>} 
          {!!rows.length && (
            <>
              <div className="flex flex-wrap gap-3 text-sm font-medium">
                <span className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-800">{ready.length} drafts prepared</span>
                <span className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700">{skipped.length} skipped</span>
                {!!queuedLocal.length && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-800">{queuedLocal.length} queued locally</span>}
                {!!submitted.length && <span className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{submitted.length} submitted</span>}
                {!!failed.length && <span className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">{failed.length} failed / needs review</span>}
              </div>
              {!finished && <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950">
                <p>Pick one batch approach. Preview mode creates any missing prospect previews, then sends automatically. Portfolio mode uses Bennie Studio’s portfolio instead of prospect-specific previews, then sends automatically.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" disabled={loading||sending||!!loadError||!!generatingPreviewId||(!ready.length&&!missingPreviews.length)} onClick={()=>void previewAllAndSend()}>
                    {generatingPreviewId?<><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin"/>Creating previews…</>:"Preview all & send"}
                  </Button>
                  <Button size="sm" variant="outline" disabled={loading||sending||!!loadError||!!generatingPreviewId||(!ready.length&&!missingPreviews.length)} onClick={()=>void portfolioAllAndSend()}>
                    Portfolio all & send
                  </Button>
                  {generatingPreviewId&&<Button size="sm" variant="outline" onClick={()=>previewRun.current?.abort()}>Stop preview batch</Button>}
                </div>
                {!!progress&&<p role="status">{progress}</p>}
                {generatingPreviewId&&<p className="text-xs">The batch sends automatically after preview creation completes. Stopping cancels the remaining generation and prevents this batch from sending.</p>}
              </div>}
              <div className="space-y-3">
                {[...rows.filter(row => row.delivery !== "skipped"), ...rows.filter(row => row.delivery === "skipped")].map((row, index) => (
                  <div key={row.prospectId} className={"rounded-xl border p-4 " + (row.delivery === "skipped" ? "border-slate-200 bg-slate-50" : row.delivery === "failed" ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white")}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{row.name}</p>
                        <p className="break-all text-xs text-slate-500">{row.email || row.prospectId}</p>
                      </div>
                      <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (row.delivery === "ready" ? "bg-indigo-100 text-indigo-800" : row.delivery === "submitted" ? "bg-emerald-100 text-emerald-800" : row.delivery === "failed" ? "bg-rose-100 text-rose-800" : "bg-slate-200 text-slate-600")}>
                        {row.delivery === "ready" ? "Day " + ([3, 5, 8][(row.stage || 1) - 1]) + " · Draft prepared" : row.delivery === "sending" ? "Sending…" : row.delivery === "queued-local" ? "Queued locally" : row.delivery === "submitted" ? "Submitted" : row.delivery === "failed" ? "Needs review" : "Skipped"}
                      </span>
                    </div>
                    {row.kind === "ready" ? (
                      <details className="mt-3" open={index === 0 ? true : undefined}>
                        <summary className="cursor-pointer text-sm font-semibold text-indigo-700">Review subject and full email</summary>
                        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                          <p className="mb-2 text-sm font-semibold text-slate-900">{row.subject}</p>
                          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-6 text-slate-700">{row.bodyText}</pre>
                        </div>
                      </details>
                    ) : <div className="mt-2 space-y-2 text-xs leading-5 text-slate-600"><p>Remarks: {row.reason}</p>{row.canPreparePreview&&<p>Choose Preview all & send to create this prospect’s preview, or Portfolio all & send to use the portfolio instead.</p>}</div>
                    {row.error && <p className="mt-2 text-xs font-medium text-rose-800">Remarks: {row.error}{row.delivery==="failed"?" Do not resend until the provider delivery is checked.":""}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
          {finished && <div role="status" className="flex gap-2 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-900"><ShieldCheck className="h-5 w-5 shrink-0" /> Processing finished. Submitted means the provider accepted the request, not that inbox delivery is confirmed. Review failed or uncertain deliveries before any retry.</div>}
        </div>
        <DialogFooter className="!mx-0 !mb-0 shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
          {finished && <Button variant="outline" onClick={()=>downloadBulkResults(rows,"follow-ups")}>Download batch results CSV</Button>}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>{finished ? "Close" : "Cancel"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
