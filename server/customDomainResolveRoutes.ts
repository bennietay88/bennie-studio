import { classifyTenantHost, isValidCustomDomain, normalizeDomainInput } from "../src/lib/tenantDomains.js";
import { SECONDARY_SITE_ROUTE_FIELDS, secondaryDomainFailure, type SecondaryRouteRow } from "../src/lib/secondarySiteRouting.js";
import { choosePrimaryWebsite } from "../src/lib/primaryWebsite.js";
import { publicSubscriptionAllowed } from "../src/lib/billingLifecycle.js";
import { loadPublishedWebsiteContent, type PublishedWebsiteCache, type PublishedCacheObserver } from "./publishedWebsiteCache.js";
import { structuredLog } from "./observability.js";
import { buildCustomerRobotsTxt, buildCustomerSitemapXml } from "./seo/publicSitemap.js";

// Sample only anonymous cache outcomes; never log hostnames, tenant IDs or content.
const sampleCacheOutcome = (): PublishedCacheObserver | undefined => Math.random() < 0.05
  ? outcome => structuredLog("info", "published_website_cache", { outcome, sampleRate: 0.05 }) : undefined;

const PUBLIC_WEBSITE_FIELDS = "id,business_id,theme,pages,seo,status,updated_at,is_primary,is_internal_pilot,archived_at";

export function registerCustomDomainResolveRoutes(
  app: import("express").Express,
  supabaseAdmin: any,
  options: { cache?: PublishedWebsiteCache | null; rateLimit?: (options: { windowMs: number; max: number; keyPrefix: string }) => any } = {},
 ) {
  const resolvePublicSiteForHost = async (host: string) => {
    const tenant = classifyTenantHost(host);
    if (tenant.kind !== "custom_domain" && tenant.kind !== "subdomain") return null;
    if (tenant.kind === "custom_domain" && !isValidCustomDomain(host)) return null;
    const fields = "id,name,subdomain,custom_domain,custom_domain_status,custom_domain_verified_at,custom_domain_suspended,custom_domain_permission_confirmed,ssl_status,status,subscription_status,subscription_grace_until,trial_ends_at";
    const query = supabaseAdmin.from("businesses").select(fields);
    const { data: businesses, error: businessError } = tenant.kind === "subdomain"
      ? await query.eq("subdomain", tenant.subdomain).limit(1)
      : await query.in("custom_domain", tenant.candidates).limit(3);
    if (businessError) throw businessError;
    const business = tenant.kind === "custom_domain"
      ? (businesses || []).find((item: any) => tenant.candidates.includes(normalizeDomainInput(item.custom_domain || "")))
      : businesses?.[0];
    if (!business || business.status !== "active" || !publicSubscriptionAllowed(business, { allowTrial: true })) return null;
    if (tenant.kind === "custom_domain" && (
      business.custom_domain_suspended ||
      !business.custom_domain_permission_confirmed ||
      business.custom_domain_status !== "connected" ||
      !business.custom_domain_verified_at ||
      business.ssl_status !== "issued"
    )) return null;
    const { data: rows, error: websiteError } = await supabaseAdmin.from("websites")
      .select("id,business_id,status,is_primary,is_internal_pilot,archived_at,updated_at,pages")
      .eq("business_id", business.id)
      .eq("status", "published")
      .is("archived_at", null)
      .eq("is_internal_pilot", false)
      .order("is_primary", { ascending: false })
      .limit(2);
    if (websiteError) throw websiteError;
    const website = choosePrimaryWebsite<any>(rows || []);
    if (!website || website.business_id !== business.id) return null;
    return { business, website };
  };

  const sitemapLimit = options.rateLimit?.({ windowMs: 60 * 1000, max: 60, keyPrefix: "customer-sitemap" }) || ((_req: any, _res: any, next: any) => next());
  app.get("/sitemap.xml", sitemapLimit, async (req: any, res: any, next: any) => {
    try {
      const host = normalizeDomainInput(String(req.headers.host || req.hostname || ""));
      const tenant = classifyTenantHost(host);
      if (tenant.kind === "platform") return next();
      const resolved = await resolvePublicSiteForHost(host);
      if (!resolved) return res.status(404).send("Sitemap not found.");
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      return res.send(buildCustomerSitemapXml(host, resolved.website.pages || [], resolved.website.updated_at));
    } catch {
      return res.status(503).send("Sitemap temporarily unavailable.");
    }
  });
  app.get("/robots.txt", sitemapLimit, async (req: any, res: any, next: any) => {
    try {
      const host = normalizeDomainInput(String(req.headers.host || req.hostname || ""));
      const tenant = classifyTenantHost(host);
      if (tenant.kind === "platform") return next();
      const resolved = await resolvePublicSiteForHost(host);
      if (!resolved) return res.status(404).send("Robots file not found.");
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      return res.send(buildCustomerRobotsTxt(host));
    } catch {
      return res.status(503).send("Robots file temporarily unavailable.");
    }
  });

  app.get("/api/public/websites/:businessId", options.rateLimit?.({ windowMs: 60 * 1000, max: 300, keyPrefix: "public-website-content" }) || ((_req: any, _res: any, next: any) => next()), async (req: any, res: any) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(req.params.businessId || ""))) {
      return res.status(400).json({ error: "Invalid business ID." });
    }
    try {
      const { data: business, error: businessError } = await supabaseAdmin.from("businesses")
        .select("id,name,status,subscription_status,subscription_grace_until,trial_ends_at,lifecycle_stage,custom_domain")
        .eq("id", req.params.businessId)
        .maybeSingle();
      if (businessError) throw businessError;
      if (!business) return res.status(404).json({ error: "Website not available." });
      const { data: rows, error: websiteError } = await supabaseAdmin.from("websites")
        .select("id,business_id,status,is_primary,is_internal_pilot,archived_at,updated_at,slug")
        .eq("business_id", business.id)
        .order("is_primary", { ascending: false })
        .limit(2);
      if (websiteError) throw websiteError;
      const candidates = (rows || []).filter((row: any) => row.is_internal_pilot !== true && !row.archived_at);
      const site = choosePrimaryWebsite<any>(candidates);
      if (!site || site.status !== "published" || site.business_id !== business.id) {
        return res.status(404).json({ error: "Website not available." });
      }
      const eligibleCustomerWebsite = business.status === "active" && publicSubscriptionAllowed(business, { allowTrial: true });
      // Shareable prospect previews intentionally use /w/:businessId before a
      // customer account or subscription exists. Keep this narrow legacy path
      // working without allowing it to serve as a customer's live domain.
      const allowedProspectPreview = business.status === "pending"
        && String(business.lifecycle_stage || "").toLowerCase() === "prospect"
        && String(business.subscription_status || "").toLowerCase() === "incomplete"
        && !business.custom_domain
        && String(site.slug || "").startsWith("preview-");
      if (!eligibleCustomerWebsite && !allowedProspectPreview) return res.status(404).json({ error: "Website not available." });
      const website = await loadPublishedWebsiteContent(options.cache, site, async () => {
        const { data, error } = await supabaseAdmin.from("websites").select(PUBLIC_WEBSITE_FIELDS)
          .eq("id", site.id).eq("business_id", business.id).eq("status", "published")
          .is("archived_at", null).eq("is_internal_pilot", false).maybeSingle();
        if (error) throw error;
        return data;
      }, "business-content", sampleCacheOutcome());
      if (!website) return res.status(404).json({ error: "Website not available." });
      return res.json({ businessId: business.id, businessName: business.name, websiteId: site.id, website });
    } catch {
      return res.status(503).json({ error: "Website temporarily unavailable." });
    }
  });

  app.get("/api/custom-domain/resolve", async (req: any, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const host = normalizeDomainInput(String(req.query.host || req.headers.host || ""));
      const tenant = classifyTenantHost(host);
      if (tenant.kind === "platform" || host.endsWith(".vercel.app")) {
        return res.status(404).json({ error: "Domain not found.", code: "DOMAIN_NOT_FOUND" });
      }

      if (tenant.kind === "custom_domain" && !isValidCustomDomain(host)) {
        return res.status(404).json({ error: "Domain not found.", code: "DOMAIN_NOT_FOUND" });
      }

      if (tenant.kind === "custom_domain" && process.env.MULTI_SITE_DRAFT_LIFECYCLE === "true" && process.env.MULTI_SITE_DOMAINS === "true" && process.env.MULTI_SITE_PUBLICATION === "true") {
        const {data:rows,error}=await supabaseAdmin.from("websites").select(SECONDARY_SITE_ROUTE_FIELDS).eq("custom_domain",host).eq("is_primary",false).limit(2);
        if(error)throw error;
        if((rows||[]).length>1)return res.status(409).json({error:"This domain is not available.",code:"AMBIGUOUS_DOMAIN"});
        if(rows?.length===1){
          const site=rows[0] as SecondaryRouteRow;
          const failure=secondaryDomainFailure(site,host);
          if(failure)return res.status(failure.status).json({error:failure.message,code:failure.code});
          const {data:owner,error:ownerError}=await supabaseAdmin.from("businesses").select("id,name,status,subscription_status,subscription_grace_until,trial_ends_at").eq("id",site.business_id).maybeSingle();
          if(ownerError)throw ownerError;
          if(!owner||owner.status!=="active"||!publicSubscriptionAllowed(owner,{allowTrial:true}))return res.status(403).json({error:"This website is not available.",code:"BUSINESS_INACTIVE"});
          const {data:allowed,error:quotaError}=await supabaseAdmin.rpc("website_slot_available",{p_business:site.business_id,p_website:site.id});
          if(quotaError)throw quotaError;
          if(!allowed)return res.status(402).json({error:"This website is not available.",code:"WEBSITE_ALLOWANCE_EXCEEDED"});
          const {data:version,error:versionError}=await supabaseAdmin.from("websites").select(req.query.content==="1" ? "id,business_id,updated_at" : "id").eq("id",site.id).eq("business_id",site.business_id).eq("status","published").eq("custom_domain",host).eq("custom_domain_status","connected").eq("ssl_status","issued").eq("custom_domain_suspended",false).eq("custom_domain_permission_confirmed",true).is("archived_at",null).eq("is_internal_pilot",false).maybeSingle();
          if(versionError)throw versionError;if(!version)return res.status(404).json({error:"This website is not available."});
          let content:any=null;
          if(req.query.content==="1")content=await loadPublishedWebsiteContent(options.cache,version,async()=>{const {data,error}=await supabaseAdmin.from("websites").select(PUBLIC_WEBSITE_FIELDS).eq("id",site.id).eq("business_id",site.business_id).eq("status","published").eq("custom_domain",host).eq("custom_domain_status","connected").eq("ssl_status","issued").eq("custom_domain_suspended",false).eq("custom_domain_permission_confirmed",true).is("archived_at",null).eq("is_internal_pilot",false).maybeSingle();if(error)throw error;return data;}, "secondary:" + host, sampleCacheOutcome());
          if(req.query.content==="1"&&!content)return res.status(404).json({error:"This website is not available."});
          return res.json({businessId:owner.id,businessName:owner.name,websiteId:site.id,tenantKind:tenant.kind,status:"connected",...(req.query.content==="1"?{website:content}:{})});
        }
      }

      const businessSelect = "id, name, subdomain, custom_domain, custom_domain_status, custom_domain_verified_at, custom_domain_suspended, custom_domain_permission_confirmed, ssl_status, status, subscription_status, subscription_grace_until, trial_ends_at";
      const query = supabaseAdmin.from("businesses").select(businessSelect);
      const { data: businesses, error: businessError } =
        tenant.kind === "subdomain"
          ? await query.eq("subdomain", tenant.subdomain).limit(1)
          : await query.in("custom_domain", tenant.candidates).limit(3);

      if (businessError) throw businessError;

      const business =
        tenant.kind === "custom_domain"
          ? (businesses || []).find((item: any) => tenant.candidates.includes(normalizeDomainInput(item.custom_domain || "")))
          : businesses?.[0];

      if (!business) {
        return res.status(404).json({ error: "Domain not found.", code: "DOMAIN_NOT_FOUND" });
      }

      const publicDomainFailure = (status: number, code: string, publicMessage: string, diagnostics: Record<string, any> = {}) => {
        console.warn("Custom domain resolve blocked:", {
          code,
          host,
          tenantKind: tenant.kind,
          businessId: business.id,
          customDomainStatus: business.custom_domain_status,
          sslStatus: business.ssl_status,
          businessStatus: business.status,
          subscriptionStatus: business.subscription_status,
          ...diagnostics,
        });
        return res.status(status).json({ error: publicMessage, code });
      };

      if (business.status !== "active") {
        return publicDomainFailure(403, business.status === "suspended" ? "BUSINESS_SUSPENDED" : "BUSINESS_INACTIVE", "This website is not available.");
      }

      const subscriptionAllowed = publicSubscriptionAllowed(business, { allowTrial: true });
      if (!subscriptionAllowed) {
        return publicDomainFailure(402, "SUBSCRIPTION_INACTIVE", "This website is not available.");
      }

      if (tenant.kind === "custom_domain") {
        if (business.custom_domain_suspended) {
          return publicDomainFailure(403, "DOMAIN_SUSPENDED", "This domain is not available.");
        }

        if (!business.custom_domain_permission_confirmed) {
          return publicDomainFailure(403, "DOMAIN_PERMISSION_REQUIRED", "This domain is not available.");
        }

        if (business.custom_domain_status !== "connected" || !business.custom_domain_verified_at) {
          return publicDomainFailure(409, "DOMAIN_NOT_VERIFIED", "This domain is not verified yet.");
        }

        if (business.ssl_status !== "issued") {
          return publicDomainFailure(409, "SSL_PENDING", "SSL is still being prepared for this domain.");
        }
      }

      const { data: websiteRows, error: websiteError } = await supabaseAdmin
        .from("websites")
        .select("id, business_id, status, is_primary")
        .eq("business_id", business.id)
        .order("is_primary", { ascending: false })
        .limit(2);
      if (websiteError) throw websiteError;
      const website = choosePrimaryWebsite(
        (websiteRows || []) as Array<{
          id: string;
          business_id: string;
          status: string;
          is_primary?: boolean | null;
        }>,
      );
      if (!website || website.status !== "published") {
        return publicDomainFailure(404, "WEBSITE_NOT_PUBLISHED", "This domain is not connected to a published website yet.");
      }
      if (website.business_id !== business.id) {
        return publicDomainFailure(409, "WEBSITE_BUSINESS_MISMATCH", "This domain is not available.");
      }

      if (req.query.content === "1") {
        const { data: version, error: versionError } = await supabaseAdmin.from("websites")
          .select("id,business_id,updated_at")
          .eq("id", website.id).eq("business_id", business.id).eq("status", "published")
          .is("archived_at", null).eq("is_internal_pilot", false).maybeSingle();
        if (versionError) throw versionError;
        if (!version) return publicDomainFailure(404, "WEBSITE_NOT_PUBLISHED", "This domain is not connected to a published website yet.");
        const content = await loadPublishedWebsiteContent(options.cache, version, async () => {
          const { data, error } = await supabaseAdmin.from("websites").select(PUBLIC_WEBSITE_FIELDS)
            .eq("id", website.id).eq("business_id", business.id).eq("status", "published")
            .is("archived_at", null).eq("is_internal_pilot", false).maybeSingle();
          if (error) throw error;
          return data;
        }, "primary:" + host, sampleCacheOutcome());
        if (!content) return publicDomainFailure(404, "WEBSITE_NOT_PUBLISHED", "This domain is not connected to a published website yet.");
        return res.json({ businessId: business.id, businessName: business.name, websiteId: website.id, tenantKind: tenant.kind, status: business.custom_domain_status || "connected", website: content });
      }

      res.json({
        businessId: business.id,
        businessName: business.name,
        websiteId: website.id,
        tenantKind: tenant.kind,
        status: business.custom_domain_status || "connected",
      });
    } catch (error: any) {
      console.error("Custom domain resolve error:", error);
      res.status(500).json({ error: "Failed to resolve custom domain" });
    }
  });
}
