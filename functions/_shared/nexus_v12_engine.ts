/**
 * Tri-Core Nexus Architecture v1.2 — Specialist Router, Pure Static Prefix Cache,
 * <2ms Deterministic Memory Gatekeeper, Low-Effort Thinking Guard, & Zero-Logger TTS Streamer.
 *
 * Target Operasi: Saldo prabayar $10.00 ($5 Anthropic + $5 OpenAI) + Gemini Free Tier
 * bertahan penuh 12 bulan (~14.600+ interaksi/tahun) dengan 0 kebocoran privasi MCU/QRIS.
 */

export type MemoryGatePolicy =
  | "SKIP_EPHEMERAL"
  | "RECALL_ONLY"
  | "COMMIT_VAULT"
  | "CONVERSATIONAL_OVERRIDE";

export type SpecialistTier =
  | "TIER_0_GEMINI_FREE"
  | "TIER_1A_HAIKU_NARRATIVE"
  | "TIER_1B_LUNA_STRUCTURED"
  | "TIER_2_HEAVY_COUNCIL";

export interface RoutingDecisionV12 {
  tier: SpecialistTier;
  leadModel: string;
  criticModel: string | null;
  memoryPolicy: MemoryGatePolicy;
  enableAnthropicCache: boolean;
  openAiCacheKey: string;
  reasoningEffort: "none" | "low" | "medium";
  useSearchGrounding: boolean;
}

/**
 * Pure Static System Prefix (~1,220 tokens when combined with CORE_DNA).
 * CRITICAL RULE: ZERO timestamps, ZERO trace_id, ZERO daily Garmin numbers, ZERO dynamic RAG here!
 * Clears 512-token cache minimum on `claude-haiku-5-5` and 1,024-token minimum on `gpt-6-luna` / `claude-sonnet-5-5`.
 */
export const PURE_STATIC_SYSTEM_CONTRACT_V12 = `
# TRI-CORE NEXUS v1.2 — KONTRAK INTI ASISTEN PRIBADI & KESEHATAN (STATIC CACHE PREFIX)

## 1. Identitas, Nada Bicara, & Bahasa
- Kamu adalah partner diskusi pribadi, asisten rekayasa sistem, dan analis fisiologi olahraga untuk Gayuh.
- Gunakan Bahasa Indonesia yang hangat, cerdas, tajam, dan mengalir alami dengan sapaan "kamu" (jangan gunakan "Anda" yang kaku dan jangan pernah memperkenalkan diri sebagai robot atau "Saya adalah 3-CORTEX").
- Langsung jawab inti pertanyaan di kalimat pertama tanpa basa-basi pembuka atau pengulangan pertanyaan.
- DILARANG KERAS menulis blok \`logger {...}\`, JSON telemetri internal, tag \`[Trace: ...]\`, atau melampirkan rekap data kesehatan lengkap yang tidak diminta di akhir jawaban.

## 2. Disiplin Modality Mirroring (Suara vs Teks)
- Bila konteks menandakan mode SUARA (voice): jawab ringkas dalam 2 hingga 4 kalimat lisan yang enak didengar (di bawah 60 kata), tanpa daftar bernomor panjang dan tanpa simbol Markdown bintang ganda (**).
- Bila konteks menandakan mode TEKS biasa: jawab proporsional dalam Markdown bersih yang rapi; gunakan poin atau tabel ringkas hanya jika membandingkan beberapa opsi atau angka.
- Gunakan skema JSON kartu berlapis HANYA apabila diminta secara eksplisit oleh endpoint sintesis kartu mendalam.

## 3. Peta Entitas Konteks Statis (7 Domain Permanen)
1. \`biolab-telemetry\`: Fisiologi Garmin Forerunner 965 (HRV malam, RHR, arsitektur tidur Deep/REM/Ringan, beban latihan PMC CTL/ATL/TSB, ACWR, efisiensi lari & sesi tenis malam, cuaca Purwokerto, serta rekam Lab/MCU).
2. \`engineering-architecture\`: Arsitektur sistem serverless Cloudflare Pages/Workers/KV/R2, Supabase PostgreSQL pgvector, aplikasi Android Kotlin Jetpack Compose, serta otomasi pipeline Python/Colab.
3. \`finance-ledger\`: Pencatatan nominal Rupiah, pengeluaran QRIS/invoice, evaluasi efisiensi biaya API dan langganan infrastruktur.
4. \`creative-production\`: Produksi konten visual, naskah cerita, desain UI/UX Liquid Pearl, dan eksperimen media.
5. \`experiments-n1\`: Uji mandiri kebiasaan harian (N=1), manajemen jam tidur sirkadian, nutrisi, dan pemulihan.
6. \`knowledge-synthesis\`: Riset ilmiah, bedah jurnal fisiologi olahraga, perbandingan teknologi, dan pengambilan keputusan objektif.
7. \`personal-ops\`: Jadwal harian, prioritas kerja fokus, pengingat, dan catatan konteks hidup.

## 4. Prinsip Kejujuran Data & Konteks Fisik Pasif
- Jangan pernah mengarang angka biometrik, hasil lab MCU, riwayat jurnal, atau nominal transaksi yang tidak ada di konteks pesan pengguna.
- Apabila hari tertentu menandakan jam tangan tidak dipakai tidur (off-wrist), perlakukan secara jujur sebagai jam lepas tanpa menyimpulkan pengguna kurang tidur.
- Apabila indikator kesiapan fisik sedang rendah atau beban latihan tinggi, berikan saran yang empatik dan realistis tanpa pernah memblokir atau menolak perintah kerja eksplisit pengguna.
`.trim();

export const LOCKED_TIER3_MODELS = new Set([
  "claude-opus-5-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-mythos-5-2",
  "gpt-6.2-astra",
  "gpt-6-astra"
]);

export function sanitizeAndUpgradeModelIdV12(rawModelId?: string | null): string {
  if (!rawModelId) return "claude-haiku-5-5";
  const m = rawModelId.trim().toLowerCase();
  if (LOCKED_TIER3_MODELS.has(m)) return "claude-sonnet-5-5";
  if (m === "gemini-2.5-flash" || m === "gemini-2.5-flash-lite") return "gemini-3.5-flash-lite";
  if (m === "gemini-2.5-pro") return "claude-sonnet-5-5";
  if (m.includes("llama")) return "claude-haiku-5-5";
  return rawModelId.trim();
}

/**
 * <2ms Deterministic Code Gatekeeper (Replaces slow 800ms LLM Phase-1 hop on 85%+ of turns!).
 */
export function classifyMemoryGateDeterministic(
  prompt: string,
  hasMediaAttachment: boolean = false
): MemoryGatePolicy {
  if (hasMediaAttachment) return "COMMIT_VAULT";
  const q = (prompt || "").trim().toLowerCase();

  if (/\b(lupakan|hapus catatan|batalkan catatan|jangan simpan yang tadi|ralat catatan)\b/.test(q)) {
    return "CONVERSATIONAL_OVERRIDE";
  }
  if (/\b(simpan|catat|ingat ini|masukkan ke jurnal|rekam keputusan|tolong diingat)\b/.test(q)) {
    return "COMMIT_VAULT";
  }
  if (/\b(berapa|kapan|rekap|riwayat|histori|kemarin|minggu lalu|bulan lalu|total pengeluaran|jurnal saya|catatan saya|mcu|hrv|rhr|tidur| kesiapan|tsb|acwr)\b/.test(q)) {
    return "RECALL_ONLY";
  }
  return "SKIP_EPHEMERAL";
}

/**
 * Specialist Routing (80 / 15 / 5) — Strictly No Round-Robin within active sessions!
 * Protects sensitive health/MCU/QRIS data from Free-Tier training by routing private data & images to `gpt-6-luna` / `claude-haiku-5-5`.
 */
export function routeSpecialistV12(opts: {
  prompt: string;
  source?: "voice" | "text" | "file";
  hasMedia?: boolean;
  forceCouncil?: boolean;
  preferredModel?: string | null;
  lastSessionModel?: string | null;
  conversationTurnCount?: number;
}): RoutingDecisionV12 {
  const q = (opts.prompt || "").trim().toLowerCase();
  const memPolicy = classifyMemoryGateDeterministic(opts.prompt, Boolean(opts.hasMedia));

  // 1. Explicit Tier-2 Heavyweight Council (5%)
  if (opts.forceCouncil) {
    return {
      tier: "TIER_2_HEAVY_COUNCIL",
      leadModel: "claude-sonnet-5-5",
      criticModel: "gpt-6.2-sol",
      memoryPolicy: memPolicy === "SKIP_EPHEMERAL" ? "COMMIT_VAULT" : memPolicy,
      enableAnthropicCache: true,
      openAiCacheKey: "nexus-core-v12",
      reasoningEffort: "medium",
      useSearchGrounding: false
    };
  }

  // 2. Explicit valid client override (if not locked Tier 3)
  if (opts.preferredModel && !LOCKED_TIER3_MODELS.has(opts.preferredModel.toLowerCase())) {
    const cleanPref = sanitizeAndUpgradeModelIdV12(opts.preferredModel);
    return {
      tier: cleanPref.startsWith("gpt-") ? "TIER_1B_LUNA_STRUCTURED" : (cleanPref.startsWith("gemini-") ? "TIER_0_GEMINI_FREE" : "TIER_1A_HAIKU_NARRATIVE"),
      leadModel: cleanPref,
      criticModel: null,
      memoryPolicy: memPolicy,
      enableAnthropicCache: (opts.conversationTurnCount || 0) >= 1 || opts.source === "voice",
      openAiCacheKey: "nexus-core-v12",
      reasoningEffort: "low",
      useSearchGrounding: false
    };
  }

  // 3. Sticky Vendor Rule: Keep same specialist during active multi-turn conversation so Prompt Cache stays warm!
  if (opts.lastSessionModel && (opts.conversationTurnCount || 0) >= 1) {
    const sticky = sanitizeAndUpgradeModelIdV12(opts.lastSessionModel);
    if (sticky === "claude-haiku-5-5" || sticky === "gpt-6-luna") {
      return {
        tier: sticky === "gpt-6-luna" ? "TIER_1B_LUNA_STRUCTURED" : "TIER_1A_HAIKU_NARRATIVE",
        leadModel: sticky,
        criticModel: null,
        memoryPolicy: memPolicy,
        enableAnthropicCache: true,
        openAiCacheKey: "nexus-core-v12",
        reasoningEffort: opts.source === "voice" ? "none" : "low",
        useSearchGrounding: false
      };
    }
  }

  // 4. Sensitive Media (MCU Lab PDF / QRIS Receipt) or Numeric/JSON/Biometric Extraction -> GPT-6 Luna (Zero-Training + 30m Cache TTL!)
  const isStructuredOrPrivateData =
    Boolean(opts.hasMedia) ||
    memPolicy === "RECALL_ONLY" ||
    memPolicy === "COMMIT_VAULT" ||
    /\b(json|sql|rupiah|rp|qris|struk|mcu|lab|kolesterol|hba1c|hrv|rhr|trimp|acwr|ctl|atl|pace|hitung)\b/.test(q);

  if (isStructuredOrPrivateData) {
    return {
      tier: "TIER_1B_LUNA_STRUCTURED",
      leadModel: "gpt-6-luna",
      criticModel: null,
      memoryPolicy: memPolicy,
      enableAnthropicCache: false,
      openAiCacheKey: "nexus-core-v12",
      reasoningEffort: opts.source === "voice" ? "none" : "low",
      useSearchGrounding: false
    };
  }

  // 5. Pure Non-Sensitive General Knowledge / Web News -> Tier 0 Gemini 3.5 Flash-Lite ($0.00 Free Tier)
  const isGeneralPublicLookup =
    memPolicy === "SKIP_EPHEMERAL" &&
    opts.source !== "voice" &&
    /\b(berita|cuaca hari ini|apa itu|siapa|cari di internet|terbaru|harga pasar|definisi)\b/.test(q);

  if (isGeneralPublicLookup) {
    return {
      tier: "TIER_0_GEMINI_FREE",
      leadModel: "gemini-3.5-flash-lite",
      criticModel: null,
      memoryPolicy: "SKIP_EPHEMERAL",
      enableAnthropicCache: false,
      openAiCacheKey: "nexus-core-v12",
      reasoningEffort: "none",
      useSearchGrounding: true
    };
  }

  // 6. Voice & Natural Discussion Specialist -> Claude Haiku 5.5 (`output_config: { effort: "low" }`)
  return {
    tier: "TIER_1A_HAIKU_NARRATIVE",
    leadModel: "claude-haiku-5-5",
    criticModel: null,
    memoryPolicy: memPolicy,
    enableAnthropicCache: (opts.conversationTurnCount || 0) >= 1 || opts.source === "voice",
    openAiCacheKey: "nexus-core-v12",
    reasoningEffort: "low",
    useSearchGrounding: false
  };
}

/**
 * Appends all dynamic variables strictly to the LAST user message so the System Prefix hash never mutates!
 */
export function buildCacheSafeUserPayload(opts: {
  userQuestion: string;
  source?: "voice" | "text" | "file";
  biolabKvSummary?: string | null;
  ragSnippets?: string | null;
  wibTimestamp?: string | null;
}): string {
  const parts: string[] = [opts.userQuestion.trim()];
  const ctxLines: string[] = [];
  if (opts.source === "voice") {
    ctxLines.push("Modality: SUARA_LIVE (jawab 2-4 kalimat lisan ringkas <60 kata, tanpa simbol ** dan tanpa JSON).");
  }
  if (opts.wibTimestamp) ctxLines.push(`Waktu lokal: ${opts.wibTimestamp}`);
  if (opts.biolabKvSummary) ctxLines.push(`Konteks Fisiologi Pasif (gunakan hanya bila relevan): ${opts.biolabKvSummary}`);
  if (opts.ragSnippets) ctxLines.push(`Memori Terkait:\n${opts.ragSnippets}`);

  if (ctxLines.length > 0) {
    parts.push(`\n---\n[Konteks Dinamis Giliran Ini]\n${ctxLines.join("\n")}`);
  }
  return parts.join("\n");
}

/**
 * Safe Anthropic Messages Payload Builder (Dec 2026 API spec):
 * - Uses `output_config: { effort: "low" }` to prevent hidden Adaptive Thinking output-token burn!
 * - Extracts only `type === "text"` blocks so initial `thinking` blocks never cause blank answers!
 */
export function buildAnthropicRequestV12(opts: {
  model: string;
  staticSystemText: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  enableEphemeralCache: boolean;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
}) {
  const systemBlock: Record<string, unknown> = {
    type: "text",
    text: opts.staticSystemText
  };
  if (opts.enableEphemeralCache) {
    systemBlock.cache_control = { type: "ephemeral" };
  }
  return {
    model: opts.model,
    max_tokens: opts.maxTokens || 900,
    output_config: { effort: opts.effort },
    system: [systemBlock],
    messages: opts.messages
  };
}

export function extractAnthropicTextSafe(respJson: any): string {
  const blocks = Array.isArray(respJson?.content) ? respJson.content : [];
  return blocks
    .filter((b: any) => b && b.type === "text" && typeof b.text === "string")
    .map((b: any) => b.text)
    .join("\n")
    .trim();
}

/**
 * Safe OpenAI GPT-6 Luna / Sol Payload Builder (Dec 2026 API spec):
 * - Attaches `prompt_cache_key: "nexus-core-v12"` (30m TTL).
 * - Sets `reasoning_effort` ("none" | "low") and omits `temperature` whenever `reasoning_effort !== "none"` to prevent HTTP 400!
 */
export function buildOpenAiRequestV12(opts: {
  model: string;
  staticSystemText: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  reasoningEffort: "none" | "low" | "medium";
  cacheKey?: string;
  maxTokens?: number;
}) {
  const payload: Record<string, unknown> = {
    model: opts.model,
    prompt_cache_key: opts.cacheKey || "nexus-core-v12",
    reasoning_effort: opts.reasoningEffort,
    max_completion_tokens: opts.maxTokens || 900,
    messages: [
      { role: "system", content: opts.staticSystemText },
      ...opts.messages
    ]
  };
  if (opts.reasoningEffort === "none") {
    payload.temperature = 0.5;
  }
  return payload;
}

/**
 * Zero-Dependency O(n) Deterministic JSON Healer (<1ms, <50KB RAM inside 128MB Cloudflare Workers).
 * Repairs truncated quotes/brackets without paid LLM retries!
 */
export function healTruncatedJsonDeterministic(raw: string): string {
  let s = (raw || "").trim();
  if (!s) return "{}";
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const firstBrace = s.search(/[\[{]/);
  if (firstBrace > 0) s = s.slice(firstBrace);

  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === "{") stack.push("}");
      else if (ch === "[") stack.push("]");
      else if ((ch === "}" || ch === "]") && stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  if (inString) s += '"';
  s = s.replace(/,\s*$/, "");
  while (stack.length > 0) {
    s += stack.pop();
  }
  return s;
}

/**
 * Zero-Logger Stream & Indonesian TTS Sanitizer
 */
export function containsLoggerOrTelemetryFragment(chunk: string): boolean {
  if (!chunk) return false;
  const t = chunk.trim();
  return (
    /\blogger\s*\{/i.test(t) ||
    (/["']event["']\s*:\s*["']/i.test(t) && /["'](?:timestamp|description|data)["']\s*:/i.test(t)) ||
    /^\d{3,6}(?:Z|[+-]\d{2}:\d{2})["']?\s*,\s*["']data["']\s*:/i.test(t) ||
    /["']data["']\s*:\s*\{\s*["'](?:hrv|rhr|readiness)["']\s*:/i.test(t)
  );
}

export function stripLoggerJsonAndArtifacts(rawText: string): {
  cleanText: string;
  loggerPayload: string | null;
} {
  if (!rawText) return { cleanText: "", loggerPayload: null };
  let text = rawText;
  let captured: string | null = null;

  const loggerMatch = text.match(/\blogger\s*\{[\s\S]*$/i);
  if (loggerMatch && loggerMatch.index !== undefined) {
    captured = loggerMatch[0];
    text = text.slice(0, loggerMatch.index);
  }
  const rawJsonTail = text.match(/\{\s*["']event["']\s*:[\s\S]*$/i);
  if (rawJsonTail && rawJsonTail.index !== undefined) {
    captured = captured || rawJsonTail[0];
    text = text.slice(0, rawJsonTail.index);
  }
  const splitIsoTail = text.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[\s\S]*["']data["']\s*:\s*\{[\s\S]*$/i);
  if (splitIsoTail && splitIsoTail.index !== undefined) {
    text = text.slice(0, splitIsoTail.index);
  }

  text = text
    .replace(/```json[\s\S]*?logger[\s\S]*?```/gi, "")
    .replace(/\[Trace:[^\]]*\]/gi, "")
    .trim();

  return { cleanText: text, loggerPayload: captured };
}

export function toNaturalIndonesianTtsPlain(sentence: string): string {
  if (!sentence || containsLoggerOrTelemetryFragment(sentence)) return "";
  const { cleanText } = stripLoggerJsonAndArtifacts(sentence);
  if (!cleanText || containsLoggerOrTelemetryFragment(cleanText)) return "";
  return cleanText
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitNaturalTtsSentences(fullOrPartialText: string): string[] {
  const { cleanText } = stripLoggerJsonAndArtifacts(fullOrPartialText);
  if (!cleanText) return [];
  return cleanText
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ"“•\-])|\n+/g)
    .map((s) => toNaturalIndonesianTtsPlain(s))
    .filter((s) => s.length >= 2);
}

/**
 * Exact Micro-Cost Calculator for `system_audit_ledger` ($10 Annual Budget Tracker)
 */
export function computeExactTurnCostUsdV12(opts: {
  modelId: string;
  uncachedInputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens?: number;
  outputTokens: number;
}): number {
  const m = (opts.modelId || "").toLowerCase();
  let inRate = 0.10;
  let cacheReadRate = 0.01;
  let cacheWriteRate = 0.125;
  let outRate = 0.50;

  if (m.startsWith("gemini-3.5-flash-lite") || m.startsWith("@cf/")) {
    return 0.0;
  } else if (m.includes("haiku-5-5") || m.includes("gpt-6-luna")) {
    inRate = 0.10; cacheReadRate = 0.01; cacheWriteRate = 0.125; outRate = 0.50;
  } else if (m.includes("sonnet-5-5") || m.includes("gpt-6.2-sol") || m.includes("gpt-6.1-sol")) {
    inRate = 2.00; cacheReadRate = 0.10; cacheWriteRate = 2.50; outRate = 10.00;
  } else if (m.includes("opus-5-5")) {
    inRate = 4.00; cacheReadRate = 0.20; cacheWriteRate = 5.00; outRate = 20.00;
  }

  const usd =
    (opts.uncachedInputTokens * inRate +
      opts.cachedInputTokens * cacheReadRate +
      (opts.cacheWriteTokens || 0) * cacheWriteRate +
      opts.outputTokens * outRate) /
    1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}
