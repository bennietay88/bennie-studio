import type { Express, RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";
import { SALES_PREVIEW_TTL_MS, SALES_PREVIEW_UNVIEWED_TTL_MS, salesPreviewActive, salesPreviewExpiresAt } from "../src/lib/prospectPreviewLifetime.js";
import { z } from "zod";
import { canManageSalesOperations } from "./salesOperations.js";
import type { createWebsiteAuditService } from "./websiteAuditService.js";
type Deps={app:Express;supabaseAdmin:SupabaseClient;authenticate:RequestHandler;UUID_SCHEMA:z.ZodType<string>;EMAIL_SCHEMA:z.ZodType<string>;rateLimit:(options:{windowMs:number;max:number;keyPrefix:string;key?:(req:any)=>string})=>RequestHandler;validateBody:<T extends z.ZodTypeAny>(schema:T,req:any,res:any)=>z.infer<T>|null;getClientIp:(req:any)=>string;getProfileForUser:(id:string)=>Promise<any>;publicAppUrl:()=>string;PUBLIC_URL_SCHEMA:z.ZodType<string>;buildPreviewProfileFromWebsite:ReturnType<typeof createWebsiteAuditService>["buildPreviewProfileFromWebsite"]};
export function registerPreviewIntakeRoutes({app,supabaseAdmin,authenticate,UUID_SCHEMA,EMAIL_SCHEMA,rateLimit,validateBody,getClientIp,getProfileForUser,publicAppUrl,PUBLIC_URL_SCHEMA,buildPreviewProfileFromWebsite}:Deps){
  app.post(
    "/api/public/preview-intake",
    // Preview regeneration is an interactive design workflow, not a one-shot
    // lead form. Rate-limit bursts by IP and sustained use by the verified lead
    // instead of blocking the same email after only a few legitimate rebuilds.
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      keyPrefix: "preview-intake-burst-v3",
    }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 500,
      keyPrefix: "preview-intake-lead-v3",
      key: (req) => String(req.body?.leadId || req.body?.previewId || getClientIp(req)).trim().toLowerCase(),
    }),
    async (req: any, res: any) => {
      const body = validateBody(z.object({
        mode: z.enum(["website", "business"]),
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        leadEmail: EMAIL_SCHEMA,
        websiteUrl: PUBLIC_URL_SCHEMA.optional().nullable(),
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
        businessTypeId: z.string().trim().max(160).optional().nullable(),
        templateId: z.string().trim().max(160).optional().nullable(),
        location: z.string().trim().max(160).optional().nullable(),
        mainService: z.string().trim().max(300).optional().nullable(),
      }), req, res);
      if (!body) return;

      const { data: lead, error: leadError } = await supabaseAdmin
        .from("leads")
        .select("id,email,preview_id,raw_fields")
        .eq("id", body.leadId)
        .ilike("email", body.leadEmail)
        .maybeSingle();

      if (leadError) return res.status(503).json({ error: "Preview verification is temporarily unavailable." });
      if (!lead || lead.preview_id !== body.previewId) return res.status(403).json({ error: "Preview verification failed." });

      const PREVIEW_PROFILE_VERSION = 11;
      const cached = lead.raw_fields?.previewProfile;
      const cachedVersion = Number(lead.raw_fields?.previewProfileVersion || 0);
      const cachedAt = Date.parse(String(lead.raw_fields?.previewProfileCapturedAt || ""));
      const websiteCacheFresh = Number.isFinite(cachedAt) && Date.now() - cachedAt < 15 * 60 * 1000;
      const canUseCachedProfile =
        Boolean(cached)
        && cachedVersion === PREVIEW_PROFILE_VERSION
        && lead.raw_fields?.previewMode === body.mode
        && String(lead.raw_fields?.businessTypeId || "") === String(body.businessTypeId || "")
        && String(lead.raw_fields?.templateId || "") === String(body.templateId || "")
        && (
          body.mode !== "website"
          || (websiteCacheFresh && cached.sourceUrl === body.websiteUrl)
        );

      if (canUseCachedProfile) {
        return res.json({ success: true, profile: cached, cached: true, aiUsed: false, estimatedAiCostUsd: 0 });
      }

      try {
        let profile: any;
        if (body.mode === "website") {
          if (!body.websiteUrl) return res.status(400).json({ error: "A website URL is required." });
          profile = await buildPreviewProfileFromWebsite({
            websiteUrl: body.websiteUrl,
            businessName: body.businessName,
            location: body.location,
            mainService: body.mainService,
          });
        } else {
          profile = {
            sourceUrl: "",
            businessName: body.businessName || "",
            description: "",
            location: body.location || "",
            contactEmail: "",
            contactPhone: "",
            services: body.mainService
              ? body.mainService.split(/[,/\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8)
              : [],
            heroImage: "",
            sourceTitle: "",
            aiUsed: false,
            estimatedAiCostUsd: 0,
          };
        }

        const nextRawFields = {
          ...(lead.raw_fields || {}),
          previewMode: body.mode,
          industry: body.industry || null,
          businessTypeId: body.businessTypeId || null,
          templateId: body.templateId || null,
          previewProfile: profile,
          previewProfileVersion: PREVIEW_PROFILE_VERSION,
          previewProfileCapturedAt: new Date().toISOString(),
          previewGenerationMethod: "deterministic",
          previewAiCostUsd: 0,
        };
        await supabaseAdmin.from("leads").update({ raw_fields: nextRawFields }).eq("id", lead.id);

        return res.json({
          success: true,
          profile,
          cached: false,
          aiUsed: false,
          estimatedAiCostUsd: 0,
        });
      } catch (error: any) {
        const code = String(error?.message || "");
        if (code === "PRIVATE_AUDIT_URL") return res.status(422).json({ error: "Private or local URLs cannot be previewed." });
        if (code === "INVALID_AUDIT_URL") return res.status(422).json({ error: "Enter a valid public website URL." });
        console.warn("[PublicPreviewIntake]", code || error);
        return res.status(422).json({
          error: "We could not read that website. You can still build a preview from business details.",
          fallbackMode: "business",
        });
      }
    },
  );

  app.post(
    "/api/admin/sales-preview-intake",
    authenticate,
    async (req: any, res: any) => {
      const caller = await getProfileForUser(req.user.id).catch(() => null);
      if (caller?.status !== "active" || (caller.role !== "super_admin" &&
        (caller.role !== "platform_staff" || !Array.isArray(caller.staff_permissions) ||
          !caller.staff_permissions.some((permission: string) => ["sales", "prospects"].includes(permission))))) {
        return res.status(403).json({ error: "Bennie Studio sales staff access required." });
      }
      const body = validateBody(z.object({
        mode: z.enum(["website", "business"]),
        previewId: z.string().trim().min(8).max(160),
        prospectId: UUID_SCHEMA.optional(),
        websiteUrl: PUBLIC_URL_SCHEMA.optional().nullable(),
        businessName: z.string().trim().max(160).optional().nullable(),
        industry: z.string().trim().max(160).optional().nullable(),
        businessTypeId: z.string().trim().max(160).optional().nullable(),
        templateId: z.string().trim().max(160).optional().nullable(),
        location: z.string().trim().max(160).optional().nullable(),
        mainService: z.string().trim().max(300).optional().nullable(),
      }), req, res);
      if (!body) return;

      try {
        // Linking a prepared concept to an outbound prospect requires sales privileges.
        if (body.prospectId) {
          if (!canManageSalesOperations(caller)) return res.status(403).json({ error: "Sales permission required to link prospect previews." });
          const { data: prospect, error: prospectError } = await supabaseAdmin.from("prospects")
            .select("id,name,domain,website_status,outreach_exhausted_at")
            .eq("id", body.prospectId).maybeSingle();
          if (prospectError) throw prospectError;
          if (!prospect || prospect.outreach_exhausted_at) return res.status(409).json({ error: "This prospect is unavailable for a new preview." });
          if (body.mode === "website") {
            const sourceHost = new URL(body.websiteUrl || "").hostname.toLowerCase().replace(/^www\./, "");
            const prospectHost = String(prospect.domain || "").replace(/^https?:\/\//i, "").split("/")[0].toLowerCase().replace(/^www\./, "");
            if (!prospectHost || sourceHost !== prospectHost) return res.status(422).json({ error: "The source website must match the prospect's verified domain." });
          }
        }
        const profile = body.mode === "website"
          ? await buildPreviewProfileFromWebsite({
              websiteUrl: body.websiteUrl || "",
              businessName: body.businessName,
              location: body.location,
              mainService: body.mainService,
            })
          : {
              sourceUrl: "",
              businessName: body.businessName || "",
              description: "",
              location: body.location || "",
              contactEmail: "",
              contactPhone: "",
              services: body.mainService ? body.mainService.split(/[,/\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8) : [],
              heroImage: "",
              sourceTitle: "",
              aiUsed: false,
              estimatedAiCostUsd: 0,
            };

        const rawFields = {
          businessName: profile.businessName || body.businessName || null,
          industry: body.industry || null,
          businessTypeId: body.businessTypeId || null,
          templateId: body.templateId || null,
          location: profile.location || body.location || null,
          mainService: body.mainService || profile.services?.[0] || null,
          previewMode: body.mode,
          previewProfile: profile,
          previewProfileVersion: 11,
          previewProfileCapturedAt: new Date().toISOString(),
          previewGenerationMethod: "deterministic",
          previewAiCostUsd: 0,
          internalSalesPreview: true,
          prospectId: body.prospectId || null,
          createdBy: req.user.id,
        };
        const { data: existingLead } = await supabaseAdmin
          .from("leads")
          .select("id,email,raw_fields")
          .eq("preview_id", body.previewId)
          .eq("source", "sales_preview")
          .maybeSingle();

        const internalEmail = String(existingLead?.email || `sales-preview+${crypto.randomUUID()}@bennietay.com`);
        let leadId = existingLead?.id || "";
        if (existingLead?.id) {
          const { error: updateError } = await supabaseAdmin.from("leads").update({
            name: profile.businessName || body.businessName || "Sales preview prospect",
            message: `Internal Bennie Studio sales preview for ${profile.sourceUrl || body.businessName || "prospect"}`,
            raw_fields: { ...(existingLead.raw_fields || {}), ...rawFields },
          }).eq("id", existingLead.id);
          if (updateError) throw updateError;
        } else {
          const { data: lead, error } = await supabaseAdmin.from("leads").insert({
            name: profile.businessName || body.businessName || "Sales preview prospect",
            email: internalEmail,
            message: `Internal Bennie Studio sales preview for ${profile.sourceUrl || body.businessName || "prospect"}`,
            source: "sales_preview",
            source_page: "/generate-preview?sales=1",
            form_name: "Internal sales preview",
            status: "new",
            preview_id: body.previewId,
            raw_fields: rawFields,
          }).select("id").single();
          if (error || !lead) throw error || new Error("SALES_PREVIEW_LEAD_CREATE_FAILED");
          leadId = lead.id;
        }

        return res.json({
          success: true,
          leadId,
          leadEmail: internalEmail,
          previewId: body.previewId,
          profile,
          internal: true,
        });
      } catch (error: any) {
        const code = String(error?.message || "");
        if (code === "PRIVATE_AUDIT_URL" || code === "INVALID_AUDIT_URL") return res.status(422).json({ error: "Enter a valid public website URL." });
        if (code === "PREVIEW_NOT_HTML") return res.status(422).json({ error: "That URL did not return a public website page." });
        console.error("Sales preview intake failed", code || error);
        return res.status(422).json({ error: "The sales preview could not be prepared." });
      }
    },
  );

  app.post(
    "/api/admin/sales-preview-site",
    authenticate,
    async (req: any, res: any) => {
      const caller = await getProfileForUser(req.user.id).catch(() => null);
      if (caller?.status !== "active" || (caller.role !== "super_admin" &&
        (caller.role !== "platform_staff" || !Array.isArray(caller.staff_permissions) ||
          !caller.staff_permissions.some((permission: string) => ["sales", "prospects"].includes(permission))))) {
        return res.status(403).json({ error: "Bennie Studio sales staff access required." });
      }
      const body = validateBody(z.object({
        previewId: z.string().trim().min(8).max(160),
        leadId: UUID_SCHEMA,
        summary: z.object({
          headline: z.string().trim().min(1).max(220),
          opportunitySummary: z.string().trim().min(1).max(700),
          proposedStructure: z.array(z.string().trim().min(1).max(120)).min(1).max(5),
          proofSignals: z.array(z.string().trim().min(1).max(160)).max(8),
          primaryConversionPath: z.string().trim().min(1).max(160),
          recommendedProduct: z.object({
            slug: z.enum(["personal-profile", "managed-website", "website-growth", "growth-partner", "custom-website"]),
            label: z.string().trim().min(1).max(120),
            reason: z.string().trim().min(1).max(400),
            salesMotion: z.enum(["self_serve", "review"]),
          }),
        }),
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
          .select("id,name,email,business_id,preview_id,raw_fields,source")
          .eq("id", body.leadId)
          .eq("preview_id", body.previewId)
          .eq("source", "sales_preview")
          .maybeSingle();
        if (leadError) throw leadError;
        if (!lead) return res.status(403).json({ error: "This sales preview could not be verified." });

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
          // Internal notes were moved out of tenant-readable businesses.admin_notes.
          // Keep the preview provenance through the service-role-only notes RPC.
          const { error: noteError } = await supabaseAdmin.rpc("admin_business_notes_upsert", {
            p_business_id: businessId,
            p_note: `Internal sales preview ${body.previewId}. No domain attached.`,
            p_actor_user_id: req.user.id,
          });
          if (noteError) {
            console.warn("[Preview Intake] Internal business note could not be saved:", String(noteError.code || noteError.name || "rpc_error"));
          }
        }

        // Never overwrite the most recently updated unrelated website.
        const boundWebsiteId = raw.previewBusinessId === businessId && typeof raw.previewWebsiteId === "string"
          ? raw.previewWebsiteId : null;
        const { data: currentWebsite, error: currentWebsiteError } = boundWebsiteId
          ? await supabaseAdmin.from("websites").select("id")
            .eq("business_id", businessId).eq("id", boundWebsiteId).maybeSingle()
          : { data: null, error: null };
        if (currentWebsiteError) throw currentWebsiteError;

        const websitePayload = {
          business_id: businessId,
          theme: body.website.theme,
          pages: body.website.pages,
          seo: body.website.seo,
          status: "draft", // Token-only preview, never a public customer website.
          slug: `prospect-${body.previewId.replace(/[^a-zA-Z0-9_-]/g, "").slice(-48)}`,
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

        const existingShareToken = String(raw.previewShareToken || "");
        const keepToken = /^s_[A-Za-z0-9_-]{20}$/.test(existingShareToken) && salesPreviewActive(raw);
        const shareToken = keepToken ? existingShareToken : `s_${crypto.randomBytes(15).toString("base64url")}`;
        const issuedAt = keepToken ? String(raw.previewShareIssuedAt || raw.previewPublishedAt) : new Date().toISOString();
        const viewed=keepToken&&Boolean(raw.previewShareViewedAt);
        const expiresAt = new Date(keepToken ? salesPreviewExpiresAt(raw) : Date.parse(issuedAt) + (viewed?SALES_PREVIEW_TTL_MS:SALES_PREVIEW_UNVIEWED_TTL_MS)).toISOString();
        const shareUrl = `${publicAppUrl()}/p/${encodeURIComponent(shareToken)}`;
        const { error: leadUpdateError } = await supabaseAdmin.from("leads").update({
          business_id: businessId,
          raw_fields: {
            ...raw,
            previewShareToken: shareToken,
            previewShareIssuedAt: issuedAt,
            previewShareExpiresAt: expiresAt,
            previewShareViewedAt: keepToken ? raw.previewShareViewedAt || null : null,
            previewShareRevokedAt: null,
            salesPreviewSummary: body.summary,
            previewBusinessId: businessId,
            previewWebsiteId: websiteId,
            shareablePreviewUrl: shareUrl,
            previewPublishedAt: new Date().toISOString(),
          },
        }).eq("id", lead.id);
        if (leadUpdateError) throw leadUpdateError;
        if (raw.prospectId) {
          // Only persisted, quality-checked internal previews become outreach assets.
          const { error: prospectLinkError } = await supabaseAdmin.from("prospects").update({
            design_preview_url: shareUrl,
            preview_generated_at: new Date().toISOString(),
          }).eq("id", raw.prospectId).is("outreach_exhausted_at", null);
          if (prospectLinkError) throw prospectLinkError;
        }

        return res.json({ success: true, businessId, websiteId, shareUrl, expiresAt, aiCreditsUsed: 0, noindex: true });
      } catch (error: any) {
        console.error("Sales preview persistence failed", error?.message || error);
        return res.status(500).json({ error: "The prospect preview could not be saved." });
      }
    },
  );

}
