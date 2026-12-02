import type { SupabaseClient } from "@supabase/supabase-js";
import { finalizeSeoAuditCompletion } from "../server/seo/auditCompletion.js";
import crypto from "crypto";
import { selectEmailProvider } from "../server/emailProviders.js";
import { auditReportPath } from "../server/auditShareLinks.js";
import { claimAsyncJob, completeAsyncJob, failAsyncJob, publishJobToQstash, type AsyncJobRecord } from "../server/jobQueue.js";
import { captureServerError } from "../server/observability.js";
import { analyzeTechnicalSeo } from "../server/seo/auditEngine.js";
import type { createWebsiteAuditService } from "./websiteAuditService.js";
type AuditService=ReturnType<typeof createWebsiteAuditService>;
type Deps={supabaseAdmin:SupabaseClient;fetchAuditResource:AuditService["fetchAuditResource"];safeStatus:AuditService["safeStatus"];runWebsiteAudit:AuditService["runWebsiteAudit"];getPlatformSettings:()=>any;publicAppUrl:()=>string;loadHostingerSettings:()=>Promise<NodeJS.ProcessEnv>;getResendProvider:(purpose?:"sales"|"transactional")=>Promise<any>;escapeHtml:(value:any)=>string;sendConfiguredEmail:(purpose:"sales"|"transactional",input:any,idempotencyKey?:string)=>Promise<any>;safeErrorMessage:(error:any)=>string};
export function createAuditJobService({supabaseAdmin,fetchAuditResource,safeStatus,runWebsiteAudit,getPlatformSettings,publicAppUrl,loadHostingerSettings,getResendProvider,escapeHtml,sendConfiguredEmail,safeErrorMessage}:Deps){
  const runSeoAudit = async (payload: {
    auditRunId: string;
    projectId: string;
    businessId: string;
    url?: string | null;
    requestId: string;
  }) => {
    const { data: priorRun, error: priorRunError } = await supabaseAdmin.from("seo_audit_runs")
      .select("id,business_id,project_id,status,completed_at,source_url,summary,health_score,metrics,pages_crawled")
      .eq("id", payload.auditRunId).eq("business_id", payload.businessId).eq("project_id", payload.projectId).maybeSingle();
    if (priorRunError) throw priorRunError;
    if (!priorRun) throw new Error("SEO_AUDIT_RUN_NOT_FOUND");
    if (priorRun.status === "completed" && priorRun.completed_at) {
      await finalizeSeoAuditCompletion(supabaseAdmin, priorRun);
      return {
        auditRunId: priorRun.id,
        projectId: priorRun.project_id,
        summary: priorRun.summary,
        healthScore: priorRun.health_score,
        findingCount: Number(priorRun.metrics?.findingCount || 0),
        completedAt: priorRun.completed_at,
      };
    }
    const [{ data: project, error: projectError }, { data: business, error: businessError }] = await Promise.all([
      supabaseAdmin
        .from("seo_projects")
        .select("id,business_id,website_id,domain,status,adapter_type")
        .eq("id", payload.projectId)
        .eq("business_id", payload.businessId)
        .single(),
      supabaseAdmin
        .from("businesses")
        .select("id,name,custom_domain")
        .eq("id", payload.businessId)
        .single(),
    ]);
    if (projectError || !project) throw projectError || new Error("SEO_PROJECT_NOT_FOUND");
    if (businessError || !business) throw businessError || new Error("BUSINESS_NOT_FOUND");
    if (project.status !== "active") throw new Error("SEO_PROJECT_NOT_ACTIVE");

    const configuredDomain = String(payload.url || project.domain || business.custom_domain || "").trim();
    const platformBase = String(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://app.bennietay.com").replace(/\/+$/, "");
    const sourceUrl = configuredDomain
      ? (/^https?:\/\//i.test(configuredDomain) ? configuredDomain : `https://${configuredDomain}`)
      : `${platformBase}/w/${payload.businessId}`;

    await supabaseAdmin.from("seo_audit_runs").update({
      status: "running",
      source_url: sourceUrl,
      started_at: new Date().toISOString(),
      error_message: null,
    }).eq("id", payload.auditRunId).eq("project_id", payload.projectId);

    const startedAt = Date.now();
    const { response, finalUrl } = await fetchAuditResource(sourceUrl);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("The SEO project URL did not return an HTML page.");
    }
    const html = await response.text();
    if (!html.trim() || new TextEncoder().encode(html).length > 2_000_000) {
      throw new Error("The SEO project page returned no analysable HTML or exceeded the audit limit.");
    }

    const origin = new URL(finalUrl).origin;

    const internalTargets = [...html.matchAll(/<a\b[^>]+href=["']([^"'#]+)["']/gi)]
      .map((match) => { try { return new URL(match[1], finalUrl); } catch { return null; } })
      .filter((target): target is URL => Boolean(target && target.origin === origin && ["http:", "https:"].includes(target.protocol)))
      .filter((target, index, list) => list.findIndex((item) => item.href === target.href) === index)
      .slice(0, 8);
    const [robotsFound, sitemapFound, linkResults, moduleConfig] = await Promise.all([
      safeStatus(`${origin}/robots.txt`),
      safeStatus(`${origin}/sitemap.xml`),
      Promise.all(internalTargets.map(async (target) => ({ target: target.href, ok: await safeStatus(target.href) }))),
      supabaseAdmin.from("seo_module_definitions").select("default_config").eq("module_key", "technical").maybeSingle(),
    ]);
    const technicalResult = analyzeTechnicalSeo({
      url: finalUrl,
      html,
      statusCode: response.status,
      responseTimeMs: Date.now() - startedAt,
      robotsFound,
      sitemapFound,
      checkedLinks: linkResults.length,
      brokenLinks: linkResults.filter((item) => !item.ok).map((item) => item.target),
      weights: moduleConfig.data?.default_config?.healthWeights,
    });

    const { data: previousIssues, error: previousIssuesError } = await supabaseAdmin
      .from("seo_issues")
      .select("id,issue_key,status")
      .eq("project_id", payload.projectId);
    if (previousIssuesError) throw previousIssuesError;
    const detectedKeys = new Set(technicalResult.findings.map((finding) => finding.issueKey));
    const issueRows = technicalResult.findings.map((finding) => ({
      business_id: payload.businessId,
      project_id: payload.projectId,
      audit_run_id: payload.auditRunId,
      issue_key: finding.issueKey,
      module_key: finding.moduleKey,
      severity: finding.severity,
      title: finding.title,
      what_we_found: finding.whatWeFound,
      why_it_matters: finding.whyItMatters,
      recommended_action: finding.recommendedAction,
      evidence: finding.evidence,
      affected_urls: finding.affectedUrls,
      status: "open",
      last_detected_at: new Date().toISOString(),
      resolved_at: null,
      validated_at: null,
    }));
    const { data: savedIssues, error: saveIssuesError } = issueRows.length
      ? await supabaseAdmin.from("seo_issues").upsert(issueRows, { onConflict: "project_id,issue_key" }).select("*")
      : { data: [], error: null };
    if (saveIssuesError) throw saveIssuesError;

    const resolvedIssues = (previousIssues || []).filter((issue: any) =>
      !detectedKeys.has(issue.issue_key) && !["validated", "dismissed"].includes(issue.status),
    );
    if (resolvedIssues.length > 0) {
      await Promise.all(resolvedIssues.map((issue: any) =>
        supabaseAdmin.from("seo_issues").update({
          status: "validated",
          resolved_at: new Date().toISOString(),
          validated_at: new Date().toISOString(),
          audit_run_id: payload.auditRunId,
        }).eq("id", issue.id),
      ));
    }

    const issueIds = (savedIssues || []).map((issue: any) => issue.id);
    const { data: existingOpportunities, error: opportunityReadError } = issueIds.length
      ? await supabaseAdmin.from("seo_opportunities").select("id,source_issue_id,status").in("source_issue_id", issueIds)
      : { data: [], error: null };
    if (opportunityReadError) throw opportunityReadError;
    const existingByIssue = new Map((existingOpportunities || []).map((item: any) => [item.source_issue_id, item]));
    for (const issue of savedIssues || []) {
      const existing = existingByIssue.get(issue.id) as any;
      const priority = issue.severity === "critical" || issue.severity === "high" ? "high" : issue.severity === "medium" ? "medium" : "low";
      const opportunityPayload = {
        business_id: payload.businessId,
        project_id: payload.projectId,
        source_issue_id: issue.id,
        module_key: issue.module_key,
        title: issue.title,
        what_we_found: issue.what_we_found,
        why_it_matters: issue.why_it_matters,
        recommended_action: issue.recommended_action,
        expected_impact: "Remove the confirmed technical obstacle, then validate the page and monitor connected search data for any measured change.",
        effort: technicalResult.findings.find((finding) => finding.issueKey === issue.issue_key)?.effort || "medium",
        priority,
        evidence: issue.evidence,
        automation_available: project.adapter_type === "waas",
        status: existing?.status && existing.status !== "completed" ? existing.status : "detected",
      };
      if (existing?.id) {
        const { error } = await supabaseAdmin.from("seo_opportunities").update(opportunityPayload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabaseAdmin.from("seo_opportunities").insert(opportunityPayload);
        if (error) throw error;
      }
    }

    const completedAt = new Date().toISOString();
    const { error: runUpdateError } = await supabaseAdmin.from("seo_audit_runs").update({
        status: "completed",
        source_url: finalUrl,
        pages_crawled: 1,
        health_score: technicalResult.score,
        health_explanation: technicalResult.scoreExplanation,
        summary: technicalResult.summary,
        metrics: { ...technicalResult.metrics, findingCount: technicalResult.findings.length },
        completed_at: completedAt,
      }).eq("id", payload.auditRunId).eq("business_id", payload.businessId).eq("project_id", payload.projectId);
    if (runUpdateError) throw runUpdateError;
    await finalizeSeoAuditCompletion(supabaseAdmin, {
      id: payload.auditRunId,
      business_id: payload.businessId,
      project_id: payload.projectId,
      completed_at: completedAt,
      summary: technicalResult.summary,
      health_score: technicalResult.score,
      metrics: { ...technicalResult.metrics, findingCount: technicalResult.findings.length },
      pages_crawled: 1,
    });

    return {
      auditRunId: payload.auditRunId,
      projectId: payload.projectId,
      summary: technicalResult.summary,
      healthScore: technicalResult.score,
      findingCount: technicalResult.findings.length,
      completedAt,
    };
  };

  const runAsyncJob = async (job: AsyncJobRecord) => {
    if (job.job_type === "website_audit") {
      const report = await runWebsiteAudit({
        url: String(job.payload?.url || ""),
        businessName: job.payload?.businessName || null,
        industry: job.payload?.industry || null,
        leadId: job.payload?.leadId || null,
        leadEmail: job.payload?.leadEmail || null,
        requestId: job.id,
      });

      // Deliver the completed report without asking the prospect to stay on the page.
      // This is a transactional response to an explicitly requested free audit.
      // Failure to deliver email must not turn a completed, saved audit into a failed job.
      const reportUrl = `${publicAppUrl()}${auditReportPath(job)}`;
      let delivery: "sent" | "not_configured" | "failed" | "skipped" = "skipped";
      if (job.payload?.leadEmail && job.payload?.leadId && job.payload?.reportAccessKey) {
        try {
          if (selectEmailProvider(getPlatformSettings()?.transactionalEmailProvider) === "hostinger") {
            await loadHostingerSettings();
          } else {
            await getResendProvider("transactional");
          }
        } catch {
          delivery = "not_configured";
        }
        if (delivery !== "not_configured") {
          try {
            const safeWebsite = escapeHtml(String(job.payload?.businessName || report.analyzedUrl || "your website").slice(0, 160));
            const findings = (report.findings || []).slice(0, 3);
            const findingHtml = findings.map((finding: any) => `<li><strong>${escapeHtml(String(finding.title || "").slice(0, 140))}</strong>: ${escapeHtml(String(finding.recommendation || "").slice(0, 280))}</li>`).join("");
            const linkHtml = escapeHtml(reportUrl);
            const emailHtml = `<div style="font-family:Arial,sans-serif;color:#182034;line-height:1.7;max-width:640px;margin:auto"><p style="color:#5746e8;font-weight:700">Bennie Studio · Free website review</p><h1>Your website review is ready</h1><p>We completed an automated review of <strong>${safeWebsite}</strong> based on publicly accessible page evidence. Findings may need human validation, especially on JavaScript-heavy websites.</p><h2>Recommended improvements</h2><ul>${findingHtml}</ul><p style="margin:28px 0"><a href="${linkHtml}" style="background:#5746e8;color:white;text-decoration:none;padding:14px 20px;border-radius:7px">Open your private review</a></p><p>Prefer to discuss your website with a person? <a href="${publicAppUrl()}/book-demo">Request a website consultation</a>.</p><p style="font-size:12px;color:#64748b">This is a requested review, not a guarantee of traffic, rankings, conversions or sales. The private link can be opened by anyone who possesses it.</p></div>`;
            const textBody = [
              "Your Bennie Studio website review is ready.",
              `Website: ${report.analyzedUrl}`,
              "Top recommendations:",
              ...findings.map((finding: any, i: number) => `${i + 1}. ${finding.title}: ${finding.recommendation}`),
              `Open the review: ${reportUrl}`,
              `Discuss with the studio: ${publicAppUrl()}/book-demo`,
              "This automated review is based on accessible page evidence. It is not a guarantee of rankings or revenue.",
            ].join("\n\n");
            const { data, error } = await sendConfiguredEmail("transactional", {
              to: String(job.payload.leadEmail),
              replyTo: process.env.SALES_REPLY_TO || undefined,
              subject: "Your Bennie Studio website review is ready",
              html: emailHtml,
              text: textBody,
            }, `requested-website-audit-${job.id}`);
            if (error || !data?.id) throw new Error("AUDIT_EMAIL_NOT_ACCEPTED");
            delivery = "sent";
          } catch (emailError: any) {
            delivery = "failed";
            console.warn(`[WebsiteAudit:${job.id}] Report email was not delivered:`, emailError?.message || emailError);
          }
        }
      }
      if (job.payload?.leadId && job.payload?.leadEmail) {
        const { data: lead } = await supabaseAdmin.from("leads")
          .select("id,raw_fields")
          .eq("id", job.payload.leadId)
          .eq("email", job.payload.leadEmail)
          .maybeSingle();
        if (lead) {
          await supabaseAdmin.from("leads").update({
            raw_fields: { ...(lead.raw_fields || {}), auditDeliveryStatus: delivery, auditJobId: job.id, auditReportReadyAt: new Date().toISOString() },
          }).eq("id", lead.id).then(({error}) => { if (error) console.warn("Audit delivery status update failed", error.message); });
        }
        // Update the existing open lead-response task with real audit outcome.
        // Preserve its original due date and do not create duplicate tasks.
        await supabaseAdmin.from("sales_tasks").update({
          title: "Follow up on completed website review",
          priority: "high",
          notes: `The automated website review has completed for ${String(report.analyzedUrl || "").slice(0,250)}. Transactional report email status: ${delivery}. Review the stored report on the linked lead before contacting the prospect. Discuss verified findings and suitability; never promise rankings or enquiries.`,
        }).eq("lead_id", job.payload.leadId).eq("task_type", "new_lead_response").eq("status", "open")
          .then(({ error }) => { if (error) console.warn("Audit follow-up update failed", error.message); });
        // Do not create duplicate sales tasks or mark leads as converted.
      }
      // Prospect imports are internal research; never send outreach emails automatically.
      // Record the result against the imported prospect and expose the shareable
      // review only after the audit actually completes.
      if (job.payload?.prospectId && !job.payload?.leadId) {
        const prospectId = String(job.payload.prospectId);
        const completedAt = new Date().toISOString();
        const opportunityLevel = report.findings.some((finding: any) => finding.priority === "high") ? "high" : "medium";
        const { error: reportError } = await supabaseAdmin.from("audit_reports").insert({
          prospect_id: prospectId, score: null, report_data: report,
        });
        if (reportError) console.warn(`[ProspectAudit:${job.id}] Audit history insert failed:`, reportError.message);
        const { error: prospectUpdateError } = await supabaseAdmin.from("prospects").update({
          preview_url: reportUrl,
          preview_generated_at: completedAt,
          last_audit_at: completedAt,
          opportunity_level: opportunityLevel,
        }).eq("id", prospectId);
        if (prospectUpdateError) throw prospectUpdateError;
      }
      return { success: true, report, deliveryStatus: delivery, completedAt: new Date().toISOString() };
    }

    if (job.job_type === "seo_audit") {
      const result = await runSeoAudit({
        auditRunId: String(job.payload?.auditRunId || ""),
        projectId: String(job.payload?.projectId || ""),
        businessId: String(job.business_id || job.payload?.businessId || ""),
        url: job.payload?.url || null,
        requestId: job.id,
      });
      return { success: true, ...result };
    }

    throw new Error(`Unsupported job type: ${job.job_type}`);
  };

  const processQueuedJob = async (jobId?: string) => {
    const workerId = `api-worker-${process.pid}-${crypto.randomUUID()}`;
    const job = await claimAsyncJob(supabaseAdmin, jobId, workerId);
    if (!job) return { processed: false, job: null };

    try {
      const result = await runAsyncJob(job);
      await completeAsyncJob(supabaseAdmin, job.id, result, job.locked_by);
      return { processed: true, job: { ...job, status: "completed" as const }, result };
    } catch (error: any) {
      const message = safeErrorMessage(error);
      captureServerError(error, {
        requestId: job.id,
        jobId: job.id,
        jobType: job.job_type,
        attempts: job.attempts,
      });
      const transition = await failAsyncJob(supabaseAdmin, job, message, typeof error?.statusCode === "number" ? error.statusCode : undefined);
      if (!transition) return { processed: false, job: null };
      if (job.job_type === "seo_audit" && job.payload?.auditRunId) {
        const { error: syncError } = await supabaseAdmin.from("seo_audit_runs").update({
          status: transition.status,
          error_message: message,
          completed_at: transition.status === "queued" ? null : new Date().toISOString(),
        }).eq("id", job.payload.auditRunId).eq("business_id", job.business_id).eq("job_id", job.id).neq("status", "completed");
        if (syncError) captureServerError(syncError, { phase: "seo_job_status_sync", jobId: job.id });
      }
      if (transition.status === "queued") {
        try {
          await publishJobToQstash(job.id, Math.max(1, Math.ceil((Date.parse(transition.run_after) - Date.now()) / 1000)));
        } catch (dispatchError) {
          captureServerError(dispatchError, { phase: "async_retry_dispatch", jobId: job.id });
        }
      }
      return { processed: true, job: { ...job, status: transition.status }, error: message };
    }
  };

  return {runSeoAudit,runAsyncJob,processQueuedJob};
}
