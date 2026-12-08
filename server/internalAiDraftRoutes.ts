import { resolveAiSecret } from "./runtimeAiSecrets.js";
import type { Express } from "express";
import { z } from "zod";
import { callDeepSeek, callOpenAI } from "../src/lib/ai-providers.js";
import {
  buildHumaniseContentPrompt,
  buildInternalContentPrompt,
  HUMANISE_CONTENT_SYSTEM_PROMPT,
  InternalContentBriefSchema,
  INTERNAL_CONTENT_SYSTEM_PROMPT,
  parseHumaniseContentDraft,
  parseInternalContentDraft,
} from "../src/lib/internalAiContentEngine.js";
import {
  buildDesignDirectionPrompt,
  DESIGN_DIRECTOR_SYSTEM_PROMPT,
  parseDesignDirection,
} from "../src/lib/designDirector.js";
import { captureServerError } from "./observability.js";

type Dependencies = {
  app: Express;
  supabaseAdmin: any;
  authenticate: any;
  superAdminOnly: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string }) => any;
  getProfileForUser: (userId: string) => Promise<any>;
  refreshLaunchFlags: () => Promise<any>;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
};

const usableKey = (value: unknown) =>
  typeof value === "string" &&
  value.trim().length >= 10 &&
  !/TODO|PLACEHOLDER|YOUR_|^MY_|^GEMINI_/i.test(value.trim());

async function configuredProviders(supabaseAdmin: Dependencies["supabaseAdmin"]) {
  const [openai, deepseek] = await Promise.all([resolveAiSecret(supabaseAdmin, "OPENAI_API_KEY"), resolveAiSecret(supabaseAdmin, "DEEPSEEK_API_KEY")]);
  return [
    { name: "openai" as const, key: usableKey(openai) ? openai.trim() : "" },
    { name: "deepseek" as const, key: usableKey(deepseek) ? deepseek.trim() : "" },
  ].filter((item): item is { name: "openai" | "deepseek"; key: string } => Boolean(item.key));
}

function generate(provider: { name: "openai" | "deepseek"; key: string }, request: any) {
  return provider.name === "openai"
    ? callOpenAI(provider.key, request, "gpt-5.6-luna")
    : callDeepSeek(provider.key, request, "deepseek-chat");
}

export function registerInternalAiDraftRoutes({
  app,
  supabaseAdmin,
  authenticate,
  superAdminOnly,
  rateLimit,
  getProfileForUser,
  refreshLaunchFlags,
  validateBody,
  uuidSchema: UUID_SCHEMA,
}: Dependencies) {
  app.post(
    "/api/admin/ai/content-draft",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "internal-ai-content" }),
    async (req: any, res: any) => {
      const profile = await getProfileForUser(req.user.id).catch(() => null);
      if (profile?.status !== "active" || !["super_admin", "platform_staff"].includes(profile.role)) {
        return res.status(403).json({ error: "Internal content drafting is restricted to platform staff" });
      }
      const flags = await refreshLaunchFlags();
      if (!flags.internal_ai_content_engine) {
        return res.status(404).json({ error: "Internal content engine is not enabled" });
      }
      const body = validateBody(z.object({
        brief: z.unknown(),
        businessId: UUID_SCHEMA.optional().nullable(),
      }), req, res);
      if (!body) return;
      const brief = InternalContentBriefSchema.safeParse(body.brief);
      if (!brief.success) return res.status(400).json({ error: "A complete verified content brief is required" });

      const providers = await configuredProviders(supabaseAdmin);
      if (!providers.length) return res.status(503).json({ error: "No internal AI provider is configured" });
      const provider = providers[0];
      const request = { prompt: buildInternalContentPrompt(brief.data), systemMessage: INTERNAL_CONTENT_SYSTEM_PROMPT, temperature: 0.2, maxTokens: 1800, isJson: true };
      try {
        const response = await generate(provider, request);
        const draft = parseInternalContentDraft(response.text);
        const { data: log, error: logError } = await supabaseAdmin.from("ai_generation_logs").insert({
          user_id: req.user.id,
          project_id: body.businessId || null,
          feature_key: "internal_content_engine",
          provider: provider.name,
          model: provider.name === "openai" ? "gpt-5.6-luna" : "deepseek-chat",
          prompt_tokens: response.usage.promptTokens,
          output_tokens: response.usage.completionTokens,
          status: "completed",
          review_status: "draft",
          provenance: { verifiedFacts: brief.data.verifiedFacts, businessId: body.businessId || null, generatedBy: req.user.id },
        }).select("id,created_at,review_status").maybeSingle();
        if (logError) console.warn("Internal AI provenance log skipped:", logError.message);
        return res.status(201).json({ draft, generationId: log?.id || null, reviewStatus: "draft", provider: provider.name });
      } catch (error: any) {
        captureServerError(error, { requestId: req.requestId, phase: "internal_ai_content_draft" });
        return res.status(502).json({ error: "Internal content draft failed. No customer content was changed." });
      }
    },
  );

  app.get("/api/admin/ai/content-drafts", authenticate, superAdminOnly, async (req: any, res: any) => {
    const status = String(req.query.status || "draft");
    if (!["draft", "approved", "rejected", "published", "all"].includes(status)) {
      return res.status(400).json({ error: "Invalid review status" });
    }
    let query = supabaseAdmin.from("ai_generation_logs")
      .select("id,user_id,project_id,feature_key,provider,model,status,review_status,provenance,created_at")
      .in("feature_key", ["internal_content_engine", "internal_humanise_content", "internal_design_direction"])
      .order("created_at", { ascending: false })
      .limit(100);
    if (status !== "all") query = query.eq("review_status", status);
    const { data, error } = await query;
    if (error) return res.status(503).json({ error: "Content drafts are temporarily unavailable" });
    return res.json({ drafts: data || [] });
  });

  app.post(
    "/api/admin/ai/humanise-content",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "internal-ai-humanise" }),
    async (req: any, res: any) => {
      const profile = await getProfileForUser(req.user.id).catch(() => null);
      if (profile?.status !== "active" || !["super_admin", "platform_staff"].includes(profile.role)) {
        return res.status(403).json({ error: "Humanise Content is restricted to platform staff" });
      }
      const flags = await refreshLaunchFlags();
      if (!flags.internal_ai_content_engine) {
        return res.status(404).json({ error: "Internal content engine is not enabled" });
      }
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA.optional().nullable(),
        input: z.object({
          businessName: z.string().trim().min(1).max(160),
          industry: z.string().trim().min(1).max(120),
          verifiedFacts: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
          headline: z.string().trim().max(180).optional(),
          body: z.string().trim().max(4000).optional(),
          cta: z.string().trim().max(80).optional(),
        }),
      }), req, res);
      if (!body) return;
      const providers = await configuredProviders(supabaseAdmin);
      if (!providers.length) return res.status(503).json({ error: "No internal AI provider is configured" });
      const provider = providers[0];
      try {
        const request = { prompt: buildHumaniseContentPrompt(body.input), systemMessage: HUMANISE_CONTENT_SYSTEM_PROMPT, temperature: 0.15, maxTokens: 1400, isJson: true };
        const response = await generate(provider, request);
        const draft = parseHumaniseContentDraft(response.text);
        const { data: log } = await supabaseAdmin.from("ai_generation_logs").insert({
          user_id: req.user.id,
          project_id: body.businessId || null,
          feature_key: "internal_humanise_content",
          provider: provider.name,
          model: provider.name === "openai" ? "gpt-5.6-luna" : "deepseek-chat",
          prompt_tokens: response.usage.promptTokens,
          output_tokens: response.usage.completionTokens,
          status: "completed",
          review_status: "draft",
          provenance: { verifiedFacts: body.input.verifiedFacts, businessId: body.businessId || null, generatedBy: req.user.id, action: "humanise_content" },
        }).select("id,created_at,review_status").maybeSingle();
        return res.status(201).json({ draft, generationId: log?.id || null, reviewStatus: "draft", provider: provider.name });
      } catch (error: any) {
        captureServerError(error, { requestId: req.requestId, phase: "internal_ai_humanise_content" });
        return res.status(502).json({ error: "Humanise Content draft failed. No customer content was changed." });
      }
    },
  );

  app.post(
    "/api/admin/ai/design-direction",
    authenticate,
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "internal-ai-design-direction" }),
    async (req: any, res: any) => {
      const profile = await getProfileForUser(req.user.id).catch(() => null);
      if (profile?.status !== "active" || !["super_admin", "platform_staff"].includes(profile.role)) {
        return res.status(403).json({ error: "Design direction is restricted to platform staff" });
      }
      const flags = await refreshLaunchFlags();
      if (!flags.internal_ai_content_engine) return res.status(404).json({ error: "Internal AI engine is not enabled" });
      const body = validateBody(z.object({
        businessId: UUID_SCHEMA.optional().nullable(),
        input: z.object({
          industry: z.string().trim().min(1).max(120),
          businessName: z.string().trim().min(1).max(160),
          targetCustomer: z.string().trim().max(200).optional(),
          services: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
          photographyAvailable: z.boolean().optional().default(false),
          goal: z.string().trim().max(160).optional(),
        }),
      }), req, res);
      if (!body) return;
      const providers = await configuredProviders(supabaseAdmin);
      if (!providers.length) return res.status(503).json({ error: "No internal AI provider is configured" });
      const provider = providers[0];
      try {
        const request = { prompt: buildDesignDirectionPrompt(body.input), systemMessage: DESIGN_DIRECTOR_SYSTEM_PROMPT, temperature: 0.1, maxTokens: 1200, isJson: true };
        const response = await generate(provider, request);
        const direction = parseDesignDirection(response.text);
        const { data: log } = await supabaseAdmin.from("ai_generation_logs").insert({
          user_id: req.user.id,
          project_id: body.businessId || null,
          feature_key: "internal_design_direction",
          provider: provider.name,
          model: provider.name === "openai" ? "gpt-5.6-luna" : "deepseek-chat",
          prompt_tokens: response.usage.promptTokens,
          output_tokens: response.usage.completionTokens,
          status: "completed",
          review_status: "draft",
          provenance: { businessId: body.businessId || null, generatedBy: req.user.id, action: "design_direction" },
        }).select("id,created_at,review_status").maybeSingle();
        return res.status(201).json({ direction, generationId: log?.id || null, reviewStatus: "draft", provider: provider.name });
      } catch (error: any) {
        captureServerError(error, { requestId: req.requestId, phase: "internal_ai_design_direction" });
        return res.status(502).json({ error: "Design direction draft failed. No website configuration was changed." });
      }
    },
  );

  app.patch("/api/admin/ai/content-drafts/:id", authenticate, superAdminOnly, async (req: any, res: any) => {
    const id = String(req.params.id || "");
    if (!UUID_SCHEMA.safeParse(id).success) return res.status(400).json({ error: "Invalid draft" });
    const body = validateBody(z.object({ reviewStatus: z.enum(["draft", "approved", "rejected", "published"]) }), req, res);
    if (!body) return;
    if (body.reviewStatus === "published") {
      const { data: draft } = await supabaseAdmin.from("ai_generation_logs").select("provenance,review_status").eq("id", id).in("feature_key", ["internal_content_engine", "internal_humanise_content", "internal_design_direction"]).maybeSingle();
      if (!draft || draft.review_status !== "approved") return res.status(409).json({ error: "Only an approved internal draft can be published" });
    }
    const { data, error } = await supabaseAdmin.from("ai_generation_logs").update({ review_status: body.reviewStatus }).eq("id", id).in("feature_key", ["internal_content_engine", "internal_humanise_content", "internal_design_direction"]).select("id,review_status,created_at").maybeSingle();
    if (error || !data) return res.status(404).json({ error: "Draft not found" });
    return res.json({ draft: data });
  });
}
