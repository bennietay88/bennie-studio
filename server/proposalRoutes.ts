import * as crypto from "node:crypto";
import type { Express } from "express";
import {customProjectAgreementForProposal} from "../src/lib/customProjectAgreement.js";
import {nativeProjectView,nativeProjectMode} from "./nativeCustomProjectRoutes.js";
const isCustomAgreement = (row:any)=>Object.prototype.hasOwnProperty.call(row.config||{},"customProjectAgreement");

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: any;
  z: any;
  validateBody: any;
  uuidSchema: any;
  emailSchema: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageLeadInbox: (profile: any) => boolean;
  getClientIp: (req: any) => string;
  publicAppUrl: () => string;
  getStripe: () => Promise<any>;
  getPilotRelease: (db: any, id: string, secret: string) => Promise<any>;
  previewClaimSecret: () => string;
  getMinimumTermMonths: (input: { minimumTermMonths?: number | null }) => number;
  resolveOtcWaiver: (businessId?: string | null) => Promise<"global" | "customer" | null>;
  commercialTermsVersion: string;
  policy: {
    proposalExpired: (row: any) => boolean;
    proposalCharge: (row: any) => any;
    quoteSignature: (row: any, secret: string) => string;
    approvedPilot: (row: any, secret: string) => boolean;
    proposalCanShare: (row: any, secret: string) => boolean;
    proposalPaymentMatches: (row: any, session: any) => boolean;
    nextPilotStage: (row: any, stage: string) => boolean;
  };
};

export function registerProposalRoutes({
  app,
  supabaseAdmin,
  authenticate,
  superAdminOnly,
  rateLimit,
  z,
  validateBody,
  uuidSchema: UUID_SCHEMA,
  emailSchema: EMAIL_SCHEMA,
  getProfileForUser,
  canManageLeadInbox,
  getClientIp,
  publicAppUrl,
  getStripe,
  getPilotRelease,
  previewClaimSecret,
  getMinimumTermMonths,
  resolveOtcWaiver,
  commercialTermsVersion: COMMERCIAL_TERMS_VERSION,
  policy: { proposalExpired, proposalCharge, quoteSignature, approvedPilot, proposalCanShare, proposalPaymentMatches, nextPilotStage },
}: Dependencies) {
  // Explicit owner approval; approval signature binds the exact scoped quote.
  app.post("/api/admin/proposals/:proposalId/approve-pilot", authenticate, superAdminOnly, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.proposalId).success || req.body?.confirm !== true) return res.status(400).json({ error: "Explicit approval required" });
    const { data: row, error } = await supabaseAdmin.from("proposals").select("*").eq("id", req.params.proposalId).maybeSingle();
    if (error || !row || row.status !== "Draft" || !row.config?.pilotId || !(isCustomAgreement(row) ? customProjectAgreementForProposal(row,true) : proposalCharge(row)) || proposalExpired(row) || row.checkout_url) return res.status(409).json({ error: "Review a current, unpaid scoped pilot draft first." });
    const release = await getPilotRelease(supabaseAdmin, row.config.pilotId, previewClaimSecret());
    if (!release?.enabled) return res.status(409).json({ error: "Pilot release is disabled. Approve the service in Commercial execution first." });
    const config = { ...row.config, approvalState: "approved", approvedAt: new Date().toISOString(), approvedBy: req.user.id, releaseApprovedAt: release.approvedAt, approvalSignature: quoteSignature(row, previewClaimSecret()) };
    const { data: updated, error: writeError } = await supabaseAdmin.from("proposals").update({ config, updated_at: new Date().toISOString() }).eq("id", row.id).eq("updated_at", row.updated_at).select("id").maybeSingle();
    if (writeError || !updated) return res.status(409).json({ error: "Draft changed; refresh and review again." });
    return res.json({ success: true });
  });

  app.post("/api/admin/proposals/:proposalId/fulfilment", authenticate, superAdminOnly, async (req: any, res: any) => {
    const body = validateBody(z.object({ stage: z.enum(["access_confirmed", "in_delivery", "review", "delivered", "maintenance", "closed"]), evidence: z.string().trim().min(10).max(1500) }).strict(), req, res);
    if (!body) return;
    if (!UUID_SCHEMA.safeParse(req.params.proposalId).success) return res.status(400).json({ error: "Invalid proposal ID" });
    try {
      const { data: row, error } = await supabaseAdmin.from("proposals").select("*").eq("id", req.params.proposalId).maybeSingle();
      if (error || !row || !approvedPilot(row, previewClaimSecret()) || !nextPilotStage(row, body.stage)) return res.status(409).json({ error: "Invalid pilot fulfilment transition" });
      const stripe = await getStripe();
      const session = await stripe.checkout.sessions.retrieve(row.config.payment.stripeSessionId);
      if (!proposalPaymentMatches(row, session)) return res.status(409).json({ error: "Payment could not be verified" });
      if (row.config.pilotId === "website-care" && body.stage !== "closed") {
        const subscription = await stripe.subscriptions.retrieve(String(session.subscription));
        if (subscription.status !== "active") return res.status(409).json({ error: "Website Care subscription is not active; reconcile billing first." });
      }
      const fulfilment = { stage: body.stage, evidence: body.evidence, updatedAt: new Date().toISOString(), updatedBy: req.user.id };
      const { data: updated, error: writeError } = await supabaseAdmin.from("proposals").update({ config: { ...row.config, fulfilment }, updated_at: fulfilment.updatedAt }).eq("id", row.id).eq("updated_at", row.updated_at).select("id").maybeSingle();
      if (writeError || !updated) return res.status(409).json({ error: "Proposal changed; reload" });
      await supabaseAdmin.from("proposal_events").insert({ proposal_id: row.id, event_type: "pilot_fulfilment", metadata: fulfilment });
      return res.json({ success: true, fulfilment });
    } catch {
      return res.status(503).json({ error: "Pilot fulfilment could not be verified" });
    }
  });

  app.post("/api/admin/proposals/:proposalId/create-checkout", authenticate, async (req: any, res: any) => {
    if (!UUID_SCHEMA.safeParse(req.params.proposalId).success) return res.status(400).json({ error: "Invalid proposal ID" });
    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageLeadInbox(profile)) return res.status(403).json({ error: "Sales access required" });
      const { data: proposal, error } = await supabaseAdmin.from("proposals").select("*,leads(email)").eq("id", req.params.proposalId).single();
      if (error || !proposal) return res.status(404).json({ error: "Proposal not found" });
      if (!UUID_SCHEMA.safeParse(proposal.proposal_token).success) return res.status(409).json({ error: "Reissue the quote with a valid proposal link before checkout." });
      if (proposal.status !== "Accepted" || proposalExpired(proposal) || !proposal.config?.acceptance?.termsAcceptedAt || proposal.config?.payment?.paidAt) return res.status(409).json({ error: "Customer acceptance of a current unpaid quote is required." });
      if(isCustomAgreement(proposal))return res.status(409).json({error:"Native MYR checkout has not been released. No payment can be collected yet."});
      const email = String(proposal.accepted_email || "").toLowerCase();
      if (!EMAIL_SCHEMA.safeParse(email).success) return res.status(409).json({ error: "Customer acceptance email is missing." });
      const charge = proposalCharge(proposal);
      if (proposal.config?.acceptance?.quoteSignature !== quoteSignature(proposal, previewClaimSecret())) return res.status(409).json({ error: "Accepted quote has changed or is legacy. Obtain acceptance of a new quote." });
      if (!charge) return res.status(409).json({ error: "Quote terms could not be verified. Issue a new quote." });
      const pilot = Boolean(proposal.config?.pilotId);
      if (pilot) {
        const release = await getPilotRelease(supabaseAdmin, proposal.config.pilotId, previewClaimSecret());
        if (!release?.enabled || release.approvedAt !== proposal.config.releaseApprovedAt || profile.role !== "super_admin" || !approvedPilot(proposal, previewClaimSecret())) return res.status(403).json({ error: "Pilot payments are not approved for these release terms." });
      }
      let planId = "";
      if (!pilot) {
        const { data: product, error: priceError } = await supabaseAdmin.from("commercial_products").select("slug,entitlement_plan_slug,commercial_market_prices!inner(currency,recurring_monthly_price,recurring_setup_fee,minimum_term_months,recurring_config_status,active)").eq("slug", proposal.config.commercialProductSlug).eq("active", true).eq("commercial_market_prices.market", "INTL").eq("commercial_market_prices.active", true).maybeSingle();
        if (priceError || !product) return res.status(409).json({ error: "Current product is unavailable." });
        const price = Array.isArray(product.commercial_market_prices) ? product.commercial_market_prices[0] : product.commercial_market_prices;
        const waiver = await resolveOtcWaiver(proposal.business_id);
        if (!price || price.currency !== "USD" || price.recurring_config_status !== "live" || charge.monthlyMinor !== Math.round(Number(price.recurring_monthly_price) * 100) || charge.setupMinor !== (waiver ? 0 : Math.round(Number(price.recurring_setup_fee || 0) * 100)) || charge.term !== getMinimumTermMonths({ minimumTermMonths: price.minimum_term_months })) return res.status(409).json({ error: "Current catalogue terms differ. Issue a new quote and obtain acceptance." });
        planId = product.entitlement_plan_slug || product.slug;
        if (proposal.business_id) {
          const { data: business, error: businessError } = await supabaseAdmin.from("businesses").select("stripe_subscription_id,subscription_status").eq("id", proposal.business_id).maybeSingle();
          if (businessError || !business || business.stripe_subscription_id || business.subscription_status === "active") return res.status(409).json({ error: "Existing subscriptions require the account upgrade workflow, not a new proposal subscription." });
        }
      }
      const stripe = await getStripe();
      const previous = String(proposal.config?.checkoutSessionId || "");
      if (previous) {
        const existing = await stripe.checkout.sessions.retrieve(previous);
        if (existing.status === "open" && existing.url) return res.json({ checkoutUrl: existing.url, reused: true });
        if (existing.status === "complete") return res.status(409).json({ error: "Checkout already completed; reconcile payment before proceeding." });
      } else if (proposal.checkout_url) return res.status(409).json({ error: "Legacy payment link requires finance reconciliation before replacement." });
      const checkoutHour = Math.floor(Date.now() / 3600000);
      const expiresAt = Math.min(Math.floor(Date.parse(String(proposal.expires_at || proposal.valid_until) + "T23:59:59Z") / 1000), checkoutHour * 3600 + 23 * 3600);
      if (expiresAt < Math.floor(Date.now() / 1000) + 1800) return res.status(409).json({ error: "Quote expires too soon. Issue an updated quote." });
      const metadata = { proposalId: proposal.id, leadId: proposal.lead_id || "", businessId: pilot ? "" : proposal.business_id || "", planId, productSlug: pilot ? "" : proposal.config.commercialProductSlug || "", market: "INTL", termMonths: String(charge.term), termsVersion: COMMERCIAL_TERMS_VERSION, type: pilot ? "commercial_pilot" : "proposal_subscription", pilotId: pilot ? String(proposal.config.pilotId) : "" };
      const lineItems: any[] = [];
      if (charge.monthlyMinor) lineItems.push({ price_data: { currency: "usd", product_data: { name: proposal.package_name }, unit_amount: charge.monthlyMinor, recurring: { interval: "month" } }, quantity: 1 });
      if (charge.setupMinor) lineItems.push({ price_data: { currency: "usd", product_data: { name: proposal.package_name + (charge.monthlyMinor ? " setup" : "") }, unit_amount: charge.setupMinor }, quantity: 1 });
      const url = publicAppUrl() + "/proposal/" + proposal.proposal_token;
      const session = await stripe.checkout.sessions.create({ mode: charge.monthlyMinor ? "subscription" : "payment", customer_email: email, line_items: lineItems, expires_at: expiresAt, billing_address_collection: "required", tax_id_collection: { enabled: true }, payment_method_types: ["card"], success_url: url + "?payment=returned", cancel_url: url, metadata, ...(charge.monthlyMinor ? { subscription_data: { metadata } } : {}) }, { idempotencyKey: "commercial-proposal-" + proposal.id + "-" + (previous || "initial") + "-" + checkoutHour });
      if (!session.url) throw Error("Checkout unavailable");
      const { error: saveError } = await supabaseAdmin.from("proposals").update({ checkout_url: session.url, config: { ...proposal.config, checkoutSessionId: session.id, planId }, updated_at: new Date().toISOString() }).eq("id", proposal.id);
      if (saveError) throw saveError;
      await supabaseAdmin.from("proposal_events").insert({ proposal_id: proposal.id, event_type: "checkout_started", metadata: { sessionId: session.id, createdBy: req.user.id } });
      return res.json({ checkoutUrl: session.url });
    } catch (error: any) {
      console.error("Proposal checkout creation failed:", error?.message);
      return res.status(500).json({ error: "Secure proposal checkout could not be prepared." });
    }
  });

  app.get(
    "/api/public/proposals/:token",
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "public-proposal" }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid proposal link" });
      try {
        const { data, error } = await supabaseAdmin.from("proposals")
          .select("id,lead_id,business_id,title,package_name,value,amount,setup_fee,status,expires_at,valid_until,scope,outcome,config,checkout_url,proposal_token,view_count,first_viewed_at,last_viewed_at,accepted_email,businesses(name),leads(name)")
          .eq("proposal_token", req.params.token).maybeSingle();
        if (error) throw error;
        res.setHeader("Cache-Control", "no-store");
        if (!data || !proposalCanShare(data, previewClaimSecret())) return res.status(404).json({ error: "Proposal not available. Ask Bennie Studio for a current quote." });
        const viewedAt = new Date().toISOString();
        const visitorKey = crypto.createHash("sha256").update(`${req.params.token}:${getClientIp(req)}:${req.get("user-agent") || ""}`).digest("hex").slice(0, 24);
        const dedupeAfter = new Date(Date.now() - 30 * 60000).toISOString();
        const { data: recentView } = await supabaseAdmin.from("proposal_events").select("id").eq("proposal_id", data.id).eq("event_type", "viewed").gte("created_at", dedupeAfter).contains("metadata", { visitorKey }).limit(1).maybeSingle();
        const viewCount = Number(data.view_count || 0) + (recentView ? 0 : 1);
        if (!recentView) {
          await supabaseAdmin.from("proposals").update({ first_viewed_at: data.first_viewed_at || viewedAt, last_viewed_at: viewedAt, view_count: viewCount }).eq("id", data.id);
          await supabaseAdmin.from("proposal_events").insert({ proposal_id: data.id, event_type: "viewed", metadata: { visitorKey } });
        }
        const customAgreement = customProjectAgreementForProposal(data);
        const config = { customProjectAgreement: customAgreement, nativeProject: customAgreement ? nativeProjectView(data,previewClaimSecret()) : null, nativePaymentsAvailable: Boolean(customAgreement && nativeProjectMode()), market: data.config?.market, currency: data.config?.currency, commitmentMonths: data.config?.commitmentMonths, billing: data.config?.billing, paymentRecorded: Boolean(data.config?.payment?.paidAt && data.config?.payment?.stripeSessionId), checkoutReady: Boolean(!isCustomAgreement(data) && data.status === "Accepted" && data.checkout_url && !data.config?.payment?.paidAt) };
        return res.json({ proposal: { id: data.id, title: data.title, package_name: data.package_name, value: data.value, setup_fee: data.setup_fee, status: data.status, expires_at: data.expires_at, scope: data.scope, outcome: data.outcome, config, businesses: data.businesses, leads: { name: (data.leads as any)?.name }, view_count: viewCount, first_viewed_at: data.first_viewed_at || viewedAt, last_viewed_at: viewedAt } });
      } catch (error) {
        console.error("Public proposal load failed:", error);
        return res.status(500).json({ error: "Proposal could not be loaded" });
      }
    },
  );

  app.post(
    "/api/public/proposals/:token/accept",
    rateLimit({ windowMs: 60 * 1000, max: 12, keyPrefix: "public-proposal-accept" }),
    async (req: any, res: any) => {
      if (!UUID_SCHEMA.safeParse(req.params.token).success) return res.status(400).json({ error: "Invalid proposal link" });
      const body = validateBody(z.object({ email: EMAIL_SCHEMA, termsAccepted: z.literal(true) }), req, res);
      if (!body) return;
      try {
        const { data: proposal, error } = await supabaseAdmin.from("proposals").select("*,leads(email)").eq("proposal_token", req.params.token).maybeSingle();
        if (error) throw error;
        if (!proposal || !proposalCanShare(proposal, previewClaimSecret())) return res.status(404).json({ error: "Proposal not available" });
        if (proposal.expires_at && new Date(`${proposal.expires_at}T23:59:59Z`) < new Date()) return res.status(410).json({ error: "This proposal has expired. Please request an updated version." });
        const leadEmail = String((proposal as any).leads?.email || proposal.accepted_email || "").toLowerCase();
        if (leadEmail && leadEmail !== body.email.toLowerCase()) return res.status(403).json({ error: "Use the email address that received this proposal." });
        if (!leadEmail) return res.status(409).json({ error: "This proposal needs a verified recipient email. Ask for a lead-linked quote." });
        if (proposal.config?.payment?.paidAt) return res.json({ success: true, paid: true, checkoutUrl: null });
        if (proposal.config?.pilotId) {
          const release = await getPilotRelease(supabaseAdmin, proposal.config.pilotId, previewClaimSecret());
          if (!release?.enabled || release.approvedAt !== proposal.config.releaseApprovedAt) return res.status(409).json({ error: "This service quote needs updated commercial approval." });
        }
        if (proposal.status === "Accepted" && proposal.config?.acceptance?.termsAcceptedAt) {
          if (proposal.config.acceptance.quoteSignature !== quoteSignature(proposal, previewClaimSecret())) return res.status(409).json({ error: "Quote changed; request a new quote." });
          return res.json({ success: true, checkoutUrl: isCustomAgreement(proposal) ? null : proposal.checkout_url || null });
        }
        const acceptedAt = new Date().toISOString();
        const acceptance = { termsAcceptedAt: acceptedAt, termsVersion: COMMERCIAL_TERMS_VERSION, quoteSignature: quoteSignature(proposal, previewClaimSecret()) };
        const acceptanceUpdate = supabaseAdmin.from("proposals").update({ status: "Accepted", accepted_at: acceptedAt, accepted_email: body.email.toLowerCase(), updated_at: acceptedAt, config: { ...((proposal as any).config || {}), acceptance } }).eq("id", proposal.id);
        if (isCustomAgreement(proposal)) {
          const {data:acceptedRow,error:acceptError}=await acceptanceUpdate.eq("status","Sent").eq("updated_at",proposal.updated_at).select("id").maybeSingle();
          if(acceptError||!acceptedRow)return res.status(409).json({error:"Proposal changed. Refresh and confirm the current agreement."});
        }else{
          const {error:updateError}=await acceptanceUpdate;
          if(updateError)throw updateError;
        }
        if (proposal.lead_id) await supabaseAdmin.from("leads").update({ status: "proposal", automation_next_action: "Prepare secure checkout for accepted quote; payment pending", next_follow_up_at: acceptedAt }).eq("id", proposal.lead_id);
        await supabaseAdmin.from("proposal_events").insert({ proposal_id: proposal.id, event_type: "accepted", metadata: { leadId: proposal.lead_id || null, ...acceptance } });
        await supabaseAdmin.from("tracking_events").insert({ event_type: "proposal_accepted", source_platform: "bennie_studio_public", source_page: "/proposal", metadata: { proposalId: proposal.id, leadId: proposal.lead_id || null } }).then(({ error: trackingError }: any) => {
          if (trackingError) console.warn("Proposal acceptance tracking skipped:", trackingError.message);
        });
        return res.json({ success: true, checkoutUrl: isCustomAgreement(proposal) ? null : proposal.checkout_url || null });
      } catch (error) {
        console.error("Proposal acceptance failed:", error);
        return res.status(500).json({ error: "Proposal could not be accepted" });
      }
    },
  );
}
