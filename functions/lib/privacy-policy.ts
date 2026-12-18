/**
 * WO-3.1 & WO-3.3 | C1, C2 — Kebijakan Privasi & Klasifikasi Data Server-Side
 * Single source of truth for data classification and fail-closed provider allowlist.
 */

export type DataClass = "umum" | "pribadi" | "kesehatan" | "lampiran";
export type ProviderName = "gemini" | "claude" | "openai" | "openrouter_fallback" | "workers_ai";
export type ProviderTier = "paid" | "free";

export interface PrivacyPolicyDecision {
  allowed: boolean;
  dataClass: DataClass;
  provider: ProviderName;
  providerTier: ProviderTier;
  reason: string;
}

const DATA_CLASS_RANK: Record<DataClass, number> = {
  umum: 0,
  pribadi: 1,
  lampiran: 2,
  kesehatan: 3,
};

export function stricterDataClass(a: DataClass, b: DataClass): DataClass {
  return DATA_CLASS_RANK[a] >= DATA_CLASS_RANK[b] ? a : b;
}

/**
 * Fail-closed provider tier resolution:
 * Only an explicit "PAID" tier counts as paid; empty, null, undefined, or unknown
 * values ALWAYS resolve to "free".
 */
export function resolveProviderTier(explicitTier?: string | null): ProviderTier {
  const norm = String(explicitTier ?? "").trim().toUpperCase();
  if (norm === "PAID") return "paid";
  return "free";
}

/**
 * Data class -> allowed provider matrix.
 * - "umum": allowed on all configured providers (including free tier).
 * - "pribadi" / "lampiran" / "kesehatan":
 *   - First-party edge (`workers_ai`) is allowed (no third-party free-tier training).
 *   - External providers are allowed ONLY when resolved tier is explicitly "paid".
 */
export function evaluatePrivacyPolicy(params: {
  dataClass: DataClass;
  provider: ProviderName | string;
  explicitTier?: string | null;
}): PrivacyPolicyDecision {
  const provider = String(params.provider || "").trim().toLowerCase() as ProviderName;
  const providerTier = resolveProviderTier(params.explicitTier);
  const dataClass = params.dataClass;

  if (dataClass === "umum") {
    return {
      allowed: true,
      dataClass,
      provider,
      providerTier,
      reason: "DATA_CLASS_UMUM_ALLOWED",
    };
  }

  // First-party Cloudflare Workers AI binding runs at the edge without external free-tier APIs
  if (provider === "workers_ai") {
    return {
      allowed: true,
      dataClass,
      provider,
      providerTier: "paid",
      reason: "FIRST_PARTY_EDGE_ALLOWED",
    };
  }

  // Known external providers with explicit PAID tier are permitted
  const allowedPaidProviders: ReadonlySet<string> = new Set([
    "claude",
    "openai",
    "gemini",
    "openrouter_fallback",
  ]);
  if (allowedPaidProviders.has(provider) && providerTier === "paid") {
    return {
      allowed: true,
      dataClass,
      provider,
      providerTier,
      reason: "EXPLICIT_PAID_PROVIDER_ALLOWED",
    };
  }

  return {
    allowed: false,
    dataClass,
    provider,
    providerTier,
    reason: `PROVIDER_${provider.toUpperCase() || "UNKNOWN"}_TIER_${providerTier.toUpperCase()}_BLOCKED_FOR_${dataClass.toUpperCase()}`,
  };
}

// ============================================================================
// WO-3.3 / WO-3.4 — Server-side biomarker, medical unit & lab number detection
// Does NOT require personal pronouns ("saya" / "my"). Rule: when in doubt = sensitive.
// ============================================================================

const HEALTH_BIOMARKER_RE =
  /\b(?:tekanan\s*darah|tensi|blood\s*pressure|sistolik|diastolik|systolic|diastolic|kolesterol|cholesterol|ldl|hdl|trigliserida|triglycerides?|hba1c|a1c|gula\s*darah|glukosa|glucose|gdp|gds|gd2pp|insulin|homa[\s-]*ir|rhr|hrv|resting\s*heart\s*rate|heart\s*rate|detak\s*jantung|vo2\s*max|spo2|saturasi|respirasi|respiration|body\s*battery|readiness|skor\s*tidur|durasi\s*tidur|sleep\s*score|deep\s*sleep|rem\s*sleep|egfr|kreatinin|creatinine|asam\s*urat|uric\s*acid|sgot|sgpt|bilirubin|hemoglobin|hematokrit|trombosit|leukosit|eritrosit|ferritin|feritin|tsh|vitamin\s*d|ureum|bun|albumin|bmi|imt|crp|hs[\s-]*crp|mcu|rekam\s*medis|hasil\s*lab|biolab|gayuh\s*health|garmin|forerunner)\b/i;

const MEDICAL_UNIT_RE =
  /(?:\b\d+(?:[.,]\d+)?\s*(?:mmhg|mg\/dl|mmol\/l|meq\/l|ng\/ml|pg\/ml|iu\/l|u\/l|bpm|g\/dl|ml\/min)\b)/i;

const BP_RATIO_RE = /\b(?:[89]\d|1\d{2}|2[0-4]\d)\s*\/\s*(?:[4-9]\d|1[0-5]\d)\b/;

const SLEEP_DURATION_HEALTH_RE =
  /\b\d+(?:[.,]\d+)?\s*(?:h|hr|hrs|jam)\s*(?:of\s*)?(?:sleep|tidur)\b|\b(?:sleep|tidur)\s*\d+(?:[.,]\d+)?\s*(?:h|hr|hrs|jam)\b/i;

const PERSONAL_PRONOUN_OR_PRIVATE_RE =
  /\b(?:aku|daku|saya|gue|gua|gw|diriku|milikku|pribadiku|gayuh|nexus|synapse|tricore|memori\s*global|vector\s*vault|gaji|rekening|npwp|nik|ktp|bpjs|paspor|alamat\s*rumah|keluarga|istri|suami|anak)\b/i;

const KU_STOP = new Set([
  "aku", "baku", "membaku", "beku", "membeku", "buku", "duku", "kaku", "kuku", "laku", "pelaku", "berlaku",
  "perilaku", "selaku", "mengaku", "paku", "terpaku", "siku", "suku", "bangku", "tungku", "pangku", "pemangku",
  "haiku", "maluku", "sudoku", "sku", "jibaku", "berjibaku", "berliku", "teuku", "tengku", "tuanku", "cikgu",
]);

function hasPersonalKuSuffix(q: string): boolean {
  if (/\b(nik|ktp|npwp|bpjs|pin|atm|rek|ig|wa|hp|id|cv|bb|tb|hr)ku\b/i.test(q)) return true;
  const matches = q.toLowerCase().match(/\b[a-z]{3,}ku\b/g);
  return matches ? matches.some((w) => !KU_STOP.has(w)) : false;
}

const HEALTH_SURFACES = new Set(["gayuh_health", "biolab", "android_home_wawasan", "health", "mcu"]);

export interface ClassifyDataInput {
  prompt: string;
  extraContext?: string | null;
  hasAttachment?: boolean;
  hasBioContext?: boolean;
  hasVaultContext?: boolean;
  clientSurface?: string | null;
}

/**
 * Derives the server-side data class from actual context + prompt content.
 * Client surface hints may ONLY tighten classification, never relax it.
 */
export function classifyDataServerSide(input: ClassifyDataInput): DataClass {
  let cls: DataClass = "umum";
  const prompt = String(input.prompt || "");
  const combined = `${prompt}\n${String(input.extraContext || "")}`;

  // 1. Server-side actual context signals
  if (input.hasVaultContext) {
    cls = stricterDataClass(cls, "pribadi");
  }
  if (input.hasAttachment) {
    cls = stricterDataClass(cls, "lampiran");
  }
  if (input.hasBioContext) {
    cls = stricterDataClass(cls, "kesehatan");
  }

  // 2. Content-based health/biomarker/unit detection (no "saya" pronoun required)
  if (
    HEALTH_BIOMARKER_RE.test(combined) ||
    MEDICAL_UNIT_RE.test(combined) ||
    BP_RATIO_RE.test(combined) ||
    SLEEP_DURATION_HEALTH_RE.test(combined)
  ) {
    cls = stricterDataClass(cls, "kesehatan");
  }

  // 3. Content-based personal/private markers
  if (
    cls === "umum" &&
    (PERSONAL_PRONOUN_OR_PRIVATE_RE.test(prompt) ||
      hasPersonalKuSuffix(prompt) ||
      /\b(?:rp\.?|idr)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta)\b/i.test(prompt))
  ) {
    cls = stricterDataClass(cls, "pribadi");
  }

  // 4. Client surface hint: may ONLY tighten, NEVER relax
  const surf = String(input.clientSurface || "").trim().toLowerCase();
  if (HEALTH_SURFACES.has(surf)) {
    cls = stricterDataClass(cls, "kesehatan");
  }

  return cls;
}

/**
 * Infers whether a runtime candidate row represents an explicitly PAID provider.
 * Uses fail-closed semantics: unknown/empty/FREE -> "free".
 */
export function inferCandidateTier(cand: {
  provider?: string;
  detected_tier?: string | null;
  is_paid?: boolean | null;
}): "PAID" | "FREE" {
  if (cand.is_paid === true) return "PAID";
  const raw = String(cand.detected_tier ?? "").trim().toUpperCase();
  if (raw === "PAID" || raw === "PRO_SCALE" || raw === "HYBRID_CREDITS") {
    // Only treat Gemini/OpenRouter as PAID if explicitly marked PAID;
    // Anthropic/OpenAI API keys with PRO_SCALE/HYBRID_CREDITS are paid billing accounts.
    const p = String(cand.provider || "").trim().toLowerCase();
    if (p === "claude" || p === "openai") return "PAID";
    if (raw === "PAID") return "PAID";
  }
  return "FREE";
}
