import dns from "node:dns";
import { connect } from "node:tls";
import { getAcceptedVercelCnames, getDomainLookupCandidates, getPrimaryVercelCname, isValidCustomDomain, normalizeDomainInput, VERCEL_APEX_A } from "../src/lib/tenantDomains.js";
import { ensureVercelProjectDomain, getVercelDnsInstructions, isVercelDomainsConfigured, removeVercelProjectDomain } from "./vercelDomains.js";

type Dependencies = {
  app: any;
  authenticate: any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  supabaseAdmin: any;
  assertBusinessAdminAccess: (userId: string, businessId: string, permissions: string[]) => Promise<any>;
  handleAccessError: (res: any, error: any) => any;
  safeErrorMessage: (error: any) => string;
};

const dnsPromises = dns.promises;
async function checkDomainDns(domain: string) {
  const isWww = domain.startsWith("www.");
  const records: Array<{type:string;name:string;value:string;expected:string;detected:boolean}> = [];
  const expected = isWww ? getPrimaryVercelCname() : VERCEL_APEX_A;
  const acceptedCnames = getAcceptedVercelCnames();
  const isAcceptedCname = (record: string) => acceptedCnames.includes(record.replace(/\.$/, "").toLowerCase());
  let dnsDetected = false;
  let error = "";
  try {
    if (isWww) {
      const cnameRecords = await dnsPromises.resolveCname(domain).catch(() => []);
      const aRecords = await dnsPromises.resolve4(domain).catch(() => []);
      dnsDetected = cnameRecords.some(isAcceptedCname) || aRecords.includes(VERCEL_APEX_A);
      records.push({type:"CNAME",name:"www",value:cnameRecords.join(", ")||"Not detected",expected,detected:cnameRecords.some(isAcceptedCname)});
      records.push({type:"A",name:"www",value:aRecords.join(", ")||"Not detected",expected:VERCEL_APEX_A,detected:aRecords.includes(VERCEL_APEX_A)});
    } else {
      const aRecords = await dnsPromises.resolve4(domain).catch(() => []);
      dnsDetected = aRecords.includes(VERCEL_APEX_A);
      records.push({type:"A",name:"@",value:aRecords.join(", ")||"Not detected",expected,detected:dnsDetected});
      const cnameRecords = await dnsPromises.resolveCname(`www.${domain}`).catch(() => []);
      records.push({type:"CNAME",name:"www",value:cnameRecords.join(", ")||"Optional",expected:getPrimaryVercelCname(),detected:cnameRecords.some(isAcceptedCname)});
    }
  } catch (cause: any) { error = cause?.message || "DNS lookup failed"; }
  return {dnsDetected,records,error};
}
async function checkHttpsIssued(domain: string) {
  return new Promise<boolean>((resolve) => {
    const socket = connect({ host: VERCEL_APEX_A, port: 443, servername: domain, rejectUnauthorized: true });
    const finish = (ready: boolean) => { socket.destroy(); resolve(ready); };
    socket.setTimeout(6000, () => finish(false));
    socket.once("error", () => finish(false));
    socket.once("secureConnect", () => finish(socket.authorized));
  });
}

export function registerPrimaryCustomDomainRoutes({
  app,
  authenticate,
  validateBody,
  z,
  supabaseAdmin,
  assertBusinessAdminAccess,
  handleAccessError,
  safeErrorMessage,
}: Dependencies) {
  app.post("/api/custom-domain/verify", authenticate, async (req: any, res: any) => {
    const body = validateBody(z.object({
      businessId: z.string().uuid(),
      domain: z.string().trim().min(4).max(253),
    }), req, res);
    if (!body) return;

    const domain = normalizeDomainInput(body.domain);
    if (!isValidCustomDomain(domain)) {
      return res.status(400).json({ error: "Enter a valid custom domain, such as example.com or www.example.com." });
    }

    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId, ["delivery"]);
      const candidates = getDomainLookupCandidates(domain);
      const { data: existingBusinesses, error: existingError } = await supabaseAdmin
        .from("businesses").select("id, custom_domain").in("custom_domain", candidates);
      if (existingError) throw existingError;

      const conflict = (existingBusinesses || []).find((item: any) =>
        item.id !== body.businessId && candidates.includes(normalizeDomainInput(item.custom_domain || "")));
      if (conflict) return res.status(409).json({ error: "This domain is already connected to another business." });

      if (process.env.MULTI_SITE_DRAFT_LIFECYCLE === "true") {
        const { data: claimed, error } = await supabaseAdmin.from("websites").select("id").in("custom_domain", candidates).eq("is_primary", false).limit(1);
        if (error) throw error;
        if (claimed?.length) return res.status(409).json({ error: "This domain is reserved by an independent website." });
      }

      const vercelDomain = await ensureVercelProjectDomain(domain).catch((error: any) => ({
        configured: isVercelDomainsConfigured(),
        error: error?.message || "Vercel domain sync failed",
        status: error?.status || 500,
        instructions: getVercelDnsInstructions(domain),
      }));
      const dnsResult = await checkDomainDns(domain);
      const sslIssued = dnsResult.dnsDetected ? await checkHttpsIssued(domain) : false;
      const customDomainStatus = !dnsResult.dnsDetected ? "dns_pending" : sslIssued ? "connected" : "ssl_pending";
      const sslStatus = !dnsResult.dnsDetected ? "not_connected" : sslIssued ? "issued" : "pending";
      const now = new Date().toISOString();
      const customDomainError = (vercelDomain as any)?.error || dnsResult.error ||
        (!dnsResult.dnsDetected ? "DNS record not detected yet. Update your DNS records and check again." :
          !sslIssued ? "DNS was detected. SSL may still be issuing or the domain may need hosting approval." : null);

      const { data: updatedBusiness, error: updateError } = await supabaseAdmin.from("businesses").update({
        custom_domain: domain,
        custom_domain_status: customDomainStatus,
        custom_domain_permission_confirmed: true,
        custom_domain_suspended: false,
        custom_domain_verified_at: customDomainStatus === "connected" ? now : null,
        custom_domain_last_checked_at: now,
        custom_domain_error: customDomainError,
        ssl_status: sslStatus,
        ssl_checked_at: now,
        domain_dns_records: dnsResult.records,
      }).eq("id", body.businessId)
        .select("custom_domain, custom_domain_status, custom_domain_verified_at, custom_domain_last_checked_at, custom_domain_error, ssl_status, ssl_checked_at, domain_dns_records")
        .single();
      if (updateError) throw updateError;

      return res.json({
        success: true,
        customDomain: updatedBusiness.custom_domain,
        customDomainStatus: updatedBusiness.custom_domain_status,
        customDomainVerifiedAt: updatedBusiness.custom_domain_verified_at,
        customDomainLastCheckedAt: updatedBusiness.custom_domain_last_checked_at,
        customDomainError: updatedBusiness.custom_domain_error,
        sslStatus: updatedBusiness.ssl_status,
        sslCheckedAt: updatedBusiness.ssl_checked_at,
        domainDnsRecords: updatedBusiness.domain_dns_records || [],
        vercelDomain,
      });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED", "FORBIDDEN_BUSINESS_ACCESS"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("Custom domain verify error:", error);
      return res.status(500).json({
        error: error?.message?.includes("custom_domain_status") || error?.message?.includes("domain_dns_records")
          ? "Apply the latest Supabase migration before using custom domain checks."
          : safeErrorMessage(error),
      });
    }
  });

  app.delete("/api/custom-domain/vercel", authenticate, async (req: any, res: any) => {
    const body = validateBody(z.object({
      businessId: z.string().uuid(),
      domain: z.string().trim().min(4).max(253),
    }), req, res);
    if (!body) return;

    const domain = normalizeDomainInput(body.domain);
    if (!isValidCustomDomain(domain)) return res.status(400).json({ error: "Enter a valid custom domain." });

    try {
      await assertBusinessAdminAccess(req.user.id, body.businessId, ["delivery"]);
      const { data: assigned, error: assignmentError } = await supabaseAdmin.from("businesses").select("custom_domain").eq("id", body.businessId).single();
      if (assignmentError) throw assignmentError;
      if (normalizeDomainInput(assigned?.custom_domain || "") !== domain) return res.status(409).json({ error: "Domain is not assigned to this business." });
      if (isVercelDomainsConfigured()) {
        await removeVercelProjectDomain(domain).catch((error: any) => { if (Number(error?.status) !== 404) throw error; });
      }
      const now = new Date().toISOString();
      const { error: updateError } = await supabaseAdmin.from("businesses").update({
        custom_domain: null,
        custom_domain_status: "not_connected",
        custom_domain_permission_confirmed: false,
        custom_domain_verified_at: null,
        custom_domain_last_checked_at: now,
        custom_domain_error: null,
        ssl_status: "not_connected",
        ssl_checked_at: now,
        domain_dns_records: [],
      }).eq("id", body.businessId).eq("custom_domain", assigned.custom_domain);
      if (updateError) throw updateError;
      return res.json({ success: true });
    } catch (error: any) {
      if (["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "ACCOUNT_DISABLED", "FORBIDDEN_BUSINESS_ACCESS"].includes(error?.message)) {
        return handleAccessError(res, error);
      }
      console.error("Custom domain Vercel removal error:", error);
      return res.status(500).json({ error: safeErrorMessage(error) });
    }
  });
}
