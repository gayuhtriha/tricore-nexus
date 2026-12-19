import { wrapUntrustedDocument161 } from "./council-heuristics";
import { sanitizeOutboundModelId170 } from "./council-router";
import { inferCandidateTier, type DataClass } from "../privacy-policy";
import { callGatedProviderHttp, PrivacyGateError, safeWorkersAiRun } from "../provider-gate";
import type { R2Attachment160 } from "../r2-vision-pdf-v160";
import type { RuntimeCandidate, V142Env } from "./core-types-crypto";

export function buildProviderUserContent160(
  provider: "claude" | "openai" | "gemini",
  userPrompt: string,
  attachment?: R2Attachment160 | null,
  envForWorkersAi?: V142Env
): any {
  if (!attachment) {
    return provider === "gemini" ? [{ text: userPrompt }] : userPrompt;
  }

  const augmentedPrompt =
    attachment.kind === "pdf" && attachment.extractedText
      ? `${wrapUntrustedDocument161(
          attachment.r2Key,
          attachment.extractedText,
          `PDF ${attachment.pageCount || 1} halaman${attachment.title ? ` · ${attachment.title}` : ""}`
        )}\n\n${userPrompt}`
      : attachment.kind === "text" && attachment.extractedText
      ? `${wrapUntrustedDocument161(attachment.r2Key, attachment.extractedText, "Berkas Teks R2")}\n\n${userPrompt}`
      : userPrompt;

  if (provider === "claude") {
    const blocks: any[] = [];
    if (attachment.kind === "image" && attachment.base64) {
      blocks.push({
        type: "image",
        source: { type: "base64", media_type: attachment.mimeType, data: attachment.base64 },
      });
    } else if (attachment.kind === "pdf" && attachment.base64) {
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: attachment.base64 },
      });
    }
    blocks.push({ type: "text", text: augmentedPrompt });
    return blocks;
  }

  if (provider === "openai") {
    if (attachment.kind === "image" && attachment.base64) {
      return [
        { type: "text", text: augmentedPrompt },
        {
          type: "image_url",
          image_url: { url: `data:${attachment.mimeType};base64,${attachment.base64}`, detail: "high" },
        },
      ];
    }
    return augmentedPrompt;
  }

  // Gemini parts
  const parts: any[] = [];
  if (attachment.kind === "image" && attachment.base64) {
    parts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.base64 } });
  }
  parts.push({ text: augmentedPrompt });
  return parts;
}

export async function callOneModel142(
  cand: RuntimeCandidate,
  staticConstitutionBlock: string,
  semiStaticMemoryBioBlock: string,
  userPrompt: string,
  maxTokens: number,
  cacheKeySlug = "nexus-synapse-v160",
  attachment?: R2Attachment160 | null,
  envForWorkersAi?: V142Env,
  dataClass: DataClass = "pribadi"
): Promise<{ text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null> {
  try {
    if ((cand.provider as string) === "workers_ai" || cand.model_id === "workers-llama-70b") {
      const combinedSys = semiStaticMemoryBioBlock.trim()
        ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
        : staticConstitutionBlock;
      const w = await safeWorkersAiRun(
        envForWorkersAi || {},
        {
          messages: [
            { role: "system", content: combinedSys },
            { role: "user", content: userPrompt },
          ],
          max_tokens: Math.min(maxTokens, 1600),
          temperature: 0.42,
        },
        "provider-calls:callOneModel142"
      );
      if (!w.ok || !w.text) return null;
      return {
        text: w.text,
        usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        promptTokens: Math.round((combinedSys.length + userPrompt.length) / 4),
        cachedTokens: 0,
        completionTokens: Math.max(20, Math.round(w.text.length / 4)),
      };
    }

    const explicitTier = inferCandidateTier(cand);
    const hasInlineImage = Boolean(attachment?.kind === "image" && attachment.base64);

    if (cand.provider === "claude") {
      const systemBlocks: Array<Record<string, unknown>> = [
        { type: "text", text: staticConstitutionBlock, cache_control: { type: "ephemeral" } },
      ];
      if (semiStaticMemoryBioBlock.trim()) {
        systemBlocks.push({
          type: "text",
          text: semiStaticMemoryBioBlock,
          cache_control: { type: "ephemeral" },
        });
      }
      const modelId = sanitizeOutboundModelId170("claude", cand.model_id);
      let resp: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        resp = await callGatedProviderHttp({
          env: envForWorkersAi,
          dataClass,
          provider: "claude",
          explicitTier,
          apiKey: cand.api_key,
          modelId,
          hasInlineImage,
          purpose: "callOneModel142:claude",
          body: {
            model: modelId,
            max_tokens: maxTokens,
            ...(maxTokens <= 1160 ? { output_config: { effort: "low" } } : {}),
            system: systemBlocks,
            messages: [{ role: "user", content: buildProviderUserContent160("claude", userPrompt, attachment) }],
          },
        });
        if (resp.ok || (resp.status !== 429 && resp.status !== 500 && resp.status !== 529)) break;
        await new Promise((r) => setTimeout(r, 320));
      }
      if (!resp || !resp.ok) return null;
      const d: any = await resp.json();
      const out = (d.content || []).filter((b: any) => b && typeof b.text === "string").map((b: any) => b.text).join("\n").trim();
      if (!out) return null;
      const u = d.usage || {};
      const cached = u.cache_read_input_tokens || 0;
      const pTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + cached;
      return { text: out, usedModelId: cand.model_id, promptTokens: pTok || 300, cachedTokens: cached, completionTokens: u.output_tokens || 120 };
    }

    if (cand.provider === "openai") {
      const isSol = cand.model_id.includes("6.2");
      const combinedLeadingSystem = semiStaticMemoryBioBlock.trim()
        ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
        : staticConstitutionBlock;
      const modelId = sanitizeOutboundModelId170("openai", cand.model_id);
      const payload: Record<string, unknown> = {
        model: modelId,
        prompt_cache_key: cacheKeySlug,
        reasoning_effort: isSol ? "low" : "none",
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: combinedLeadingSystem },
          { role: "user", content: buildProviderUserContent160("openai", userPrompt, attachment) },
        ],
      };
      if (!isSol) payload.temperature = 0.52;
      const resp = await callGatedProviderHttp({
        env: envForWorkersAi,
        dataClass,
        provider: "openai",
        explicitTier,
        apiKey: cand.api_key,
        modelId,
        hasInlineImage,
        purpose: "callOneModel142:openai",
        body: payload,
      });
      if (!resp.ok) return null;
      const d: any = await resp.json();
      const out = d?.choices?.[0]?.message?.content?.trim() || "";
      if (!out) return null;
      return {
        text: out,
        usedModelId: cand.model_id,
        promptTokens: d.usage?.prompt_tokens || 300,
        cachedTokens: d.usage?.prompt_tokens_details?.cached_tokens || 0,
        completionTokens: d.usage?.completion_tokens || 120,
      };
    }

    if (cand.provider === "gemini") {
      const combinedSys = semiStaticMemoryBioBlock.trim()
        ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
        : staticConstitutionBlock;
      const gemChain = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
      for (const gm of gemChain) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12_000);
        try {
          const resp = await callGatedProviderHttp({
            env: envForWorkersAi,
            dataClass,
            provider: "gemini",
            explicitTier,
            apiKey: cand.api_key,
            modelId: gm,
            hasInlineImage,
            signal: ctrl.signal,
            purpose: "callOneModel142:gemini",
            body: {
              systemInstruction: { parts: [{ text: combinedSys }] },
              contents: [{ role: "user", parts: buildProviderUserContent160("gemini", userPrompt, attachment) }],
              generationConfig: { temperature: 0.45, maxOutputTokens: maxTokens },
            },
          });
          if (!resp.ok) continue;
          const d: any = await resp.json();
          const out = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("\n").trim() || "";
          if (!out) continue;
          return {
            text: out,
            usedModelId: cand.model_id,
            promptTokens: d.usageMetadata?.promptTokenCount || 200,
            cachedTokens: d.usageMetadata?.cachedContentTokenCount || 0,
            completionTokens: d.usageMetadata?.candidatesTokenCount || 90,
          };
        } catch (err) {
          if (err instanceof PrivacyGateError) return null;
          continue;
        } finally {
          clearTimeout(timer);
        }
      }
      return null;
    }
  } catch (err) {
    if (err instanceof PrivacyGateError) return null;
    return null;
  }
  return null;
}
