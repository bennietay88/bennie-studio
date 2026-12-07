import type { SupabaseClient } from "@supabase/supabase-js";
import { analyzeWebsiteHtml } from "../src/lib/websiteAudit.js";
import { buildPublicPreviewProfile, extractPreviewEvidenceUrls } from "../server/publicPreview.js";
import { fetchPinnedPublic, resolvePinnedPublicAddress } from "../server/fetchPinnedPublic.js";

/** Shared bounded, DNS-pinned website retrieval for preview, website and SEO audits. */
export function createWebsiteAuditService(supabaseAdmin:SupabaseClient){
  const assertPublicAuditUrl = async (value: string) => {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new Error("INVALID_AUDIT_URL");
    }
    await resolvePinnedPublicAddress(parsed.hostname);
    return parsed;
  };

  const fetchAuditResource = async (initialUrl: string, method: "GET" | "HEAD" = "GET", requestedBudgetMs = 16_000) => {
    let current = initialUrl;
    const startedAt = Date.now();
    const totalBudgetMs = Math.max(1_000, Math.min(16_000, requestedBudgetMs));
    for (let redirect = 0; redirect <= 4; redirect += 1) {
      if (Date.now() - startedAt >= totalBudgetMs) throw new Error("AUDIT_FETCH_TIMEOUT");
      const remainingMs = totalBudgetMs - (Date.now() - startedAt);
      if (remainingMs <= 0) throw new Error("AUDIT_FETCH_TIMEOUT");
      const response = await fetchPinnedPublic(current, method, Math.max(1, Math.min(5_000, remainingMs)));
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        // Release the upstream stream before following a redirect.
        if (response.body) await response.body.cancel().catch(() => {});
        if (!location) throw new Error("INVALID_REDIRECT");
        current = new URL(location, current).toString();
        continue;
      }
      return { response, finalUrl: current };
    }
    throw new Error("TOO_MANY_REDIRECTS");
  };

  // Cache only successfully retrieved bounded public HTML, never credentials or failed responses.
  // This is a best-effort per-worker cache, not a persistent cross-instance cache.
  const documents = new Map<string, {html:string;finalUrl:string;status:number;capturedAt:number;responseTimeMs:number}>();
  const getDocument = async (url:string) => {
    const cached=documents.get(url);
    if(cached && Date.now()-cached.capturedAt<30*60_000)return cached;
    documents.delete(url);
    const started=Date.now();
    const {response,finalUrl}=await fetchAuditResource(url);
    if(!response.ok){
      const error=new Error(`The website returned HTTP ${response.status} and could not be analysed.`);
      (error as any).statusCode=response.status===429||response.status>=500?503:422;
      throw error;
    }
    const type=response.headers.get("content-type")||"";
    if(!type.includes("text/html")&&!type.includes("application/xhtml+xml"))throw Object.assign(new Error("The submitted URL did not return a website page."),{statusCode:422});
    if(Number(response.headers.get("content-length")||0)>2_000_000)throw Object.assign(new Error("The website page is too large to analyse safely."),{statusCode:422});
    const html=await response.text();
    if(!html.trim()||new TextEncoder().encode(html).length>2_000_000)throw Object.assign(new Error("The website returned no analysable HTML or exceeded the audit limit."),{statusCode:422});
    const item={html,finalUrl,status:response.status,capturedAt:Date.now(),responseTimeMs:Date.now()-started};
    while(documents.size>=16)documents.delete(documents.keys().next().value!);
    documents.set(url,item);
    return item;
  };

  const safeStatus = async (resourceUrl: string) => {
    try {
      const result = await fetchAuditResource(resourceUrl, "HEAD");
      return result.response.status >= 200 && result.response.status < 400;
    } catch { return false; }
  };

  const runWebsiteAudit = async (payload: {
    url: string;
    businessName?: string | null;
    industry?: string | null;
    leadId?: string | null;
    leadEmail?: string | null;
    requestId: string;
  }) => {
    const { html, finalUrl, status, responseTimeMs } = await getDocument(payload.url);
    const origin = new URL(finalUrl).origin;

    const anchorTargets = [...html.matchAll(/<a\b[^>]+href=["']([^"'#]+)["']/gi)]
      .map((match) => { try { return new URL(match[1], finalUrl); } catch { return null; } })
      .filter((target): target is URL => Boolean(target && target.origin === origin && ["http:", "https:"].includes(target.protocol)))
      .filter((target, index, list) => list.findIndex((item) => item.href === target.href) === index)
      .slice(0, 8);
    const [robotsFound, sitemapFound, linkResults] = await Promise.all([
      safeStatus(`${origin}/robots.txt`),
      safeStatus(`${origin}/sitemap.xml`),
      Promise.all(anchorTargets.map(async (target) => ({ target: target.href, ok: await safeStatus(target.href) }))),
    ]);
    const report = analyzeWebsiteHtml({
      url: finalUrl,
      html,
      statusCode: status,
      responseTimeMs,
      businessName: payload.businessName || undefined,
      industry: payload.industry || undefined,
      robotsFound,
      sitemapFound,
      checkedLinks: linkResults.length,
      brokenLinks: linkResults.filter((item) => !item.ok).map((item) => item.target),
    });
    if (payload.leadId && payload.leadEmail) {
      const { data: lead } = await supabaseAdmin.from("leads").select("id,raw_fields").eq("id", payload.leadId).eq("email", payload.leadEmail).maybeSingle();
      if (lead) {
        await supabaseAdmin.from("leads").update({
          raw_fields: { ...(lead.raw_fields || {}), websiteAudit: report, auditCompletedAt: report.analyzedAt },
        }).eq("id", lead.id).then(({ error }) => {
          if (error) console.warn(`[WebsiteAudit:${payload.requestId}] Report persistence failed:`, error.message);
        });
      }
    }
    return report;
  };

  const buildPreviewProfileFromWebsite = async (input: {
    websiteUrl: string;
    businessName?: string | null;
    location?: string | null;
    mainService?: string | null;
  }) => {
    const {html:homeHtml,finalUrl}=await getDocument(input.websiteUrl);
    if(new TextEncoder().encode(homeHtml).length>1_500_000)throw new Error("PREVIEW_TOO_LARGE");

    const evidenceHtml: string[] = [homeHtml];
    const evidenceUrls = extractPreviewEvidenceUrls(homeHtml, finalUrl, 6);
    const evidencePages = await Promise.all(evidenceUrls.map(async (url) => {
      try {
        const result = await fetchAuditResource(url);
        const type = result.response.headers.get("content-type") || "";
        if (!result.response.ok || (!type.includes("text/html") && !type.includes("application/xhtml+xml"))) return "";
        const page = await result.response.text();
        return page && new TextEncoder().encode(page).length <= 750_000 ? page : "";
      } catch {
        // A secondary evidence page must never block the preview.
        return "";
      }
    }));
    evidenceHtml.push(...evidencePages.filter(Boolean));

    return buildPublicPreviewProfile({
      html: evidenceHtml.join("\n<!-- preview-evidence-page -->\n"),
      finalUrl,
      fallbackBusinessName: input.businessName,
      fallbackLocation: input.location,
      fallbackMainService: input.mainService,
    });
  };

  const captureProspectProfile=async(input:{websiteUrl:string;businessName?:string|null})=>{
    const {html,finalUrl}=await getDocument(input.websiteUrl);
    return buildPublicPreviewProfile({html,finalUrl,fallbackBusinessName:input.businessName});
  };
  return {assertPublicAuditUrl,fetchAuditResource,safeStatus,runWebsiteAudit,buildPreviewProfileFromWebsite,captureProspectProfile};
}
