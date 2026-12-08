import {
  BIOLAB_RELEVANT_IN_NEXUS_RE,
  appendCrossSurfaceTurnInKv,
  buildTtsPlainSummary,
  extractAndPersistConversationalLearning,
  loadBiolabUnifiedMemory,
  selectSystemPromptForSurface,
  shortModelLabel,
  stripBalancedJsonBlocksAndFences,
  userAskedForCodeOrJson,
} from "../lib/biolab-direct";
import {
  HEAVY_AUDIT_RE,
  MICRO_COUNCIL_RE,
  callCognitiveModel,
  checkAndIncrementHeavyCouncilFuse,
  checkAndIncrementMicroCouncilFuse,
  computeExactTurnCostUsd,
  isAutoRouterPreference,
  isPrivateOrPersonalQueryV14,
  recordWalletTelemetryInKv,
  runMicroCouncilTier15,
  selectSpecialistWithFailover,
  type ChatTurnMessage,
} from "../lib/cognitive";
import { logAuditLedger } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { env, data, request } = context;

  let body: Record<string, any> = {};
  try {
    const rawStr = typeof data?.rawBody === "string" && data.rawBody.length > 0
      ? data.rawBody
      : await request.text().catch(() => "");
    body = rawStr ? JSON.parse(rawStr) : {};
  } catch {
    return Response.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const incomingPrompt = String(body.question || body.prompt || body.raw_question || "").trim();
  if (!incomingPrompt) {
    return Response.json({ ok: false, error: "EMPTY_PROMPT" }, { status: 400 });
  }

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceId = "nx_" + Array.from(traceBytes).map((b) => b.toString(16).padStart(2, "0")).join("");

  const requestedPref = body.preferred_model || body.model_id;
  const isAutoMode = isAutoRouterPreference(requestedPref);
  const isIncognito = String(body.surface || "").toLowerCase() === "incognito_zero_pii";
  const isEligiblePrivate = !isIncognito && (isPrivateOrPersonalQueryV14(incomingPrompt) || Boolean(body.force_council));

  const { systemPrompt, isExploratoryNexus, includeBiolabMetricsByDefault } =
    selectSystemPromptForSurface(body.surface, body.extra_context);

  const shouldLoadBio =
    isEligiblePrivate && (includeBiolabMetricsByDefault || BIOLAB_RELEVANT_IN_NEXUS_RE.test(incomingPrompt));

  const [mem, lastStateRaw] = await Promise.all([
    loadBiolabUnifiedMemory(env, incomingPrompt, {
      fastPublicOnly: !isEligiblePrivate,
      skipBiolabTelemetry: !shouldLoadBio,
    }),
    isEligiblePrivate ? env.NEXUS_KV.get("LAST_PRIVATE_SPECIALIST_STATE") : Promise.resolve(null),
  ]);

  let lastModel: string | null = null;
  let lastAgeMs: number | null = null;
  if (lastStateRaw) {
    try {
      const st = JSON.parse(lastStateRaw);
      if (st.model_id) lastModel = st.model_id;
      if (typeof st.ts_ms === "number") lastAgeMs = Math.max(0, startedAt - st.ts_ms);
    } catch {}
  }

  const looksHeavy = isAutoMode && isEligiblePrivate && (Boolean(body.force_council) || (HEAVY_AUDIT_RE.test(incomingPrompt) && incomingPrompt.length >= 45));
  const looksMicro = isAutoMode && isEligiblePrivate && !looksHeavy && body.source !== "voice" && MICRO_COUNCIL_RE.test(incomingPrompt);

  const [heavyFuseOk, microFuseOk] = await Promise.all([
    looksHeavy ? checkAndIncrementHeavyCouncilFuse(env, 10) : Promise.resolve(true),
    looksMicro ? checkAndIncrementMicroCouncilFuse(env, 25) : Promise.resolve(true),
  ]);

  const historyArr: ChatTurnMessage[] = Array.isArray(body.history) ? body.history : [];
  const { primary, secondary, fallbacks, tier, zeroPiiFirewall, decision } =
    selectSpecialistWithFailover(mem.roster, {
      preferredModel: requestedPref,
      prompt: incomingPrompt,
      source: body.source || "text",
      lastAssistantModel: historyArr.length >= 2 ? lastModel : null,
      lastAssistantAgeMs: lastAgeMs,
      forceCouncil: body.force_council,
      heavyFuseAllowed: heavyFuseOk,
      microFuseAllowed: microFuseOk,
    });

  const effectiveZeroPii = zeroPiiFirewall || isIncognito;
  const historyBlock =
    !effectiveZeroPii && historyArr.length > 0
      ? "Riwayat Percakapan:\n" +
        historyArr.slice(-6).map((h) => `${h.role === "assistant" ? "Asisten" : "Gayuh"}: ${stripBalancedJsonBlocksAndFences(h.content, false)}`).join("\n")
      : "";

  const dynamicFooter = effectiveZeroPii
    ? "Jawab langsung inti pertanyaan secara jernih memakai sapaan 'kamu' TANPA label '(Di luar pustaka proyek)', TANPA sebut merek/model HP, dan TANPA blok JSON internal."
    : [
        isExploratoryNexus
          ? "Jawab secara tajam, hangat, dan eksploratif memakai sapaan 'kamu' TANPA sebut merek/model HP, TANPA label '(Di luar pustaka proyek)', dan TANPA blok JSON internal."
          : "Jawab langsung inti pertanyaan memakai sapaan 'kamu' TANPA sebut merek/model HP, TANPA label '(Di luar pustaka proyek)', dan TANPA blok JSON internal.",
        mem.memoryAddendum ? `[FAKTA & MEMORI PRIBADI TERSIMPAN]:\n${mem.memoryAddendum}` : "",
        shouldLoadBio && mem.distilledBiolabSummary ? `[DATA FISIOLOGI TERVERIFIKASI]:\n${mem.distilledBiolabSummary}` : "",
        body.extra_context ? `[KONTEKS TAMBAHAN]: ${body.extra_context}` : "",
        historyBlock,
      ].filter(Boolean).join("\n\n");

  const assembledUserPrompt = `${incomingPrompt}\n\n---\n${dynamicFooter}`;
  const maxOut = body.source === "voice" ? 380 : isExploratoryNexus ? 1450 : 980;

  const out =
    tier === "TIER_1_5_MICRO_COUNCIL" && secondary && !effectiveZeroPii
      ? await runMicroCouncilTier15(env, primary, secondary, systemPrompt, assembledUserPrompt, fallbacks)
      : await callCognitiveModel(env, primary, systemPrompt, assembledUserPrompt, maxOut, fallbacks);

  const allowJson = userAskedForCodeOrJson(incomingPrompt);
  const cleanAnswer = stripBalancedJsonBlocksAndFences(out.text, allowJson);
  const ttsSummary = buildTtsPlainSummary(cleanAnswer, 3);
  const latencyMs = Date.now() - startedAt;

  const primaryUsedId = out.usedModelId.split("+")[0]?.trim() || out.usedModelId;
  const turnCostUsd =
    out.turnCostUsd ??
    computeExactTurnCostUsd({
      modelId: primaryUsedId,
      totalPromptTokens: out.promptTokens,
      cachedReadTokens: out.cachedTokens,
      cacheWriteTokens: out.cacheWriteTokens,
      completionTokens: out.completionTokens,
    });

  // Non-blocking background persistence via context.waitUntil (0 ms response delay!)
  const bg = Promise.allSettled([
    recordWalletTelemetryInKv(env, {
      modelId: primaryUsedId,
      promptTokens: out.promptTokens,
      cachedTokens: out.cachedTokens,
      cacheWriteTokens: out.cacheWriteTokens,
      completionTokens: out.completionTokens,
    }),
    !effectiveZeroPii
      ? extractAndPersistConversationalLearning(env, mem.roster, incomingPrompt, cleanAnswer, traceId, body.source === "voice" ? "voice" : "text")
      : Promise.resolve(),
    !effectiveZeroPii
      ? appendCrossSurfaceTurnInKv(env, {
          userText: incomingPrompt,
          assistantText: cleanAnswer,
          usedModel: out.usedModelId,
          tier,
          surface: body.surface || (isExploratoryNexus ? "nexus_synapse" : "gayuh_health"),
        })
      : Promise.resolve(),
    logAuditLedger(env, {
      trace_id: traceId,
      lead_model: out.usedModelId,
      critic_model: tier.toLowerCase(),
      event_status: out.degradedFallback ? "DEGRADED_FALLBACK" : "OK",
      latency_ms: latencyMs,
      summary: `${shortModelLabel(out.usedModelId)} [${tier}]: ${cleanAnswer.slice(0, 100)}`,
      resolved: true,
    }),
  ]);
  if (typeof context.waitUntil === "function") context.waitUntil(bg);

  return Response.json({
    ok: true,
    version: "1.4.1",
    surface_mode: isExploratoryNexus ? "nexus_synapse_exploratory" : "gayuh_health_physiology",
    trace_id: traceId,
    answer: cleanAnswer,
    tts_summary: ttsSummary,
    lead_model: out.usedModelId,
    routed_tier: tier,
    zero_pii_firewall: effectiveZeroPii,
    routing_reasons: decision.reasons,
    badge: shortModelLabel(out.usedModelId),
    degraded_fallback: out.degradedFallback,
    prompt_tokens: out.promptTokens,
    cached_tokens: out.cachedTokens,
    cache_write_tokens: out.cacheWriteTokens || 0,
    completion_tokens: out.completionTokens,
    turn_cost_usd: turnCostUsd,
    latency_ms: latencyMs,
  });
};
