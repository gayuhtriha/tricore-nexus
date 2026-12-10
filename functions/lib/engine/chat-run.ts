import { toSpokenIndonesianTts182 } from "../humanizer-id-v182";
import {
  SYSTEM_SELF_MANIFEST_V161,
  formatCurrentWibContext161,
  isSystemArchitectureSelfQuery161,
} from "../cognitive";
import {
  detectAndroidActionIntents180,
  evaluateDeterministicMath180,
  readExternalLinksMultiPlatform180,
  type AndroidActionCard180,
  type ExtractedLinkSummary180,
} from "../native-tools-v180";
import { isAllowedPublicR2Key160, resolveR2Attachment160 } from "../r2-vision-pdf-v160";
import { type RuntimeCandidate, type SpecialistId, type SynapseVisualBlock150, type V142Env } from "./core-types-crypto";
import {
  BIO_TOPIC_RE,
  GAYUH_HEALTH_SYSTEM_150,
  NEXUS_EXPLORATORY_SYSTEM_150,
  OUTSIDE_LIB_SCRUB_RE,
  PHONE_TOKEN_SCRUB_RE,
  cleanOutput142,
  isAnthropicDailyAutoCapReached190,
  recordWalletTelemetry160,
  routeModel150,
  userAskedCode142,
} from "./wallet-and-router";
import { loadContext150 } from "./context-loader";
import { callOneModel142 } from "./provider-calls";
import { synthesizeVisualBlocks150 } from "./vault-admin-ops";

export function assembleCacheAlignedPrompts160(params: {
  prompt: string;
  source?: string;
  isHealthSurface: boolean;
  effectivePrivate: boolean;
  staticMemoryText: string;
  dynamicMemoryText: string;
  bioText: string;
  extraContext?: string | null;
  history?: Array<{ role: string; content: string }>;
}): {
  staticConstitutionBlock: string;
  semiStaticMemoryBioBlock: string;
  dynamicUserTurn: string;
  cacheKeySlug: string;
} {
  const staticConstitutionBlock = params.isHealthSurface ? GAYUH_HEALTH_SYSTEM_150 : NEXUS_EXPLORATORY_SYSTEM_150;
  const cacheKeySlug = params.isHealthSurface
    ? params.effectivePrivate
      ? "gayuh-health-priv-v160"
      : "gayuh-health-pub-v160"
    : params.effectivePrivate
    ? "nexus-synapse-priv-v160"
    : "nexus-synapse-pub-v160";

  const semiStaticMemoryBioBlock = !params.effectivePrivate
    ? ""
    : [
        params.staticMemoryText
          ? `[MEMORI VEKTOR GLOBAL TERVALIDASI (BERLAKU LINTAS SEMUA MODEL, THREAD & APLIKASI)]:\n${params.staticMemoryText}`
          : "",
        params.bioText ? `[DATA FISIOLOGI GAYUH HEALTH HARIAN & LONGITUDINAL]:\n${params.bioText}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

  const hasClientHistory = Array.isArray(params.history) && params.history.length > 0;
  const histLines =
    params.effectivePrivate && hasClientHistory
      ? "Riwayat Percakapan Sesi Ini:\n" +
        params.history!
          .slice(-6)
          .map((h) => `${h.role === "assistant" ? "Asisten" : "Gayuh"}: ${cleanOutput142(h.content, false)}`)
          .join("\n")
      : "";

  const autoSelfManifest = isSystemArchitectureSelfQuery161(params.prompt) ? SYSTEM_SELF_MANIFEST_V161 : "";
  const dynamicParts = [
    `[WAKTU SISTEM SAAT INI (ZONA WIB)]: ${formatCurrentWibContext161()}`,
    params.source === "voice" ? "[MODE SUARA LANGSUNG SYNAPSE LIVE]: Jawab dalam 2–4 kalimat lisan Bahasa Indonesia yang utuh, hangat, mengalir alami tanpa simbol markdown/tabel, dan selalu akhiri kalimat sampai tuntas." : "",
    autoSelfManifest,
    params.effectivePrivate && params.dynamicMemoryText ? params.dynamicMemoryText : "",
    params.extraContext ? `[KONTEKS TAMBAHAN GILIRAN INI]:\n${params.extraContext}` : "",
    histLines,
    params.prompt,
  ].filter(Boolean);

  return {
    staticConstitutionBlock,
    semiStaticMemoryBioBlock,
    dynamicUserTurn: dynamicParts.join("\n\n"),
    cacheKeySlug,
  };
}

export async function runChatTurn150(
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

  const attachmentPromise = resolveR2Attachment160(env.VAULT_R2, {
    r2Key: params.r2Key,
    extraContext: params.extraContext,
    prompt: params.prompt,
  }).catch(() => null);

  const prelimPrivate = !isIncognito;
  const needBio = prelimPrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt));

  const [ctx, r2Attachment, linkExtract] = await Promise.all([
    loadContext150(env, params.prompt, prelimPrivate, needBio, hasClientHistory),
    attachmentPromise,
    readExternalLinksMultiPlatform180(params.prompt, params.clientLinkPreviews).catch(() => ({ contextBlock: "", links: [] })),
  ]);
  const mathVerification = evaluateDeterministicMath180(params.prompt);
  const androidActions = detectAndroidActionIntents180(params.prompt);
  const androidActionsContext =
    androidActions.length > 0
      ? `[KARTU AKSI NATIVE ANDROID SUDAH DITAMPILKAN DI LAYAR HP GAYUH (${androidActions.map((a) => `${a.type}: ${a.title} - ${a.subtitle}`).join(" | ")})]: Konfirmasi dengan hangat dan ringkas bahwa kartu tombol 1-ketuk sudah siap ditekan di bawah jawaban ini.`
      : "";
  const mergedExtraContext180 =
    [params.extraContext || "", linkExtract.contextBlock, mathVerification || "", androidActionsContext]
      .filter(Boolean)
      .join("\n\n") || null;

  const anthCapReached = await isAnthropicDailyAutoCapReached190(env);
  const route = routeModel150(
    params.prompt,
    params.preferredModel,
    params.source,
    params.history,
    ctx.lastStickyModel,
    ctx.lastStickyAgeMs,
    Boolean(r2Attachment && (r2Attachment.kind === "image" || r2Attachment.kind === "pdf")),
    prelimPrivate,
    anthCapReached
  );
  const effectivePrivate = route.isPrivate && !isIncognito;

  const isScannedVisualPdf161 =
    r2Attachment?.kind === "pdf" && (!r2Attachment.extractedText || r2Attachment.extractedText.trim().length < 35);
  const effectivePrimaryId161: SpecialistId =
    isScannedVisualPdf161 && route.primaryId.startsWith("gpt-") ? "claude-haiku-5-5" : route.primaryId;

  const byId = new Map(ctx.candidates.map((c) => [c.model_id, c]));
  const ordered: RuntimeCandidate[] = [];
  const pCand = byId.get(effectivePrimaryId161);
  if (pCand) ordered.push(pCand);
  if (route.tier === "TIER_0_GEMINI_FREE" && byId.has("workers-llama-70b") && !ordered.some((o) => o.model_id === "workers-llama-70b")) {
    ordered.push(byId.get("workers-llama-70b")!);
  }
  for (const c of ctx.candidates) {
    if (effectivePrivate && c.provider === "gemini") continue;
    if (c.model_id === "claude-sonnet-5-5" && effectivePrimaryId161 !== "claude-sonnet-5-5") continue;
    if (!ordered.some((o) => o.model_id === c.model_id)) ordered.push(c);
  }

  const { staticConstitutionBlock, semiStaticMemoryBioBlock, dynamicUserTurn, cacheKeySlug } =
    assembleCacheAlignedPrompts160({
      prompt: params.prompt,
      source: params.source,
      isHealthSurface,
      effectivePrivate,
      staticMemoryText: ctx.staticMemoryText,
      dynamicMemoryText: ctx.dynamicMemoryText,
      bioText: ctx.bioText,
      extraContext: mergedExtraContext180,
      history: params.history,
    });

  const wantsCode161 = userAskedCode142(params.prompt) || route.primaryId === "claude-sonnet-5-5" || route.primaryId === "gpt-6.2-sol";
  const maxOut = params.source === "voice" ? 1150 : wantsCode161 ? 2600 : isHealthSurface ? 1450 : 1850;

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  if (route.tier === "TIER_1_5_MICRO_COUNCIL" && route.secondaryId && byId.has(route.primaryId) && byId.has(route.secondaryId)) {
    const [r1, r2] = await Promise.all([
      callOneModel142(
        byId.get(route.primaryId)!,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        1250,
        cacheKeySlug,
        r2Attachment
      ),
      callOneModel142(
        byId.get(route.secondaryId)!,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        `${dynamicUserTurn}\n\n[PERSPEKTIF KUANTITATIF]: Berikan 3 poin verifikasi angka/trade-off ringkas (<100 kata).`,
        340,
        cacheKeySlug,
        r2Attachment
      ),
    ]);
    if (r1 && r2) {
      res = {
        text: `${r1.text}\n\n**Perspektif Silang (${r2.usedModelId}):**\n${r2.text}`,
        usedModelId: `${r1.usedModelId} + ${r2.usedModelId}`,
        promptTokens: r1.promptTokens + r2.promptTokens,
        cachedTokens: r1.cachedTokens + r2.cachedTokens,
        completionTokens: r1.completionTokens + r2.completionTokens,
      };
    } else {
      res = r1 || r2;
    }
  }

  if (!res) {
    for (const cand of ordered) {
      res = await callOneModel142(
        cand,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        maxOut,
        cacheKeySlug,
        r2Attachment,
        env
      );
      if (res) break;
    }
  }

  if (!res) {
    const fallbackPrompt =
      r2Attachment?.extractedText
        ? `[LAMPIRAN R2 (${r2Attachment.r2Key})]:\n${r2Attachment.extractedText}\n\n${dynamicUserTurn}`
        : dynamicUserTurn;
    const w: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`.trim() },
        { role: "user", content: fallbackPrompt },
      ],
      max_tokens: maxOut,
      temperature: 0.4,
    });
    res = {
      text: String(w?.response || w?.choices?.[0]?.message?.content || "Siap membantu."),
      usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      promptTokens: 280,
      cachedTokens: 0,
      completionTokens: 100,
    };
  }

  await recordWalletTelemetry160(env, res.usedModelId, res.promptTokens, res.cachedTokens, res.completionTokens);

  const allowCode = userAskedCode142(params.prompt);
  let clean = cleanOutput142(res.text, allowCode);
  if (/PARAMETER\s*\|\s*NILAI_DAN_SATUAN\s*\|\s*RENTANG_RUJUKAN/i.test(params.prompt) && !/TIDAK_ADA_ANGKA_LAB/i.test(clean)) {
    clean = clean
      .split(/\r?\n/)
      .map((ln) => ln.trim().replace(/^\|\s*/, "").replace(/\s*\|$/, "").trim())
      .filter((ln) => ln && !/^[\s\-:|]+$/.test(ln) && !/^PARAMETER\s*\|/i.test(ln))
      .join("\n")
      .trim() || clean;
  }
  const tts = toSpokenIndonesianTts182(clean).slice(0, 550);
  const visualBlocks = synthesizeVisualBlocks150(clean);
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "1.8.0",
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
      ? { r2_key: r2Attachment.r2Key, kind: r2Attachment.kind, mime_type: r2Attachment.mimeType, size_bytes: r2Attachment.sizeBytes }
      : null,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    latency_ms: latencyMs,
  };
}

/* =========================================================================
   TRUE UPSTREAM SSE STREAMING ENGINE FOR WSS /v1/biolab-live & /v1/chat-stream
   (SRV-BUG-04 & SRV-FEAT-02: stream:true, incremental TOKEN_DELTA, <650ms
   TTS_SENTENCE boundary detector, and instant AbortSignal BARGE_IN!)
   ========================================================================= */
