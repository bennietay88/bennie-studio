import { escapeHtml } from "../src/lib/portfolioLead.js";

export function buildPublicLeadNotificationEmail(input: {
  ownerName?: string | null;
  businessName?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
}) {
  const subjectName = input.name.replace(/[\r\n]+/g, " ").trim().slice(0, 180) || "New customer";
  const message = escapeHtml(input.message || "No message provided.").replace(/\r?\n/g, "<br/>");
  return {
    subject: `New Lead: ${subjectName} is interested!`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
        <h1 style="color: #4f46e5; border-bottom: 2px solid #f3f4f6; padding-bottom: 15px;">New Opportunity Captured!</h1>
        <p>Hello ${escapeHtml(input.ownerName || "Business Owner")},</p>
        <p>You have a new lead from <strong>${escapeHtml(input.businessName || "your business")}</strong>.</p>
        <div style="background: #f9fafb; padding: 20px; border-radius: 12px; margin: 20px 0;">
          <p><strong>Name:</strong> ${escapeHtml(input.name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
          ${input.phone ? `<p><strong>Phone:</strong> ${escapeHtml(input.phone)}</p>` : ""}
          <p><strong>Message:</strong> ${message}</p>
        </div>
        <a href="https://launchpad.bennietay.com/dashboard/leads" style="display: inline-block; background: #4f46e5; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">View in CRM</a>
        <p style="margin-top: 30px; font-size: 12px; color: #6b7280;">This is an automated notification from your Bennie Studio website service.</p>
      </div>
    `,
  };
}

type Dependencies = { app: any; rateLimit: any; validateBody: any; z: any; UUID_SCHEMA: any; TEXT_SCHEMA: any; EMAIL_SCHEMA: any; OPTIONAL_TEXT_SCHEMA: any; supabaseAdmin: any; choosePrimaryWebsite: any; normalizeAffiliateReferralCode: any; sendConfiguredEmail: any };

export function registerPublicLeadCaptureRoutes(deps: Dependencies) {
  const { app, rateLimit, validateBody, z, UUID_SCHEMA, TEXT_SCHEMA, EMAIL_SCHEMA, OPTIONAL_TEXT_SCHEMA, supabaseAdmin, choosePrimaryWebsite, normalizeAffiliateReferralCode, sendConfiguredEmail } = deps;
  app.post(
      "/api/leads/submit",
      rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "public-leads" }),
      async (req, res) => {
      const publicLeadBody = validateBody(
        z.object({
          businessId: UUID_SCHEMA,
          websiteId: UUID_SCHEMA.optional(),
          name: TEXT_SCHEMA,
          email: EMAIL_SCHEMA,
          phone: z.string().trim().max(80).optional().nullable(),
          service: z.string().trim().max(160).optional().nullable(),
          message: OPTIONAL_TEXT_SCHEMA,
          visitorId: z.string().trim().max(120).optional().nullable(),
          sessionId: z.string().trim().max(120).optional().nullable(),
          refCode: z.string().trim().max(120).optional().nullable(),
          source: z.string().trim().max(80).optional().nullable(),
          sourcePage: z.string().trim().max(500).optional().nullable(),
          formName: z.string().trim().max(120).optional().nullable(),
          consentText: z.string().trim().max(1000).optional().nullable(),
          consentTimestamp: z.string().trim().max(80).optional().nullable(),
          marketingConsent: z.boolean().optional().default(false),
          metadata: z.record(z.string(), z.any()).optional(),
        }),
        req,
        res,
      );
      if (!publicLeadBody) return;
  
      const { businessId, websiteId, name, email, phone, service, message, visitorId, sessionId, refCode, source, sourcePage, formName, consentText, consentTimestamp, marketingConsent, metadata } = publicLeadBody;
  
      try {
        const explicitId = websiteId || metadata?.websiteId;
        if (explicitId && !UUID_SCHEMA.safeParse(explicitId).success) return res.status(400).json({error:"Invalid website ID"});
        let siteQuery = supabaseAdmin.from("websites").select("id,status,is_primary").eq("business_id",businessId).eq("is_internal_pilot",false);
        if(explicitId) siteQuery=siteQuery.eq("id",explicitId);
        const {data:siteRows,error:siteError}=await siteQuery.order("is_primary",{ascending:false}).limit(2);
        if(siteError)throw siteError;
        const selectedSite=explicitId?siteRows?.[0]:choosePrimaryWebsite(siteRows||[]);
        const websiteRecord=selectedSite?.status==="published"?selectedSite:null;
  
        if (!websiteRecord) {
          await supabaseAdmin.from("sync_logs").insert({
            business_id: businessId,
            direction: "website_lead",
            event_type: "contact_form_submission_failed",
            status: "failed",
            message: "Lead submitted before any website record existed",
            payload: { sourcePage, formName, metadata },
          }).then(({ error }) => {
            if (error) console.warn("Lead failure log failed:", error.message);
          });
          return res.status(404).json({ error: "Website preview not found" });
        }
  
        // 1. Insert lead using admin client to handle public submissions.
        // Use fallbacks so lead capture still works before optional metadata migrations are applied.
        const leadMessage = service ? `Service interested: ${service}\n\n${message || ""}`.trim() : message;
        const leadPayloads = [
          {
            business_id: businessId,
            website_id: websiteRecord.id,
            name,
            email,
            phone,
            message: leadMessage,
            visitor_id: visitorId,
            source: source || "organic",
            source_page: sourcePage || req.get("referer") || null,
            form_name: formName || "Website contact form",
            consent_text: consentText || null,
            consent_timestamp: consentTimestamp || new Date().toISOString(),
            marketing_consent: !!marketingConsent,
            form_version: metadata?.formVersion || "gdpr_form_v1",
            raw_fields: {
              service,
              consentText,
              consentTimestamp,
              marketingConsent,
              sourcePage: sourcePage || req.get("referer") || null,
              formVersion: metadata?.formVersion || "gdpr_form_v1",
              ...(metadata || {}),
              websiteId: websiteRecord.id,
            },
            status: "new",
          },
          {
            business_id: businessId,
            website_id: websiteRecord.id,
            name,
            email,
            phone,
            message: leadMessage,
            visitor_id: visitorId,
            source: source || "organic",
            status: "new",
          },
          {
            business_id: businessId,
            website_id: websiteRecord.id,
            name,
            email,
            phone,
            message: leadMessage,
            source: source || "organic",
            status: "new",
          },
        ];
  
        let lead: any = null;
        let leadError: any = null;
        for (const payload of leadPayloads) {
          const { data, error } = await supabaseAdmin
            .from("leads")
            .insert([payload])
            .select()
            .single();
          if (!error) {
            lead = data;
            leadError = null;
            break;
          }
          leadError = error;
          const isMissingColumn =
            error.code === "42703" ||
            String(error.message || "").includes("schema cache") ||
            String(error.message || "").includes("column");
          if (!isMissingColumn) break;
        }
  
        if (leadError) throw leadError;
  
        await supabaseAdmin
          .from("tracking_events")
          .insert({
            business_id: businessId,
            website_id: websiteRecord.id,
            event_type: "lead_form_submit",
            source_platform: "website",
            source_page: sourcePage || req.get("referer") || null,
            metadata: {
              ...(metadata || {}),
              websiteId: websiteRecord.id,
              websiteStatus: websiteRecord.status,
              leadId: lead.id,
              visitorId,
              sessionId,
              formName: formName || "Website contact form",
              source: source || "website_form",
            },
          })
          .then(({ error }) => {
            if (error) console.warn("Lead form tracking event failed:", error.message);
          });
  
        if (visitorId || sourcePage) {
          await supabaseAdmin
            .from("page_views")
            .insert({
              business_id: businessId,
              website_id: websiteRecord.id,
              visitor_id: visitorId || lead.id,
              session_id: sessionId || visitorId || lead.id,
              page_path: sourcePage || "/contact",
              referrer: req.get("referer") || null,
              user_agent: req.get("user-agent") || null,
            })
            .then(({ error }) => {
              if (error) console.warn("Lead form page view tracking failed:", error.message);
            });
        }
  
        // 2. Handle Referral Attribution
        if (refCode) {
          const { data: affiliate } = await supabaseAdmin
            .from("affiliates")
            .select("id")
            .eq("referral_code", normalizeAffiliateReferralCode(refCode))
            .eq("business_id", businessId)
            .in("status", ["active", "approved"])
            .maybeSingle();
  
          if (affiliate) {
            await supabaseAdmin.from("affiliate_referrals").insert({
              affiliate_id: affiliate.id,
              lead_id: lead.id,
              status: "pending"
            });
          }
        }
  
        // 3. Fetch Business & Owner info
        const { data: business } = await supabaseAdmin
          .from("businesses")
          .select("name, owner_id")
          .eq("id", businessId)
          .single();
  
        if (business) {
          const { data: owner } = await supabaseAdmin
            .from("profiles")
            .select("email, full_name")
            .eq("id", business.owner_id)
            .single();
  
          if (owner) {
            // 4. Create Notification
            await supabaseAdmin.from("notifications").insert({
              user_id: business.owner_id,
              business_id: businessId,
              title: "New Lead Capture!",
              message: `${name} just reached out. Check your Lead CRM for details.`,
              type: "lead",
              metadata: { leadId: lead.id }
            });
  
            // 5. Send an escaped notification without allowing submitted HTML in the email.
            try {
              const emailContent = buildPublicLeadNotificationEmail({ ownerName: owner.full_name, businessName: business.name, name, email, phone, message });
              await sendConfiguredEmail("transactional", { to: owner.email, ...emailContent });
            } catch (emailErr) {
              console.error("Failed to send lead email:", emailErr);
            }
          }
        }
  
        res.json({ success: true, leadId: lead.id });
      } catch (error: any) {
        console.error("Lead submission error:", error);
        res.status(500).json({ error: "Failed to submit lead" });
      }
    },
  );
}
