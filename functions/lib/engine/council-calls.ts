import { inferCandidateTier, type DataClass } from "../privacy-policy";
import { callGatedProviderHttp, PrivacyGateError, safeWorkersAiRun } from "../provider-gate";
import type { R2Attachment160 } from "../r2-vision-pdf-v160";
import { sbUpdate } from "../supabase";
import type { Env } from "../types";
import { wrapUntrustedDocument161 } from "./council-heuristics";
import { sanitizeOutboundModelId170, type ScoredRuntimeModel } from "./council-router";

function detectTierFromRateLimit(limitTokens: number): "FREE" | "HYBRID_CREDITS" | "PRO_SCALE" {
  if (limitTokens >= 400_000) return "PRO_SCALE";
  if (limitTokens >= 80_000) return "HYBRID_CREDITS";
  return "FREE";
}

async function recordProviderRateState(
  env: Env,
  provider: string,
  headers: Headers,
  httpStatus: number
): Promise<void> {
  if (provider === "workers_ai") return;
  try {
    if (httpStatus === 429 || httpStatus === 402 || httpStatus === 503) {
      const cooldownIso = new Date(Date.now() + 30_000).toISOString();
      await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
        cooldown_until: cooldownIso,
        updated_at: new Date().toISOString(),
      });
      return;
    }
    const rawLimit =
      headers.get("x-ratelimit-limit-tokens") ||
      headers.get("anthropic-ratelimit-tokens-limit");
    const rawRem =
      headers.get("x-ratelimit-remaining-tokens") ||
      headers.get("anthropic-ratelimit-tokens-remaining");
    if (rawLimit) {
      const tpm = parseInt(rawLimit, 10);
      const rem = rawRem ? parseInt(rawRem, 10) : tpm;
      if (Number.isFinite(tpm) && tpm > 0) {
        await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
          detected_tier: detectTierFromRateLimit(tpm),
          tpm_limit: tpm,
          remaining_tokens: Number.isFinite(rem) ? rem : tpm,
          cooldown_until: null,
          updated_at: new Date().toISOString(),
        });
      }
    }
  } catch {}
}

async function logHttpErrorSafely(provider: string, modelId: string, resp: Response): Promise<void> {
  const errJson = (await resp.json().catch(() => null)) as any;
  const errType = String(errJson?.error?.type || "http_error").slice(0, 48);
  const errMsg = String(errJson?.error?.message || "").slice(0, 120);
  console.warn(`[cognitive:${provider}] HTTP ${resp.status} (${modelId}): ${errType} ${errMsg}`);
}

async function trySingleFrontierCall161(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  augmentedUserPrompt: string,
  maxTokens: number,
  attachment?: R2Attachment160 | null,
  jsonMode = false,
  dataClass: DataClass = "pribadi",
  claudeEffort?: "low" | "medium" | "high"
): Promise<{
  text: string;
  usedModelId: string;
  promptTokens: number;
  cachedTokens: number;
  completionTokens: number;
} | null> {
  if (!model.api_key || model.provider === "workers_ai") return null;

  const explicitTier = inferCandidateTier(model);
  const hasInlineImage = Boolean(attachment?.kind === "image" && attachment.base64);

  try {
    if (model.provider === "gemini") {
      const tryGeminiModel = async (mId: string): Promise<Response> => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 14_000);
        try {
          const parts: any[] = [];
          if (attachment?.kind === "image" && attachment.base64) {
            parts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.base64 } });
          }
          parts.push({ text: augmentedUserPrompt });

          const genCfg: Record<string, unknown> = {
            temperature: 0.25,
            maxOutputTokens: maxTokens,
          };
          if (jsonMode) genCfg.responseMimeType = "application/json";

          return await callGatedProviderHttp({
            env,
            dataClass,
            provider: "gemini",
            explicitTier,
            apiKey: model.api_key!,
            modelId: mId,
            hasInlineImage,
            signal: ctrl.signal,
            purpose: "cognitive:gemini",
            body: {
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts }],
              generationConfig: genCfg,
            },
          });
        } finally {
          clearTimeout(timer);
        }
      };

      const chain = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
      let resp: Response | null = null;
      for (const candId of chain) {
        resp = await tryGeminiModel(candId);
        if (resp.ok) break;
      }
      if (!resp || !resp.ok) {
        if (resp) await recordProviderRateState(env, "gemini", resp.headers, resp.status);
        return null;
      }
      await recordProviderRateState(env, "gemini", resp.headers, 200);
      const data = (await resp.json()) as any;
      const out =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p.text || "")
          .join("\n")
          .trim() || "";
      if (!out) return null;
      return {
        text: out,
        usedModelId: model.model_id.startsWith("gemini-") ? model.model_id : "gemini-3.5-flash-lite",
        promptTokens: data?.usageMetadata?.promptTokenCount || 250,
        cachedTokens: data?.usageMetadata?.cachedContentTokenCount || 0,
        completionTokens: data?.usageMetadata?.candidatesTokenCount || 120,
      };
    }

    if (model.provider === "claude") {
      const userContent: any[] = [];
      if (attachment?.kind === "image" && attachment.base64) {
        userContent.push({
          type: "image",
          source: { type: "base64", media_type: attachment.mimeType, data: attachment.base64 },
        });
      } else if (attachment?.kind === "pdf" && attachment.base64) {
        userContent.push({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: attachment.base64 },
        });
      }
      userContent.push({ type: "text", text: augmentedUserPrompt });

      // Only attach cache_control when systemPrompt meets Anthropic's >= 1,024-token threshold
      const sysField =
        systemPrompt.length >= 4200
          ? [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }]
          : systemPrompt;

      const claudeModelId = sanitizeOutboundModelId170("claude", model.model_id);
      const effectiveEffort = claudeEffort ?? (maxTokens <= 1160 ? "low" : undefined);
      let resp: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        resp = await callGatedProviderHttp({
          env,
          dataClass,
          provider: "claude",
          explicitTier,
          apiKey: model.api_key,
          modelId: claudeModelId,
          hasInlineImage,
          purpose: "cognitive:claude",
          body: {
            model: claudeModelId,
            max_tokens: Math.max(maxTokens, 1024),
            ...(effectiveEffort ? { output_config: { effort: effectiveEffort } } : {}),
            system: sysField,
            messages: [{ role: "user", content: userContent }],
          },
        });
        if (resp.ok || (resp.status !== 429 && resp.status !== 500 && resp.status !== 529)) break;
        await new Promise((r) => setTimeout(r, 1100));
      }
      if (!resp) return null;
      await recordProviderRateState(env, "claude", resp.headers, resp.status);
      if (!resp.ok) {
        await logHttpErrorSafely("claude", claudeModelId, resp);
        return null;
      }
      const data = (await resp.json()) as any;
      const out =
        (data?.content || [])
          .filter((c: any) => c && typeof c.text === "string")
          .map((c: any) => c.text)
          .join("\n")
          .trim() || "";
      if (!out) {
        const blockTypes = Array.isArray(data?.content)
          ? data.content.map((c: any) => String(c?.type || "unknown")).join(",")
          : "none";
        console.warn(`[cognitive:claude] empty output (${claudeModelId}): stop_reason=${String(data?.stop_reason || "unknown")} blocks=${blockTypes}`);
        return null;
      }
      const u = data?.usage || {};
      if (data?.stop_reason === "max_tokens") {
        console.warn(`[cognitive:claude] truncated output (${claudeModelId}): stop_reason=max_tokens out_tokens=${u.output_tokens || 0} max=${Math.max(maxTokens, 1024)}`);
      }
      const cached = u.cache_read_input_tokens || 0;
      const pTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + cached;
      return {
        text: out,
        usedModelId: model.model_id,
        promptTokens: pTok || 350,
        cachedTokens: cached,
        completionTokens: u.output_tokens || 160,
      };
    }

    if (model.provider === "openai" || model.provider === "openrouter_fallback") {
      const isSol = model.model_id.includes("6.2");
      const userContent: any =
        attachment?.kind === "image" && attachment.base64
          ? [
              { type: "text", text: augmentedUserPrompt },
              {
                type: "image_url",
                image_url: {
                  url: `data:${attachment.mimeType};base64,${attachment.base64}`,
                  detail: "high",
                },
              },
            ]
          : augmentedUserPrompt;

      const safeOpenAiId = sanitizeOutboundModelId170("openai", model.model_id);
      const payload: Record<string, unknown> = {
        model: safeOpenAiId,
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      };
      if (model.provider === "openai") {
        payload.prompt_cache_key = jsonMode ? "nexus-council-lead-v161" : "nexus-council-critic-v161";
        payload.reasoning_effort = isSol ? "low" : "none";
      }
      if (jsonMode) {
        payload.response_format = { type: "json_object" };
      }
      if (!isSol) {
        payload.temperature = 0.25;
      }

      let resp: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        resp = await callGatedProviderHttp({
          env,
          dataClass,
          provider: model.provider,
          explicitTier,
          apiKey: model.api_key,
          modelId: safeOpenAiId,
          hasInlineImage,
          purpose: `cognitive:${model.provider}`,
          body: payload,
        });
        if (resp.ok || (resp.status !== 429 && resp.status !== 500 && resp.status !== 503)) break;
        await new Promise((r) => setTimeout(r, 320));
      }
      if (!resp) return null;
      await recordProviderRateState(env, model.provider, resp.headers, resp.status);
      if (!resp.ok) {
        await logHttpErrorSafely(model.provider, safeOpenAiId, resp);
        return null;
      }
      const data = (await resp.json()) as any;
      const out = data?.choices?.[0]?.message?.content?.trim() || "";
      if (!out) {
        const finishReason = String(data?.choices?.[0]?.finish_reason || "unknown").slice(0, 32);
        console.warn(`[cognitive:${model.provider}] empty output (${safeOpenAiId}): finish_reason=${finishReason}`);
        return null;
      }
      if (String(data?.choices?.[0]?.finish_reason || "") === "length") {
        console.warn(`[cognitive:${model.provider}] truncated output (${safeOpenAiId}): finish_reason=length max=${maxTokens}`);
      }
      return {
        text: out,
        usedModelId: model.model_id,
        promptTokens: data?.usage?.prompt_tokens || 350,
        cachedTokens: data?.usage?.prompt_tokens_details?.cached_tokens || 0,
        completionTokens: data?.usage?.completion_tokens || 140,
      };
    }
  } catch (err) {
    if (err instanceof PrivacyGateError) return null;
    return null;
  }
  return null;
}

export async function callCognitiveModel(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 1600,
  attachment?: R2Attachment160 | null,
  opts?: {
    jsonMode?: boolean;
    fallbackModels?: ScoredRuntimeModel[];
    dataClass?: DataClass;
    claudeEffort?: "low" | "medium" | "high";
  }
): Promise<{
  text: string;
  usedModelId: string;
  degradedFallback: boolean;
  promptTokens: number;
  cachedTokens: number;
  completionTokens: number;
}> {
  const augmentedUserPrompt =
    attachment?.kind === "pdf" && attachment.extractedText
      ? `${wrapUntrustedDocument161(
          attachment.r2Key,
          attachment.extractedText,
          `PDF ${attachment.pageCount || 1} halaman`
        )}\n\n${userPrompt}`
      : attachment?.kind === "text" && attachment.extractedText
      ? `${wrapUntrustedDocument161(attachment.r2Key, attachment.extractedText, "Berkas Teks R2")}\n\n${userPrompt}`
      : userPrompt;

  const dataClass: DataClass = opts?.dataClass ?? (attachment ? "lampiran" : "pribadi");
  const isCandidateAllowed = (cand: ScoredRuntimeModel) =>
    dataClass === "umum" || cand.provider === "workers_ai" || inferCandidateTier(cand) === "PAID";
  const chain: ScoredRuntimeModel[] = [model, ...(opts?.fallbackModels || [])].filter(isCandidateAllowed);
  for (const cand of chain) {
    const out = await trySingleFrontierCall161(
      env,
      cand,
      systemPrompt,
      augmentedUserPrompt,
      maxTokens,
      attachment,
      Boolean(opts?.jsonMode),
      dataClass,
      opts?.claudeEffort
    );
    if (out) {
      return {
        ...out,
        degradedFallback: false,
      };
    }
  }

  const w = await safeWorkersAiRun(
    env,
    {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: augmentedUserPrompt },
      ],
      max_tokens: maxTokens,
      temperature: 0.25,
    },
    "cognitive:callCognitiveModel"
  );
  return {
    text: w.ok ? w.text : "Layanan AI sementara sedang padat. Coba ulangi beberapa saat lagi.",
    usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    degradedFallback: model.provider !== "workers_ai",
    promptTokens: 320,
    cachedTokens: 0,
    completionTokens: 140,
  };
}
