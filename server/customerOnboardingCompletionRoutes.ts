import type { Express } from "express";
import { z } from "zod";
import { resolveOnboardingPlan } from "./onboarding.js";
import {
  DELIVERY_STANDARD_VERSION,
  PLAN_DELIVERY_STANDARDS,
  addBusinessDays,
  legacyPlanToPublicPlanSlug,
} from "../src/constants/deliveryStandards.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
  assertBusinessAdminAccess: (userId: string, businessId: string) => Promise<unknown>;
  supabaseAdmin: any;
  handleAccessError: (res: any, error: unknown) => any;
};

export function registerCustomerOnboardingCompletionRoutes({
  app,
  authenticate,
  rateLimit,
  getClientIp,
  validateBody,
  uuidSchema,
  assertBusinessAdminAccess,
  supabaseAdmin,
  handleAccessError,
}: Dependencies) {
  const UUID_SCHEMA = uuidSchema;
  app.post(
    "/api/onboarding/complete",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 10, keyPrefix: "onboarding-complete", key: (req) => req.user?.id || getClientIp(req) }),
    async (req: any, res) => {
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA,
        websiteId: UUID_SCHEMA,
        planId: z.string().trim().min(1).max(80),
        proposalId: UUID_SCHEMA.optional().nullable(),
        previewIntent: z.record(z.string(), z.any()).optional(),
        deliveryStandardVersion: z.string().trim().max(40).optional(),
        deliveryContext: z.record(z.string(), z.any()).optional(),
      }), req, res);
      if (!body) return;
      try {
            let effectivePlanId = "";
            await assertBusinessAdminAccess(req.user.id, body.businessId);
            let { data: business } = await supabaseAdmin
              .from("businesses")
              .select("id,name,plan,commercial_product_slug,subscription_status,stripe_customer_id,stripe_subscription_id")
              .eq("id", body.businessId)
              .single();
            effectivePlanId = String((business as any)?.plan || "").trim();

            const { data: onboardingWebsite, error: onboardingWebsiteError } = await supabaseAdmin
              .from("websites")
              .select("id,business_id")
              .eq("id", body.websiteId)
              .eq("business_id", body.businessId)
              .eq("is_primary",true)
              .maybeSingle();
            if (onboardingWebsiteError) throw onboardingWebsiteError;
            if (!onboardingWebsite) {
              return res.status(404).json({
                error: "The selected website does not belong to this business.",
                code: "WEBSITE_BUSINESS_MISMATCH",
              });
            }

          if (body.proposalId) {
          const { data: proposalIdentity, error: proposalIdentityError } = await supabaseAdmin
              .from("proposals")
            .select("id,business_id,accepted_email,leads(email)")
              .eq("id", body.proposalId)
              .maybeSingle();
          if (proposalIdentityError) throw proposalIdentityError;
          if (proposalIdentity?.business_id && proposalIdentity.business_id !== body.businessId) {
              return res.status(403).json({ error: "This proposal belongs to another business.", code: "PROPOSAL_BUSINESS_MISMATCH" });
            }
            const signedInEmail = String(req.user?.email || "").trim().toLowerCase();
          const buyerEmail = String(proposalIdentity?.accepted_email || (proposalIdentity?.leads as any)?.email || "").trim().toLowerCase();
          if (proposalIdentity && !proposalIdentity.business_id && buyerEmail !== signedInEmail) {
            return res.status(403).json({ error: "This proposal is not linked to the signed-in customer.", code: "PROPOSAL_CUSTOMER_MISMATCH" });
          }
          let proposal: any = null;
          if (proposalIdentity) {
            let proposalQuery = supabaseAdmin
              .from("proposals")
              .select("id,status,config")
              .eq("id", body.proposalId);
            proposalQuery = proposalIdentity.business_id
              ? proposalQuery.eq("business_id", body.businessId)
              : proposalQuery.is("business_id", null);
            const { data, error } = await proposalQuery.maybeSingle();
            if (error) throw error;
            if (!data) return res.status(409).json({ error: "The proposal changed during onboarding. Please refresh and try again." });
            proposal = data;
          }
            const payment = proposal?.config?.payment;
            if (proposal?.status === "Accepted" && payment?.stripeSubscriptionId && buyerEmail && buyerEmail === signedInEmail) {
                effectivePlanId = resolveOnboardingPlan({ storedPlan: (business as any)?.plan, verifiedProposalPlan: proposal.config?.planId || "website_growth_partner" });
              await supabaseAdmin.from("businesses").update({
                plan: effectivePlanId,
                subscription_status: "active",
                stripe_customer_id: payment.stripeCustomerId || null,
                stripe_subscription_id: payment.stripeSubscriptionId,
              }).eq("id", body.businessId);
              await supabaseAdmin.from("proposals").update({ business_id: body.businessId, updated_at: new Date().toISOString() }).eq("id", proposal.id);
                const refreshed = await supabaseAdmin.from("businesses").select("id,name,plan,commercial_product_slug,subscription_status,stripe_customer_id,stripe_subscription_id").eq("id", body.businessId).single();
                business = refreshed.data;
              }
            }
            try {
              effectivePlanId = resolveOnboardingPlan({ storedPlan: effectivePlanId });
            } catch {
              return res.status(409).json({ error: "The paid product could not be resolved for onboarding.", code: "PRODUCT_NOT_RESOLVED" });
            }
          const subscriptionStatus = String((business as any)?.subscription_status || "").toLowerCase();
          const billingConfirmed =
            subscriptionStatus === "active" ||
            (subscriptionStatus === "trialing" && Boolean((business as any)?.stripe_customer_id) && Boolean((business as any)?.stripe_subscription_id));
          if (!billingConfirmed) {
            return res.status(402).json({
              error: "Payment must be confirmed before onboarding can start production handoff.",
              code: "BILLING_CONFIRMATION_REQUIRED",
            });
          }
          const publicPlanSlug = legacyPlanToPublicPlanSlug(business.commercial_product_slug || effectivePlanId);
        const deliveryStandard = PLAN_DELIVERY_STANDARDS[publicPlanSlug];
        const now = new Date();
        const firstDraftTarget = addBusinessDays(now, deliveryStandard.firstDraftBusinessDays);
        const targetLaunch = addBusinessDays(now, deliveryStandard.targetLaunchBusinessDays);
        const handoffSummary = {
          standardVersion: body.deliveryStandardVersion || DELIVERY_STANDARD_VERSION,
          publicPlanSlug,
          firstDraftTarget: firstDraftTarget.toISOString(),
          targetLaunch: targetLaunch.toISOString(),
          previewIntent: body.previewIntent || {},
          deliveryContext: body.deliveryContext || {},
        };
        const { data: projectStatus, error: handoffError } = await supabaseAdmin.rpc("accept_generated_handoff", {
          p_business: body.businessId,
          p_website: body.websiteId,
          p_payload: {
            title: `${business.name} Managed Website`,
            plan: effectivePlanId,
            slug: publicPlanSlug,
            launch: targetLaunch.toISOString().slice(0, 10),
            notes: `Delivery handoff ${JSON.stringify(handoffSummary)}`,
          },
        });
        if (handoffError) throw handoffError;
        const nextStep = projectStatus === "internal_review" ? "Draft ready for internal review" :
          projectStatus === "ready_for_build" ? "Draft requires production work" : "Production handoff recorded";

        await supabaseAdmin.from("tracking_events").insert({
          event_type: "sales_delivery_handoff",
          source_platform: "customer_dashboard",
          metadata: {
            businessId: body.businessId,
            websiteId: body.websiteId,
            ...handoffSummary,
          },
        }).then(({ error }) => {
          if (error) console.warn("Sales-to-delivery handoff tracking skipped:", error.message);
        });

        const { data: onboarding } = await supabaseAdmin.from("onboarding_sessions").select("id").eq("business_id", body.businessId).neq("status", "Completed").order("created_at", { ascending: false }).limit(1).maybeSingle();
        const onboardingPayload = { current_step: nextStep, status: "Completed", progress: 100, notes: "Customer onboarding submitted and website draft generated.", updated_at: new Date().toISOString() };
        if (onboarding) await supabaseAdmin.from("onboarding_sessions").update(onboardingPayload).eq("id", onboarding.id);
        else await supabaseAdmin.from("onboarding_sessions").insert({ business_id: body.businessId, ...onboardingPayload });

        const { data: admins } = await supabaseAdmin.from("profiles").select("id").in("role", ["super_admin", "platform_staff"]);
        if (admins?.length) await supabaseAdmin.from("notifications").insert(admins.map((admin: any) => ({ user_id: admin.id, business_id: body.businessId, title: "Customer onboarding completed", message: `${business.name} submitted onboarding. ${nextStep}. First reviewed draft target: ${firstDraftTarget.toISOString().slice(0, 10)}.`, type: "onboarding", metadata: { websiteId: body.websiteId, firstDraftTarget: firstDraftTarget.toISOString(), targetLaunch: targetLaunch.toISOString(), deliveryStandardVersion: body.deliveryStandardVersion || DELIVERY_STANDARD_VERSION } })))
          .then(({ error }) => { if (error) console.warn("Onboarding admin notification skipped:", error.message); });
        await supabaseAdmin.from("tracking_events").insert({ event_type: "onboarding_completed", source_platform: "customer_dashboard", metadata: { businessId: body.businessId, websiteId: body.websiteId, planId: effectivePlanId } })
          .then(({ error }) => { if (error) console.warn("Onboarding tracking skipped:", error.message); });
        return res.json({
          success: true,
          projectStatus,
          deliveryStandardVersion: body.deliveryStandardVersion || DELIVERY_STANDARD_VERSION,
          firstDraftTarget: firstDraftTarget.toISOString(),
          targetLaunch: targetLaunch.toISOString(),
        });
      } catch (error: any) {
        if (["BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"].includes(error?.message)) return handleAccessError(res, error);
        console.error("Onboarding handoff failed:", error);
        return res.status(500).json({ error: "Your website was saved, but the delivery handoff could not be completed. Please retry." });
      }
    },
  );

}
