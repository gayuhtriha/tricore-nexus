import { toSpokenIndonesianTts182 } from "../humanizer-id-v182";
import { sanitizeOutboundModelId170 } from "./council-router";
import {
  detectAndroidActionIntents180,
  evaluateDeterministicMath180,
  readExternalLinksMultiPlatform180,
} from "../native-tools-v180";
import { classifyDataServerSide, inferCandidateTier, type DataClass } from "../privacy-policy";
import { callGatedProviderHttp, PrivacyGateError, safeWorkersAiRun } from "../provider-gate";
import { resolveR2Attachment160, type R2Attachment160 } from "../r2-vision-pdf-v160";
import { dec, type RuntimeCandidate, type V142Env } from "./core-types-crypto";
import {
  BIO_TOPIC_RE,
  OUTSIDE_LIB_SCRUB_RE,
  PHONE_TOKEN_SCRUB_RE,
  cleanOutput142,
  isAnthropicDailyAutoCapReached190,
  recordWalletTelemetry160,
  routeModel150,
  userAskedCode142,
} from "./wallet-and-router";
import { loadContext150 } from "./context-loader";
import { buildProviderUserContent160 } from "./provider-calls";
import { synthesizeVisualBlocks150 } from "./vault-admin-ops";
import { assembleCacheAlignedPrompts160, runChatTurn150 } from "./chat-run";

function sanitizeSpeechSentence160(s: string): string {
  return toSpokenIndonesianTts182(
    s.replace(PHONE_TOKEN_SCRUB_RE, "").replace(OUTSIDE_LIB_SCRUB_RE, "")
  );
}

function popCompletedSentences160(buffer: string, emittedCount: number): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let rem = buffer;
  while (rem.length > 0) {
    const re =
      emittedCount + sentences.length === 0
        ? /^([\s\S]{16,}?(?:[.!?](?=\s|$)|[:;\n](?=\s)))([\s\S]*)$/
        : /^([\s\S]{12,}?(?:[.!?](?=\s|$)|\n))([\s\S]*)$/;
    const m = rem.match(re);
    if (!m) break;
    const candidate = sanitizeSpeechSentence160(m[1]!);
    rem = m[2]!;
    if (candidate.length >= 2) {
      sentences.push(candidate);
    }
  }
  return { sentences, remainder: rem };
}

async function streamFromSingleCandidate160(
  cand: RuntimeCandidate,
  staticConstitutionBlock: string,
  semiStaticMemoryBioBlock: string,
  userPrompt: string,
  maxTokens: number,
  cacheKeySlug: string,
  attachment: R2Attachment160 | null,
  signal: AbortSignal | undefined,
  onChunk: (deltaText: string) => void,
  envForWorkersAi?: V142Env,
  dataClass: DataClass = "pribadi"
): Promise<{ text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null> {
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
      "chat-stream-engine:candidate"
    );
    if (!w.ok || !w.text) return null;
    onChunk(w.text);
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
      systemBlocks.push({ type: "text", text: semiStaticMemoryBioBlock, cache_control: { type: "ephemeral" } });
    }
    const modelId = sanitizeOutboundModelId170("claude", cand.model_id);
    const resp = await callGatedProviderHttp({
      env: envForWorkersAi,
      dataClass,
      provider: "claude",
      explicitTier,
      apiKey: cand.api_key,
      modelId,
      hasInlineImage,
      signal,
      purpose: "chat-stream:claude",
      body: {
        model: modelId,
        max_tokens: maxTokens,
        stream: true,
        ...(maxTokens <= 1160 ? { output_config: { effort: "low" } } : {}),
        system: systemBlocks,
        messages: [{ role: "user", content: buildProviderUserContent160("claude", userPrompt, attachment) }],
      },
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    const sseDec = new TextDecoder("utf-8");
    let sseBuf = "";
    let fullText = "";
    let inputTok = 0;
    let cacheCreateTok = 0;
    let cacheReadTok = 0;
    let outputTok = 0;
    const handleLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) return;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") return;
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.type === "message_start" && evt.message?.usage) {
          inputTok += evt.message.usage.input_tokens || 0;
          cacheCreateTok += evt.message.usage.cache_creation_input_tokens || 0;
          cacheReadTok += evt.message.usage.cache_read_input_tokens || 0;
        } else if (evt.type === "content_block_delta" && typeof evt.delta?.text === "string") {
          const dTxt = evt.delta.text;
          if (dTxt) {
            fullText += dTxt;
            onChunk(dTxt);
          }
        } else if (evt.type === "message_delta" && evt.usage) {
          outputTok = evt.usage.output_tokens || outputTok;
        }
      } catch {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        sseBuf += sseDec.decode();
        if (sseBuf.trim()) handleLine(sseBuf);
        break;
      }
      sseBuf += sseDec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        handleLine(sseBuf.slice(0, nlIdx));
        sseBuf = sseBuf.slice(nlIdx + 1);
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: inputTok + cacheCreateTok + cacheReadTok || 300,
      cachedTokens: cacheReadTok,
      completionTokens: outputTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  if (cand.provider === "openai") {
    const isSol = cand.model_id.includes("6.2");
    const combinedLeadingSystem = semiStaticMemoryBioBlock.trim()
      ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
      : staticConstitutionBlock;
    const payload: Record<string, unknown> = {
      model: sanitizeOutboundModelId170("openai", cand.model_id),
      prompt_cache_key: cacheKeySlug,
      reasoning_effort: isSol ? "low" : "none",
      max_completion_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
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
      modelId: sanitizeOutboundModelId170("openai", cand.model_id),
      hasInlineImage,
      signal,
      purpose: "chat-stream:openai",
      body: payload,
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    const sseDec = new TextDecoder("utf-8");
    let sseBuf = "";
    let fullText = "";
    let pTok = 0;
    let cTok = 0;
    let oTok = 0;
    const handleLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) return;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") return;
      try {
        const evt = JSON.parse(jsonStr);
        const dTxt = evt?.choices?.[0]?.delta?.content;
        if (typeof dTxt === "string" && dTxt.length > 0) {
          fullText += dTxt;
          onChunk(dTxt);
        }
        if (evt?.usage) {
          pTok = evt.usage.prompt_tokens || pTok;
          cTok = evt.usage.prompt_tokens_details?.cached_tokens || cTok;
          oTok = evt.usage.completion_tokens || oTok;
        }
      } catch {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        sseBuf += sseDec.decode();
        if (sseBuf.trim()) handleLine(sseBuf);
        break;
      }
      sseBuf += sseDec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        handleLine(sseBuf.slice(0, nlIdx));
        sseBuf = sseBuf.slice(nlIdx + 1);
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: pTok || 300,
      cachedTokens: cTok,
      completionTokens: oTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  if (cand.provider === "gemini") {
    const combinedSys = semiStaticMemoryBioBlock.trim()
      ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
      : staticConstitutionBlock;
    const streamGemId = sanitizeOutboundModelId170("gemini", cand.model_id);
    const resp = await callGatedProviderHttp({
      env: envForWorkersAi,
      dataClass,
      provider: "gemini",
      explicitTier,
      apiKey: cand.api_key,
      modelId: streamGemId,
      stream: true,
      hasInlineImage,
      signal,
      purpose: "chat-stream:gemini",
      body: {
        systemInstruction: { parts: [{ text: combinedSys }] },
        contents: [{ role: "user", parts: buildProviderUserContent160("gemini", userPrompt, attachment) }],
        generationConfig: { temperature: 0.45, maxOutputTokens: maxTokens },
      },
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    const sseDec = new TextDecoder("utf-8");
    let sseBuf = "";
    let fullText = "";
    let pTok = 0;
    let cTok = 0;
    let oTok = 0;
    const handleLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) return;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") return;
      try {
        const evt = JSON.parse(jsonStr);
        const chunkTxt = evt?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
        if (chunkTxt) {
          fullText += chunkTxt;
          onChunk(chunkTxt);
        }
        if (evt?.usageMetadata) {
          pTok = evt.usageMetadata.promptTokenCount || pTok;
          cTok = evt.usageMetadata.cachedContentTokenCount || cTok;
          oTok = evt.usageMetadata.candidatesTokenCount || oTok;
        }
      } catch {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        sseBuf += sseDec.decode();
        if (sseBuf.trim()) handleLine(sseBuf);
        break;
      }
      sseBuf += sseDec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        handleLine(sseBuf.slice(0, nlIdx));
        sseBuf = sseBuf.slice(nlIdx + 1);
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: pTok || 200,
      cachedTokens: cTok,
      completionTokens: oTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  return null;
}

export async function streamChatTurn160(
  env: V142Env,
  params: {
    prompt: string;
    preferredModel?: string | null;
    surface?: string | null;
    source?: "voice" | "text";
    extraContext?: string | null;
    r2Key?: string | null;
    clientLinkPreviews?: unknown;
    history?: Array<{ role: string; content: string }>;
    signal?: AbortSignal;
    onTokenDelta?: (delta: string, cleanSnapshot: string, ttfbMs: number) => void;
    onTtsSentence?: (sentence: string, index: number, isFinal: boolean, ttfbMs: number) => void;
  }
) {
  const t0 = Date.now();
  const s = String(params.surface || "").toLowerCase();
  const isHealthSurface =
    s === "gayuh_health" ||
    s === "biolab" ||
    s === "android_home_wawasan" ||
    String(params.extraContext || "").toLowerCase().includes("gayuh health");
  const isIncognito = s === "incognito_zero_pii";
  const hasClientHistory = Array.isArray(params.history) && params.history.length > 0;

  const prelimPrivate = !isIncognito;
  const [ctx, directR2Attachment, linkExtract] = await Promise.all([
    loadContext150(
      env,
      params.prompt,
      prelimPrivate,
      prelimPrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt)),
      hasClientHistory,
      params.r2Key
    ),
    resolveR2Attachment160(env.VAULT_R2, {
      r2Key: params.r2Key,
      extraContext: params.extraContext,
      prompt: params.prompt,
    }).catch(() => null),
    readExternalLinksMultiPlatform180(params.prompt, params.clientLinkPreviews).catch(() => ({ contextBlock: "", links: [] })),
  ]);

  const r2Attachment =
    directR2Attachment ||
    (ctx.dereferencedR2Key
      ? await resolveR2Attachment160(env.VAULT_R2, {
          r2Key: ctx.dereferencedR2Key,
          extraContext: params.extraContext,
          prompt: params.prompt,
        }).catch(() => null)
      : null);

  const mathVerification = evaluateDeterministicMath180(params.prompt);
  const androidActions = detectAndroidActionIntents180(params.prompt);
  const androidActionsContext =
    androidActions.length > 0
      ? `[KARTU AKSI NATIVE ANDROID SUDAH DITAMPILKAN DI LAYAR HP GAYUH (${androidActions.map((a) => `${a.type}: ${a.title} - ${a.subtitle}`).join(" | ")})]: Konfirmasi secara alami bahwa kartu tombol 1-ketuk sudah siap ditekan di bawah jawaban.`
      : "";
  const mergedExtraContextStream180 =
    [params.extraContext || "", linkExtract.contextBlock, mathVerification || "", androidActionsContext]
      .filter(Boolean)
      .join("\n\n") || null;

  const anthCapReached = await isAnthropicDailyAutoCapReached190(env);
  const dataClass = classifyDataServerSide({
    prompt: params.prompt,
    extraContext: mergedExtraContextStream180,
    hasAttachment: Boolean(r2Attachment),
    hasBioContext: Boolean(ctx.bioText),
    hasVaultContext: Boolean(ctx.staticMemoryText || ctx.dynamicMemoryText),
    clientSurface: params.surface,
  });
  const route = routeModel150(
    params.prompt,
    params.preferredModel,
    params.source,
    params.history,
    ctx.lastStickyModel,
    ctx.lastStickyAgeMs,
    Boolean(r2Attachment && (r2Attachment.kind === "image" || r2Attachment.kind === "pdf")),
    prelimPrivate || dataClass !== "umum",
    anthCapReached
  );
  const effectivePrivate = route.isPrivate || dataClass !== "umum";

  const byId = new Map(ctx.candidates.map((c) => [c.model_id, c]));
  const ordered: RuntimeCandidate[] = [];
  const pCand = byId.get(route.primaryId);
  if (pCand && !(effectivePrivate && pCand.provider === "gemini")) ordered.push(pCand);
  if (route.tier === "TIER_0_GEMINI_FREE" && byId.has("workers-llama-70b") && !ordered.some((o) => o.model_id === "workers-llama-70b")) {
    ordered.push(byId.get("workers-llama-70b")!);
  }
  for (const c of ctx.candidates) {
    if (effectivePrivate && c.provider === "gemini") continue;
    if ((c.model_id === "claude-sonnet-5-5" || c.model_id === "gpt-6.2-sol") && c.model_id !== route.primaryId) continue;
    if (!ordered.some((o) => o.model_id === c.model_id)) ordered.push(c);
  }

  const { staticConstitutionBlock, semiStaticMemoryBioBlock, dynamicUserTurn, cacheKeySlug } =
    assembleCacheAlignedPrompts160({
      prompt: params.prompt,
      source: params.source,
      isHealthSurface,
      effectivePrivate: effectivePrivate && !isIncognito,
      staticMemoryText: ctx.staticMemoryText,
      dynamicMemoryText: ctx.dynamicMemoryText,
      bioText: ctx.bioText,
      extraContext: mergedExtraContextStream180,
      history: params.history,
    });

  const allowCode = userAskedCode142(params.prompt);
  const wantsHeavy161 = allowCode || route.primaryId === "claude-sonnet-5-5" || route.primaryId === "gpt-6.2-sol";
  const maxOut = params.source === "voice" ? 1150 : wantsHeavy161 ? 2600 : isHealthSurface ? 1450 : 1850;

  let ttfbMs = 0;
  let runningRaw = "";
  let sentenceBuf = "";
  let sentenceIdx = 0;

  const handleChunk = (delta: string) => {
    if (!ttfbMs) ttfbMs = Date.now() - t0;
    runningRaw += delta;
    const snapClean = cleanOutput142(runningRaw, allowCode);
    params.onTokenDelta?.(delta, snapClean, ttfbMs);

    sentenceBuf += delta;
    const popped = popCompletedSentences160(sentenceBuf, sentenceIdx);
    sentenceBuf = popped.remainder;
    for (const sent of popped.sentences) {
      params.onTtsSentence?.(sent, sentenceIdx++, false, ttfbMs);
    }
  };

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  for (const cand of ordered) {
    if (params.signal?.aborted) {
      throw new Error("BARGE_IN_ABORTED");
    }
    try {
      runningRaw = "";
      sentenceBuf = "";
      res = await streamFromSingleCandidate160(
        cand,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        maxOut,
        cacheKeySlug,
        r2Attachment,
        params.signal,
        handleChunk,
        env,
        dataClass
      );
      if (res) break;
    } catch (err: any) {
      if (err instanceof PrivacyGateError) continue;
      if (params.signal?.aborted || err?.name === "AbortError") {
        throw new Error("BARGE_IN_ABORTED");
      }
      if (runningRaw.length > 0) break;
    }
  }

  if (!res) {
    if (params.signal?.aborted) throw new Error("BARGE_IN_ABORTED");
    const fallbackOut = await runChatTurn150(env, {
      prompt: params.prompt,
      preferredModel: params.preferredModel,
      surface: params.surface,
      source: params.source,
      extraContext: params.extraContext,
      r2Key: params.r2Key || ctx.dereferencedR2Key,
      clientLinkPreviews: params.clientLinkPreviews,
      history: params.history,
    });
    if (!ttfbMs) ttfbMs = Date.now() - t0;
    params.onTokenDelta?.(fallbackOut.answer, fallbackOut.answer, ttfbMs);
    if (fallbackOut.tts_summary) {
      params.onTtsSentence?.(fallbackOut.tts_summary, 0, true, ttfbMs);
    }
    return { ...fallbackOut, ttfb_ms: ttfbMs };
  }

  const tailSentence = sanitizeSpeechSentence160(sentenceBuf);
  if (tailSentence.length >= 2) {
    params.onTtsSentence?.(tailSentence, sentenceIdx++, true, ttfbMs || Date.now() - t0);
  } else if (sentenceIdx === 0) {
    const fallbackSpeech = sanitizeSpeechSentence160(res.text).slice(0, 320);
    if (fallbackSpeech) params.onTtsSentence?.(fallbackSpeech, 0, true, ttfbMs || Date.now() - t0);
  }

  await recordWalletTelemetry160(env, res.usedModelId, res.promptTokens, res.cachedTokens, res.completionTokens);

  const clean = cleanOutput142(res.text, allowCode);
  const tts = toSpokenIndonesianTts182(clean).slice(0, 550);
  const visualBlocks = synthesizeVisualBlocks150(clean);
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "2.0.0",
    surface_mode: isHealthSurface ? "gayuh_health_physiology" : "nexus_synapse_exploratory",
    answer: clean,
    tts_summary: tts,
    visual_blocks: visualBlocks,
    android_actions: androidActions,
    links_read: linkExtract.links.map((l) => ({ url: l.url, platform: l.platform, label: l.title, method: l.source_method })),
    lead_model: res.usedModelId,
    routed_tier: route.tier,
    zero_pii_firewall: !effectivePrivate,
    r2_attachment_used: r2Attachment
      ? {
          r2_key: r2Attachment.r2Key,
          kind: r2Attachment.kind,
          mime_type: r2Attachment.mimeType,
          size_bytes: r2Attachment.sizeBytes,
          dereferenced_from_history: !directR2Attachment && Boolean(ctx.dereferencedR2Key),
        }
      : null,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    ttfb_ms: ttfbMs || latencyMs,
    latency_ms: latencyMs,
  };
}
