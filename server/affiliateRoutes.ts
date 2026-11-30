type AffiliateRouteDependencies = {
  app: any;
  supabaseAdmin: any;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: any;
  z: any;
  UUID_SCHEMA: any;
};

export const normalizeAffiliateReferralCode = (value: unknown) =>
  String(value || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 120);

export async function resolvePlatformAffiliateAttribution(supabaseAdmin: any, value: unknown) {
  const referralCode = normalizeAffiliateReferralCode(value);
  if (!referralCode) return null;
  const { data, error } = await supabaseAdmin
    .from("affiliates")
    .select("id,uid,referral_code,status,business_id")
    .eq("referral_code", referralCode)
    .is("business_id", null)
    .in("status", ["active", "approved"])
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function resolveBusinessAffiliateAttribution(supabaseAdmin: any, value: unknown, businessId: string) {
  const referralCode = normalizeAffiliateReferralCode(value);
  if (!referralCode) return null;
  const { data, error } = await supabaseAdmin
    .from("affiliates")
    .select("id,uid,referral_code,status,business_id")
    .eq("referral_code", referralCode)
    .eq("business_id", businessId)
    .in("status", ["active", "approved"])
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

function normalizeSourceUrl(value: unknown) {
  const raw = String(value || "").trim().slice(0, 1000);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString().slice(0, 1000);
  } catch {
    return null;
  }
}

export function registerAffiliateRoutes(deps: AffiliateRouteDependencies) {
  const { app, supabaseAdmin, authenticate, superAdminOnly, rateLimit, z, UUID_SCHEMA } = deps;

  app.get("/api/admin/affiliates/unpaid-total", authenticate, superAdminOnly, async (_req: any, res: any) => {
    const { data, error } = await supabaseAdmin.rpc("sum_unpaid_earnings");
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ unpaidTotal: Number(data || 0) });
  });

  app.post(
    "/api/affiliate/track-click",
    rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: "affiliate-click" }),
    async (req: any, res: any) => {
      const referralCode = normalizeAffiliateReferralCode(req.body?.referralCode);
      const visitorId = String(req.body?.visitorId || "").trim().slice(0, 120);
      const businessId = String(req.body?.businessId || "").trim();
      const sourceUrl = normalizeSourceUrl(req.body?.sourceUrl);
      if (!referralCode) return res.status(400).json({ error: "Referral code is required" });
      if (businessId && !UUID_SCHEMA.safeParse(businessId).success) return res.status(400).json({ error: "Invalid business ID" });

      try {
        const affiliate = businessId
          ? await resolveBusinessAffiliateAttribution(supabaseAdmin, referralCode, businessId)
          : await resolvePlatformAffiliateAttribution(supabaseAdmin, referralCode);
        if (!affiliate) return res.status(404).json({ error: "Affiliate code not found" });

        if (visitorId) {
          const { data: existingClick, error: lookupError } = await supabaseAdmin
            .from("affiliate_referrals")
            .select("id")
            .eq("affiliate_id", affiliate.id)
            .eq("event_type", "click")
            .eq("visitor_id", visitorId)
            .maybeSingle();
          if (lookupError) throw lookupError;
          if (existingClick) return res.json({ success: true, deduped: true });
        }

        const { error: insertError } = await supabaseAdmin.from("affiliate_referrals").insert({
          affiliate_id: affiliate.id,
          status: "pending",
          event_type: "click",
          source_url: sourceUrl,
          visitor_id: visitorId || null,
          commission_status: "pending",
          metadata: {
            userAgent: String(req.headers?.["user-agent"] || "").slice(0, 500) || null,
            referer: normalizeSourceUrl(req.headers?.referer),
          },
        });
        if (insertError) throw insertError;
        return res.json({ success: true });
      } catch (error: any) {
        console.error("Affiliate click could not be recorded:", error?.message || error);
        return res.status(503).json({ error: "Affiliate click could not be recorded." });
      }
    },
  );

  app.post("/api/affiliate/request-payout", authenticate, async (req: any, res: any) => {
    const parsed = z.object({ affiliateId: UUID_SCHEMA.optional() }).strict().safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: "Invalid payout request." });
    try {
      let affiliateQuery = supabaseAdmin
        .from("affiliates")
        .select("id,uid,business_id,status")
        .eq("uid", req.user.id);
      affiliateQuery = parsed.data.affiliateId
        ? affiliateQuery.eq("id", parsed.data.affiliateId)
        : affiliateQuery.is("business_id", null);

      const { data: affiliate, error: affiliateError } = await affiliateQuery.maybeSingle();
      if (affiliateError) throw affiliateError;
      if (!affiliate) return res.status(404).json({ error: "Affiliate record not found" });

      const { data, error } = await supabaseAdmin.rpc("request_affiliate_payout", {
        p_affiliate_id: affiliate.id,
        p_user_id: req.user.id,
      });
      if (error) {
        const message = String(error.message || "");
        if (message.includes("AFFILIATE_NOT_ACTIVE")) return res.status(403).json({ error: "Affiliate account is not active." });
        if (message.includes("PAYOUT_METHOD_REQUIRED")) return res.status(409).json({ error: "Add a payout method before requesting payment." });
        if (message.includes("PAYOUT_ALREADY_PENDING")) return res.status(409).json({ error: "A payout request is already pending." });
        if (message.includes("PAYOUT_MINIMUM_NOT_MET")) return res.status(400).json({ error: "Your available earnings have not reached the payout minimum." });
        throw error;
      }

      const payout = Array.isArray(data) ? data[0] : data;
      return res.json({ success: true, payoutId: payout?.payout_id || null, amount: Number(payout?.amount || 0) });
    } catch (error: any) {
      console.error("Affiliate payout request failed:", error?.message || error);
      return res.status(500).json({ error: "Payout request could not be completed." });
    }
  });
}
