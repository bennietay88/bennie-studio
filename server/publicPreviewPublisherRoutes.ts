import type { Express } from "express";

type Dependencies = {
  app: Express;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  validateBody: (schema: any, req: any, res: any) => any;
  z: any;
  uuidSchema: any;
  emailSchema: any;
  supabaseAdmin: any;
  publicAppUrl: () => string;
};

export function registerPublicPreviewPublisherRoutes({
  app,
  rateLimit,
  getClientIp,
  validateBody,
  z,
  uuidSchema,
  emailSchema,
  supabaseAdmin,
  publicAppUrl,
}: Dependencies) {
  app.post(
    "/api/public/preview-site",
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      keyPrefix: "preview-site-burst-v3",
    }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 500,
      keyPrefix: "preview-site-lead-v3",
      key: (req) => String(req.body?.leadId || req.body?.previewId || getClientIp(req)).trim().toLowerCase(),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        previewId: z.string().trim().min(8).max(160),
        leadId: uuidSchema,
        email: emailSchema,
        website: z.object({
          theme: z.record(z.string(), z.any()),
          pages: z.array(z.any()).min(1).max(5),
          seo: z.record(z.string(), z.any()),
        }),
      }), req, res);
      if (!body) return;

      const serialized = JSON.stringify(body.website);
      if (Buffer.byteLength(serialized, "utf8") > 400_000) {
        return res.status(413).json({ error: "Preview payload is too large." });
      }

      try {
        const { data: lead, error: leadError } = await supabaseAdmin
          .from("leads")
          .select("id,name,email,phone,business_id,preview_id,raw_fields")
          .eq("id", body.leadId)
          .ilike("email", body.email)
          .maybeSingle();
        if (leadError) throw leadError;
        if (!lead || lead.preview_id !== body.previewId ||
          String(lead.email || "").trim().toLowerCase() !== String(body.email).trim().toLowerCase()) {
          return res.status(403).json({ error: "This preview could not be verified." });
        }

        const raw = lead.raw_fields && typeof lead.raw_fields === "object" ? lead.raw_fields : {};
        const profile = raw.previewProfile && typeof raw.previewProfile === "object" ? raw.previewProfile : {};
        const businessName = String(profile.businessName || raw.businessName || lead.name || "Website preview").trim().slice(0, 160);
        const industry = String(raw.industry || raw.service || "Professional Services").trim().slice(0, 160);
        const location = String(profile.location || raw.location || "").trim().slice(0, 160);

        let businessId = lead.business_id as string | null;
        if (businessId) {
          const { data: existingBusiness, error: businessLookupError } = await supabaseAdmin
            .from("businesses")
            .select("id,owner_id")
            .eq("id", businessId)
            .maybeSingle();
          if (businessLookupError) throw businessLookupError;
          if (!existingBusiness || existingBusiness.owner_id) businessId = null;
        }

        if (!businessId) {
          const { data: business, error: businessError } = await supabaseAdmin
            .from("businesses")
            .insert({
              name: businessName,
              owner_id: null,
              plan: "business",
              status: "pending",
              subscription_status: "incomplete",
              industry,
              location: location || null,
              business_nature: String(profile.description || raw.mainService || industry).slice(0, 500),
              business_type: "local_service",
              lifecycle_stage: "prospect",
              lifecycle_stage_changed_at: new Date().toISOString(),
            })
            .select("id")
            .single();
          if (businessError || !business) throw businessError || new Error("BUSINESS_CREATE_FAILED");
          businessId = business.id;
          // This note lives in the private notes table, not businesses.admin_notes.
          // The public endpoint writes only a server-generated provenance note.
          const { error: noteError } = await supabaseAdmin.rpc("admin_business_notes_upsert", {
            p_business_id: businessId,
            p_note: `Shareable public preview generated from lead preview ${body.previewId}. No domain attached.`,
            p_actor_user_id: null,
          });
          if (noteError) {
            console.warn("[Public Preview Publisher] Internal note could not be saved:", String(noteError.code || noteError.name || "rpc_error"));
          }
          const { error: linkError } = await supabaseAdmin
            .from("leads")
            .update({ business_id: businessId })
            .eq("id", lead.id);
          if (linkError) throw linkError;
        }

        // Never overwrite the most recently updated unrelated website.
        const boundWebsiteId = raw.previewBusinessId === businessId && typeof raw.previewWebsiteId === "string"
          ? raw.previewWebsiteId : null;
        const { data: currentWebsite, error: currentWebsiteError } = boundWebsiteId
          ? await supabaseAdmin.from("websites").select("id")
            .eq("business_id", businessId).eq("id", boundWebsiteId).maybeSingle()
          : { data: null, error: null };
        if (currentWebsiteError) throw currentWebsiteError;

        const { error: demotePrimaryError } = await supabaseAdmin
          .from("websites")
          .update({ is_primary: false })
          .eq("business_id", businessId);
        if (demotePrimaryError) throw demotePrimaryError;

        const websitePayload = {
          business_id: businessId,
          theme: body.website.theme,
          pages: body.website.pages,
          seo: body.website.seo,
          status: "published",
          is_primary: true,
          generator_config: {
            sourcePreview: true,
            previewId: body.previewId,
            generatedFrom: "premium-preview",
            designPackId: String(body.website.theme?.designPackId || ""),
            designPackVersion: String(body.website.theme?.designPackVersion || "1.1.0"),
            editableByCustomer: true,
          },
          slug: `preview-${body.previewId.replace(/[^a-zA-Z0-9_-]/g, "").slice(-48)}`,
          generation_status: "complete",
          preview_status: "ready",
          design_profile: String(body.website.theme?.designProfile || "modern").slice(0, 120),
          design_profile_version: "1",
          template_version: "1",
          renderer_version: "1",
          content_schema_version: "1",
          updated_at: new Date().toISOString(),
        };

        let websiteId: string;
        if (currentWebsite?.id) {
          const { data: updated, error: updateError } = await supabaseAdmin
            .from("websites")
            .update(websitePayload)
            .eq("id", currentWebsite.id)
            .eq("business_id", businessId)
            .select("id")
            .single();
          if (updateError || !updated) throw updateError || new Error("WEBSITE_UPDATE_FAILED");
          websiteId = updated.id;
        } else {
          const { data: created, error: createError } = await supabaseAdmin
            .from("websites")
            .insert(websitePayload)
            .select("id")
            .single();
          if (createError || !created) throw createError || new Error("WEBSITE_CREATE_FAILED");
          websiteId = created.id;
        }

        const shareUrl = `${publicAppUrl()}/w/${businessId}`;
        const { error: previewLinkError } = await supabaseAdmin.from("leads").update({
          raw_fields: {
            ...raw,
            previewBusinessId: businessId,
            previewWebsiteId: websiteId,
            shareablePreviewUrl: shareUrl,
            previewPublishedAt: new Date().toISOString(),
            previewIsPrimarySource: true,
          },
        }).eq("id", lead.id);
        if (previewLinkError) throw previewLinkError;

        const { error: observationError } = await supabaseAdmin.rpc("observe_preview", {
          p_preview: body.previewId, p_event: "completed", p_time: new Date().toISOString(),
        });
        if (observationError) throw observationError;
        return res.json({
          success: true,
          businessId,
          websiteId,
          shareUrl,
          noindex: true,
        });
      } catch (error: any) {
        console.error("Shareable preview persistence failed", error?.message || error);
        return res.status(500).json({ error: "The preview was generated, but the shareable link could not be saved yet." });
      }
    },
  );

}
