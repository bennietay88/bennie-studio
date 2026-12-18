import {SALES_REPLY_DRAFTS} from "../../lib/salesReplyDrafts";
import { formatOutreachRemark } from "../../lib/bulkOutreachResults";
import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Globe,
  CheckCircle2,
  Loader2,
  Plus,
  Filter,
  Trash2,
  Shield,
  Zap,
  MessageSquare,
  Users,
  Upload,
  Download,
  ExternalLink,
  CalendarDays,
  Copy,
  RefreshCw,
  Mail,
  Phone,
  Send,
  Link as LinkIcon,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Check,
  AlertTriangle,
  UserPlus,
} from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import { supabase } from "../../lib/supabase";
import { toast } from "sonner";
import { format, formatDistanceToNowStrict } from "date-fns";
import { scoreProspect } from "../../lib/prospectScoring";
import { recommendDesignPack } from "../../lib/designPacks";
import { parseProspectCsv } from "../../lib/prospectImport";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { buildEmailTemplateDraft, hasUnresolvedEmailPlaceholders } from "./EmailTemplateHub";
import { getOutreachObservation, getConfirmedReviewObservation, getConfirmedReviewInsight } from "../../lib/salesAutomation";
import { hasWebsiteProof } from "../../lib/outreachSegmentation";
import { safeContactGreeting } from "../../lib/previewLedOutreach";
import { renderProspectEmailTemplate, PORTFOLIO_URL, renderProspectIntroduction } from "../../lib/prospectOutreachTemplates";
import type { ProspectEmailOverrides, ProspectEmailTemplateKey } from "../../lib/prospectOutreachTemplates";
import { chooseProspectFollowUp, chooseProspectFollowUpTemplate, isStagedFollowUpTemplate, requiredFollowUpAssetKind } from "../../lib/prospectFollowUpComposer";
import { applyProspectStageEvidence, filterProspectStage, prospectStageLabel, PROSPECT_STAGE_SELECT } from "../../lib/prospectOutreachLifecycle";
import { PROSPECT_EMAIL_FILTERS, applyProspectEmailEvidence, matchesProspectEmailIssue, normalizeProspectEmail, readMatchingProspectPage, readProspectSuppressions, type ProspectEmailFilter } from "../../lib/prospectEmailHealth";
import { MAX_MANUAL_BULK_FOLLOW_UP } from "../../lib/manualBulkProspectFollowUps";
import { ManualBulkProspectFollowUps } from "./ManualBulkProspectFollowUps";
import { MAX_MANUAL_BULK_INTRO } from "../../lib/manualBulkProspectIntros";
import { ManualBulkProspectIntros } from "./ManualBulkProspectIntros";
import { RecipientConsentImport } from "./RecipientConsentImport";

const WEBSITE_STATUSES = ["unknown", "no_website", "weak", "average", "strong"];
const OPPORTUNITY_LEVELS = ["low", "medium", "high"];
const OUTREACH_STATUSES = ["not_started", "queued", "contacted", "replied", "call_booked", "won", "lost"];
const CONTACTED_OUTREACH_STATUSES = ["contacted", "replied", "call_booked", "won"];
const NOT_CONTACTED_OUTREACH_STATUSES = ["not_started", "queued"];

const PROSPECT_PAGE_SIZE = 25;

const cleanDomain = (value: string) =>
  value
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0];

const toTitle = (value: string) =>
  value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const isRecipientReviewUrl = (value?: string | null) => {
  if (!value) return false;
  try {
    const parsed = new URL(value, window.location.origin);
    if (parsed.origin !== window.location.origin) return false;
    return /^\/review\/[A-Za-z0-9_-]{22}$/.test(parsed.pathname)
      || (parsed.pathname === "/website-audit" && Boolean(parsed.searchParams.get("report") && parsed.searchParams.get("key")));
  } catch { return false; }
};

const LOCAL_OUTREACH_WORKSPACE = import.meta.env.VITE_LOCAL_OUTREACH_WORKSPACE === "true";
export function ProspectExplorer() {
  const [prospects, setProspects] = useState<any[]>([]);
  const [preparingPreviewId,setPreparingPreviewId]=useState<string|null>(null);
  const [previewForReview,setPreviewForReview]=useState<{prospect:any;url:string;opened:boolean}|null>(null);
  const [previewFallback,setPreviewFallback]=useState<{prospect:any;stage:1|2|3;websiteStatus:boolean|"unknown";overrides:ProspectEmailOverrides}|null>(null);
  const reviewedPreviewUrlRef=useRef("");
  const [loading, setLoading] = useState(true);
  const prospectFetchRequest = useRef(0);
  const [prospectTotal, setProspectTotal] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [stats, setStats] = useState({ total: 0, high: 0, contacted: 0, notContacted: 0, booked: 0, due: 0 });
  const [lastImportSummary, setLastImportSummary] = useState("");
  const [importAuditBatchId, setImportAuditBatchId] = useState(() => {
    if(LOCAL_OUTREACH_WORKSPACE)return "";
    try { return sessionStorage.getItem("bt_last_prospect_audit_batch") || ""; } catch { return ""; }
  });
  const [importAuditSkipped, setImportAuditSkipped] = useState<Array<{ prospectId: string; name: string; domain: string; status: string; reason: string }>>(() => {
    try { return JSON.parse(sessionStorage.getItem("bt_last_prospect_audit_skipped") || "[]"); } catch { return []; }
  });
  const [importAuditResults, setImportAuditResults] = useState<Array<{
    id: string; prospectId: string; name: string; domain: string; status: string;
    findingsCount: number | null; highPriorityCount: number | null; summary: string | null;
    topFinding: string | null; reportUrl: string | null; error: string | null;
  }>>([]);
  const [importAuditLoading, setImportAuditLoading] = useState(false);
  const [importAuditError, setImportAuditError] = useState("");
  const initialProspectId=new URLSearchParams(window.location.search).get("prospect");
  const [focusedProspectId,setFocusedProspectId]=useState<string|null>(initialProspectId&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(initialProspectId)?initialProspectId:null);
  const [searchQuery, setSearchQuery] = useState("");
  const [industryFilter, setIndustryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [emailFilter, setEmailFilter] = useState<ProspectEmailFilter>("all");
  const [quickFilter, setQuickFilter] = useState("all");
  const [selectedProspect, setSelectedProspect] = useState<any | null>(null);
  const [sortMode, setSortMode] = useState("newest");
  const [outreachProspect, setOutreachProspect] = useState<any | null>(null);
  const [outreachSubject, setOutreachSubject] = useState("");
  const [outreachBody, setOutreachBody] = useState("");
  const [outreachTemplateId, setOutreachTemplateId] = useState("introduction");
  const [outreachEmailOverrides, setOutreachEmailOverrides] = useState<ProspectEmailOverrides>({});
  const [outreachObservation, setOutreachObservation] = useState("");
  const [outreachDraftTouched, setOutreachDraftTouched] = useState(false);
  const [outreachRequestId, setOutreachRequestId] = useState("");
  const [outreachReplyToMessageId, setOutreachReplyToMessageId] = useState<string | null>(null);
  const [outreachSending, setOutreachSending] = useState(false);
  const [reviewLoadingId, setReviewLoadingId] = useState<string | null>(null);
  const reviewCache = useRef<Map<string, { url: string; observation: string; recommendation: string }>>(new Map());
  const [engagement, setEngagement] = useState<{ messages: any[]; tasks: any[]; events: any[] } | null>(null);
  const [engagementLoading, setEngagementLoading] = useState(false);
  const [conversionProspect, setConversionProspect] = useState<any | null>(null);
  const [conversionProduct, setConversionProduct] = useState("managed-website");
  const [conversionMarket, setConversionMarket] = useState("INTL");
  const [conversionTerm, setConversionTerm] = useState("3");
  const [conversionCommercialLoading, setConversionCommercialLoading] = useState(false);
  const [conversionSetupFee, setConversionSetupFee] = useState("0");
  const [conversionRecurringFee, setConversionRecurringFee] = useState("0");
  const [conversionContactName, setConversionContactName] = useState("");
  const [conversionEmail, setConversionEmail] = useState("");
  const [conversionPhone, setConversionPhone] = useState("");
  const [conversionWhatsapp, setConversionWhatsapp] = useState("");
  const [conversionSaving, setConversionSaving] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvFileSize, setCsvFileSize] = useState(0);
  const [showCsvPaste, setShowCsvPaste] = useState(false);
  const [csvPasteText, setCsvPasteText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scheduleProspect, setScheduleProspect] = useState<any | null>(null);
  const [followUpDays, setFollowUpDays] = useState("2,5,7");
  const [followUpStartDate, setFollowUpStartDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [bulkAction, setBulkAction] = useState<"stop_follow_up" | "delete" | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [reactivatingId, setReactivatingId] = useState<string | null>(null);
  const [manualBulkOpen, setManualBulkOpen] = useState(false);
  const [manualBulkIntroOpen, setManualBulkIntroOpen] = useState(false);


  const personalizedIntro = (prospect: any, overrides: ProspectEmailOverrides = outreachEmailOverrides) =>
    renderProspectIntroduction(prospect, overrides);

  const applyOutreachTemplate = (templateId: string, prospect = outreachProspect, observation = outreachObservation) => {
    if (!prospect) return;
    if (["introduction", "general-introduction"].includes(templateId)) {
      const draft = personalizedIntro(prospect);
      setOutreachSubject(draft.subject);
      setOutreachBody(draft.body_text);
    } else {
      const generated = buildEmailTemplateDraft(templateId, prospect, observation);
      const [subjectLine, ...bodyLines] = generated.split("\n");
      setOutreachSubject(subjectLine.replace(/^Subject:\s*/i, ""));
      setOutreachBody(bodyLines.join("\n").trim());
    }
    setOutreachDraftTouched(false);
  };

  useEffect(() => {
    if (!outreachProspect || outreachReplyToMessageId || outreachDraftTouched) return;
    applyOutreachTemplate(outreachTemplateId, outreachProspect, outreachObservation);
  }, [outreachProspect?.id, outreachTemplateId, outreachObservation, outreachReplyToMessageId, outreachDraftTouched]);

  // Jobs persist on the server; a closed upload dialog never cancels audits.
  // Poll only the current operator's most recent import batch.
  useEffect(() => {
    if (!importAuditBatchId) return;
    let active = true;
    let processing = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    let keepPolling = true;
    const refresh = async () => {
      if (processing) return true;
      processing = true;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return true;
        const endpoint = `/api/admin/prospects/import-audits/${encodeURIComponent(importAuditBatchId)}`;
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const response = await fetch(endpoint, { headers, cache: "no-store" });
        if (!response.ok) throw new Error("Could not load import audit progress.");
        const result = await response.json();
        let audits = result.audits || [];
        if (active) { setImportAuditResults(audits); setImportAuditError(""); }
        // Process the next bounded queue segment automatically while the results
        // screen is open. Cron continues recovery independently if it closes.
        const queued = audits.some((audit: any) => audit.status === "queued");
        if (active && queued) {
          const processed = await fetch(`${endpoint}/process`, {
            method: "POST", headers: { ...headers, "Content-Type": "application/json" },
            body: "{}",
          });
          if (processed.ok && active) {
            const updated = await fetch(endpoint, { headers, cache: "no-store" });
            if (updated.ok) {
              const latest = await updated.json();
              audits = latest.audits || [];
              if (active) setImportAuditResults(audits);
            }
          }
          // Rate limiting or temporary worker errors do not erase the displayed
          // queue; the next poll or scheduled worker retries it.
        }
        return audits.some((audit: any) => ["queued", "running", "processing"].includes(audit.status));
      } catch (error: any) {
        if (active) setImportAuditError(error.message || "Audit progress is temporarily unavailable.");
        return true;
      } finally {
        processing = false;
        if (active) setImportAuditLoading(false);
      }
    };
    const schedule = (delay = 10000) => {
      if (!active || !keepPolling || document.hidden) return;
      if (poll) clearTimeout(poll);
      poll = setTimeout(() => { void tick(); }, delay);
    };
    const tick = async () => {
      poll = undefined;
      if (!active || document.hidden) return;
      keepPolling = await refresh();
      schedule();
    };
    const onVisibilityChange = () => {
      if (document.hidden && poll) {
        clearTimeout(poll);
        poll = undefined;
      } else if (!document.hidden && keepPolling) {
        schedule(0);
      }
    };
    setImportAuditResults([]);
    setImportAuditLoading(true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    void tick();
    return () => {
      active = false;
      if (poll) clearTimeout(poll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [importAuditBatchId]);

  const exportImportAudits = () => {
    const rows = [
      ["Business", "Website", "Status", "Findings", "High priority", "Top finding", "Summary", "Report link", "Error"],
      ...importAuditResults.map((audit) => [
        audit.name, audit.domain, audit.status, audit.findingsCount ?? "",
        audit.highPriorityCount ?? "", audit.topFinding || "", audit.summary || "",
        audit.reportUrl || "", audit.error || "",
      ]),
      ...importAuditSkipped.map((item) => [item.name, item.domain, item.status, "", "", "", item.reason, "", ""]),
    ];
    const cell = (value: unknown) => {
      let content = String(value ?? "");
      // Prevent spreadsheet formula evaluation of untrusted prospect data.
      if (/^[=+@\-]/.test(content)) content = "'" + content;
      return '"' + content.replace(/"/g, '""') + '"';
    };
    const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = link;
    anchor.download = `prospect-audit-results-${importAuditBatchId || "latest"}.csv`;
    anchor.click();
    URL.revokeObjectURL(link);
  };

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) {
      return { prospects: [] as Record<string, any>[], duplicates: 0, error: "" };
    }
    try {
      return { ...parseProspectCsv(csvText), error: "" };
    } catch (error: any) {
      return {
        prospects: [] as Record<string, any>[],
        duplicates: 0,
        error: error?.message || "Invalid CSV file",
      };
    }
  }, [csvText]);
  const [newProspect, setNewProspect] = useState({
    name: "",
    domain: "",
    industry: "",
    location: "",
    contact_email: "",
    contact_phone: "",
    contact_whatsapp: "",
    social_url: "",
    source: "manual",
    opportunity_level: "medium",
    website_status: "unknown",
    outreach_status: "not_started",
    next_follow_up_at: "",
    notes: "",
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery, industryFilter, statusFilter, emailFilter, quickFilter, sortMode]);

  // Keep a bulk operation scoped to the current 25-row page. Changing pages,
  // filters or sort order cannot silently carry recipients into the next send.
  useEffect(() => {
    setSelectedIds([]);
  }, [currentPage, debouncedSearchQuery, industryFilter, statusFilter, emailFilter, quickFilter, sortMode,focusedProspectId]);

  const fetchProspects = useCallback(async () => {
    const requestId = ++prospectFetchRequest.current;
    try {
      setLoading(true);
      const crossTableFilter = emailFilter === "issues" || emailFilter === "suppressed";
      const emailSelect = emailFilter !== "all" && emailFilter !== "suppressed" ? ",emailIssue:sales_messages!sales_messages_prospect_id_fkey(id)" : "";
      let query = applyProspectStageEvidence(supabase.from("prospects").select(PROSPECT_STAGE_SELECT + emailSelect, crossTableFilter ? {} : { count: "exact" }));
      if(focusedProspectId)query=query.eq("id",focusedProspectId);
      else query = applyProspectEmailEvidence(filterProspectStage(query, quickFilter), emailFilter);
      const safeSearch = debouncedSearchQuery.replace(/[,%()]/g, " ").trim();
      if (safeSearch&&!focusedProspectId) {
        const pattern = `%${safeSearch}%`;
        query = query.or([
          `name.ilike.${pattern}`,
          `domain.ilike.${pattern}`,
          `industry.ilike.${pattern}`,
          `location.ilike.${pattern}`,
          `contact_email.ilike.${pattern}`,
          `contact_phone.ilike.${pattern}`,
          `outreach_status.ilike.${pattern}`,
        ].join(","));
      }
      if (!focusedProspectId&&quickFilter === "archived") query = query.not("outreach_exhausted_at", "is", null);
      else if (!focusedProspectId&&quickFilter !== "day7_completed") query = query.is("outreach_exhausted_at", null);
      if (industryFilter !== "all") query = query.ilike("industry", `%${industryFilter.trim()}%`);
      if (statusFilter !== "all") query = query.eq("outreach_status", statusFilter);
      switch (quickFilter) {
        case "follow_up_due":
          query = query.is("stage3", null).lte("next_follow_up_at", new Date().toISOString()).eq("outreach_status", "contacted").is("converted_business_id", null);
          break;
        case "new_prospects": break; // Filtered by actual send evidence above.
        case "high": query = query.eq("opportunity_level", "high"); break;
        case "contacted": query = query.in("outreach_status", CONTACTED_OUTREACH_STATUSES); break;
        case "not_contacted": query = query.in("outreach_status", NOT_CONTACTED_OUTREACH_STATUSES); break;
        case "audit_not_sent": query = query.is("last_audit_at", null); break;
        case "preview": query = query.not("preview_url", "is", null); break;
        case "replied": query = query.eq("outreach_status", "replied"); break;
        case "call_booked": query = query.eq("outreach_status", "call_booked"); break;
        case "ready": query = query.in("outreach_status", ["replied", "call_booked"]).is("converted_business_id", null); break;
      }

      const sortColumns: Record<string, { column: string; ascending: boolean }> = {
        newest: { column: "created_at", ascending: false }, oldest: { column: "created_at", ascending: true },
        name_asc: { column: "name", ascending: true }, name_desc: { column: "name", ascending: false },
        contact_asc: { column: "contact_email", ascending: true }, contact_desc: { column: "contact_email", ascending: false },
        website_asc: { column: "website_status", ascending: true }, website_desc: { column: "website_status", ascending: false },
        opportunity_asc: { column: "opportunity_level", ascending: true }, opportunity_desc: { column: "opportunity_level", ascending: false },
        score_asc: { column: "qualification_score", ascending: true }, score_desc: { column: "qualification_score", ascending: false },
        followup_asc: { column: "next_follow_up_at", ascending: true }, followup_desc: { column: "next_follow_up_at", ascending: false },
        outreach_asc: { column: "outreach_status", ascending: true }, outreach_desc: { column: "outreach_status", ascending: false },
      };
      const ordering = sortColumns[sortMode] || sortColumns.newest;
      const offset = (currentPage - 1) * PROSPECT_PAGE_SIZE;
      // Load only the data required to safely render the current page. Summary
      // counts, delivery history, and the inbox are secondary enrichment and
      // must not hold the prospect rows behind a chain of network requests.
      const ordered = query.order(ordering.column, { ascending: ordering.ascending, nullsFirst: false }).order("id", { ascending: false });
      const suppressionPromise = readProspectSuppressions(supabase);
      const pagePromise = crossTableFilter
        ? suppressionPromise.then(({ emails, error }) => {
            if (error) throw error;
            return readMatchingProspectPage<any>(
              (start, end) => ordered.range(start, end),
              (row) => matchesProspectEmailIssue(row, emails, emailFilter as "issues" | "suppressed"),
              offset, PROSPECT_PAGE_SIZE, () => requestId !== prospectFetchRequest.current,
            );
          })
        : ordered.range(offset, offset + PROSPECT_PAGE_SIZE - 1);
      const [{ data, error, count }, suppressionResult] = await Promise.all([pagePromise, suppressionPromise]);
      if (requestId !== prospectFetchRequest.current) return;
      if (error) throw error;
      setProspectTotal(count || 0);
      const blocked = suppressionResult.emails;
      const rows = (data || []).map((prospect) => ({
        ...prospect,
        _score: scoreProspect(prospect),
        _suppressed: blocked.has(normalizeProspectEmail(prospect.contact_email)),
        _contactSafetyUnknown: Boolean(suppressionResult.error),
        _latestDelivery: null,
      }));
      setProspects(rows);
      // The first page is ready now; don't keep the table in its loading state
      // while optional reporting and email context are fetched.
      setLoading(false);
      if (suppressionResult.error) {
        console.warn("Suppression status unavailable", suppressionResult.error);
        toast.error("Suppression status unavailable. Email actions are blocked until refresh succeeds.");
      }

      const prospectIds = rows.map((prospect) => prospect.id);
      const statsPromise = Promise.all([
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null),
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).eq("opportunity_level", "high"),
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).in("outreach_status", CONTACTED_OUTREACH_STATUSES),
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).eq("outreach_status", "call_booked"),
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).lte("next_follow_up_at", new Date().toISOString()).eq("outreach_status", "contacted").is("converted_business_id", null),
        supabase.from("prospects").select("id", { count: "exact", head: true }).is("outreach_exhausted_at", null).in("outreach_status", NOT_CONTACTED_OUTREACH_STATUSES),
      ]);
      const sessionPromise = supabase.auth.getSession();
      const deliveryPromise = prospectIds.length
          ? supabase.from("sales_messages").select("prospect_id,status,delivery_state,sent_at,created_at,error,provider_message_id")
              .in("prospect_id", prospectIds).eq("direction", "outbound").eq("channel", "email")
              .order("created_at", { ascending: false }).limit(PROSPECT_PAGE_SIZE * 10)
          : Promise.resolve({ data: [], error: null });
      const deliveryResult = await deliveryPromise;
      if (requestId !== prospectFetchRequest.current) return;
      const { data: deliveryRows, error: deliveryError } = deliveryResult;
      if (deliveryError) console.warn("Email delivery status unavailable", deliveryError);
      const deliveryByProspect = new Map<string, any>();
      for (const message of deliveryRows || []) if (message.prospect_id && !deliveryByProspect.has(message.prospect_id)) deliveryByProspect.set(message.prospect_id, { ...message, status: ["bounced", "complained", "rejected", "failed"].includes(message.delivery_state) ? message.delivery_state : message.status });
      const deliveryByProspectId = new Map(rows.map((prospect) => [prospect.id, { ...prospect, _latestDelivery: deliveryByProspect.get(prospect.id) || null }]));
      setProspects((current) => requestId === prospectFetchRequest.current
        ? current.map((prospect) => deliveryByProspectId.get(prospect.id) || prospect)
        : current);

      const [totalResult, highResult, contactedResult, bookedResult, dueResult, notContactedResult] = await statsPromise;
      if (requestId !== prospectFetchRequest.current) return;
      setStats({ total: totalResult.count || 0, high: highResult.count || 0, contacted: contactedResult.count || 0, booked: bookedResult.count || 0, due: dueResult.count || 0, notContacted: notContactedResult.count || 0 });
      if ([totalResult, highResult, contactedResult, bookedResult, dueResult, notContactedResult].some((result) => result.error)) {
        console.warn("Prospect summary counts are temporarily unavailable.");
      }
      const sessionResult = await sessionPromise;
      if (requestId !== prospectFetchRequest.current) return;
      const session = sessionResult.data.session;
      if (session?.access_token) {
        try {
          const inboxResponse = await fetch("/api/admin/sales-inbox", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
          if (inboxResponse.ok) {
            const inbox = await inboxResponse.json();
            const byProspect = new Map((inbox.conversations || []).map((conversation: any) => [conversation.prospect?.id, conversation]));
            if (requestId === prospectFetchRequest.current) {
              setProspects((current) => current.map((prospect) => {
                const conversation: any = byProspect.get(prospect.id);
                return conversation ? { ...prospect, _latestReply: conversation.latestReply, _latestOutbound: conversation.latestOutbound, _unreadReply: conversation.unread, _replyTaskId: conversation.replyTaskId } : prospect;
              }));
            }
          }
        } catch (inboxError) { console.warn("Sales inbox summary unavailable:", inboxError); }
      }
    } catch (error: any) {
      if (requestId !== prospectFetchRequest.current) return;
      setProspects([]);
      setProspectTotal(0);
      setSelectedIds([]);
      console.error("Error fetching prospects:", error);
      toast.error("Could not load the prospect list. Check your Sales permission and retry.");
    } finally {
      if (requestId === prospectFetchRequest.current) setLoading(false);
    }
  }, [currentPage, debouncedSearchQuery, industryFilter, statusFilter, emailFilter, quickFilter, sortMode,focusedProspectId]);

  useEffect(() => { void fetchProspects(); }, [fetchProspects]);
  // A CRM-wide task may link to a prospect outside the current paginated list.
  // Fetch that single authorized record instead of dropping the deep link.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("prospect");
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return;
    let active = true;
    void supabase.from("prospects").select("*").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (active && data && !error) setSelectedProspect({ ...data, _score: scoreProspect(data) });
    });
    return () => { active = false; };
  }, []);



  const resetNewProspect = () => {
    setNewProspect({
      name: "",
      domain: "",
      industry: "",
      location: "",
      contact_email: "",
      contact_phone: "",
      contact_whatsapp: "",
      social_url: "",
      source: "manual",
      opportunity_level: "medium",
      website_status: "unknown",
      outreach_status: "not_started",
      next_follow_up_at: "",
      notes: "",
    });
  };

  const handleAddProspect = async () => {
    if (!newProspect.name.trim()) {
      toast.error("Business name is required");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...newProspect,
        website_status: "unknown",
        domain: newProspect.domain ? cleanDomain(newProspect.domain) : null,
        contact_email: newProspect.contact_email || null,
        contact_phone: newProspect.contact_phone || null,
        contact_whatsapp: newProspect.contact_whatsapp || null,
        social_url: newProspect.social_url || null,
        next_follow_up_at: newProspect.next_follow_up_at || null,
      };
      const { data, error } = await supabase
        .from("prospects")
        .insert([payload])
        .select()
        .single();

      if (error) throw error;

      setProspects([{ ...data, _score: scoreProspect(data) }, ...prospects]);
      setIsAddModalOpen(false);
      resetNewProspect();
      toast.success("Prospect added");
    } catch (error: any) {
      console.error("Error adding prospect:", error);
      toast.error(error.message || "Failed to add prospect");
    } finally {
      setSaving(false);
    }
  };

  const updateProspect = async (id: string, patch: Record<string, any>) => {
    const previous = prospects;
    setProspects((current) => current.map((p) => (p.id === id ? { ...p, ...patch, _score: scoreProspect({ ...p, ...patch }) } : p)));
    const { error } = await supabase.from("prospects").update(patch).eq("id", id);
    if (error) {
      setProspects(previous);
      toast.error(error.message || "Prospect update failed");
      return false;
    }
    return true;
  };

  const adminProspectRequest = async (url: string, body: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error("Your admin session has expired.");
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error || "Operation failed");
    return payload;
  };

  const ensureProspectPreview = async (prospect:any):Promise<string> => {
    if(preparingPreviewId)throw new Error("A preview is already being prepared. Please wait for it to finish.");
    setPreparingPreviewId(String(prospect.id));
    try{
      const queued=await adminProspectRequest(`/api/admin/prospects/${encodeURIComponent(prospect.id)}/preview/generate`,{});
      if(queued.ready&&queued.previewUrl)return String(queued.previewUrl);
      if(!queued.jobId)throw new Error("Preview request was not queued.");
      toast.info(queued.executionPolicy==="local_only"?"Preparing this preview on your local worker…":"Preparing this preview…");
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)throw new Error("Your admin session has expired.");
      for(let attempt=0;attempt<80;attempt++){
        await new Promise(resolve=>window.setTimeout(resolve,3000));
        const response=await fetch(`/api/jobs/${encodeURIComponent(queued.jobId)}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store"});
        const job=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(job?.error||"Could not check preview progress.");
        if(job.status==="failed")throw new Error("Preview could not be generated. Check the local preview worker and try again.");
        if(job.status==="completed"){
          const url=String(job.result?.previewUrl||"");
          if(!url)throw new Error(job.result?.skipped?"This prospect is no longer eligible for a preview.":"Preview completed without a share link.");
          return url;
        }
      }
      throw new Error("Preview is still processing. Wait a little, refresh the prospect, then prepare the follow-up again.");
    }finally{setPreparingPreviewId(null);}
  };

  const reactivateProspect = async (prospect: any) => {
    if (!prospect?.outreach_exhausted_at || reactivatingId) return;
    if (!window.confirm("Reactivate " + prospect.name + "? Their email history remains intact. Old sequences will NOT restart and no email will be sent. You must explicitly enroll in a new sequence to contact them.")) return;
    setReactivatingId(prospect.id);
    try {
      await adminProspectRequest("/api/admin/prospects/" + encodeURIComponent(prospect.id) + "/reactivate", {});
      toast.success("Prospect reactivated. No sequence restarted and no email was sent.");
      setSelectedProspect(null);
      setQuickFilter("all");
      setCurrentPage(1);
      void fetchProspects();
    } catch (error: any) { toast.error(error?.message || "Unable to reactivate prospect."); }
    finally { setReactivatingId(null); }
  };

  const deleteProspect = async (id: string) => {
    if (!confirm("Delete this prospect? Scheduled follow-ups and unsent emails will be cancelled. This cannot be undone.")) return;
    try {
      const result = await adminProspectRequest("/api/admin/prospects/bulk", { ids: [id], action: "delete" });
      if (result.processed !== 1) throw new Error("Prospect could not be deleted. Refresh and check administrator permissions.");
      setProspects((current) => current.filter((prospect) => prospect.id !== id));
      setSelectedIds((current) => current.filter((selected) => selected !== id));
      toast.success("Prospect deleted and pending follow-ups cancelled.");
      void fetchProspects();
    } catch (error: any) {
      toast.error(error?.message || "Prospect could not be deleted.");
    }
  };

  const openFollowUpPlan = (prospect: any) => {
    setScheduleProspect(prospect);
    setFollowUpDays("2,5,7");
    setFollowUpStartDate(format(new Date(), "yyyy-MM-dd"));
  };

  const saveFollowUpPlan = async () => {
    if (!scheduleProspect || scheduleSaving) return;
    const parts = followUpDays.split(",").map((value) => value.trim()).filter(Boolean);
    if (!parts.length || parts.length > 3 || parts.some((value) => !/^\d+$/.test(value))) {
      toast.error("Enter up to 3 day offsets (for example: 2,5,7).");
      return;
    }
    const days = [...new Set(parts.map(Number))].sort((a, b) => a - b);
    if (days.some((day) => day < 1 || day > 365)) {
      toast.error("Day offsets must be from 1 to 365.");
      return;
    }
    const startAt = new Date(`${followUpStartDate}T09:00:00`);
    if (!followUpStartDate || !Number.isFinite(startAt.getTime())) {
      toast.error("Choose a valid start date.");
      return;
    }
    try {
      setScheduleSaving(true);
      const payload = await adminProspectRequest(
        `/api/admin/prospects/${encodeURIComponent(scheduleProspect.id)}/follow-up-plan`,
        { startAt: startAt.toISOString(), days },
      );
      if (payload.prospect) {
        setProspects((current) => current.map((item) => item.id === scheduleProspect.id ? { ...item, ...payload.prospect } : item));
        setSelectedProspect((current: any) => current?.id === scheduleProspect.id ? { ...current, ...payload.prospect } : current);
      }
      toast.success(`${days.length} follow-up reminder${days.length === 1 ? "" : "s"} scheduled.`);
      if (selectedProspect?.id === scheduleProspect.id) void loadEngagement(scheduleProspect.id);
      setScheduleProspect(null);
    } catch (error: any) {
      toast.error(error?.message || "Could not schedule follow-ups.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  };

  const executeBulkAction = async () => {
    if (!bulkAction || !selectedIds.length || bulkSaving) return;
    const ids = [...selectedIds];
    let completed = 0;
    const processedIds = new Set<string>();
    try {
      setBulkSaving(true);
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const result = await adminProspectRequest("/api/admin/prospects/bulk", { ids: chunk, action: bulkAction });
        for (const id of (result.processedIds || [])) processedIds.add(id);
        completed = processedIds.size;
        if (result.failedIds?.length || result.processed !== chunk.length) {
          throw new Error("Some prospects could not be processed. Review administrator permissions and remaining records.");
        }
      }
      toast.success(bulkAction === "delete"
        ? `${completed} prospects deleted; pending actions cancelled.`
        : `${completed} prospects marked Lost; follow-ups and pending emails cancelled.`);
      setSelectedIds([]);
      setBulkAction(null);
    } catch (error: any) {
      toast.error(`${completed} processed. ${error?.message || "Bulk action failed."} Refresh and review remaining prospects.`);
      setSelectedIds(ids.filter(id => !processedIds.has(id)));
      setBulkAction(null);
    } finally {
      setBulkSaving(false);
      await fetchProspects();
    }
  };

  const prepareRecipientReview = async (prospect: any, options: { refresh?: boolean; silentFailure?: boolean } = {}) => {
    if (!options.refresh && isRecipientReviewUrl(prospect.preview_url)) return prospect.preview_url;
    setReviewLoadingId(prospect.id);
    try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      if (!options.silentFailure) toast.error("Your admin session has expired. Sign in again and retry.");
      return "";
    }
    const response = await fetch(`/api/admin/prospects/${encodeURIComponent(prospect.id)}/website-review`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.reportUrl || !payload?.report) {
      if (!options.silentFailure) toast.error(payload?.error || "The website could not be analysed. No recipient review was created.");
      return "";
    }
    const insight = getConfirmedReviewInsight(payload.report);
    reviewCache.current.set(prospect.id, { url: payload.reportUrl, observation: insight?.observation || getConfirmedReviewObservation(payload.report), recommendation: insight?.recommendation || "" });
    const updated = {
      ...prospect,
      preview_url: payload.reportUrl,
      audit_report_url: payload.reportUrl,
      preview_generated_at: payload.preparedAt,
      last_audit_at: payload.preparedAt,
      opportunity_level: payload.report.findings?.some((finding: any) => finding.priority === "high") ? "high" : "medium",
    };
    setProspects((current) => current.map((item) => item.id === prospect.id ? { ...item, ...updated, _score: scoreProspect({ ...item, ...updated }) } : item));
    setSelectedProspect((current: any) => current?.id === prospect.id ? { ...current, ...updated } : current);
    return payload.reportUrl as string;
    } catch (error: any) {
      if (!options.silentFailure) toast.error(error?.message || "Website review could not be prepared.");
      return "";
    } finally {
      setReviewLoadingId((current) => current === prospect.id ? null : current);
    }
  };

  const runQuickAudit = async (prospect: any) => {
    if(LOCAL_OUTREACH_WORKSPACE){toast.info("Website audits remain in the hosted workspace.");return;}
    const reviewTab = window.open("about:blank", "_blank");
    const reportUrl = await prepareRecipientReview(prospect, { refresh: true });
    if (!reportUrl) { reviewTab?.close(); return; }
    if (reviewTab) reviewTab.location.href = reportUrl;
    else await navigator.clipboard.writeText(reportUrl).catch(() => undefined);
    toast.success("Website review prepared and saved. The recipient link opens the findings and recommended direction.");
  };

  const prepareDesignConcept = (prospect: any) => {
    const hasSite = Boolean(prospect.domain) && prospect.website_status !== "no_website";
    const params = new URLSearchParams({
      sales: "1", prospectId: String(prospect.id),
      designPack: recommendDesignPack({industry:String(prospect.industry || ""),goal:"enquiries"}).pack.id,
      mode: hasSite ? "website" : "business",
      business: String(prospect.name || ""),
      website: hasSite ? (/^https?:\/\//i.test(prospect.domain) ? prospect.domain : `https://${prospect.domain}`) : "",
      location: String(prospect.location || ""),
      service: String(prospect.industry || ""),
    });
    window.open(`/generate-preview?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  const generatePreviewLink = async (prospect: any) => {
    if(LOCAL_OUTREACH_WORKSPACE){toast.info("Prepare new review links in the hosted workspace.");return "";}
    const previewUrl = await prepareRecipientReview(prospect);
    if (!previewUrl) return "";
    await navigator.clipboard.writeText(previewUrl).catch(() => undefined);
    window.open(previewUrl, "_blank", "noopener,noreferrer");
    toast.success("Recipient website review link copied and opened.");
    return previewUrl;
  };

  const resetCsvImport = () => {
    setCsvText("");
    setCsvFileName("");
    setCsvFileSize(0);
    setCsvPasteText("");
    setShowCsvPaste(false);
    if (csvFileInputRef.current) csvFileInputRef.current.value = "";
  };

  const loadCsvFile = async (file?: File) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Choose a CSV file ending in .csv");
      return;
    }
    if (file.size > 500_000) {
      toast.error("CSV file must be 500 KB or smaller");
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) throw new Error("The selected CSV file is empty");

      setCsvText(text);
      setCsvFileName(file.name);
      setCsvFileSize(file.size);
      setCsvPasteText("");
      setShowCsvPaste(false);
    } catch (error: any) {
      resetCsvImport();
      toast.error(error?.message || "The CSV file could not be read");
    }
  };

  const handleCsvFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    void loadCsvFile(event.target.files?.[0]);
  };

  const handleCsvDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const file = event.dataTransfer.files?.[0];
    if (file) void loadCsvFile(file);
  };

  const downloadCsvTemplate = () => {
    const template = [
      [
        "business_name",
        "website",
        "industry",
        "market",
        "city_area",
        "email",
        "phone",
        "whatsapp",
        "social_url",
        "source_note",
        "pitch_angle",
        "notes",
      ],
      [
        "Example Dental Clinic",
        "example.com",
        "Dental clinic",
        "Malaysia",
        "Kuala Lumpur",
        "hello@example.com",
        "+60123456789",
        "60123456789",
        "https://instagram.com/example",
        "Official website",
        "Improve booking CTA and local SEO",
        "Owner-led practice",
      ],
    ];
    const csv = template
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bennie-prospect-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async () => {
    if (!csvText.trim()) return toast.error("Choose a CSV file first");
    if (csvPreview.error) return toast.error(csvPreview.error);
    if (!csvPreview.prospects.length) return toast.error("No valid prospects found in this CSV");

    try {
      setImportingCsv(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Your admin session has expired. Sign in again and retry.");
      }

      const response = await fetch("/api/admin/prospects/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ csv: csvText }),
      });

      const rawResponse = await response.text();
      let payload: any = {};
      try {
        payload = rawResponse ? JSON.parse(rawResponse) : {};
      } catch {
        payload = {};
      }

      if (!response.ok) {
        throw new Error(
          payload?.error
            || rawResponse
            || `CSV import failed with status ${response.status}`,
        );
      }

      // Always reconcile with the server after import, rather than append an unverified local list.
      // The refresh also exposes imported prospects previously hidden by filters.
      setQuickFilter("all");
      setSearchQuery("");
      setIndustryFilter("all");
      setStatusFilter("all"); setEmailFilter("all");
      setSortMode("newest");
      await fetchProspects();

      const imported = Number(payload.imported || 0);
      const duplicates = Number(payload.duplicates || 0);
      const reasons = payload.skippedReasons || {};
      setLastImportSummary(`Import: ${imported} added, ${duplicates} skipped. ${Number(reasons.existingEmail || 0)} duplicate emails, ${Number(reasons.existingDomain || 0)} duplicate domains, ${Number(reasons.existingBusiness || 0)} business matches, ${Number(reasons.withinFile || 0)} duplicates within CSV. ${Number(payload.auditsQueued || 0)} automatic website audits queued.`);
      const skippedAudits = Array.isArray(payload.auditSkipped) ? payload.auditSkipped : [];
      setImportAuditSkipped(skippedAudits);
      if (payload.importBatchId) {
        try {
          sessionStorage.setItem("bt_last_prospect_audit_batch", payload.importBatchId);
          sessionStorage.setItem("bt_last_prospect_audit_skipped", JSON.stringify(skippedAudits));
        } catch { /* browser storage optional */ }
        setImportAuditBatchId(payload.importBatchId);
      }
      if (payload.auditQueueError) toast.error(payload.auditQueueError);
      resetCsvImport();
      setIsImportModalOpen(false);

      if (imported === 0 && duplicates > 0) {
        toast.info(`Nothing new to import. ${duplicates} duplicate prospect(s) were skipped.`);
      } else {
        toast.success(
          `${imported} prospect${imported === 1 ? "" : "s"} imported${duplicates ? `; ${duplicates} duplicate${duplicates === 1 ? "" : "s"} skipped` : ""}.`,
        );
      }
    } catch (error: any) {
      console.error("CSV import failed:", error);
      toast.error(error?.message || "CSV import failed");
    } finally {
      setImportingCsv(false);
    }
  };

  // The server query already applies search, filters, sorting and pagination.
  const sortedProspects = prospects;

  const visibleIds = useMemo(() => sortedProspects.map((prospect) => String(prospect.id)), [sortedProspects]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
  const toggleVisibleSelection = (checked: boolean) => {
    const visible = new Set(visibleIds);
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visible.has(id)));
  };


  const replyCenterProspects = useMemo(
    () =>
      prospects
        .filter((prospect) => Boolean(prospect._latestReply))
        .sort((left, right) => {
          const leftAt = new Date(left._latestReply?.sent_at || left._latestReply?.created_at || 0).getTime();
          const rightAt = new Date(right._latestReply?.sent_at || right._latestReply?.created_at || 0).getTime();
          return rightAt - leftAt;
        })
        .slice(0, 12),
    [prospects],
  );

  const unreadReplyCount = useMemo(
    () => prospects.filter((prospect) => prospect._latestReply && prospect._unreadReply).length,
    [prospects],
  );

  const pageCount = Math.max(1, Math.ceil(prospectTotal / PROSPECT_PAGE_SIZE));
  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const selectSummaryFilter = (filter: string) => {
    setSearchQuery("");
    setIndustryFilter("all");
    setStatusFilter("all"); setEmailFilter("all");
    setQuickFilter(filter);
  };

  const exportCsv = () => {
    const rows = [
      ["Name", "Domain", "Industry", "Location", "Email", "Phone", "WhatsApp", "Social", "Website Status", "Opportunity", "Outreach Status", "Next Follow Up", "Preview URL", "Notes", "Email Delivery", "Email Sent At", "Email Error", "Bulk Outreach Status", "Bulk Outreach Remarks", "Bulk Remark At", "Suppressed"],
      ...sortedProspects.map((p) => [
        p.name,
        p.domain || "",
        p.industry || "",
        p.location || "",
        p.contact_email || "",
        p.contact_phone || "",
        p.contact_whatsapp || "",
        p.social_url || "",
        p.website_status || "",
        p.opportunity_level || "",
        p.outreach_status || "",
        p.next_follow_up_at || "",
        p.preview_url || "",
        p.notes || "",
        p._latestDelivery?.status || "",
        p._latestDelivery?.sent_at || "",
        formatOutreachRemark(p._latestDelivery?.error),
        p.outreach_last_bulk_status || "",
        p.outreach_last_bulk_remark || "",
        p.outreach_last_bulk_remark_at || "",
        p._suppressed ? "yes" : "no",
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bennie-sales-prospects.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Prospect CSV exported");
  };

  const seedMalaysiaDentalSearch = () => {
    setSearchQuery("dental malaysia");
    setNewProspect({
      ...newProspect,
      industry: "Dental Clinic",
      location: "Malaysia",
      website_status: "unknown",
      opportunity_level: "high",
      notes: "Prioritize clinics with no website, outdated mobile UX, missing WhatsApp CTA, weak local SEO, or no online booking path.",
    });
    setIsAddModalOpen(true);
  };

  const loadEngagement = async (prospectId: string) => {
    try {
      setEngagementLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired.");
      const response = await fetch(
        `/api/admin/prospects/${encodeURIComponent(prospectId)}/engagement`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Conversation could not be loaded.");
      setEngagement({
        messages: payload.messages || [],
        tasks: payload.tasks || [],
        events: payload.events || [],
      });
    } catch (error: any) {
      setEngagement(null);
      toast.error(error?.message || "Conversation could not be loaded.");
    } finally {
      setEngagementLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedProspect?.id) {
      setEngagement(null);
      return;
    }
    void loadEngagement(selectedProspect.id);
  }, [selectedProspect?.id]);

  const updateSalesTask = async (taskId: string, status: "completed" | "dismissed") => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return toast.error("Your admin session has expired.");
    const response = await fetch(`/api/admin/sales-tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ status }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return toast.error(payload?.error || "Task could not be updated.");
    setEngagement((current) => current ? {
      ...current,
      tasks: current.tasks.map((task) => task.id === taskId ? { ...task, status } : task),
    } : current);
    setProspects((current) =>
      current.map((prospect) =>
        prospect._replyTaskId === taskId
          ? { ...prospect, _unreadReply: false, _replyTaskId: null }
          : prospect,
      ),
    );
    toast.success(status === "completed" ? "Task completed" : "Task dismissed");
  };

  const setFollowUp = async (prospect: any, dateValue: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired.");
      const dueAt = dateValue ? new Date(`${dateValue}T09:00:00`).toISOString() : null;
      const response = await fetch(`/api/admin/prospects/${encodeURIComponent(prospect.id)}/follow-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ dueAt }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Follow-up could not be saved.");
      if (payload.prospect) {
        setProspects((current) => current.map((item) => item.id === prospect.id ? { ...item, ...payload.prospect } : item));
        if (selectedProspect?.id === prospect.id) setSelectedProspect((current: any) => current ? { ...current, ...payload.prospect } : current);
      }
      if (selectedProspect?.id === prospect.id) void loadEngagement(prospect.id);
      toast.success(dueAt ? "Follow-up scheduled" : "Follow-up cleared");
    } catch (error: any) {
      toast.error(error?.message || "Follow-up could not be saved.");
    }
  };

  const openConversion = (prospect: any) => {
    if(LOCAL_OUTREACH_WORKSPACE){toast.info("Customer conversion remains in the hosted workspace.");return;}
    setConversionProspect(prospect);
    setConversionContactName("");
    setConversionEmail(prospect.contact_email || "");
    setConversionPhone(prospect.contact_phone || "");
    setConversionWhatsapp(prospect.contact_whatsapp || "");
    setConversionSetupFee("0");
    setConversionRecurringFee("0");
  };

  useEffect(() => {
    if (!conversionProspect || conversionProduct === "custom-website") return;
    const controller = new AbortController();
    setConversionCommercialLoading(true);
    fetch(`/api/public/pricing?market=${conversionMarket}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.error || "Commercial catalogue unavailable");
        const product = Array.isArray(payload.products)
          ? payload.products.find((item: any) => item.slug === conversionProduct)
          : null;
        if (!product?.price) throw new Error("Selected product is not configured for this market");
        setConversionTerm(String(Number(product.price.minimumTermMonths || 3)));
        setConversionSetupFee(String(Number(product.price.setupFee || 0)));
        setConversionRecurringFee(String(Number(product.price.monthlyPrice || 0)));
      })
      .catch((error) => {
        if (error?.name !== "AbortError") console.warn("Could not load current conversion terms:", error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setConversionCommercialLoading(false);
      });
    return () => controller.abort();
  }, [conversionMarket, conversionProduct, conversionProspect]);

  const preparePreviewAndEmail = async (prospect: any) => {
    if (prospect._suppressed || prospect._contactSafetyUnknown) return toast.error("Recipient is suppressed or suppression status is unavailable. Outreach is blocked.");
    if (["contacted", "queued"].includes(String(prospect.outreach_status || ""))) {
      await openOutreachComposer(prospect);
      return;
    }
    let previewUrl = "";
    try {
      const parsed = new URL(String(prospect.design_preview_url || ""), window.location.origin);
      if (parsed.origin === window.location.origin && !parsed.hash
        && (/^\/preview\/prospect\/[A-Za-z0-9_-]{8,160}$/.test(parsed.pathname)
          || /^\/p\/s_[A-Za-z0-9_-]{20}$/.test(parsed.pathname))) previewUrl = parsed.href;
    } catch { /* Missing, generic or foreign previews cannot be used in the first email. */ }
    if (!previewUrl) {
      prepareDesignConcept(prospect);
      toast.info("The personalized preview builder is open. Finish and save the preview, then refresh this prospect and prepare the email.");
      return;
    }
    await openOutreachComposer({ ...prospect, design_preview_url: previewUrl });
  };

  const convertProspect = async () => {
    if (!conversionProspect) return;
    try {
      setConversionSaving(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Your admin session has expired.");
      const response = await fetch(
        `/api/admin/prospects/${encodeURIComponent(conversionProspect.id)}/convert`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            productSlug: conversionProduct,
            market: conversionMarket,
            termMonths: Number(conversionTerm),
            setupFee: Math.max(0, Number(conversionSetupFee) || 0),
            recurringFee: Math.max(0, Number(conversionRecurringFee) || 0),
            customerName: conversionProspect.name,
            contactName: conversionContactName.trim() || null,
            contactEmail: conversionEmail.trim() || null,
            contactPhone: conversionPhone.trim() || null,
            contactWhatsapp: conversionWhatsapp.trim() || null,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || "Prospect could not be converted.");
      if (payload?.prospect) {
        setProspects((current) => current.map((item) =>
          item.id === payload.prospect.id
            ? { ...item, ...payload.prospect, _score: scoreProspect({ ...item, ...payload.prospect }) }
            : item,
        ));
        if (selectedProspect?.id === payload.prospect.id) {
          setSelectedProspect({ ...selectedProspect, ...payload.prospect });
        }
      }
      setConversionProspect(null);
      const accountStatus = String(payload?.business?.accountStatus || "");
      toast.success(
        ["existing_user_attached", "existing_user_notified"].includes(accountStatus)
          ? "Customer workspace created and the existing account is attached."
          : accountStatus === "invite_sent"
            ? "Customer workspace created and onboarding invitation sent."
            : accountStatus === "invite_delivery_pending"
              ? "Customer workspace created. Invitation delivery needs a retry, but account claiming is ready."
              : "Customer workspace created. Add a customer email before onboarding.",
      );
    } catch (error: any) {
      toast.error(error?.message || "Prospect could not be converted.");
    } finally {
      setConversionSaving(false);
    }
  };

  const openOutreachComposer = async (prospect: any, replyToMessage?: any, auditObservation = "", templateIdOverride?: string) => {
    if (prospect._suppressed || prospect._contactSafetyUnknown) {
      toast.error("Recipient is suppressed or suppression status cannot be checked.");
      return;
    }
    if (!prospect.contact_email) {
      toast.error("Add an email address for this prospect first.");
      return;
    }
    let previewFallbackCandidate:{prospect:any;stage:1|2|3;websiteStatus:boolean|"unknown";overrides:ProspectEmailOverrides}|null=null;

    // Select the next email by delivered history. Do not prepare a fresh audit
    // or recycle the opening email for a prospect already contacted.
    if (!replyToMessage && !templateIdOverride && ["contacted", "queued"].includes(String(prospect.outreach_status || ""))) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("Admin session expired.");
        const headers = { Authorization: "Bearer " + session.access_token };
        const [historyResponse, templateResponse] = await Promise.all([
          fetch("/api/admin/prospects/" + encodeURIComponent(prospect.id) + "/engagement", { headers, cache: "no-store" }),
          fetch("/api/admin/sales-automation/templates", { headers, cache: "no-store" }),
        ]);
        if (!historyResponse.ok || !templateResponse.ok) throw new Error("Could not verify sent history and templates.");
        const history = await historyResponse.json();
        const templateSettings = await templateResponse.json();
        const next = chooseProspectFollowUp(prospect, history.messages || []);
        if (next.kind === "stop") { toast.info(next.reason || "Follow-up is not available."); return; }
        if (next.kind === "wait") {
          toast.info("Follow-up " + next.stage + "/3 is due " + new Date(String(next.dueAt)).toLocaleString() + ". No email was sent.");
          return;
        }
        if (next.kind === "follow_up" && next.stage) {
          const overrides = (templateSettings.overrides || {}) as ProspectEmailOverrides;
          const verifiedWebsite = Boolean(prospect.website_evidence_source_url && prospect.website_verified_at
            && prospect.website_verification_method && prospect.website_finding && prospect.website_verified_by);
          const websiteStatus: boolean | "unknown" = !verifiedWebsite ? "unknown"
            : String(prospect.website_status || "").toLowerCase() === "no_website" ? false
              : ["weak", "average", "strong"].includes(String(prospect.website_status || "").toLowerCase()) ? true : "unknown";
          const assets = [
            { url: prospect.design_preview_url, kind: "design" as const },
            { url: prospect.audit_report_url, kind: "audit" as const },
            { url: prospect.preview_url, kind: "audit" as const },
          ];
          const required=requiredFollowUpAssetKind(next.policy,next.stage);
          if(required==="design"&&next.stage===1)previewFallbackCandidate={prospect,stage:next.stage,websiteStatus,overrides};
          let asset = assets.find(({ url, kind }) => {
            if(required&&kind!==required)return false;
            try {
              const parsed = new URL(String(url || ""), window.location.origin);
              if (parsed.origin !== (LOCAL_OUTREACH_WORKSPACE ? "https://app.bennietay.com" : window.location.origin) || parsed.hash) return false;
              if (kind === "design") return /^\/preview\/prospect\/[A-Za-z0-9_-]{8,160}$/.test(parsed.pathname)||/^\/p\/s_[A-Za-z0-9_-]{20}$/.test(parsed.pathname);
              return /^\/review\/[A-Za-z0-9_-]{22}$/.test(parsed.pathname)
                || (parsed.pathname === "/website-audit" && Boolean(parsed.searchParams.get("report") && parsed.searchParams.get("key")));
            } catch { return false; }
          });
          if(required&&!asset){
            const previewUrl=await ensureProspectPreview(prospect);
            setPreviewForReview({prospect:{...prospect,design_preview_url:previewUrl},url:previewUrl,opened:false});
            toast.success("Preview is ready. Open it and check the pages before preparing the email.");
            return;
          }
          if(required==="design"&&asset){
            const parsed=new URL(String(asset.url),window.location.origin);
            const check=await fetch("/api/public/prospect-preview/"+encodeURIComponent(parsed.pathname.split("/").pop()||""),{cache:"no-store"});
            if(!check.ok){const previewUrl=await ensureProspectPreview(prospect);setPreviewForReview({prospect:{...prospect,design_preview_url:previewUrl},url:previewUrl,opened:false});toast.success("A fresh preview is ready to inspect.");return;}
            if(reviewedPreviewUrlRef.current!==asset.url){setPreviewForReview({prospect:{...prospect,design_preview_url:asset.url},url:asset.url,opened:false});return;}
          }
          const observation = hasWebsiteProof(prospect) ? String(prospect.website_finding||"").trim() : "";
          const templateId = chooseProspectFollowUpTemplate(next.stage, websiteStatus, asset?.kind, next.policy) as ProspectEmailTemplateKey;
          const name = String(prospect.name || "your business");
          const firstName = safeContactGreeting(prospect.contact_first_name || prospect.contact_name,name);
          const draft = renderProspectEmailTemplate(templateId, {
            first_name: firstName, business_name: name, industry: prospect.industry,
            asset_url: asset && (!(templateId === "preview_existing_close" || templateId === "preview_no_site_close") || asset.kind === "design") ? new URL(String(asset.url), LOCAL_OUTREACH_WORKSPACE ? "https://app.bennietay.com" : window.location.origin).href : "",
            portfolio_url: PORTFOLIO_URL,
            specific_observation: observation,
          }, overrides);
          setOutreachProspect(prospect);
          setOutreachReplyToMessageId(null);
          setOutreachTemplateId(templateId);
          setOutreachObservation("");
          setOutreachSubject(draft.subject);
          setOutreachBody(draft.body_text);
          setOutreachDraftTouched(true);
          setOutreachRequestId(crypto.randomUUID());
          return;
        }
      } catch (error: any) {
        if(previewFallbackCandidate)setPreviewFallback(previewFallbackCandidate);
        else toast.error(error?.message || "Could not prepare follow-up safely.");
        return;
      }
    }
    const initialTemplateId = replyToMessage ? "interested" : templateIdOverride || "introduction";
    const initialObservation = templateIdOverride === "general-introduction"
      ? ""
      : auditObservation || reviewCache.current.get(prospect.id)?.observation || getOutreachObservation(prospect.notes) || "";
    let currentIntroOverrides = outreachEmailOverrides;
    if (!replyToMessage && ["introduction", "general-introduction"].includes(initialTemplateId)) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/sales-automation/templates", {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Could not load the current template.");
        currentIntroOverrides = payload.overrides || {};
        setOutreachEmailOverrides(currentIntroOverrides);
      } catch (error: any) {
        toast.error(error.message || "Unable to load current email template.");
        return;
      }
    }
    setOutreachProspect(prospect);
    setOutreachReplyToMessageId(replyToMessage?.id || null);
    setOutreachTemplateId(initialTemplateId);
    setOutreachObservation(initialObservation);
    setOutreachDraftTouched(false);
    if (replyToMessage) {
      const priorSubject = String(replyToMessage.subject || `Website conversation with ${prospect.name}`).replace(/^Re:\s*/i, "");
      setOutreachSubject(`Re: ${priorSubject}`);
      setOutreachBody(`Hi ${prospect.name},\n\nThanks for your reply.\n\n\n\nBest,\nBennie`);
    } else if (["introduction", "general-introduction"].includes(initialTemplateId)) {
      const draft = personalizedIntro(prospect, currentIntroOverrides);
      setOutreachSubject(draft.subject);
      setOutreachBody(draft.body_text);
    } else {
      const generated = buildEmailTemplateDraft(initialTemplateId, prospect, initialObservation);
      const [subjectLine, ...bodyLines] = generated.split("\n");
      setOutreachSubject(subjectLine.replace(/^Subject:\s*/i, ""));
      setOutreachBody(bodyLines.join("\n").trim());
    }
    setOutreachRequestId(crypto.randomUUID());
  };

  const preparePortfolioFallback=()=>{
    if(!previewFallback)return;
    const {prospect,stage,overrides}=previewFallback;
    const templateId:ProspectEmailTemplateKey=stage!==1?"day8_neutral":"day3_portfolio_existing";
    const name=String(prospect.name||"your business");
    const draft=renderProspectEmailTemplate(templateId,{first_name:safeContactGreeting(prospect.contact_first_name||prospect.contact_name,name),business_name:name,industry:prospect.industry,portfolio_url:PORTFOLIO_URL,asset_url:""},overrides);
    setOutreachProspect(prospect);setOutreachReplyToMessageId(null);setOutreachTemplateId(templateId);setOutreachObservation("");setOutreachSubject(draft.subject);setOutreachBody(draft.body_text);setOutreachDraftTouched(true);setOutreachRequestId(crypto.randomUUID());setPreviewFallback(null);
    toast.info("Portfolio-only follow-up prepared. No prospect preview link is included.");
  };

  const closeOutreachComposer = () => {
    if (outreachSending) return;
    setOutreachProspect(null);
    setOutreachSubject("");
    setOutreachBody("");
    setOutreachObservation("");
    setOutreachDraftTouched(false);
    setOutreachReplyToMessageId(null);
    setOutreachRequestId("");
  };

  const copyOutreachDraft = async () => {
    if (!outreachProspect || !outreachSubject.trim() || !outreachBody.trim()) return;
    try {
      await navigator.clipboard.writeText(`To: ${outreachProspect.contact_email}\nSubject: ${outreachSubject.trim()}\n\n${outreachBody.trim()}`);
      toast.success("Email draft copied.");
    } catch {
      toast.error("Could not copy the draft. Check clipboard permissions.");
    }
  };

  const sendOutreach = async () => {
    if (!outreachProspect || !outreachBody.trim()) return;
    if (!outreachSubject.trim()) {
      toast.error("Add an email subject");
      return;
    }
    if (!outreachReplyToMessageId && !["introduction", "general-introduction"].includes(outreachTemplateId) && !isStagedFollowUpTemplate(outreachTemplateId) && outreachObservation.trim().length < 10 && !outreachProspect.preview_url) {
      toast.error("Prepare a website review or add a specific verified observation before sending this follow-up.");
      return;
    }
    if (hasUnresolvedEmailPlaceholders(`${outreachSubject}\n${outreachBody}`)) {
      toast.error("Complete every bracketed detail before sending.");
      return;
    }

    try {
      setOutreachSending(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Your admin session has expired. Sign in again and retry.");
      }

      const response = await fetch(
        `/api/admin/prospects/${encodeURIComponent(outreachProspect.id)}/outreach`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            action: "send",
            channel: "email",
            subject: outreachSubject.trim(),
            bodyText: outreachBody.trim(),
            observation: outreachReplyToMessageId ? "" : ["introduction","general-introduction"].includes(outreachTemplateId) ? (hasWebsiteProof(outreachProspect) && outreachBody.includes(String(outreachProspect.website_finding||"").trim()) ? String(outreachProspect.website_finding).trim() : "") : outreachObservation.trim(),
            templateId: outreachTemplateId,
            reviewUrl: outreachReplyToMessageId ? null : outreachProspect.preview_url || null,
            replyToMessageId: outreachReplyToMessageId,
            requestId: outreachRequestId || crypto.randomUUID(),
          }),
        },
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || "Email could not be sent");
      }

      if (payload?.prospect) {
        setProspects((current) =>
          current.map((prospect) =>
            prospect.id === payload.prospect.id
              ? {
                  ...prospect,
                  ...payload.prospect,
                  _score: scoreProspect({ ...prospect, ...payload.prospect }),
                }
              : prospect,
          ),
        );
      }

      const followUpNotice = payload?.followUp?.status === "queued"
        ? ` Website review email scheduled for ${new Date(payload.followUp.scheduledAt).toLocaleString()}.`
        : payload?.followUp?.status === "draft"
          ? ` Manual follow-up drafts prepared for review. No follow-up emails are sent automatically.`
          : "";
      toast.success(payload?.queuedLocal ? "Queued for local outreach worker. No email submitted yet." : payload?.alreadySent
        ? `This email was already sent; no duplicate was created.${followUpNotice}`
        : `Email accepted by provider. Delivery confirmation is pending.${followUpNotice}`);
      setOutreachProspect(null);
      setOutreachSubject("");
      setOutreachBody("");
      setOutreachObservation("");
      setOutreachDraftTouched(false);
      setOutreachReplyToMessageId(null);
      setOutreachRequestId("");
      // Re-read the provider state immediately so the list reflects this send.
      void fetchProspects();
      if (selectedProspect?.id === outreachProspect.id) {
        void loadEngagement(outreachProspect.id);
      }
    } catch (error: any) {
      console.error("Direct email outreach failed:", error);
      toast.error(error?.message || "Email could not be sent");
    } finally {
      setOutreachSending(false);
    }
  };

  const renderContactActions = (prospect: any) => {
    const phoneHref = prospect.contact_phone ? `tel:${prospect.contact_phone}` : "";
    const whatsappNumber = String(
      prospect.contact_whatsapp || prospect.contact_phone || "",
    ).replace(/[^0-9]/g, "");
    const verifiedNote = getOutreachObservation(prospect.notes);
    const inlineFix = reviewCache.current.get(prospect.id)?.recommendation || "";
    const whatsappText = verifiedNote && inlineFix
      ? `Hi ${prospect.name} team, I checked your website and noticed ${verifiedNote}. I would improve that by ${inlineFix}. Bennie Studio builds and manages enquiry-focused websites. Would a scope and price for that change be useful? — Bennie`
      : verifiedNote
        ? `Hi ${prospect.name} team, I noticed ${verifiedNote} on your website. I would make the main quote or contact action easier to find on that page. Bennie Studio can implement and maintain it. Would a scope and price be useful? — Bennie`
        : `Hi ${prospect.name} team, I help service businesses build and manage sites with a clearer path to contact, quote or book. Is improving the website a priority this quarter? — Bennie`;
    const whatsappHref = whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`
      : "";

    return (
      <div className="flex flex-wrap gap-1.5">
        {prospect.contact_email && !prospect._suppressed && !prospect._contactSafetyUnknown && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void preparePreviewAndEmail(prospect)}
            className="h-8 rounded-xl px-3 text-xs font-bold"
          >
            <Mail className="mr-1.5 h-3 w-3" />
            Email
          </Button>
        )}
        {phoneHref && (
          <a href={phoneHref} className="inline-flex h-8 items-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <Phone className="mr-1.5 h-3 w-3" />Call
          </a>
        )}
        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquare className="mr-1.5 h-3 w-3" />
            WhatsApp
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8 pt-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Prospect <span className="text-indigo-600">Pipeline</span>
          </h1>
          <p className="mt-1 max-w-3xl text-sm font-medium leading-6 text-slate-500">
            Build targeted lead lists, qualify weak websites, generate preview/audit links, and track follow-up status before prospects become customers.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" className="rounded-xl border-slate-200" onClick={seedMalaysiaDentalSearch}>Malaysia Dental</Button>
          <Button variant="outline" className="rounded-xl border-slate-200" onClick={() => setIsImportModalOpen(true)}><Upload className="mr-2 h-4 w-4" />Import CSV</Button>
          <RecipientConsentImport />
          <Button variant="outline" className="rounded-xl border-slate-200" onClick={exportCsv}><Download className="mr-2 h-4 w-4" />Export CSV</Button>
          <Button onClick={() => setIsAddModalOpen(true)} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold">
            <Plus className="h-4 w-4 mr-2" /> Add Prospect
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden rounded-[2rem] border-slate-100 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-white px-5 py-5 text-slate-950 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-indigo-700">Sales Reply Center</p>
              {unreadReplyCount > 0 && (
                <Badge className="border-none bg-indigo-500 text-white">{unreadReplyCount} unread</Badge>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Recent inbound conversations, reply classification, delivery state, and next follow-up in one queue. For emails not yet linked to a prospect, open the unmatched reply review.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950"
            onClick={() => setQuickFilter("replied")}
          >
            View all replied prospects
          </Button>
          <a className="text-sm font-semibold text-indigo-700 underline" href="/admin/sales_automation?tab=completion">Review unmatched replies</a>
        </div>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" /></div>
          ) : replyCenterProspects.length === 0 ? (
            <div className="p-8 text-center">
              <Mail className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No inbound sales replies yet</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">New Resend replies will appear here automatically and remain linked to the full prospect thread.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {replyCenterProspects.map((prospect) => {
                const reply = prospect._latestReply;
                const replyAt = new Date(reply.sent_at || reply.created_at);
                return (
                  <div key={prospect.id} className={`grid gap-4 p-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(190px,.7fr)_auto] lg:items-center ${prospect._unreadReply ? "bg-indigo-50/60" : "bg-white"}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {prospect._unreadReply && <span className="h-2 w-2 rounded-full bg-indigo-600" aria-label="Unread reply" />}
                        <button type="button" onClick={() => setSelectedProspect(prospect)} className="truncate text-left text-sm font-black text-slate-950 hover:text-indigo-600">
                          {prospect.name}
                        </button>
                        {reply.classification && <Badge variant="outline" className="text-xs">{toTitle(reply.classification)}</Badge>}
                        {prospect._latestOutbound?.status && <Badge variant="outline" className="text-xs">Last send: {toTitle(prospect._latestOutbound.status)}</Badge>}
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-slate-700">{reply.subject || "Email reply"}</p>
                      <p className="mt-1 line-clamp-2 text-xs font-semibold leading-5 text-slate-500">{reply.preview || reply.body_text}</p>
                      <p className="mt-2 text-xs font-semibold text-indigo-600">
                        Replied · {formatDistanceToNowStrict(replyAt, { addSuffix: true })}
                      </p>
                    </div>
                    <div>
                      <Label className="text-xs font-semibold text-slate-400">Follow-up</Label>
                      <Input
                        type="date"
                        className="mt-1 h-9 rounded-xl bg-white"
                        value={prospect.next_follow_up_at ? prospect.next_follow_up_at.slice(0, 10) : ""}
                        onChange={(event) => void setFollowUp(prospect, event.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      {prospect.contact_email && (
                        <Button
                          type="button"
                          size="sm"
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-700"
                          onClick={() => openOutreachComposer(prospect, reply)}
                        >
                          <Send className="mr-1.5 h-3.5 w-3.5" />Reply
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => setSelectedProspect(prospect)}>
                        <MessageSquare className="mr-1.5 h-3.5 w-3.5" />Thread
                      </Button>
                      {prospect._unreadReply && prospect._replyTaskId && (
                        <Button type="button" size="sm" variant="outline" className="rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50" onClick={() => updateSalesTask(prospect._replyTaskId, "completed")}>
                          <Check className="mr-1.5 h-3.5 w-3.5" />Mark handled
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Total", value: stats.total, Icon: Users, filter: "all" },
          { label: "High Opportunity", value: stats.high, Icon: Zap, filter: "high" },
          { label: "Contacted", value: stats.contacted, Icon: MessageSquare, filter: "contacted" },
          { label: "Calls Booked", value: stats.booked, Icon: CalendarDays, filter: "call_booked" },
          { label: "Due Follow-Up", value: stats.due, Icon: Shield, filter: "follow_up_due" },
          { label: "Not Contacted", value: stats.notContacted, Icon: UserPlus, filter: "not_contacted" },
        ].map(({ label, value, Icon, filter }) => (
          <Card
            key={label}
            className={`rounded-3xl border-slate-100 p-0 shadow-sm transition-colors ${quickFilter === filter ? "border-indigo-300 ring-2 ring-indigo-100" : "hover:border-indigo-200 hover:shadow-md"}`}
          >
            <button
              type="button"
              aria-pressed={quickFilter === filter}
              aria-label={`${label}: ${value}. Filter prospects`}
              onClick={() => selectSummaryFilter(filter)}
              className="flex h-full w-full flex-col rounded-3xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              <Icon className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <span className="mt-4 text-xs font-semibold text-slate-400">{label}</span>
              <span className="text-3xl font-black text-slate-950">{value}</span>
            </button>
          </Card>
        ))}
      </div>

      {(importAuditBatchId || importAuditSkipped.length > 0) && (
        <Card className="overflow-hidden rounded-3xl border-indigo-100 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-950"><Globe className="h-5 w-5 text-indigo-600" /> Latest import · automatic website audits</h2>
              <p className="mt-1 text-xs text-slate-600">Audits run in the background. Results and private review links appear when each website analysis is complete. No outreach is sent.</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">
                {importAuditResults.filter((item) => item.status === "completed").length} completed · {importAuditResults.filter((item) => ["queued","processing"].includes(item.status)).length} pending · {importAuditResults.filter((item) => item.status === "failed").length} failed · {importAuditSkipped.length} without a valid website
              </p>
            </div>
            <Button variant="outline" size="sm" disabled={importAuditResults.length === 0 && importAuditSkipped.length === 0} onClick={exportImportAudits}><Download className="mr-2 h-4 w-4" />Export audit results CSV</Button>
          </div>
          {importAuditError && <p className="px-5 py-3 text-sm text-amber-700" role="alert">{importAuditError}</p>}
          {importAuditLoading && <p className="flex items-center gap-2 px-5 py-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading audit progress…</p>}
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-slate-500"><tr><th className="px-5 py-3">Business</th><th className="px-4 py-3">Website</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Audit result</th><th className="px-4 py-3">Report</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {importAuditResults.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{item.name}</td>
                    <td className="max-w-[240px] truncate px-4 py-3 text-xs text-slate-600" title={item.domain}>{item.domain}</td>
                    <td className="px-4 py-3"><span className="capitalize">{item.status.replace(/_/g," ")}</span></td>
                    <td className="max-w-[350px] px-4 py-3 text-xs text-slate-600">
                      {item.status === "completed" ? <><strong className="text-slate-900">{item.findingsCount ?? 0} findings · {item.highPriorityCount ?? 0} high priority</strong><p className="mt-1 line-clamp-2" title={item.topFinding || item.summary || ""}>{item.topFinding || item.summary}</p></> : item.error || (item.status === "processing" ? "Reviewing public website…" : "Awaiting audit")}
                    </td>
                    <td className="px-4 py-3">{item.reportUrl ? <a href={item.reportUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-indigo-700 underline underline-offset-2">Open report <ExternalLink className="h-3.5 w-3.5" /></a> : <span className="text-xs text-slate-400">Not ready</span>}</td>
                  </tr>
                ))}
                {importAuditSkipped.map((item) => <tr key={item.prospectId}><td className="px-5 py-3 font-semibold text-slate-900">{item.name}</td><td className="px-4 py-3 text-xs text-slate-600">{item.domain || "—"}</td><td className="px-4 py-3 text-xs">Skipped</td><td className="px-4 py-3 text-xs text-slate-500">{item.reason}</td><td className="px-4 py-3 text-xs text-slate-400">—</td></tr>)}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="rounded-[2rem] border-slate-100 shadow-sm overflow-hidden">
        <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-white p-4">
          {[["all","Active prospects"],["new_prospects","New"],["introduction_sent","Introduction sent"],["day2_completed","Day 2 completed"],["day5_completed","Day 5 completed"],["day7_completed","Day 7 completed"],["follow_up_due","Follow-up due"],["high","High opportunity"],["contacted","Contacted"],["not_contacted","Not contacted"],["audit_not_sent","Audit not prepared"],["preview","Preview generated"],["replied","Replied"],["call_booked","Call booked"],["ready","Ready to convert"],["archived","Completed · no reply"]].map(([id,label]) => <Button key={id} size="sm" variant={quickFilter === id ? "default" : "outline"} onClick={() => {setFocusedProspectId(null);setQuickFilter(id);}} className="rounded-xl text-xs">{label}</Button>)}
        </div>
        <div className="grid gap-3 border-b border-slate-100 bg-slate-50 p-4 lg:grid-cols-3 2xl:grid-cols-[minmax(200px,1fr)_150px_150px_190px_190px_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search by business, domain, industry, location, email, phone, or status..."
              className="pl-10 bg-white border-slate-200 rounded-xl"
              value={searchQuery}
              onChange={(e) => {setFocusedProspectId(null);setSearchQuery(e.target.value);}}
            />
          </div>
          <Input
            aria-label="Filter by industry"
            placeholder="Filter industry"
            className="bg-white border-slate-200 rounded-xl"
            value={industryFilter === "all" ? "" : industryFilter}
            onChange={(event) => setIndustryFilter(event.target.value.trim() ? event.target.value : "all")}
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="rounded-xl bg-white"><SelectValue placeholder="Outreach" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outreach</SelectItem>
              {OUTREACH_STATUSES.map((status) => <SelectItem key={status} value={status}>{toTitle(status)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={emailFilter} onValueChange={(value) => setEmailFilter(value as ProspectEmailFilter)}>
            <SelectTrigger aria-label="Filter by email status" className="rounded-xl bg-white"><SelectValue placeholder="Email status" /></SelectTrigger>
            <SelectContent>
              {PROSPECT_EMAIL_FILTERS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortMode} onValueChange={setSortMode}>
            <SelectTrigger className="rounded-xl bg-white"><SelectValue placeholder="Sort" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="name_asc">Business A–Z</SelectItem>
              <SelectItem value="name_desc">Business Z–A</SelectItem>
              <SelectItem value="contact_asc">Contact A–Z</SelectItem>
              <SelectItem value="contact_desc">Contact Z–A</SelectItem>
              <SelectItem value="website_asc">Website: weakest first</SelectItem>
              <SelectItem value="website_desc">Website: strongest first</SelectItem>
              <SelectItem value="opportunity_desc">Highest opportunity</SelectItem>
              <SelectItem value="opportunity_asc">Lowest opportunity</SelectItem>
              <SelectItem value="score_desc">Highest score</SelectItem>
              <SelectItem value="score_asc">Lowest score</SelectItem>
              <SelectItem value="outreach_asc">Outreach: earliest stage</SelectItem>
              <SelectItem value="outreach_desc">Outreach: latest stage</SelectItem>
              <SelectItem value="followup_asc">Next follow-up first</SelectItem>
              <SelectItem value="followup_desc">Latest follow-up first</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="rounded-xl px-6" onClick={() => { setFocusedProspectId(null);setSearchQuery(""); setIndustryFilter("all"); setStatusFilter("all"); setEmailFilter("all"); setQuickFilter("all"); setSortMode("newest"); }}>
            <Filter className="h-4 w-4 mr-2 text-slate-400" /> Reset
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 text-xs font-semibold text-slate-600">
          <span>Showing {sortedProspects.length} of {prospectTotal} matching prospects · page {currentPage} of {pageCount}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void fetchProspects()} disabled={loading}><RefreshCw className="mr-1 h-3 w-3" /> Refresh list</Button>
          </div>
          {lastImportSummary && <p className="w-full text-indigo-700">{lastImportSummary}</p>}
        </div>
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-indigo-50/70 px-5 py-3">
            <span className="mr-2 text-sm font-semibold text-indigo-900">{selectedIds.length} selected</span>
            <Button size="sm" variant="outline" className="rounded-xl bg-white" onClick={() => toggleVisibleSelection(!allVisibleSelected)}>
              {allVisibleSelected ? "Unselect visible" : `Select all ${visibleIds.length} visible`}
            </Button>
            <Button size="sm" variant="outline" className="rounded-xl bg-white" onClick={() => setSelectedIds([])}>Clear selection</Button>
            <Button size="sm" className="rounded-xl bg-indigo-600 text-white hover:bg-indigo-700" disabled={selectedIds.length > MAX_MANUAL_BULK_INTRO} onClick={() => setManualBulkIntroOpen(true)}>
              <Mail className="mr-1.5 h-4 w-4" /> Send selected introductions
            </Button>
            <Button size="sm" variant="outline" className="rounded-xl border-indigo-200 bg-white text-indigo-700" disabled={selectedIds.length > MAX_MANUAL_BULK_FOLLOW_UP} onClick={() => setManualBulkOpen(true)}>
              <Send className="mr-1.5 h-4 w-4" /> Send selected follow-ups
            </Button>
            {selectedIds.length > MAX_MANUAL_BULK_FOLLOW_UP && <span className="text-xs font-medium text-amber-800">Review at most {MAX_MANUAL_BULK_FOLLOW_UP} prospects per send.</span>}
            <Button size="sm" variant="outline" className="rounded-xl bg-white" onClick={() => setBulkAction("stop_follow_up")}><Check className="mr-1.5 h-4 w-4" />Stop follow-up</Button>
            <Button size="sm" variant="outline" className="rounded-xl border-rose-200 bg-white text-rose-700 hover:bg-rose-50" onClick={() => setBulkAction("delete")}><Trash2 className="mr-1.5 h-4 w-4" />Delete selected</Button>
          </div>
        )}
        <CardContent className="p-0">
          <div className="divide-y divide-slate-100 xl:hidden">
            {loading ? (
              <div className="p-10 text-center">
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-medium text-slate-500">Loading prospects...</p>
              </div>
            ) : sortedProspects.length === 0 ? (
              <div className="p-10 text-center text-sm font-medium text-slate-500">No prospects found.</div>
            ) : (
              sortedProspects.map((prospect) => {
                const scored = prospect._score || scoreProspect(prospect);
                return (
                  <div key={`mobile-${prospect.id}`} className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <Checkbox
                        checked={selectedIds.includes(prospect.id)}
                        onCheckedChange={(checked) => toggleSelected(prospect.id, checked === true)}
                        aria-label={`Select ${prospect.name}`}
                        className="mt-1"
                      />
                      <button type="button" onClick={() => setSelectedProspect(prospect)} className="min-w-0 text-left">
                        <span className="block truncate text-base font-semibold text-slate-950 dark:text-white">{prospect.name}</span>
                        <span className="mt-1 block text-sm text-slate-500">{prospect.industry || "No industry"}{prospect.location ? ` · ${prospect.location}` : ""}</span>
                      </button>
                      <Badge className="shrink-0 border-none bg-indigo-50 text-sm font-semibold text-indigo-700">{prospect.qualification_score ?? scored.score}</Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Badge variant="outline" className="capitalize">{toTitle(prospect.website_status || "unknown")}</Badge>
                      <Badge variant="outline" className="capitalize">{toTitle(prospect.opportunity_level || "medium")} opportunity</Badge>
                      {prospect.outreach_exhausted_at
                        ? <Badge className="bg-amber-100 text-amber-800">Completed · no reply</Badge>
                        : <Badge variant="outline" className="capitalize">{toTitle(prospect.outreach_status || "not_started")}</Badge>}
                      <Badge variant="outline">{prospectStageLabel(prospect)}</Badge>
                      {prospect.converted_business_id && <Badge className="bg-emerald-100 text-emerald-700">Customer</Badge>}
                    </div>
                    {(prospect._latestDelivery || prospect._suppressed || prospect.outreach_last_bulk_remark) && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {prospect._latestDelivery && <Badge variant="outline">Email: {toTitle(prospect._latestDelivery.status)}</Badge>}
                        {prospect._suppressed && <Badge className="bg-rose-100 text-rose-700">Suppressed · do not contact</Badge>}
                        {prospect._latestDelivery?.error && <span className="text-rose-600">{formatOutreachRemark(prospect._latestDelivery.error)}</span>}
                        {prospect.outreach_last_bulk_remark && <span className="break-words text-slate-600">Bulk remarks: {prospect.outreach_last_bulk_remark}</span>}
                      </div>
                    )}
                    <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                      <p className="text-xs font-semibold text-slate-500">Recommended next action</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{prospect.recommended_next_action || scored.recommendedNextAction}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{scored.factors.slice(0, 2).map((factor) => `+${factor.points} ${factor.label}`).join(" · ") || "Needs more evidence"}</p>
                    </div>
                    <div className="mt-4">
                      {renderContactActions(prospect)}
                      <p className="mt-2 break-words text-sm text-slate-500">{prospect.contact_email || prospect.contact_phone || prospect.contact_whatsapp || "No contact yet"}</p>
                    </div>
                    {prospect._latestReply && (
                      <button type="button" onClick={() => setSelectedProspect(prospect)} className={`mt-4 w-full rounded-2xl border p-3 text-left ${prospect._unreadReply ? "border-indigo-200 bg-indigo-50" : "border-slate-200 bg-white"}`}>
                        <span className="block text-sm font-semibold text-indigo-700">{prospect._unreadReply ? "● " : ""}Reply · {formatDistanceToNowStrict(new Date(prospect._latestReply.sent_at || prospect._latestReply.created_at), { addSuffix: true })}</span>
                        <span className="mt-1 block line-clamp-2 text-sm text-slate-500">{prospect._latestReply.preview}</span>
                      </button>
                    )}
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs font-semibold text-slate-500">Follow-up</Label>
                        <Input type="date" disabled={Boolean(prospect.outreach_exhausted_at)} className="mt-1 h-11 rounded-xl" value={prospect.next_follow_up_at ? prospect.next_follow_up_at.slice(0, 10) : ""} onChange={(event) => void setFollowUp(prospect, event.target.value)} />
                        <Button type="button" size="sm" variant="link" className="mt-1 h-7 px-0 text-indigo-700" onClick={() => openFollowUpPlan(prospect)} disabled={Boolean(prospect.outreach_exhausted_at || prospect.converted_business_id) || ["won","lost"].includes(prospect.outreach_status)}>
                          <CalendarDays className="mr-1 h-3.5 w-3.5" /> Schedule 3 / 8 / 15 days
                        </Button>
                      </div>
                      <div><Label className="text-xs font-semibold text-slate-500">Outreach status</Label><div className="mb-2 flex flex-wrap gap-1"><Badge variant="outline">{prospectStageLabel(prospect)}</Badge>{prospect.outreach_exhausted_at && <Badge className="bg-amber-100 text-amber-800">Completed · no reply</Badge>}</div>
                        <Select value={prospect.outreach_status || "not_started"} onValueChange={(value) => updateProspect(prospect.id, { outreach_status: value })}><SelectTrigger className="mt-1 h-11 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{OUTREACH_STATUSES.map((status) => <SelectItem key={status} value={status}>{toTitle(status)}</SelectItem>)}</SelectContent></Select></div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Button variant="outline" className="h-11 rounded-xl" disabled={LOCAL_OUTREACH_WORKSPACE || reviewLoadingId === prospect.id} onClick={() => runQuickAudit(prospect)}><Zap className="mr-2 h-4 w-4" />Audit</Button>
                      <Button variant="outline" className="h-11 rounded-xl" disabled={LOCAL_OUTREACH_WORKSPACE || reviewLoadingId === prospect.id} onClick={() => generatePreviewLink(prospect)}><Copy className="mr-2 h-4 w-4" />Copy review link</Button>
                      <Button variant="outline" className="h-11 rounded-xl" onClick={() => prepareDesignConcept(prospect)}><Globe className="mr-2 h-4 w-4" />Design concept</Button>
                      {prospect.contact_email && !prospect.outreach_exhausted_at && !prospect._suppressed && !prospect._contactSafetyUnknown && !prospect.converted_business_id && <Button className="col-span-2 h-11 rounded-xl bg-indigo-600" disabled={reviewLoadingId === prospect.id} onClick={() => preparePreviewAndEmail(prospect)}><Send className="mr-2 h-4 w-4" />Prepare & Email</Button>}
                      {prospect.outreach_exhausted_at && <Button type="button" variant="outline" className="col-span-2 h-11 rounded-xl border-amber-300 text-amber-800" disabled={reactivatingId === prospect.id} onClick={() => void reactivateProspect(prospect)}><RefreshCw className="mr-2 h-4 w-4" />Reactivate outreach</Button>}
                      {!prospect.converted_business_id && ["replied", "call_booked"].includes(prospect.outreach_status) && <Button variant="outline" className="col-span-2 h-11 rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50" disabled={LOCAL_OUTREACH_WORKSPACE} onClick={() => openConversion(prospect)}><UserPlus className="mr-2 h-4 w-4" />Convert to customer</Button>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="hidden overflow-x-auto xl:block">
            <table className="min-w-[1500px] w-full border-collapse text-left table-fixed">
              <thead>
                <tr className="bg-slate-50/50">
                  <th className="px-3 py-4">
                    <Checkbox checked={allVisibleSelected} onCheckedChange={(checked) => toggleVisibleSelection(checked === true)} aria-label="Select all visible prospects" />
                  </th>
                  <SortableHeader label="Company" column="company" sortMode={sortMode} ascMode="name_asc" descMode="name_desc" onChange={setSortMode} />
                  <SortableHeader label="Added" column="added" sortMode={sortMode} ascMode="oldest" descMode="newest" onChange={setSortMode} />
                  <SortableHeader label="Contact" column="contact" sortMode={sortMode} ascMode="contact_asc" descMode="contact_desc" onChange={setSortMode} />
                  <SortableHeader label="Website" column="website" sortMode={sortMode} ascMode="website_asc" descMode="website_desc" onChange={setSortMode} />
                  <SortableHeader label="Opportunity" column="opportunity" sortMode={sortMode} ascMode="opportunity_asc" descMode="opportunity_desc" onChange={setSortMode} />
                  <SortableHeader label="Score / next action" column="score" sortMode={sortMode} ascMode="score_asc" descMode="score_desc" onChange={setSortMode} />
                  <SortableHeader label="Outreach" column="outreach" sortMode={sortMode} ascMode="outreach_asc" descMode="outreach_desc" onChange={setSortMode} />
                  <SortableHeader label="Next Step" column="nextStep" sortMode={sortMode} ascMode="followup_asc" descMode="followup_desc" onChange={setSortMode} />
                  <th className="px-3 py-4 text-right text-xs font-semibold text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={10} className="py-20 text-center"><Loader2 className="h-8 w-8 animate-spin text-indigo-600 mx-auto" /><p className="mt-2 text-xs font-bold text-slate-400 uppercase tracking-widest">Loading prospects...</p></td></tr>
                ) : sortedProspects.length === 0 ? (
                  <tr><td colSpan={10} className="py-20 text-center"><p className="text-slate-400 font-bold text-sm">No prospects found.</p></td></tr>
                ) : (
                  sortedProspects.map((prospect) => (
                    <tr key={prospect.id} className="hover:bg-slate-50/50 transition-colors align-top">
                      <td className="px-4 py-6">
                        <Checkbox checked={selectedIds.includes(prospect.id)}
                          onCheckedChange={(checked) => toggleSelected(prospect.id, checked === true)}
                          aria-label={`Select ${prospect.name}`} />
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        <div className="flex items-start gap-3">
                          <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center"><Globe className="h-5 w-5 text-slate-400" /></div>
                          <div className="min-w-0">
                            <button type="button" onClick={() => setSelectedProspect(prospect)} className="text-left text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-white">{prospect.name}</button>
                            <p className="text-xs font-bold text-slate-400">{prospect.industry || "No industry"} {prospect.location ? `• ${prospect.location}` : ""}</p>
                            {prospect.domain && <a className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-indigo-600" href={`https://${prospect.domain}`} target="_blank" rel="noreferrer">{prospect.domain}<ExternalLink className="h-3 w-3" /></a>}
                          </div>
                        </div>
                      </td>
                      <td className="min-w-0 px-3 py-6 text-xs font-semibold text-slate-500">
                        {prospect.created_at
                          ? <time dateTime={prospect.created_at} title={formatDistanceToNowStrict(new Date(prospect.created_at), { addSuffix: true })}>{format(new Date(prospect.created_at), "MMM dd, yyyy")}</time>
                          : "—"}
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        {renderContactActions(prospect)}
                        <p className="mt-2 text-xs font-semibold text-slate-400">{prospect.contact_email || prospect.contact_phone || prospect.contact_whatsapp || "No contact yet"}</p>
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        <Badge className="rounded-full border-none bg-slate-100 px-3 py-0.5 text-xs font-black uppercase text-slate-600">{toTitle(prospect.website_status || "unknown")}</Badge>
                        <p className="mt-2 text-xs font-bold text-slate-500">Website review: {prospect.last_audit_at ? "Prepared" : "Not prepared"}</p>
                        <p className="text-xs font-bold text-slate-400">{prospect.last_audit_at ? format(new Date(prospect.last_audit_at), "MMM dd, yyyy") : "No audit date"}</p>
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        <Select value={prospect.opportunity_level || "medium"} onValueChange={(value) => updateProspect(prospect.id, { opportunity_level: value })}>
                          <SelectTrigger className="h-9 w-full min-w-0 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{OPPORTUNITY_LEVELS.map((level) => <SelectItem key={level} value={level}>{toTitle(level)}</SelectItem>)}</SelectContent>
                        </Select>
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        {(() => { const scored = prospect._score || scoreProspect(prospect); return <><div className="flex items-center gap-2"><span className="text-lg font-black text-slate-900">{prospect.qualification_score ?? scored.score}</span><Badge className="rounded-full border-none bg-indigo-50 text-xs font-black uppercase text-indigo-700">{prospect.qualification_category || scored.category.replace("_", " ")}</Badge></div><p className="mt-1 text-xs font-semibold text-indigo-600">{prospect.recommended_next_action || scored.recommendedNextAction}</p><p className="mt-1 text-xs font-semibold text-slate-400">{scored.factors.slice(0, 2).map((factor) => `+${factor.points} ${factor.label}`).join(" · ") || "Needs more evidence"}</p></>; })()}
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        <div className="mb-2 flex flex-wrap gap-1"><Badge variant="outline">{prospectStageLabel(prospect)}</Badge>{prospect.outreach_exhausted_at && <Badge className="bg-amber-100 text-amber-800">Completed · no reply</Badge>}</div>
                        <Select value={prospect.outreach_status || "not_started"} onValueChange={(value) => updateProspect(prospect.id, { outreach_status: value })}>
                          <SelectTrigger className="h-9 w-full min-w-0 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{OUTREACH_STATUSES.map((status) => <SelectItem key={status} value={status}>{toTitle(status)}</SelectItem>)}</SelectContent>
                        </Select>
                        {prospect._latestReply && (
                          <button
                            type="button"
                            onClick={() => setSelectedProspect(prospect)}
                            className={`mt-2 block max-w-[220px] rounded-xl border px-3 py-2 text-left ${prospect._unreadReply ? "border-indigo-200 bg-indigo-50" : "border-slate-100 bg-slate-50"}`}
                          >
                            <span className="block text-xs font-black text-indigo-700">
                              {prospect._unreadReply ? "● " : ""}Replied · {formatDistanceToNowStrict(new Date(prospect._latestReply.sent_at || prospect._latestReply.created_at), { addSuffix: true })}
                            </span>
                            <span className="mt-1 block truncate text-xs font-semibold text-slate-500">{prospect._latestReply.preview}</span>
                          </button>
                        )}
                        {prospect._latestDelivery && (
                          <div className="mt-2 text-xs font-semibold">
                            <span className={["bounced","failed","complained","rejected","suppressed"].includes(prospect._latestDelivery.status) ? "text-rose-700" : prospect._latestDelivery.status === "delivered" ? "text-emerald-700" : "text-slate-500"}>
                              Email: {toTitle(prospect._latestDelivery.status)}
                            </span>
                            {prospect._latestDelivery.sent_at && <span className="ml-2 text-slate-400">{format(new Date(prospect._latestDelivery.sent_at), "MMM dd")}</span>}
                            {prospect._latestDelivery.error && <p className="mt-1 max-w-[220px] truncate text-rose-600" title={formatOutreachRemark(prospect._latestDelivery.error)}>{formatOutreachRemark(prospect._latestDelivery.error)}</p>}
                          </div>
                        )}
                        {prospect.outreach_last_bulk_remark && <p className="mt-2 break-words text-xs text-slate-600" title={prospect.outreach_last_bulk_remark}><strong>Bulk remarks ({toTitle(prospect.outreach_last_bulk_status || "review")}):</strong> {prospect.outreach_last_bulk_remark}</p>}
                        {prospect._suppressed && <p className="mt-1 text-xs font-bold text-rose-700">Suppressed · do not contact</p>}
                        {prospect._contactSafetyUnknown && <p className="mt-1 text-xs font-bold text-amber-700">Safety check unavailable · sending blocked</p>}
                      </td>
                      <td className="min-w-0 px-3 py-6">
                        <Input
                          type="date"
                          disabled={Boolean(prospect.outreach_exhausted_at)}
                          className="h-9 w-full min-w-0 rounded-xl"
                          value={prospect.next_follow_up_at ? prospect.next_follow_up_at.slice(0, 10) : ""}
                          onChange={(e) => void setFollowUp(prospect, e.target.value)}
                        />
                        <Button type="button" size="sm" variant="link" className="mt-1 h-7 px-0 text-xs font-semibold text-indigo-700"
                          disabled={Boolean(prospect.outreach_exhausted_at || prospect.converted_business_id) || ["won","lost"].includes(prospect.outreach_status)}
                          onClick={() => openFollowUpPlan(prospect)}>
                          <CalendarDays className="mr-1 h-3.5 w-3.5" /> 3 / 8 / 15 day plan
                        </Button>
                        {prospect.preview_url && <a href={prospect.preview_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600"><LinkIcon className="h-3 w-3" /> Preview link</a>}
                      </td>
                      <td className="min-w-0 px-3 py-6 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button variant="ghost" size="sm" className="rounded-xl h-8 text-xs font-semibold text-indigo-600 hover:bg-indigo-50" disabled={reviewLoadingId === prospect.id} onClick={() => runQuickAudit(prospect)}><Zap className="h-3 w-3 mr-1.5" />Audit</Button>
                          <Button variant="ghost" size="sm" className="rounded-xl h-8 text-xs font-semibold text-indigo-600 hover:bg-indigo-50" disabled={reviewLoadingId === prospect.id} onClick={() => generatePreviewLink(prospect)}><Copy className="h-3 w-3 mr-1.5" />Copy review link</Button>
                          <Button variant="ghost" size="sm" className="rounded-xl h-8 text-xs font-semibold" onClick={() => prepareDesignConcept(prospect)}><Globe className="h-3 w-3 mr-1.5" />Design concept</Button>
                          {prospect.contact_email && !prospect.outreach_exhausted_at && !prospect._suppressed && !prospect._contactSafetyUnknown && !prospect.converted_business_id && <Button variant="ghost" size="sm" className="rounded-xl h-8 text-xs font-semibold text-indigo-600 hover:bg-indigo-50" disabled={reviewLoadingId === prospect.id} onClick={() => preparePreviewAndEmail(prospect)}><Send className="h-3 w-3 mr-1.5" />Prepare & Email</Button>}
                          {prospect.outreach_exhausted_at && <Button type="button" variant="outline" size="sm" className="rounded-xl h-8 text-xs text-amber-800" disabled={reactivatingId === prospect.id} onClick={() => void reactivateProspect(prospect)}><RefreshCw className="h-3.5 w-3.5 mr-1" />Reactivate outreach</Button>}
                          {!prospect.converted_business_id && ["replied", "call_booked"].includes(prospect.outreach_status) && <Button variant="ghost" size="sm" className="rounded-xl h-8 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" onClick={() => openConversion(prospect)}><UserPlus className="h-3 w-3 mr-1.5" />Convert</Button>}
                          <Badge variant="outline">{prospectStageLabel(prospect)}</Badge>
                      {prospect.converted_business_id && <Badge className="bg-emerald-100 text-emerald-700">Customer</Badge>}
                          <Button variant="ghost" size="icon" className="rounded-xl h-8 w-8 hover:bg-rose-50 hover:text-rose-600" onClick={() => deleteProspect(prospect.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
          <p className="text-xs font-semibold text-slate-500">{PROSPECT_PAGE_SIZE} per page · page {currentPage} of {pageCount}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="prospect-page-select" className="text-xs font-semibold text-slate-500">Go to page</label>
            <select
              id="prospect-page-select"
              aria-label="Go to prospect page"
              value={currentPage}
              disabled={loading || pageCount <= 1}
              onChange={(event) => setCurrentPage(Number(event.target.value))}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              {Array.from({ length: pageCount }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
            </select>
            <Button type="button" size="sm" variant="outline" disabled={loading || currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>Previous</Button>
            <Button type="button" size="sm" variant="outline" disabled={loading || currentPage >= pageCount} onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}>Next</Button>
          </div>
        </div>
      </Card>

      <div className="bg-slate-900 rounded-[2rem] p-8 text-white relative overflow-hidden group">
        <Shield className="absolute -right-4 -top-4 h-32 w-32 text-indigo-500/10 group-hover:rotate-12 transition-transform duration-700" />
        <div className="relative z-10 flex flex-col md:flex-row items-center gap-6">
          <div className="h-16 w-16 rounded-2xl bg-indigo-600/20 backdrop-blur-md flex items-center justify-center border border-indigo-500/30"><Search className="h-8 w-8 text-indigo-400" /></div>
          <div className="flex-1 text-center md:text-left">
            <h3 className="text-xl font-semibold text-white">Manual-first prospect workflow</h3>
            <p className="text-slate-300 text-sm font-bold">Import your list, qualify weak websites, create audit links, contact by email/phone/WhatsApp, and track every next step.</p>
          </div>
          <Button className="h-12 rounded-xl bg-indigo-600 px-8 text-sm font-semibold text-white hover:bg-indigo-700" onClick={() => setIsImportModalOpen(true)}>
            Import Lead List
          </Button>
        </div>
      </div>

      <ManualBulkProspectIntros
        open={manualBulkIntroOpen}
        selectedIds={selectedIds}
        onOpenChange={setManualBulkIntroOpen}
        onCompleted={(sentIds) => {
          const sent = new Set(sentIds);
          setSelectedIds((current) => current.filter((id) => !sent.has(id)));
          void fetchProspects();
        }}
      />

      <ManualBulkProspectFollowUps
        open={manualBulkOpen}
        selectedIds={selectedIds}
        onOpenChange={setManualBulkOpen}
        onCompleted={(sentIds) => {
          const sent = new Set(sentIds);
          setSelectedIds((current) => current.filter((id) => !sent.has(id)));
          void fetchProspects();
        }}
      />

      <Dialog open={Boolean(scheduleProspect)} onOpenChange={(open) => { if (!open && !scheduleSaving) setScheduleProspect(null); }}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Schedule follow-ups</DialogTitle>
            <DialogDescription>Plan reminders for {scheduleProspect?.name}. Replaces their existing open follow-up reminders; no emails are sent automatically.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" type="button" variant={followUpDays === "2,5,7" ? "default" : "outline"} onClick={() => setFollowUpDays("2,5,7")} className="rounded-xl">Day 2, 5 & 7 (2, 3 & 2 days apart)</Button>
            </div>
            <Field label="Start date">
              <Input type="date" className="rounded-xl" value={followUpStartDate} onChange={(event) => setFollowUpStartDate(event.target.value)} />
            </Field>
            <Field label="Days after start date (comma-separated)">
              <Input inputMode="numeric" className="rounded-xl" value={followUpDays} onChange={(event) => setFollowUpDays(event.target.value)} placeholder="2,5,7" />
            </Field>
            <p className="text-xs leading-5 text-slate-500">Maximum 3 reminders; default days 3, 5, 8 (3/2/3-day intervals). Due at 9:00 AM in your local time. Review each due item in Sales Automation / Today before sending any outreach. Replies and opt-outs must be respected.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" disabled={scheduleSaving} onClick={() => setScheduleProspect(null)}>Cancel</Button>
            <Button className="rounded-xl bg-indigo-600 hover:bg-indigo-700" disabled={scheduleSaving} onClick={() => void saveFollowUpPlan()}>
              {scheduleSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(bulkAction)} onOpenChange={(open) => { if (!open && !bulkSaving) setBulkAction(null); }}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{bulkAction === "delete" ? "Delete selected prospects?" : "Stop following up?"}</DialogTitle>
            <DialogDescription>
              {bulkAction === "delete"
                ? `Delete ${selectedIds.length} selected prospect records? This cannot be undone. Unsent sequence emails and scheduled tasks will be cancelled first. Converted customers are protected.`
                : `Stop follow-ups for ${selectedIds.length} prospects? Records remain in your pipeline marked Lost, and pending sequence emails and sales tasks will be cancelled.`}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">Emails already sent cannot be recalled. In-progress sends cannot be cancelled. Only the selected prospects are affected.</p>
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" disabled={bulkSaving} onClick={() => setBulkAction(null)}>Cancel</Button>
            <Button className={bulkAction === "delete" ? "rounded-xl bg-rose-600 text-white hover:bg-rose-700" : "rounded-xl bg-indigo-600 hover:bg-indigo-700"}
              disabled={bulkSaving} onClick={() => void executeBulkAction()}>
              {bulkSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {bulkAction === "delete" ? `Delete ${selectedIds.length}` : `Stop ${selectedIds.length} follow-ups`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="rounded-3xl max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-tight">Add New Prospect</DialogTitle>
            <DialogDescription className="text-sm text-slate-500">Add a business for audit, preview, and outreach tracking.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 md:grid-cols-2">
            <Field label="Business Name"><Input value={newProspect.name} onChange={(e) => setNewProspect({ ...newProspect, name: e.target.value })} placeholder="e.g. Acme Dental" className="rounded-xl" /></Field>
            <Field label="Website / Domain"><Input value={newProspect.domain} onChange={(e) => setNewProspect({ ...newProspect, domain: e.target.value })} placeholder="acme.com" className="rounded-xl" /></Field>
            <Field label="Industry"><Input value={newProspect.industry} onChange={(e) => setNewProspect({ ...newProspect, industry: e.target.value })} placeholder="Dental Clinic" className="rounded-xl" /></Field>
            <Field label="Location"><Input value={newProspect.location} onChange={(e) => setNewProspect({ ...newProspect, location: e.target.value })} placeholder="Kuala Lumpur" className="rounded-xl" /></Field>
            <Field label="Email"><Input value={newProspect.contact_email} onChange={(e) => setNewProspect({ ...newProspect, contact_email: e.target.value })} placeholder="owner@example.com" className="rounded-xl" /></Field>
            <Field label="Phone"><Input value={newProspect.contact_phone} onChange={(e) => setNewProspect({ ...newProspect, contact_phone: e.target.value })} placeholder="+60..." className="rounded-xl" /></Field>
            <Field label="WhatsApp"><Input value={newProspect.contact_whatsapp} onChange={(e) => setNewProspect({ ...newProspect, contact_whatsapp: e.target.value })} placeholder="6012..." className="rounded-xl" /></Field>
            <Field label="Social URL"><Input value={newProspect.social_url} onChange={(e) => setNewProspect({ ...newProspect, social_url: e.target.value })} placeholder="Instagram/Facebook/LinkedIn URL" className="rounded-xl" /></Field>
            <Field label="Website Status"><div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-600">Unknown until documented research is saved</div></Field>
            <Field label="Opportunity"><Select value={newProspect.opportunity_level} onValueChange={(value) => setNewProspect({ ...newProspect, opportunity_level: value })}><SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{OPPORTUNITY_LEVELS.map((level) => <SelectItem key={level} value={level}>{toTitle(level)}</SelectItem>)}</SelectContent></Select></Field>
            <Field label="Next Follow-Up"><Input type="date" value={newProspect.next_follow_up_at} onChange={(e) => setNewProspect({ ...newProspect, next_follow_up_at: e.target.value })} className="rounded-xl" /></Field>
            <Field label="Source"><Input value={newProspect.source} onChange={(e) => setNewProspect({ ...newProspect, source: e.target.value })} placeholder="manual, OSM, referral..." className="rounded-xl" /></Field>
            <div className="md:col-span-2"><Field label="Notes"><Textarea value={newProspect.notes} onChange={(e) => setNewProspect({ ...newProspect, notes: e.target.value })} placeholder="No website, poor mobile UX, missing WhatsApp CTA..." className="min-h-24 rounded-xl" /></Field></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddModalOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleAddProspect} disabled={saving} className="rounded-xl bg-indigo-600">{saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}Create Prospect</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isImportModalOpen}
        onOpenChange={(open) => {
          setIsImportModalOpen(open);
          if (!open && !importingCsv) resetCsvImport();
        }}
      >
        <DialogContent className="h-[calc(100dvh-2rem)] max-h-[56rem] max-w-2xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-3xl p-0">
          <div className="border-b border-slate-100 px-6 pb-4 pt-6">
            <DialogHeader>
              <DialogTitle className="text-xl font-black tracking-tight text-slate-950">
                Import prospect CSV
              </DialogTitle>
              <DialogDescription>
                Upload one CSV file. Bennie maps common prospect columns automatically,
                checks the file before import and skips duplicates. {LOCAL_OUTREACH_WORKSPACE ? "Website audits are not queued by local imports." : "A website audit is automatically queued for each new prospect with a valid website URL."}
                Imported email addresses are treated as authorized by the uploader for manual outreach.
                This records your declaration, not independently verified recipient opt-in.
                Suppressions and provider sending policies still apply.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-6 py-5">
            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="sr-only"
              aria-label="Choose prospect CSV file"
            />

            <div
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
              }}
              onDrop={handleCsvDrop}
              className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-5 text-center transition hover:border-indigo-300 hover:bg-indigo-50/40"
            >
              <Upload className="mx-auto h-7 w-7 text-indigo-600" />
              <p className="mt-3 text-sm font-black text-slate-900">
                Drop your CSV here
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-500">
                or choose a file from your computer · max 500 rows / 500 KB
              </p>
              <Button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="mt-4 rounded-xl bg-slate-950 px-5 text-white hover:bg-indigo-600"
              >
                Choose CSV file
              </Button>
            </div>

            {csvFileName && (
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <p className="truncate text-sm font-black text-slate-900">{csvFileName}</p>
                  </div>
                  <p className="mt-1 pl-6 text-xs font-semibold text-slate-500">
                    {Math.max(1, Math.ceil(csvFileSize / 1024))} KB selected
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetCsvImport();
                    window.setTimeout(() => csvFileInputRef.current?.click(), 0);
                  }}
                  className="shrink-0 rounded-xl"
                >
                  Replace
                </Button>
              </div>
            )}

            {csvText && (
              <div className={`rounded-2xl border p-4 ${csvPreview.error ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50/50"}`}>
                {csvPreview.error ? (
                  <div>
                    <p className="font-black text-rose-900">This CSV needs attention</p>
                    <p className="mt-1 text-sm font-semibold leading-5 text-rose-700">
                      {csvPreview.error}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-rose-600">
                      Fix the file and choose it again. Nothing has been imported.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <span className="text-sm font-black text-emerald-800">
                        {csvPreview.prospects.length} ready to import
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {csvPreview.duplicates} duplicate row(s) inside this file will be skipped
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-emerald-100 bg-white">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-2 font-black">Business</th>
                            <th className="px-3 py-2 font-black">Website</th>
                            <th className="px-3 py-2 font-black">Location</th>
                            <th className="px-3 py-2 font-black">Contact</th>
                          </tr>
                        </thead>
                        <tbody>
                          {csvPreview.prospects.slice(0, 5).map((prospect, index) => (
                            <tr key={`${prospect.name}-${index}`} className="border-t border-slate-100">
                              <td className="max-w-48 truncate px-3 py-2 font-bold text-slate-900">
                                {prospect.name}
                              </td>
                              <td className="max-w-40 truncate px-3 py-2 text-slate-600">
                                {prospect.domain || "—"}
                              </td>
                              <td className="max-w-40 truncate px-3 py-2 text-slate-600">
                                {prospect.location || "—"}
                              </td>
                              <td className="max-w-48 truncate px-3 py-2 text-slate-600">
                                {prospect.contact_email || prospect.contact_phone || prospect.contact_whatsapp || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {csvPreview.prospects.length > 5 && (
                      <p className="text-xs font-semibold text-slate-500">
                        Showing the first 5 rows. All {csvPreview.prospects.length} valid rows will be imported.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Need the expected format?
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  Common business, website, industry, location, email, phone and WhatsApp headers are auto-mapped.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadCsvTemplate}
                className="rounded-xl"
              >
                <Download className="mr-2 h-3.5 w-3.5" />
                Download template
              </Button>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowCsvPaste((current) => !current)}
                className="text-xs font-black text-indigo-600 hover:text-indigo-700"
              >
                {showCsvPaste ? "Hide paste option" : "Paste CSV instead"}
              </button>

              {showCsvPaste && (
                <div className="mt-3">
                  <Textarea
                    value={csvPasteText}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCsvPasteText(value);
                      setCsvText(value);
                      setCsvFileName("");
                      setCsvFileSize(0);
                      if (csvFileInputRef.current) csvFileInputRef.current.value = "";
                    }}
                    className="!h-32 min-h-32 max-h-48 resize-y overflow-auto rounded-xl font-mono text-xs [field-sizing:fixed]"
                    placeholder="business_name,website,industry,location,email,phone,whatsapp,notes"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-white px-6 py-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsImportModalOpen(false)}
              disabled={importingCsv}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={importCsv}
              disabled={
                importingCsv
                || !csvText.trim()
                || !csvPreview.prospects.length
                || Boolean(csvPreview.error)
              }
              className="rounded-xl bg-indigo-600 px-5 hover:bg-indigo-700"
            >
              {importingCsv ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {importingCsv
                ? "Importing…"
                : csvPreview.prospects.length
                  ? `Import ${csvPreview.prospects.length} prospect${csvPreview.prospects.length === 1 ? "" : "s"}`
                  : "Import prospects"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewForReview)} onOpenChange={(open)=>{if(!open)setPreviewForReview(null);}}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle>Check the website preview</DialogTitle>
            <DialogDescription>Open the preview and confirm it loads and looks suitable before the link is added to the follow-up draft. The email will not send until you review and send it separately.</DialogDescription>
          </DialogHeader>
          {previewForReview&&<div className="space-y-4">
            <p className="text-sm font-semibold">{previewForReview.prospect.name}</p>
            <a href={previewForReview.url} target="_blank" rel="noreferrer" onClick={()=>setPreviewForReview(current=>current?({...current,opened:true}):current)} className="inline-flex rounded-lg border px-4 py-2 text-sm font-semibold text-indigo-700">Open website preview</a>
          </div>}
          <DialogFooter>
            <Button variant="outline" onClick={()=>setPreviewForReview(null)}>Cancel</Button>
            <Button disabled={!previewForReview?.opened||Boolean(preparingPreviewId)} onClick={()=>{const reviewed=previewForReview;if(reviewed)reviewedPreviewUrlRef.current=reviewed.url;setPreviewForReview(null);if(reviewed)void openOutreachComposer(reviewed.prospect);}} className="bg-indigo-600 text-white hover:bg-indigo-700">I checked it — prepare follow-up</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewFallback)} onOpenChange={(open)=>{if(!open)setPreviewFallback(null);}}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle>Preview unavailable</DialogTitle>
            <DialogDescription>The prospect-specific preview could not be prepared. You can retry, or prepare a short portfolio follow-up without a preview link.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-wrap">
            <Button variant="outline" onClick={()=>{const item=previewFallback;setPreviewFallback(null);if(item)void openOutreachComposer(item.prospect);}}>Retry preview</Button>
            <Button onClick={preparePortfolioFallback} className="bg-indigo-600 text-white hover:bg-indigo-700">Use portfolio instead</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(outreachProspect)}
        onOpenChange={(open) => {
          if (!open) closeOutreachComposer();
        }}
      >
        <DialogContent className="!flex h-[min(92dvh,920px)] w-[calc(100vw-2rem)] !max-w-5xl min-w-0 flex-col gap-0 overflow-hidden rounded-3xl p-0">
          <DialogHeader className="shrink-0 border-b border-slate-200 px-5 py-5 pr-14 sm:px-7">
            <DialogTitle className="text-xl font-black tracking-tight">{outreachReplyToMessageId ? "Review email reply" : isStagedFollowUpTemplate(outreachTemplateId) ? ("Review Day " + outreachTemplateId.slice(3).split("_")[0] + " follow-up") : outreachTemplateId === "audit-follow-up" ? "Review website audit follow-up" : "Review first email"}</DialogTitle>
            {!outreachReplyToMessageId && <button type="button" className="mt-2 w-fit text-xs font-semibold text-indigo-700 underline"
              onClick={() => window.open("/admin/email_templates", "_blank", "noopener,noreferrer")}>View or edit saved email templates</button>}
            <DialogDescription>
              {outreachTemplateId === "general-introduction"
                ? "This introduction contains no website findings because the site could not be reviewed."
                : isStagedFollowUpTemplate(outreachTemplateId)
                  ? "A stage-specific follow-up based on confirmed sent history, not a second introduction."
                : outreachTemplateId === "introduction"
                  ? "Keep this message brief. A separate website review can follow on the scheduled date."
                  : "Review the recipient and message before sending."} Provider acceptance does not confirm inbox delivery.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
            {outreachProspect && (
              <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <section className="min-w-0 space-y-4" aria-label="Recipient and message context">
                  <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">Recipient</p>
                    <p className="mt-1 break-words text-sm font-bold text-slate-900">{outreachProspect.name}</p>
                    <p className="mt-1 break-all text-xs font-semibold text-slate-600">{outreachProspect.contact_email}</p>
                  </div>
                  {!outreachReplyToMessageId && outreachTemplateId === "general-introduction" && (
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-6 text-indigo-950">
                      <p className="font-bold">Website review unavailable</p>
                      <p className="mt-1">{outreachProspect._websiteReviewUnavailable
                        ? "This draft introduces Bennie Studio without claiming that the website was reviewed. You can retry the website review later."
                        : "This draft introduces Bennie Studio without claiming that a website is available or that it was reviewed."}</p>
                    </div>
                  )}
                  {!outreachReplyToMessageId && outreachTemplateId === "introduction" && (
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-sm leading-6 text-indigo-950">
                      <p className="font-bold">A simple introduction first</p>
                      <p className="mt-1">The website findings stay out of this email. {outreachProspect.preview_url ? "A separate review email is scheduled for the existing follow-up date, or three days after this one by default." : "Prepare a website review first to add the audit email as a separate follow-up."}</p>
                    </div>
                  )}
                </section>

                <section className="min-w-0 space-y-4" aria-label="Editable email">
                  <Field label="Subject">
                    {outreachReplyToMessageId&&<div className="space-y-2"><label className="text-xs font-semibold">Reply draft starter<select aria-label="Choose reply draft starter" className="mt-1 block w-full rounded-md border bg-background p-2 text-sm" value="" onChange={e=>{const option=SALES_REPLY_DRAFTS.find(x=>x.id===e.target.value);if(option&&window.confirm("Replace the current reply body with this editable draft?")){setOutreachDraftTouched(true);setOutreachBody("Hi "+safeContactGreeting(outreachProspect?.contact_first_name||outreachProspect?.contact_name,outreachProspect?.name||"your business")+",\n\n"+option.body+"\n\nBennie\nBennie Studio");}}}><option value="">Choose a response</option>{SALES_REPLY_DRAFTS.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label><p className="text-xs text-slate-500">Review against the actual reply. No automated sending.</p></div>}
                     <Input value={outreachSubject}
                      onChange={(event) => { setOutreachDraftTouched(true); setOutreachSubject(event.target.value); }}
                      maxLength={160} className="h-11 w-full min-w-0 rounded-xl" />
                  </Field>
                  <Field label="Message">
                    <Textarea value={outreachBody}
                      onChange={(event) => { setOutreachDraftTouched(true); setOutreachBody(event.target.value); }}
                      maxLength={10000} className="min-h-[340px] w-full min-w-0 resize-y rounded-2xl leading-6" />
                  </Field>
                  <p className="text-xs font-medium leading-5 text-slate-500">
                    {outreachTemplateId === "general-introduction"
                      ? "Review the general introduction before sending."
                      : isStagedFollowUpTemplate(outreachTemplateId)
                        ? "This follows the 3/2/3-day cadence. The draft is not automatically sent; respect replies and opt-outs."
                      : outreachTemplateId === "introduction"
                        ? "Review the short introduction before sending. The audit details are reserved for the scheduled follow-up."
                        : "Review the prepared website audit email before sending."}
                  </p>
                  <p className="text-xs font-medium leading-5 text-slate-500">
                    Email is submitted through your configured provider. WhatsApp opens externally through wa.me and is not automatically delivered.
                  </p>
                  {!outreachReplyToMessageId && <p className="text-xs text-slate-500">Review the recipient and message before sending. Suppressed addresses and duplicate sends remain blocked.</p>}
                </section>
              </div>
            )}
          </div>

          <DialogFooter className="!mx-0 !mb-0 shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
            <Button type="button" variant="outline" onClick={closeOutreachComposer}
              disabled={outreachSending} className="rounded-xl">Cancel</Button>
            <Button type="button" variant="outline" onClick={() => void copyOutreachDraft()}
              disabled={outreachSending || !outreachBody.trim() || !outreachSubject.trim() ||
                hasUnresolvedEmailPlaceholders(outreachSubject + "\n" + outreachBody)}
              className="rounded-xl">
              <Copy className="mr-2 h-4 w-4" />Copy email draft
            </Button>
            <Button type="button" onClick={sendOutreach}
              disabled={outreachSending || !outreachBody.trim() || !outreachSubject.trim() ||
                (!outreachReplyToMessageId && !["introduction", "general-introduction"].includes(outreachTemplateId) && !isStagedFollowUpTemplate(outreachTemplateId) && outreachObservation.trim().length < 10 && !outreachProspect?.preview_url) ||
                hasUnresolvedEmailPlaceholders(outreachSubject + "\n" + outreachBody)}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700">
              {outreachSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              {outreachSending ? "Sending…" : "Send email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedProspect)} onOpenChange={(open) => !open && setSelectedProspect(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>{selectedProspect?.name}</DialogTitle>
            <DialogDescription>Sales conversation, next actions, preview status, and conversion in one view.</DialogDescription>
          </DialogHeader>
          {selectedProspect && (
            <div className="space-y-5 py-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Info label="Pipeline" value={toTitle(selectedProspect.outreach_status || "not_started")} />
                <Info label="Opportunity" value={toTitle(selectedProspect.opportunity_level || "medium")} />
                <Info label="Next follow-up" value={selectedProspect.next_follow_up_at ? format(new Date(selectedProspect.next_follow_up_at), "MMM dd, yyyy") : "Not scheduled"} />
              </div>

              <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                {[
                  ["Audit Site", Boolean(selectedProspect.last_audit_at)],
                  ["Generate Preview", Boolean(selectedProspect.preview_url)],
                  ["Review Preview", Boolean(selectedProspect.preview_generated_at)],
                  ["Send Email", Boolean((engagement?.messages || []).some((message: any) => message.direction === "outbound"))],
                  ["Viewed", Boolean((engagement?.messages || []).some((message: any) => message.direction === "outbound" && ["opened", "clicked"].includes(message.status)))],
                  ["Replied", Boolean((engagement?.messages || []).some((message: any) => message.direction === "inbound"))],
                  ["Customer", Boolean(selectedProspect.converted_business_id)],
                ].map(([label, done]: any) => (
                  <Badge key={label} variant="outline" className={done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-400"}>
                    {done ? <Check className="mr-1 h-3 w-3" /> : null}{label}
                  </Badge>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 p-4">
                  <div>
                    <p className="text-sm font-black text-slate-900">Sales Inbox</p>
                    <p className="text-xs font-semibold text-slate-500">Inbound replies and Bennie Studio emails are kept together.</p>
                  </div>
                  {selectedProspect.contact_email && (
                    <Button size="sm" variant="outline" className="rounded-xl" onClick={() => {
                      const prospect = selectedProspect;
                      setSelectedProspect(null);
                      void preparePreviewAndEmail(prospect);
                    }}>
                      <Mail className="mr-2 h-4 w-4" />New email
                    </Button>
                  )}
                </div>
                <div className="max-h-[360px] space-y-3 overflow-y-auto p-4">
                  {engagementLoading ? (
                    <div className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" /></div>
                  ) : !engagement?.messages?.length ? (
                    <p className="py-8 text-center text-sm font-semibold text-slate-400">No email conversation recorded yet.</p>
                  ) : engagement.messages.map((message: any) => (
                    <div key={message.id} className={message.direction === "inbound" ? "mr-8 rounded-2xl border border-indigo-100 bg-indigo-50 p-4" : "ml-8 rounded-2xl border border-slate-200 bg-white p-4"}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">{message.direction === "inbound" ? "Client reply" : "Bennie Studio"}</p>
                          <p className="mt-1 text-sm font-black text-slate-900">{message.subject || "Email"}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold text-slate-400">{format(new Date(message.sent_at || message.created_at), "MMM dd, yyyy · h:mm a")}</p>
                          <div className="mt-1 flex justify-end gap-1">
                            {message.classification && <Badge variant="outline" className="text-xs">{toTitle(message.classification)}</Badge>}
                            {message.direction === "outbound" && <Badge variant="outline" className="text-xs">{toTitle(message.status || "sent")}</Badge>}
                          </div>
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm font-medium leading-6 text-slate-700">{message.body_text}</p>
                      {message.direction === "inbound" && selectedProspect.contact_email && (
                        <Button size="sm" className="mt-3 rounded-xl bg-indigo-600" onClick={() => {
                          const prospect = selectedProspect;
                          setSelectedProspect(null);
                          openOutreachComposer(prospect, message);
                        }}>
                          <Send className="mr-2 h-3.5 w-3.5" />Reply
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-semibold text-slate-400">Open sales tasks</p>
                <div className="mt-3 space-y-2">
                  {(engagement?.tasks || []).filter((task: any) => task.status === "open").map((task: any) => (
                    <div key={task.id} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-center">
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-800">{task.title}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-400">{task.due_at ? `Due ${format(new Date(task.due_at), "MMM dd, yyyy · h:mm a")}` : "No due date"} · {toTitle(task.priority || "medium")}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="rounded-xl" onClick={() => updateSalesTask(task.id, "dismissed")}>Dismiss</Button>
                        <Button size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700" onClick={() => updateSalesTask(task.id, "completed")}><Check className="mr-1 h-3.5 w-3.5" />{task.task_type === "reply" ? "Mark handled" : "Done"}</Button>
                      </div>
                    </div>
                  ))}
                  {!(engagement?.tasks || []).some((task: any) => task.status === "open") && (
                    <p className="text-sm font-semibold text-slate-400">No open sales tasks.</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-400">Internal notes</p>
                <p className="mt-2 whitespace-pre-wrap text-sm font-semibold leading-6 text-slate-700">{selectedProspect.notes || "No notes recorded."}</p>
              </div>
            </div>
          )}
          <DialogFooter className="flex-wrap">
            {selectedProspect && !selectedProspect.converted_business_id && !["won","lost"].includes(selectedProspect.outreach_status) && (
              <Button variant="outline" className="rounded-xl" onClick={() => { const prospect = selectedProspect; setSelectedProspect(null); openFollowUpPlan(prospect); }}>
                <CalendarDays className="mr-2 h-4 w-4" />Schedule follow-ups
              </Button>
            )}
            {selectedProspect?.preview_url && <a href={selectedProspect.preview_url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-bold"><ExternalLink className="mr-2 h-4 w-4"/>Open Preview</a>}
            {selectedProspect && !selectedProspect.converted_business_id && (
              <Button variant="outline" onClick={() => openConversion(selectedProspect)} className="rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50">
                <UserPlus className="mr-2 h-4 w-4" />Convert to Customer
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(conversionProspect)} onOpenChange={(open) => !open && setConversionProspect(null)}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle>Convert {conversionProspect?.name} to Customer</DialogTitle>
            <DialogDescription>Create the pending customer workspace, onboarding queue, and delivery project without duplicating records on retry.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-3">
            <Field label="Product">
              <Select value={conversionProduct} onValueChange={setConversionProduct}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="managed-website">Managed Website</SelectItem>
                  <SelectItem value="website-growth">Website Growth</SelectItem>
                  <SelectItem value="growth-partner">Growth Partner</SelectItem>
                  <SelectItem value="custom-website">Custom Website</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Market">
                <Select value={conversionMarket} onValueChange={setConversionMarket}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MY">Malaysia</SelectItem>
                    <SelectItem value="SG">Singapore</SelectItem>
                    <SelectItem value="GB">United Kingdom</SelectItem>
                    <SelectItem value="INTL">International / USD</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Initial commitment">
                <Input type="number" min="1" max="120" step="1" value={conversionTerm} onChange={(e) => setConversionTerm(e.target.value)} className="rounded-xl" />
                <p className="mt-1 text-xs font-semibold leading-4 text-slate-500">{conversionCommercialLoading ? "Loading the current catalogue term…" : "Defaults from Products & Pricing for this product/market. Change only for a negotiated customer-specific term."}</p>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Setup fee (${conversionMarket === "MY" ? "MYR" : conversionMarket === "SG" ? "SGD" : conversionMarket === "GB" ? "GBP" : "USD"})`}>
                <Input type="number" min="0" step="0.01" value={conversionSetupFee} onChange={(e) => setConversionSetupFee(e.target.value)} className="rounded-xl" />
              </Field>
              <Field label="Recurring fee">
                <Input type="number" min="0" step="0.01" value={conversionRecurringFee} onChange={(e) => setConversionRecurringFee(e.target.value)} className="rounded-xl" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact name"><Input value={conversionContactName} onChange={(e) => setConversionContactName(e.target.value)} className="rounded-xl" placeholder="Decision maker / approval contact" /></Field>
              <Field label="Contact email"><Input type="email" value={conversionEmail} onChange={(e) => setConversionEmail(e.target.value)} className="rounded-xl" /></Field>
              <Field label="Contact phone"><Input value={conversionPhone} onChange={(e) => setConversionPhone(e.target.value)} className="rounded-xl" /></Field>
              <Field label="WhatsApp"><Input value={conversionWhatsapp} onChange={(e) => setConversionWhatsapp(e.target.value)} className="rounded-xl" /></Field>
            </div>
            {!conversionEmail.trim() && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
                <AlertTriangle className="mr-2 inline h-4 w-4" />No customer email is captured. Add one so Bennie Studio can send onboarding access automatically.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConversionProspect(null)} disabled={conversionSaving} className="rounded-xl">Cancel</Button>
            <Button onClick={convertProspect} disabled={conversionSaving} className="rounded-xl bg-emerald-600 hover:bg-emerald-700">
              {conversionSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              Create Customer Workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

function SortableHeader({
  label,
  column,
  sortMode,
  ascMode,
  descMode,
  onChange,
}: {
  label: string;
  column: string;
  sortMode: string;
  ascMode: string;
  descMode: string;
  onChange: (value: string) => void;
}) {
  const ascending = sortMode === ascMode;
  const descending = sortMode === descMode;
  const nextMode = ascending ? descMode : ascMode;

  return (
    <th
      aria-sort={ascending ? "ascending" : descending ? "descending" : "none"}
      data-sort-column={column}
      className="px-3 py-4 text-xs font-semibold text-slate-400"
    >
      <div className="flex min-w-0 items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => onChange(nextMode)}
          className="group inline-flex min-w-0 items-center gap-1.5 text-left transition-colors hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          title={ascending ? `Sort ${label} descending` : `Sort ${label} ascending`}
        >
          <span className="truncate">{label}</span>
          {ascending ? <ArrowUp className="h-3.5 w-3.5 shrink-0 text-indigo-600" /> : descending ? <ArrowDown className="h-3.5 w-3.5 shrink-0 text-indigo-600" /> : <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-indigo-500" />}
        </button>
      </div>
    </th>
  );
}


function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold text-slate-500">{label}</Label>
      {children}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-200 p-4"><p className="text-xs font-semibold text-slate-400">{label}</p><p className="mt-2 break-words text-sm font-bold text-slate-800">{value}</p></div>;
}
