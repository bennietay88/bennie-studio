import { generateProspectDesign } from "./prospectAssetJobs.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { finalizeSeoAuditCompletion } from "./seo/auditCompletion.js";
import crypto from "crypto";
import { managedEmailConfig } from "./environmentManager.js";
import { loadTransactionalTemplate } from "./transactionalEmailTemplates.js";
import { renderTransactionalTemplate } from "../src/lib/transactionalEmailTemplates.js";
import { auditReportPath } from "./auditShareLinks.js";
import { claimAsyncJob, completeAsyncJob, failAsyncJob, publishJobToQstash, type AsyncJobRecord } from "./jobQueue.js";
import { captureServerError } from "./observability.js";
import { analyzeTechnicalSeo } from "./seo/auditEngine.js";
import { analyzeGeoReadiness, analyzeOrganicSite } from "./seo/organicGrowthAudit.js";
import { analyzeAiDiscovery } from "./seo/aiDiscovery.js";
import { crawlOrganicSite } from "./seo/siteCrawler.js";
import { buildPageSpeedFindings, fetchPageSpeedInsights } from "./seo/pageSpeedInsights.js";
import type { createWebsiteAuditService } from "./websiteAuditService.js";
type AuditService=ReturnType<typeof createWebsiteAuditService>;
type Deps={supabaseAdmin:SupabaseClient;fetchAuditResource:AuditService["fetchAuditResource"];safeStatus:AuditService["safeStatus"];runWebsiteAudit:AuditService["runWebsiteAudit"];buildPreviewProfileFromWebsite?:AuditService["buildPreviewProfileFromWebsite"];captureProspectProfile?:AuditService["captureProspectProfile"];getPlatformSettings:()=>any;publicAppUrl:()=>string;loadHostingerSettings:()=>Promise<NodeJS.ProcessEnv>;getResendProvider:(purpose?:"sales"|"transactional")=>Promise<any>;escapeHtml:(value:any)=>string;sendConfiguredEmail:(purpose:"sales"|"transactional",input:any,idempotencyKey?:string)=>Promise<any>;safeErrorMessage:(error:any)=>string};
export function createAuditJobService({supabaseAdmin,fetchAuditResource,safeStatus,runWebsiteAudit,buildPreviewProfileFromWebsite,captureProspectProfile,getPlatformSettings,publicAppUrl,loadHostingerSettings,getResendProvider,escapeHtml,sendConfiguredEmail,safeErrorMessage}:Deps){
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
        .select("id,name,custom_domain,industry,location,country,city,phone,whatsapp_number,address,description")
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

    const { data: moduleConfig } = await supabaseAdmin.from("seo_module_definitions")
      .select("default_config").eq("module_key", "technical").maybeSingle();
    const configuredLimit = Number(moduleConfig?.default_config?.pagesPerAudit || 100);
    const crawl = await crawlOrganicSite(
      sourceUrl,
      (url) => fetchAuditResource(url, "GET", 4_000),
      {
        maxPages: Math.max(1, Math.min(200, configuredLimit)),
        maxBytesPerPage: 2_000_000,
        maxDurationMs: 45_000,
      },
    );
    if (!crawl.pages.length) throw new Error("The SEO crawler could not retrieve any HTML pages.");
    const rootPage = crawl.pages[0];
    const rootLinks = (rootPage.internalLinks || []).slice(0, 50);
    const brokenLinks = crawl.failedUrls.filter((url) => rootLinks.includes(url));
    const technicalResultBase = analyzeTechnicalSeo({
      url: rootPage.url,
      html: rootPage.html,
      statusCode: rootPage.statusCode,
      responseTimeMs: rootPage.responseTimeMs,
      robotsFound: crawl.robotsTxtFound,
      sitemapFound: crawl.sitemapFound,
      checkedLinks: rootLinks.length,
      brokenLinks,
      weights: moduleConfig?.default_config?.healthWeights,
    });
    const organicResult = analyzeOrganicSite(crawl.pages.map((page) => ({
      ...page,
      brokenInternalLinks: (page.internalLinks || []).filter((url) => crawl.failedUrls.includes(url)),
    })));
    const descriptionTag = (rootPage.html.match(/<meta\b[^>]*>/gi) || []).find((tag) => /\bname=["']description["']/i.test(tag));
    const geoDescription = descriptionTag?.match(/\bcontent=["']([^"']*)["']/i)?.[1] || "";
    const geoResult = analyzeGeoReadiness({
      html: rootPage.html,
      businessName: business.name,
      description: geoDescription,
      phone: business.phone || business.whatsapp_number || undefined,
    });
    const fetchDiscoveryText = async (path: string) => {
      try {
        const fetched = await fetchAuditResource(new URL(path, rootPage.url).toString(), "GET", 4_000);
        const response = fetched.response;
        if (!response.ok) return "";
        const contentLength = Number(response.headers.get("content-length") || 0);
        if (contentLength > 256_000) return "";
        const body = await response.text();
        return body.length <= 256_000 ? body : "";
      } catch { return ""; }
    };
    const [robotsTxt, llmsTxt] = await Promise.all([
      fetchDiscoveryText("/robots.txt"),
      fetchDiscoveryText("/llms.txt"),
    ]);
    const aiDiscoveryResult = analyzeAiDiscovery({ robotsTxt, llmsTxt });
    const aiDiscoveryFindings = Object.entries(aiDiscoveryResult.checks)
      .filter(([, passed]) => !passed)
      .map(([checkKey]) => ({
        issueKey: "ai-discovery:" + checkKey,
        moduleKey: "technical" as const,
        severity: checkKey === "aiCrawlerAccessNotBlocked" ? "medium" as const : "low" as const,
        title: "AI discovery: " + checkKey.replace(/([A-Z])/g, " $1").toLowerCase(),
        whatWeFound: aiDiscoveryResult.recommendations[checkKey] || "This AI discovery check needs review.",
        whyItMatters: "AI search crawlers need access to accurate, useful public information. These checks assess crawl configuration, not whether an AI system will cite the business.",
        recommendedAction: aiDiscoveryResult.recommendations[checkKey] || "Review the public discovery files and crawler policy.",
        evidence: { check: checkKey, aiDiscoveryScore: aiDiscoveryResult.score, url: rootPage.url },
        affectedUrls: [rootPage.url],
        effort: "low" as const,
      }));
    const geoFindings = Object.entries(geoResult.checks)
      .filter(([, passed]) => !passed)
      .map(([checkKey], index) => ({
        issueKey: "geo-readiness:" + checkKey,
        moduleKey: "technical" as const,
        severity: "medium" as const,
        title: "GEO readiness: " + checkKey.replace(/([A-Z])/g, " $1").toLowerCase(),
        whatWeFound: geoResult.recommendations[index] || "This GEO readiness check needs review.",
        whyItMatters: "Clear business entities, factual service information and consistent references help search engines and AI systems interpret the business accurately.",
        recommendedAction: geoResult.recommendations[index] || "Review this GEO readiness check and add verifiable business information.",
        evidence: { check: checkKey, geoReadinessScore: geoResult.score, schemaTypes: geoResult.schemaTypes, url: rootPage.url },
        affectedUrls: [rootPage.url],
        effort: "low" as const,
      }));
    const pageSpeed = await fetchPageSpeedInsights(rootPage.url, {
      strategy: "mobile",
      apiKey: process.env.PAGESPEED_INSIGHTS_API_KEY,
      timeoutMs: 15_000,
    });
    const pageSpeedFindings = buildPageSpeedFindings(pageSpeed).map((finding) => ({
      ...finding,
      moduleKey: "technical" as const,
      whyItMatters: "Mobile performance affects usability, conversion and search experience. These are Lighthouse lab diagnostics, not field ranking guarantees.",
      affectedUrls: [rootPage.url],
      effort: "medium" as const,
    }));
    const mergedFindings = [
      ...technicalResultBase.findings,
      ...organicResult.findings,
      ...aiDiscoveryFindings,
      ...geoFindings,
      ...pageSpeedFindings,
    ].filter((finding, index, all) => all.findIndex((candidate) => candidate.issueKey === finding.issueKey) === index);
    const technicalResult = {
      ...technicalResultBase,
      findings: mergedFindings,
      score: Math.round([technicalResultBase.score, organicResult.score, ...(pageSpeed.performanceScore !== null ? [pageSpeed.performanceScore] : [])].reduce((sum, value) => sum + value, 0) / (pageSpeed.performanceScore !== null ? 3 : 2)),
      summary: `Crawled ${crawl.pages.length} of up to ${Math.max(1, Math.min(200, configuredLimit))} pages. ${technicalResultBase.summary} Site-wide analysis found ${organicResult.findings.length} additional issue categories. Mobile Lighthouse: ${pageSpeed.status === "complete" ? pageSpeed.performanceScore + "/100" : "unavailable"}.`,
      metrics: {
        ...technicalResultBase.metrics,
        ...organicResult.metrics,
        pagesCrawled: crawl.pages.length,
        sitemapUrlsDiscovered: crawl.sitemapUrlsDiscovered,
        crawlSkippedUrls: crawl.skippedUrls,
        crawlFailedUrls: crawl.failedUrls.length,
        crawlTimeBudgetExhausted: crawl.timeBudgetExhausted,
        geoReadinessScore: geoResult.score,
        geoReadinessChecks: geoResult.checks,
        geoSchemaTypes: geoResult.schemaTypes,
        aiDiscoveryScore: aiDiscoveryResult.score,
        aiDiscoveryChecks: aiDiscoveryResult.checks,
        blockedAiCrawlers: aiDiscoveryResult.blockedAgents,
        pageSpeed,
      },
      scoreExplanation: {
        ...technicalResultBase.scoreExplanation,
        methodology: "Combined homepage technical checks with a bounded same-origin crawl and site-wide metadata, accessibility, indexing and structured-data checks. Scores are diagnostic indicators, not search-ranking predictions.",
        sitewideScore: organicResult.score,
        pagesCrawled: crawl.pages.length,
        geoReadinessScore: geoResult.score,
        aiDiscoveryScore: aiDiscoveryResult.score,
        pageSpeedScore: pageSpeed.performanceScore,
      },
    };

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
        source_url: rootPage.url,
        pages_crawled: crawl.pages.length,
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
      // Prospect outreach no longer runs website reviews. Keep the separate
      // design-preview worker available, but retire queued prospect audit jobs.
      if (job.payload?.prospectId && job.payload?.outreachAssetKind !== "design") {
        return { skipped: true, reason: "Prospect website reviews are disabled; use the saved site preview workflow." };
      }
      if(job.payload?.outreachAssetKind==="design"){
        if(!buildPreviewProfileFromWebsite)throw new Error("PROSPECT_PROFILE_GENERATOR_UNAVAILABLE");
        return generateProspectDesign(supabaseAdmin,job,publicAppUrl(),buildPreviewProfileFromWebsite);
      }
      let preparedReport:any=null;
      if(job.payload?.localPrecomputeRequested===true&&job.payload?.leadId&&job.payload?.leadEmail&&job.business_id&&job.locked_by){
        try{
          const {data,error}=await supabaseAdmin.rpc("read_local_customer_precompute",{p_job_id:job.id,p_worker:job.locked_by});
          if(!error&&data?.schemaVersion===2&&Array.isArray(data.findings)){
            // Preserve the same customer report persistence path when reusing local computation.
            const {data:lead,error:lookupError}=await supabaseAdmin.from("leads").select("id,raw_fields").eq("id",job.payload.leadId).eq("email",job.payload.leadEmail).eq("business_id",job.business_id).maybeSingle();
            if(!lookupError&&lead){
              const {error:saveError}=await supabaseAdmin.from("leads").update({raw_fields:{...(lead.raw_fields||{}),websiteAudit:data,auditCompletedAt:data.analyzedAt}}).eq("id",lead.id);
              if(!saveError)preparedReport=data;
            }
          }
        }catch{/* The hosted computation remains available. */}
      }
      const report = preparedReport||await runWebsiteAudit({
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
      let deliveryProviderId: string | null = null;
      if (job.payload?.leadEmail && job.payload?.leadId && job.payload?.reportAccessKey) {
        // Recheck the stored request and address before any requested report is sent.
        const {data:requestLead,error:requestError}=await supabaseAdmin.from("leads").select("id,raw_fields").eq("id",job.payload.leadId).eq("email",job.payload.leadEmail).maybeSingle();
        if(requestError)throw new Error("REVIEW_REQUEST_LOOKUP_FAILED");
        if(requestLead){
          const prior=requestLead.raw_fields||{};
          if(prior.auditJobId===job.id&&prior.auditDeliveryStatus==="sent"){
            delivery="sent";
            deliveryProviderId=prior.auditDeliveryProviderId||null;
          }else{
            try { await getResendProvider("sales"); }
            catch { delivery="not_configured"; }
            if(delivery!=="not_configured"){
              try{
                const rendered=renderTransactionalTemplate("website_review",await loadTransactionalTemplate(supabaseAdmin,"website_review"),{website:String(job.payload?.businessName||report.analyzedUrl||"your website").slice(0,160)},reportUrl);
                const {data,error}=await sendConfiguredEmail("sales",{
                  to:String(job.payload.leadEmail),
                  replyTo:(await managedEmailConfig(supabaseAdmin,"SALES_REPLY_TO"))||process.env.SALES_REPLY_TO||undefined,
                  ...rendered,
                },`requested-website-audit-${job.id}`);
                if(error||!data?.id)throw new Error("AUDIT_EMAIL_NOT_ACCEPTED");
                delivery="sent";
                deliveryProviderId=String(data.id);
              }catch{
                delivery="failed";
                console.warn(`[WebsiteAudit:${job.id}] Requested report email not confirmed by provider`);
              }
            }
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
            raw_fields: { ...(lead.raw_fields || {}), auditDeliveryStatus: delivery, auditJobId: job.id, auditDeliveryProviderId: deliveryProviderId, auditReportReadyAt: new Date().toISOString() },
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
          audit_report_url: reportUrl,
          preview_generated_at: completedAt,
          last_audit_at: completedAt,
          opportunity_level: opportunityLevel,
        }).eq("id", prospectId);
        if (prospectUpdateError) throw prospectUpdateError;
      }
      let sourceProfile;
      if(job.payload?.prospectId&&!job.payload?.leadId&&captureProspectProfile){
        try{sourceProfile=await captureProspectProfile({websiteUrl:String(job.payload.url),businessName:job.payload.businessName});}catch{/* optional source cache; audit remains valid */}
      }
      return { success: true, report, deliveryStatus: delivery, deliveryProviderId, completedAt: new Date().toISOString(), ...(sourceProfile?{sourceProfile}:{}), aiCreditsUsed:0 };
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
