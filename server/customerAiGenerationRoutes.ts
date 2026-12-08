import { resolveAiSecret } from "./runtimeAiSecrets.js";
import type { Express } from "express";
import { z } from "zod";
import { callOpenAI } from "../src/lib/ai-providers.js";
import { captureServerError } from "./observability.js";
import { queryCurrentAiSubscription } from "./aiEntitlement.js";

type Dependencies = {
  app: Express;
  authenticate: any;
  aiAccessGuard: any;
  rateLimit: (options: { windowMs: number; max: number; keyPrefix: string; key?: (req: any) => string }) => any;
  getClientIp: (req: any) => string;
  validateBody: any;
  uuidSchema: z.ZodTypeAny;
  supabaseAdmin: any;
  getProfileForUser: (userId: string) => Promise<any>;
  assertBusinessAccess: (userId: string, businessId: string) => Promise<any>;
  handleAccessError: (res: any, error: unknown) => any;
  getFallbackSynthesis: (context: any) => any;
};

export function registerCustomerAiGenerationRoutes({
  app,
  authenticate,
  aiAccessGuard,
  rateLimit,
  getClientIp,
  validateBody,
  uuidSchema,
  supabaseAdmin,
  getProfileForUser,
  assertBusinessAccess,
  handleAccessError,
  getFallbackSynthesis,
}: Dependencies) {
  const generate = async (req: any, res: any) => {
    const aiGenerateBody = validateBody(
      z.object({
        project_id: uuidSchema.optional().nullable(),
        website_id: uuidSchema.optional().nullable(),
        request_id: uuidSchema,
        feature_key: z.string().trim().min(1).max(80),
        input: z.any(),
      }),
      req,
      res,
    );
    if (!aiGenerateBody) return;

    const { project_id, website_id, request_id, feature_key, input } = aiGenerateBody;
    const userId = req.user.id;

    // Helper to determine if we should fallback (Permanent Fix for missing keys or limits)
    const isSynthesis = feature_key === "website_draft" || feature_key === "synthesis" || feature_key === "generate_website";
    const shouldFallback = isSynthesis || feature_key === "copy" || feature_key === "rewrite_section";

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error("[Config Error] SUPABASE_SERVICE_ROLE_KEY is missing");
      return res.status(500).json({ 
        error: "AI service temporarily unavailable" 
      });
    }

    try {
      if(website_id){
        if(!project_id||process.env.MULTI_SITE_DRAFT_LIFECYCLE!=="true")return res.status(403).json({error:"Website-specific AI is not enabled."});
        const profile=await getProfileForUser(userId);
        if(profile?.status!=="active"||(profile.role!=="super_admin"&&(profile.role!=="business_admin"||profile.business_id!==project_id)))return res.status(403).json({error:"Website administrator access required."});
        const {data:site,error:siteError}=await supabaseAdmin.from("websites").select("id").eq("id",website_id).eq("business_id",project_id).eq("status","draft").eq("is_internal_pilot",false).is("archived_at",null).maybeSingle();
        if(siteError)return res.status(503).json({error:"Website access verification unavailable."});
        if(!site)return res.status(404).json({error:"Draft website not found."});
      }
      // 1. Get Feature Config
      const { data: feature, error: featureError } = await supabaseAdmin
        .from("ai_feature_costs")
        .select("*")
        .eq("feature_key", feature_key)
        .eq("is_active", true)
        .single();

      if (featureError || !feature) {
        return res.status(400).json({ error: "Feature not found or inactive" });
      }

      if (project_id) {
        try {
          await assertBusinessAccess(userId, project_id);
        } catch (accessError) {
          return handleAccessError(res, accessError);
        }
      }

      const { data: subscription, error: subError } = await queryCurrentAiSubscription(supabaseAdmin, userId, new Date(), "slug");

      if (subError) {
        return res.status(503).json({ error: "Failed to verify subscription status" });
      }

      const planSlug = (subscription as any)?.plans?.slug || "starter";
      const { data: route, error: routeError } = await supabaseAdmin
        .from("ai_model_routes")
        .select("*")
        .eq("feature_key", feature_key)
        .eq("plan_slug", planSlug)
        .eq("is_active", true)
        .maybeSingle();

      if (routeError) {
        return res.status(503).json({ error: "Failed to resolve AI model route" });
      }

      const isUsableKey = (value: unknown) => {
        if (typeof value !== "string") return false;
        const key = value.trim();
        const upper = key.toUpperCase();
        return key.length >= 10
          && !["UNDEFINED", "NULL", "YOUR_API_KEY", "PLACEHOLDER"].includes(upper)
          && !/TODO|EXAMPLE|PLACEHOLDER|YOUR_|^MY_|^GEMINI_/.test(upper);
      };
      const firstUsableKey = (...values: unknown[]) =>
        values.find(isUsableKey)?.toString().trim() || "";

      const providerKeys: Record<string, string> = {
        openai: firstUsableKey(await resolveAiSecret(supabaseAdmin, "OPENAI_API_KEY")),
      };
      const fallbackModels: Record<string, string> = {
        openai: "gpt-5.6-luna",
      };

      // Bennie Studio uses OpenAI for authenticated AI work. Public free previews
      // deliberately do not call any paid model.
      const selectedProvider = "openai";
      let selectedModel = String(route?.provider || "").toLowerCase() === "openai" && route?.model
        ? route.model
        : String(feature.default_provider || "").toLowerCase() === "openai" && feature.default_model
          ? feature.default_model
          : fallbackModels.openai;
      const apiKey = providerKeys.openai || "";

      if (!apiKey) {
        if (shouldFallback) {
          return res.json({
            output: isSynthesis
              ? getFallbackSynthesis(input?.context)
              : (feature_key === "copy"
                ? (input?.prompt?.substring(0, 50) + "..." || "High-quality professional content.")
                : "Alternative professional content generated."),
            fallback: true,
            warning: "AI_PROVIDER_UNAVAILABLE",
          });
        }
        return res.status(503).json({ error: "AI provider is not configured. No credits were charged." });
      }

      const temperature = route?.temperature ?? 0.2;
      const maxTokens = route?.max_output_tokens ?? 4096;
      const isChatGPTRequired = selectedProvider === "openai";

      // Validate and deduct atomically only after a usable provider has been resolved.
      
      let deductionResult: any = null;
      if (req.aiInternal) {
        deductionResult = { success: true, credits_charged: 0, internal: true };
      }
      const { data: rpcResult, error: deductionError } = req.aiInternal ? { data: null, error: null }
        : req.aiJobLease ? await supabaseAdmin.rpc("debit_customer_ai_request", {
          p_id: req.aiJobLease.id, p_lease: req.aiJobLease.token,
        }) : await supabaseAdmin.rpc("validate_and_deduct_credits", {
        p_user_id: userId,
        p_feature_key: feature_key,
        p_is_chatgpt: isChatGPTRequired,
        p_request_id: request_id,
      });

      if (deductionError) {
        captureServerError(deductionError, {
          requestId: req.requestId,
          userId,
          featureKey: feature_key,
          phase: "ai_credit_deduction",
        });
        return res.status(503).json({
          error: "AI_CREDIT_CHECK_UNAVAILABLE",
          message: "AI-assisted editing could not be verified right now. No allowance was used. Please retry shortly.",
        });
      }

      if (!req.aiInternal) deductionResult = rpcResult;
      if (!deductionResult) {
        captureServerError(new Error("AI credit deduction returned no result"), {
          requestId: req.requestId,
          userId,
          featureKey: feature_key,
        });
        return res.status(503).json({
          error: "AI_CREDIT_CHECK_INVALID",
          message: "AI usage could not be verified right now. No credits were charged. Please retry shortly.",
        });
      }

      if (!deductionResult.internal && deductionResult.success === true
        && (Number(deductionResult.credits_charged || 0) <= 0
          || !uuidSchema.safeParse(deductionResult.debit_id).success)) {
        captureServerError(new Error("AI credit deduction returned no charge or debit reference"), {
          requestId: req.requestId,
          userId,
          featureKey: feature_key,
          deductionResult,
        });
        return res.status(503).json({
          error: "AI_CREDIT_CHECK_INVALID",
          message: "AI usage could not be verified right now. No credits were charged. Please retry shortly.",
        });
      }

      if (!deductionResult?.success) {
        if (deductionResult.error === "AI_REQUEST_ALREADY_PROCESSED") {
          return res.status(409).json({
            error: "AI_REQUEST_ALREADY_PROCESSED",
            message: "This AI request has already been charged. The earlier result may still finish; wait before starting another generation to avoid a second charge.",
          });
        }
        // Fallback for specific features if limit reached or premium restricted
        if (shouldFallback) {
          console.warn(`[AI] Restriction reached for ${feature_key} (Error: ${deductionResult.error}), serving fallback for user ${userId}`);
          return res.json({ 
            output: isSynthesis ? getFallbackSynthesis(input?.context) : (feature_key === "copy" ? (input?.prompt?.substring(0, 50) + "..." || "High-quality professional content.") : "Alternative professional content generated."),
            fallback: true,
            warning: deductionResult.error
          });
        }

        return res.status(402).json({ 
          error: deductionResult.error,
          message: deductionResult.error === "INSUFFICIENT_CREDITS" 
            ? "This plan's AI-assisted editing allowance has been reached. Use a managed update request or try again after it resets."
            : deductionResult.error === "DAILY_LIMIT_EXCEEDED"
            ? "Today's AI-assisted editing allowance has been reached. Try again tomorrow or use a managed update request."
            : deductionResult.error === "CHATGPT_NOT_ALLOWED"
            ? "This editing action is not included in the current plan. Use a managed update request or contact support."
            : "Action blocked by usage limits."
        });
      }

      const refundDeduction = async () => {
        if (deductionResult.internal) return true;
        const { data: refundResult, error: refundError } = await supabaseAdmin.rpc("refund_ai_credits", {
          p_user_id: userId,
          p_feature_key: feature_key,
          p_is_chatgpt: isChatGPTRequired,
          p_debit_id: deductionResult.debit_id,
        });
        if (refundError || !refundResult?.success) {
          captureServerError(refundError || new Error("AI refund returned no result"), {
            requestId: req.requestId,
            userId,
            featureKey: feature_key,
            phase: "ai_credit_refund",
          });
          return false;
        }
        deductionResult.credits_remaining = refundResult.credits_remaining;
        return true;
      };

      // Execute the resolved AI request.
      let aiResponse;
      try {
        const aiRequest = {
          prompt: typeof input === "string" ? input : (input?.prompt || JSON.stringify(input)),
          systemMessage: (typeof input === "object" ? input?.systemMessage : null) || feature.system_message || "You are a helpful AI assistant.",
          temperature,
          maxTokens,
          isJson: input?.isJson ?? true
        };

        // Preserve time for the debit-linked refund before the 60-second serverless limit.
        // Do not silently retry a paid generation with an ambiguous provider outcome.
        aiResponse = await callOpenAI(apiKey, aiRequest, selectedModel, { timeout: 35_000, maxRetries: 0 });
        if (!aiResponse.text?.trim()) throw new Error("AI_EMPTY_OUTPUT");
      } catch (aiError: any) {
        const refunded = await refundDeduction();
        await supabaseAdmin.from("ai_generation_logs").insert({
          user_id: userId,
          project_id,
          ...(website_id?{website_id}:{}),
          feature_key,
          provider: selectedProvider,
          model: selectedModel,
          credits_charged: refunded ? 0 : deductionResult.credits_charged,
          status: "failed",
          provenance: { request_id, debit_id: deductionResult.debit_id || null, credits_refunded: refunded },
          error_message: String(aiError?.message || "AI provider failure").slice(0, 1000),
        });
        if (shouldFallback) {
          return res.json({ 
            output: feature_key === "copy" ? (input?.prompt?.substring(0, 50) + "..." || "High-quality professional content.") : getFallbackSynthesis(input?.context),
            fallback: true,
            credits_refunded: refunded,
          });
        }
        captureServerError(aiError, {
          requestId: req.requestId,
          userId,
          featureKey: feature_key,
          provider: selectedProvider,
          model: selectedModel,
        });
        return res.status(502).json({
          error: refunded
            ? "AI generation failed. Credits were refunded."
            : "AI generation failed and the automatic refund needs attention.",
        });
      }

      const result = {
        success: true,
        provider: selectedProvider,
        model: selectedModel,
        feature_key,
        credits_charged: deductionResult.credits_charged,
        credits_remaining: deductionResult.credits_remaining,
        output: aiResponse.text
      };
      if (req.aiJobLease) {
        const { data: settlement, error: settlementError } = await supabaseAdmin.rpc("settle_customer_ai_request", {
          p_id: req.aiJobLease.id, p_lease: req.aiJobLease.token, p_success: true, p_result: result, p_error: null,
        });
        if (settlementError || settlement?.status !== "completed") {
          return res.status(503).json({ error: "AI result persistence requires reconciliation." });
        }
      }

      if (project_id) {
        const { error: usageSyncError } = await supabaseAdmin.rpc("increment_ai_usage", {
          biz_id: project_id,
          amount: deductionResult.credits_charged,
          use_case_name: feature_key,
          model_name: selectedModel,
        });
        if (usageSyncError) {
          captureServerError(usageSyncError, {
            requestId: req.requestId,
            userId,
            projectId: project_id,
            phase: "business_ai_usage_sync",
          });
        }
      }

      await supabaseAdmin.from("ai_generation_logs").insert({
        user_id: userId,
        project_id,
        ...(website_id?{website_id}:{}),
        feature_key,
        provider: selectedProvider,
        model: selectedModel,
        prompt_tokens: aiResponse.usage.promptTokens,
        output_tokens: aiResponse.usage.completionTokens,
        estimated_cost_usd:
          selectedProvider === "openai" && selectedModel === "gpt-5.6-luna"
            ? ((aiResponse.usage.promptTokens * 0.20) + (aiResponse.usage.completionTokens * 1.20)) / 1_000_000
            : null,
        credits_charged: deductionResult.credits_charged,
        status: "success",
        provenance: { request_id, debit_id: deductionResult.debit_id || null }
      });

      res.json(result);


    } catch (err: any) {
      console.error("AI generate route error:", err);
      res.status(500).json({ 
        error: "Internal server error during AI generation"
      });
    }
  };
  app.post(
    "/api/ai/generate",
    authenticate,
    aiAccessGuard,
    rateLimit({
      windowMs: 60 * 1000,
      max: 30,
      keyPrefix: "ai-generate",
      key: (req) => req.user?.id || getClientIp(req),
    }),
    generate,
  );
  return generate;
}
