import {ensureDeliveryProject} from "./deliveryHandoff.js";
import type { Express } from "express";
import { COMMERCIAL_DEFAULT_COMMITMENT_MONTHS, getMinimumTermMonths } from "../src/lib/commercialPricing.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  UUID_SCHEMA: any;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  getProfileForUser: (userId: string) => Promise<any>;
  canManageSalesOperations: (profile: any) => boolean;
  supabaseAdmin: any;
  salesRecordId: (key: string) => string;
  normalizeSalesEmail: (email: unknown) => string | null;
  deliverCustomerOnboardingInvite: (input: any) => Promise<any>;
  customerOnboardingUrl: (email: string, hasAccount: boolean) => string;
};

export function registerProspectConversionRoutes({
  app,
  authenticate,
  UUID_SCHEMA,
  validateBody,
  z,
  getProfileForUser,
  canManageSalesOperations,
  supabaseAdmin,
  salesRecordId,
  normalizeSalesEmail,
  deliverCustomerOnboardingInvite,
  customerOnboardingUrl,
}: Dependencies) {
  app.post("/api/admin/prospects/:prospectId/convert", authenticate, async (req: any, res: any) => {
    const prospectId = String(req.params.prospectId || "");
    if (!UUID_SCHEMA.safeParse(prospectId).success) {
      return res.status(400).json({ error: "Invalid prospect ID" });
    }
    const body = validateBody(
      z.object({
        previewLeadId: z.string().uuid().optional(),
        previewRevision: z.string().regex(/^[a-f0-9]{32}$/).optional(),
        productSlug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"]).default("managed-website"),
        market: z.enum(["MY", "SG", "GB", "INTL"]).default("INTL"),
        termMonths: z.number().int().min(1).max(120).optional(),
        setupFee: z.number().finite().min(0).max(1000000).default(0),
        recurringFee: z.number().finite().min(0).max(1000000).default(0),
        customerName: z.string().trim().min(1).max(160).optional(),
        contactName: z.string().trim().max(160).optional().nullable(),
        contactEmail: z.string().trim().email().max(320).optional().nullable(),
        contactPhone: z.string().trim().max(60).optional().nullable(),
        contactWhatsapp: z.string().trim().max(60).optional().nullable(),
      }).strict(),
      req,
      res,
    );
    if (!body) return;

    try {
      const profile = await getProfileForUser(req.user.id);
      if (!canManageSalesOperations(profile)) {
        return res.status(403).json({ error: "Sales access required" });
      }

      const { data: prospect, error: prospectError } = await supabaseAdmin
        .from("prospects")
        .select("*")
        .eq("id", prospectId)
        .maybeSingle();
      if (prospectError) throw prospectError;
      if (!prospect) return res.status(404).json({ error: "Prospect not found" });

      if(prospect.converted_business_id){
        return res.json({success:true,alreadyConverted:true,prospect,business:{id:prospect.converted_business_id}});
      }
      const now = new Date().toISOString();
      const businessId = prospect.converted_business_id || salesRecordId(`prospect-business:${prospectId}`);
      const projectId = salesRecordId(`prospect-project:${prospectId}`);
      const onboardingId = salesRecordId(`prospect-onboarding:${prospectId}`);
      const currencyByMarket: Record<string, string> = { MY: "MYR", SG: "SGD", GB: "GBP", INTL: "USD" };
      const plan = ["website-growth", "growth-partner"].includes(body.productSlug) ? "growth" : "business";
      let effectiveTermMonths = body.termMonths || COMMERCIAL_DEFAULT_COMMITMENT_MONTHS;
      if (body.productSlug !== "custom-website" && body.termMonths === undefined) {
        const { data: catalogueProduct } = await supabaseAdmin
          .from("commercial_products")
          .select("id,commercial_market_prices!inner(market,minimum_term_months,active)")
          .eq("slug", body.productSlug)
          .eq("commercial_market_prices.market", body.market)
          .eq("commercial_market_prices.active", true)
          .maybeSingle();
        const cataloguePrice = catalogueProduct && (Array.isArray((catalogueProduct as any).commercial_market_prices)
          ? (catalogueProduct as any).commercial_market_prices[0]
          : (catalogueProduct as any).commercial_market_prices);
        effectiveTermMonths = getMinimumTermMonths({ minimumTermMonths: cataloguePrice?.minimum_term_months });
      }

      let ownerId: string | null = null;
      const prospectEmail = normalizeSalesEmail(body.contactEmail || prospect.contact_email);
      const customerName = String(body.customerName || prospect.name || "New customer").trim().slice(0, 160);
      const commercialAgreement = {
        productSlug: body.productSlug, market: body.market, currency: currencyByMarket[body.market],
        setupFee: body.setupFee, recurringFee: body.recurringFee, termMonths: effectiveTermMonths,
        agreedAt: now, sourceProspectId: prospectId,
      };
      const customerContact = {
        name: body.contactName || null, email: prospectEmail || null,
        phone: body.contactPhone || prospect.contact_phone || null,
        whatsapp: body.contactWhatsapp || prospect.contact_whatsapp || null,
      };
      if (prospectEmail) {
        const { data: existingProfile } = await supabaseAdmin
          .from("profiles")
          .select("id,business_id,role")
          .ilike("email", prospectEmail)
          .maybeSingle();
        if (
          existingProfile &&
          !existingProfile.business_id &&
          !["super_admin", "platform_staff"].includes(existingProfile.role)
        ) {
          ownerId = existingProfile.id;
        }
      }

      const { data: existingBusiness, error: existingBusinessError } = await supabaseAdmin
        .from("businesses")
        .select("id,owner_id,onboarding_steps")
        .eq("id", businessId)
        .maybeSingle();
      if (existingBusinessError) throw existingBusinessError;

      if(existingBusiness && existingBusiness.onboarding_steps?.sourceProspect?.id!==prospectId){
        return res.status(409).json({error:"Customer association changed. Review before continuing."});
      }
      if (body.previewLeadId && (!body.previewRevision || (existingBusiness && existingBusiness.onboarding_steps?.sourcePreview !== body.previewLeadId))) {
        return res.status(409).json({error:"Review the design again. An existing business cannot be replaced."});
      }
      if (!existingBusiness) {
        const internalNote = `Converted from prospect ${prospectId}. Agreed ${currencyByMarket[body.market]} ${body.setupFee} setup + ${body.recurringFee} recurring; ${effectiveTermMonths}-month initial commitment. Customer account/payment may still need to be attached.`;
        const customer = {
          id: businessId,
          name: customerName,
          owner_id: ownerId,
          plan,
          status: "pending",
          subscription_status: "incomplete",
          industry: prospect.industry || null,
          location: prospect.location || null,
          business_nature: prospect.notes ? String(prospect.notes).slice(0, 500) : prospect.industry || null,
          lifecycle_stage: "onboarding",
          lifecycle_stage_changed_at: now,
          onboarding_started_at: now,
          commercial_product_slug: body.productSlug,
          commercial_market: body.market,
          commercial_currency: currencyByMarket[body.market],
          commercial_term_months: effectiveTermMonths,
          onboarding_steps: {
            sourcePreview: body.previewLeadId,
            commercialAgreement,
            customerContact,
            sourceProspect: { id: prospectId, previewUrl: prospect.preview_url || null, website: prospect.domain || null },
          },
        };
        const {error:businessError}=body.previewLeadId
          ? await supabaseAdmin.rpc("studio_preview_action",{act:"convert",target:body.previewLeadId,revision:body.previewRevision,payload:{...customer,internalNote}})
          : await supabaseAdmin.from("businesses").insert(customer);
        if (businessError && body.previewLeadId) return res.status(409).json({error:"Design or customer changed. Refresh and review before continuing."});
        if (businessError) throw businessError;
        if (!body.previewLeadId) {
          const { error: noteError } = await supabaseAdmin.rpc("admin_business_notes_upsert", {
            p_business_id: businessId,
            p_note: internalNote,
            p_actor_user_id: req.user.id,
          });
          if (noteError) throw noteError;
        }
      } else if (ownerId && !existingBusiness.owner_id) {
        const { error: ownerError } = await supabaseAdmin
          .from("businesses")
          .update({ owner_id: ownerId })
          .eq("id", businessId)
          .is("owner_id", null);
        if (ownerError) throw ownerError;
      }

      if (ownerId) {
        const { error: profileUpdateError } = await supabaseAdmin
          .from("profiles")
          .update({ business_id: businessId, role: "business_admin", status: "active", onboarding_completed: false })
          .eq("id", ownerId).is("business_id", null);
        if (profileUpdateError) throw profileUpdateError;
      }

      let customerAccess: Record<string, any> = prospectEmail
        ? { status: ownerId ? "existing_user_attached" : "invite_pending", email: prospectEmail }
        : { status: "missing_customer_email" };
      if(existingBusiness) customerAccess=existingBusiness.onboarding_steps?.customerAccess || {status:"invite_delivery_pending"};
      if (prospectEmail && !existingBusiness) {
        try {
          customerAccess = await deliverCustomerOnboardingInvite({
            businessId,
            businessName: customerName,
            email: prospectEmail,
            contactName: customerContact.name,
            hasAccount: Boolean(ownerId),
            requestId: "conversion-v1",
          });
        } catch (inviteError: any) {
          console.warn("[Prospect Conversion] Customer onboarding invite could not be delivered:", inviteError?.message || inviteError);
          customerAccess = {
            status: ownerId ? "existing_user_attached" : "invite_delivery_pending",
            email: prospectEmail,
            onboardingUrl: customerOnboardingUrl(prospectEmail, Boolean(ownerId)),
            error: "Invite delivery pending",
          };
        }
      }
      const onboardingSteps = {
        ...existingBusiness?.onboarding_steps,
        ...(body.previewLeadId ? {sourcePreview: body.previewLeadId} : {}),
        commercialAgreement, customerContact,
        sourceProspect: { id: prospectId, previewUrl: prospect.preview_url || null, website: prospect.domain || null },
        customerAccess,
      };
      const { error: handoffUpdateError } = await supabaseAdmin.from("businesses").update({
        commercial_product_slug: body.productSlug, commercial_market: body.market,
        commercial_currency: currencyByMarket[body.market], commercial_term_months: effectiveTermMonths,
        onboarding_steps: onboardingSteps, updated_at: now,
      }).eq("id", businessId);
      if (handoffUpdateError) throw handoffUpdateError;

      const { error: onboardingError } = await supabaseAdmin.from("onboarding_sessions").upsert({
        id: onboardingId,
        business_id: businessId,
        current_step: "Awaiting customer onboarding",
        progress: 5,
        status: "In Progress",
        notes: prospectEmail
          ? "Prospect converted. Collect the complete customer brief before production."
          : "Prospect converted without an email address. Attach a customer account before onboarding.",
        updated_at: now,
      }, { onConflict: "id", ignoreDuplicates:true });
      if (onboardingError) throw onboardingError;

      const deliveryId=await ensureDeliveryProject(supabaseAdmin,{
        id: projectId,
        business_id: businessId,
        type: "waas",
        package_name: body.productSlug,
        title: `${prospect.name} Managed Website`,
        status: "awaiting_onboarding",
        priority: prospect.opportunity_level === "high" ? "high" : "medium",
        delivery_checklist: [],
        creation_key: `prospect-conversion:${prospectId}`,
        updated_at: now,
      });

      const { data: convertedProspect, error: updateError } = await supabaseAdmin
        .from("prospects")
        .update({
          converted_business_id: businessId,
          converted_at: prospect.converted_at || now,
          outreach_status: "won",
          status: "converted",
          next_follow_up_at: null,
          updated_at: now,
        })
        .eq("id", prospectId).is("converted_business_id",null)
        .select("*")
        .single();
      if (updateError) throw updateError;

      const {data:openTasks,error:openTasksError}=await supabaseAdmin.from("sales_tasks")
        .select("id,metadata").eq("prospect_id",prospectId).eq("status","open");
      if(openTasksError)throw openTasksError;
      for(const openTask of openTasks||[]){
        const metadata={...(openTask.metadata&&typeof openTask.metadata==="object"?openTask.metadata:{}),source:openTask.metadata?.source||"prospect_conversion",actorId:req.user.id};
        const {error:taskCloseError}=await supabaseAdmin.from("sales_tasks").update({status:"completed",updated_at:now,metadata})
          .eq("id",openTask.id).eq("status","open");
        if(taskCloseError)throw taskCloseError;
      }

      if (!prospect.converted_business_id) {
        const {error:stageEventError}=await supabaseAdmin.from("deal_stage_events").insert({
          prospect_id: prospectId,
          from_stage: prospect.outreach_status || prospect.status || null,
          to_stage: "won",
          event_type: "prospect_converted",
          metadata: {
            businessId,
            projectId,
            onboardingId,
            productSlug: body.productSlug,
            market: body.market,
            currency: currencyByMarket[body.market],
            setupFee: body.setupFee,
            recurringFee: body.recurringFee,
            termMonths: effectiveTermMonths,
            customerName,
            customerContact,
            actorId: req.user.id,
          },
        });
        if(stageEventError)throw stageEventError;
      }

      return res.json({
        success: true,
        alreadyConverted: Boolean(prospect.converted_business_id),
        prospect: convertedProspect,
        business: {
          id: businessId,
          ownerId,
          accountStatus: customerAccess.status,
          onboardingPath: "/dashboard/onboarding",
          customerAccess,
        },
        project: { id: deliveryId, status: "awaiting_onboarding" },
        onboarding: { id: onboardingId, progress: 5 },
        commercial: commercialAgreement,
        contact: customerContact,
      });
    } catch (error: any) {
      console.error("[Prospect Conversion] Failed:", error?.message || error);
      return res.status(503).json({ error: "Prospect could not be converted. No duplicate customer should be created on retry." });
    }
  });

}
