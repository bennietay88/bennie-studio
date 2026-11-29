import { classifyTenantHost, isValidCustomDomain, normalizeDomainInput } from "../src/lib/tenantDomains.js";
import { SECONDARY_SITE_ROUTE_FIELDS, secondaryDomainFailure, type SecondaryRouteRow } from "../src/lib/secondarySiteRouting.js";
import { choosePrimaryWebsite } from "../src/lib/primaryWebsite.js";
import { publicSubscriptionAllowed } from "../src/lib/billingLifecycle.js";

export function registerCustomDomainResolveRoutes(app: import("express").Express, supabaseAdmin: any) {
  app.get("/api/custom-domain/resolve", async (req: any, res) => {
    try {
      const host = normalizeDomainInput(String(req.query.host || req.headers.host || ""));
      const tenant = classifyTenantHost(host);
      if (tenant.kind === "platform" || host.endsWith(".vercel.app")) {
        return res.status(404).json({ error: "Domain not found.", code: "DOMAIN_NOT_FOUND" });
      }

      if (tenant.kind === "custom_domain" && !isValidCustomDomain(host)) {
        return res.status(404).json({ error: "Domain not found.", code: "DOMAIN_NOT_FOUND" });
      }

      res.setHeader("Cache-Control","no-store");
      if (tenant.kind === "custom_domain" && process.env.MULTI_SITE_DRAFT_LIFECYCLE === "true" && process.env.MULTI_SITE_DOMAINS === "true" && process.env.MULTI_SITE_PUBLICATION === "true") {
        const {data:rows,error}=await supabaseAdmin.from("websites").select(SECONDARY_SITE_ROUTE_FIELDS).eq("custom_domain",host).eq("is_primary",false).limit(2);
        if(error)throw error;
        if((rows||[]).length>1)return res.status(409).json({error:"This domain is not available.",code:"AMBIGUOUS_DOMAIN"});
        if(rows?.length===1){
          const site=rows[0] as SecondaryRouteRow;
          const failure=secondaryDomainFailure(site,host);
          if(failure)return res.status(failure.status).json({error:failure.message,code:failure.code});
          const {data:owner,error:ownerError}=await supabaseAdmin.from("businesses").select("id,name,status,subscription_status").eq("id",site.business_id).maybeSingle();
          if(ownerError)throw ownerError;
          if(!owner||owner.status!=="active"||owner.subscription_status!=="active")return res.status(403).json({error:"This website is not available.",code:"BUSINESS_INACTIVE"});
          const {data:allowed,error:quotaError}=await supabaseAdmin.rpc("website_slot_available",{p_business:site.business_id,p_website:site.id});
          if(quotaError)throw quotaError;
          if(!allowed)return res.status(402).json({error:"This website is not available.",code:"WEBSITE_ALLOWANCE_EXCEEDED"});
          const {data:content,error:contentError}=await supabaseAdmin.from("websites").select(req.query.content==="1" ? "id,business_id,theme,pages,seo,status,updated_at,is_primary,is_internal_pilot,archived_at" : "id").eq("id",site.id).eq("business_id",site.business_id).eq("status","published").eq("custom_domain",host).eq("custom_domain_status","connected").eq("ssl_status","issued").eq("custom_domain_suspended",false).eq("custom_domain_permission_confirmed",true).is("archived_at",null).eq("is_internal_pilot",false).maybeSingle();
          if(contentError)throw contentError;if(!content)return res.status(404).json({error:"This website is not available."});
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
      const website = choosePrimaryWebsite(websiteRows || []);
      if (!website || website.status !== "published") {
        return publicDomainFailure(404, "WEBSITE_NOT_PUBLISHED", "This domain is not connected to a published website yet.");
      }
      if (website.business_id !== business.id) {
        return publicDomainFailure(409, "WEBSITE_BUSINESS_MISMATCH", "This domain is not available.");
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
