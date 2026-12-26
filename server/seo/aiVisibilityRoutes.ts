import { z } from "zod";
import { normalizeAiVisibilityObservation } from "./aiVisibility.js";

const providerSchema = z.enum(["chatgpt", "perplexity", "google_ai_overview", "gemini", "claude", "other"]);
const httpUrlSchema = z.string().trim().url().max(2048).refine((value) => /^https?:\/\//i.test(value), "Only HTTP(S) URLs are allowed.");
const observationSchema = z.object({
  provider: providerSchema,
  query: z.string().trim().min(2).max(500),
  observationType: z.enum(["observed", "estimated", "inferred"]).default("observed"),
  brandMentioned: z.boolean().nullable().optional(),
  citedUrls: z.array(httpUrlSchema).max(20).default([]),
  competitorMentions: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  sourceUrl: httpUrlSchema.optional(),
  note: z.string().trim().max(2000).optional(),
  observedAt: z.string().datetime().optional(),
}).strict().superRefine((value, context) => {
  if (value.observationType === "observed" && typeof value.brandMentioned !== "boolean") {
    context.addIssue({ code: "custom", path: ["brandMentioned"], message: "Record whether the brand was mentioned for an observed result." });
  }
  if (value.observedAt && new Date(value.observedAt).getTime() > Date.now() + 5 * 60 * 1000) {
    context.addIssue({ code: "custom", path: ["observedAt"], message: "Observation time cannot be in the future." });
  }
});

const ACCESS_ERRORS = ["BUSINESS_ID_REQUIRED", "BUSINESS_NOT_FOUND", "PROFILE_NOT_FOUND", "FORBIDDEN_BUSINESS_ACCESS", "ACCOUNT_DISABLED"];

export function registerSeoAiVisibilityRoutes(deps: {
  app: any;
  authenticate: any;
  rateLimit: (options: any) => any;
  supabaseAdmin: any;
  assertBusinessRoleAccess: (...args: any[]) => Promise<void>;
  handleAccessError: (res: any, error: any) => any;
  safeErrorMessage: (error: any) => string;
}) {
  const { app, authenticate, rateLimit, supabaseAdmin, assertBusinessRoleAccess, handleAccessError, safeErrorMessage } = deps;
  const loadProject = async (projectId: string) => {
    const { data, error } = await supabaseAdmin.from("seo_projects")
      .select("id,business_id").eq("id", projectId).maybeSingle();
    if (error) throw error;
    return data;
  };

  app.get("/api/seo/ai-visibility/:projectId", authenticate,
    rateLimit({ windowMs: 60_000, max: 30, keyPrefix: "seo-ai-visibility-read", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const projectId = String(req.params.projectId || "");
      if (!z.string().uuid().safeParse(projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
      try {
        const project = await loadProject(projectId);
        if (!project) return res.status(404).json({ error: "SEO project not found." });
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
        const { data, error } = await supabaseAdmin.from("seo_ai_visibility")
          .select("id,provider,query,observed_at,observation_type,brand_mentioned,cited_urls,competitor_mentions,evidence,created_at")
          .eq("project_id", projectId).order("observed_at", { ascending: false }).limit(100);
        if (error) throw error;
        return res.json({ success: true, observations: data || [] });
      } catch (error: any) {
        if (ACCESS_ERRORS.includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );

  app.post("/api/seo/ai-visibility/:projectId", authenticate,
    rateLimit({ windowMs: 60_000, max: 20, keyPrefix: "seo-ai-visibility-write", key: (req: any) => req.user?.id || "anonymous" }),
    async (req: any, res: any) => {
      const projectId = String(req.params.projectId || "");
      if (!z.string().uuid().safeParse(projectId).success) return res.status(400).json({ error: "Invalid SEO project ID." });
      const parsed = observationSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid AI visibility observation.", details: parsed.error.flatten() });
      try {
        const project = await loadProject(projectId);
        if (!project) return res.status(404).json({ error: "SEO project not found." });
        await assertBusinessRoleAccess(req.user.id, project.business_id, { customerRoles: ["business_admin", "staff"], platformPermissions: ["delivery"] });
        const value = parsed.data;
        const observedAt = value.observedAt || new Date().toISOString();
        const normalized = normalizeAiVisibilityObservation({
          provider: value.provider,
          query: value.query,
          observationType: value.observationType,
          brandMentioned: value.brandMentioned,
          citedUrls: value.citedUrls,
          competitorMentions: value.competitorMentions,
          sourceUrl: value.sourceUrl,
          note: value.note,
        });
        const evidence = { ...normalized.evidence, recordedBy: "customer" };
        const { data, error } = await supabaseAdmin.from("seo_ai_visibility").insert({
          business_id: project.business_id,
          project_id: project.id,
          provider: normalized.provider,
          query: normalized.query,
          observed_at: observedAt,
          observation_type: normalized.observationType,
          brand_mentioned: normalized.brandMentioned,
          cited_urls: normalized.citedUrls,
          competitor_mentions: normalized.competitorMentions,
          evidence,
        }).select("id,provider,query,observed_at,observation_type,brand_mentioned,cited_urls,competitor_mentions,evidence,created_at").single();
        if (error) throw error;
        return res.status(201).json({ success: true, observation: data });
      } catch (error: any) {
        if (ACCESS_ERRORS.includes(error?.message)) return handleAccessError(res, error);
        return res.status(500).json({ error: safeErrorMessage(error) });
      }
    },
  );
}
