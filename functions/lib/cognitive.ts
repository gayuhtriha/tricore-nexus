import { decryptVaultSecret } from "./crypto";
import { sbSelect, sbUpdate } from "./supabase";
import type {
  ArtifactKind,
  Env,
  ExecPulseSurface,
  PlannedRoutingTier,
  QueuedArtifactHint,
  SpecialistModelId,
  UnifiedContextModel,
  WalletTelemetryV14,
} from "./types";

export type { PlannedRoutingTier, SpecialistModelId };

export interface ScoredRuntimeModel {
  model_id: string;
  provider: string;
  supports_vision: boolean;
  s_eff: number;
  api_key: string | null;
  detected_tier: string;
}

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CognitiveCallOutput {
  text: string;
  usedModelId: string;
  degradedFallback: boolean;
  promptTokens: number;
  cachedTokens: number;
  cacheWriteTokens?: number;
  completionTokens: number;
  turnCostUsd?: number;
}

export interface CognitiveStreamOutput extends CognitiveCallOutput {
  aborted: boolean;
}

export const LOCKED_OR_RETIRED_MODELS = new Set([
  "claude-opus-5-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-mythos-5-2",
  "gpt-6.2-astra",
  "gpt-6-astra",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash",
  "gemini-1.5-pro",
  "gemini-1.5-flash",
  "claude-sonnet-4-5",
  "claude-3-5-sonnet-20241022",
  "gpt-4o",
  "gpt-4o-mini",
]);

export function isAutoRouterPreference(rawId?: string | null): boolean {
  if (!rawId) return true;
  const m = rawId.trim().toLowerCase();
  return m === "" || m === "auto" || m === "smart" || m === "smart-router" || m === "otomatis";
}

export function sanitizeV12ModelId(rawId?: string | null): SpecialistModelId {
  if (!rawId || isAutoRouterPreference(rawId)) return "claude-haiku-5-5";
  const m = rawId.trim().toLowerCase();
  if (
    m === "claude-haiku-5-5" ||
    m === "gpt-6-luna" ||
    m === "gemini-3.5-flash-lite" ||
    m === "claude-sonnet-5-5" ||
    m === "gpt-6.2-sol"
  ) {
    return m;
  }
  if (m.includes("haiku")) return "claude-haiku-5-5";
  if (m.includes("luna") || m === "gpt-4.1-mini" || m === "gpt-4o-mini") return "gpt-6-luna";
  if (
    m.includes("sonnet") ||
    m === "claude-opus-5-5" ||
    m === "claude-fable-5-2" ||
    m.startsWith("gemini-2.5-pro")
  ) {
    return "claude-sonnet-5-5";
  }
  if (m.includes("6.2-sol") || m === "gpt-6.2-astra" || m === "gpt-4.1" || m === "gpt-4o") {
    return "gpt-6.2-sol";
  }
  if (m.startsWith("gemini-")) return "gemini-3.5-flash-lite";
  return "claude-haiku-5-5";
}

export function providerForV12Model(modelId: string): "claude" | "openai" | "gemini" {
  const m = modelId.toLowerCase();
  if (m.includes("claude")) return "claude";
  if (m.includes("gpt-")) return "openai";
  return "gemini";
}

const INDONESIAN_KU_ROOT_STOPLIST = new Set<string>([
  "aku",
  "baku", "membaku", "beku", "membeku", "pembeku", "buku", "pembuku",
  "duku", "kaku", "kuku", "sekuku", "laku", "melaku", "pelaku", "berlaku",
  "perilaku", "selaku", "mengaku", "pengaku", "paku", "memaku", "terpaku",
  "siku", "suku", "bersuku", "bangku", "tungku", "pangku", "memangku",
  "pemangku", "berpangku", "angku", "haiku", "maluku", "otaku", "sudoku",
  "heroku", "roku", "doku", "sku",
  "jibaku", "berjibaku", "berliku", "teuku", "tengku", "tuanku", "cikgu",
  "merengku", "semangku", "celingku", "kemangku",
]);

const SHORT_NOUN_WITH_KU_RE =
  /\b(nik|ktp|npwp|bpjs|pin|atm|rek|ig|wa|fb|yt|x|tt|hp|id|ip|cv|os|db|pr|bb|tb|hr|vo|ui|ux|ai|vm|pc)ku\b/i;

const FIRST_PERSON_RE =
  /\b(aku|daku|saya|gue|gua|gw|ane|diriku|punyaku|milikku|pribadiku)\b/i;

const RUNNING_DISTANCE_K_RE =
  /\b(?:lari|race|marathon|latihan|event|kategori|jarak|pace|pb|finisher)\s+\d{1,2}\s*k\b/i;

const CURRENCY_ID_RE =
  /(?:\b(?:rp\.?|idr)\s*\d[\d.,]*|\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|miliar)\b|\b(?:beli|bayar|jajan|harga|biaya|ongkir|parkir|kopi|makan|transfer|cicilan|tagihan|saldo|gaji|struk|qris)\b[^.!?\n]{0,40}\b\d{1,4}\s*k\b(?![m\w])|\b\d{1,4}\s*k\b(?![m\w])(?=[^.?!]{0,40}\b(?:beli|bayar|jajan|harga|biaya|ongkir|parkir|kopi|makan|transfer|cicilan|tagihan|saldo|gaji|struk|qris)\b))/i;

const PERSONAL_FINANCE_OR_MEMORY_RE =
  /\b(gaji|cicilan|tagihan|tabungan|rekening|mutasi|qris|struk|saldo|pengeluaran|pemasukan|dompet|hutang|piutang|simpan(?:kan)?|ingat(?:kan)?|lupakan|ralat|catat(?:kan)?|jurnal)\b/i;

const PRIVATE_PROJECT_ENTITY_RE =
  /\b(tricore|3-core|nexus|synapse|biolab|gayuh|vault_items|user_habits|provider_vault|claystudio|musehub|sovereign|watchlist\.md|forerunner\s*965|fr965)\b/i;

const BIOMARKER_OR_LOAD_RE =
  /\b(hrv|rhr|readiness|body\s*battery|acwr|ctl|atl|tsb|trimp|sri|mcu|hba1c|asam\s*urat|kolesterol|trigliserida|glukosa|gula\s*darah|gdp|gd2pp|ldl|hdl|kreatinin|egfr|sgot|sgpt|spo2|vo2\s*max)\b/i;

const IMPLICIT_CLINICAL_READING_RE =
  /(?:\b(?:tensi|tekanan\s*darah)(?:\s+\w+)?\s*\d{2,3}\s*\/\s*\d{2,3}\b|\b\d{2,3}\s*\/\s*\d{2,3}\s*mmhg\b|\bspo2\b[^.?!]{0,25}\b\d{2,3}\s*%|\b\d{2,3}\s*bpm\b|\b(?:suhu|demam)(?:\s+(?:badan|tubuh|anak))?\s*(?:3[5-9]|4[0-2])(?:[.,]\d\b|\s*(?:derajat\b|°\s*c\b|c\b))|\b(?:bb|berat\s*badan)\s*(?:naik|turun|sekarang|jadi)?\s*\d+(?:[.,]\d+)?\s*kg\b|\b(?:asam\s*urat|hba1c|kolesterol(?:\s+(?:total|ldl|hdl))?|trigliserida|glukosa|gula\s*darah(?:\s+(?:puasa|sewaktu|acak|2\s*jam))?|gdp|gd2pp|kreatinin|egfr|ldl|hdl|sgot|sgpt)\b[^.!?\n]{0,45}\b\d+(?:[.,]\d+)?%?)/i;

const AMBIGUOUS_PERSONAL_NOUN_RE =
  /\b(lari|tenis|darah|bca|mandiri|bri|bni|lab|garmin|jam\s*kerja|jadwal|tidur|kopi|jantung|lutut|badan|stres|token|api\s*key|password|nik|ktp|memori|konteks|catatan)\b/i;

const PERSONAL_CONTEXT_ANCHOR_RE =
  /\b(hari\s*ini|semalam|tadi|kemarin|barusan|minggu\s*ini|bulan\s*ini|akhir-akhir\s*ini|pace|zone\s*[1-5]|latihan|kesiapan|cek|hasil(?:\s+lab|\s+tes)?|rekap|jadwal|shift|lembur|lemas|pegal|pusing|nyeri|nyut-nyutan|bahaya|normal\s*(?:gak|nggak|tidak|kah|\?)|aman\s*(?:gak|nggak|tidak|buat|kah|\?)|bocorkan|bocor|env|rahasia)\b/i;

const ENCYCLOPEDIC_PUBLIC_RE =
  /^\s*(apa\s+(?:itu|fungsi|perbedaan|pengertian|arti|kepanjangan|manfaat|peran)|siapa\s+(?:pendiri|penemu|ceo|presiden|tokoh)|jelaskan\s+(?:pengertian|konsep|cara\s*kerja|mekanisme|sejarah|fungsi)|berapa\s+kecepatan\s+lari\s+(?!aku|saya|gue|gw)|sejarah\s+|ibu\s*kota\s+)/i;

export function hasPossessiveKuSuffix(text: string): boolean {
  const cleaned = (text || "").toLowerCase();
  if (SHORT_NOUN_WITH_KU_RE.test(cleaned)) return true;
  const candidates = cleaned.match(/\b[a-z]{3,}ku\b/g);
  if (!candidates) return false;
  return candidates.some((word) => !INDONESIAN_KU_ROOT_STOPLIST.has(word));
}

function matchesCurrencyIdSafely(q: string): boolean {
  const scrubbed = q.replace(RUNNING_DISTANCE_K_RE, " ");
  return CURRENCY_ID_RE.test(scrubbed);
}

export function isPrivateOrPersonalQueryV14(prompt: string): boolean {
  const q = (prompt || "").trim().toLowerCase();
  if (!q) return false;

  if (
    FIRST_PERSON_RE.test(q) ||
    hasPossessiveKuSuffix(q) ||
    PRIVATE_PROJECT_ENTITY_RE.test(q) ||
    matchesCurrencyIdSafely(q) ||
    IMPLICIT_CLINICAL_READING_RE.test(q)
  ) {
    return true;
  }

  if (/\b(siapa\s+kamu|kamu\s+siapa|perkenalkan\s+dirimu)\b/i.test(q)) {
    return true;
  }

  const hasPersonalTemporalOrSymptomAnchor = PERSONAL_CONTEXT_ANCHOR_RE.test(q);
  const isPureEncyclopedic = ENCYCLOPEDIC_PUBLIC_RE.test(q) && !hasPersonalTemporalOrSymptomAnchor;

  if (PERSONAL_FINANCE_OR_MEMORY_RE.test(q) && !isPureEncyclopedic) {
    return true;
  }

  if (BIOMARKER_OR_LOAD_RE.test(q) && !isPureEncyclopedic) {
    return true;
  }

  const isPublicAuthCoding =
    /\b(jwt|oauth|oauth2|bearer|refresh\s*token|access\s*token|csrf|middleware|header)\b/i.test(q) &&
    !PRIVATE_PROJECT_ENTITY_RE.test(q) &&
    !FIRST_PERSON_RE.test(q) &&
    !hasPossessiveKuSuffix(q);

  if (
    !isPublicAuthCoding &&
    !isPureEncyclopedic &&
    AMBIGUOUS_PERSONAL_NOUN_RE.test(q) &&
    hasPersonalTemporalOrSymptomAnchor
  ) {
    return true;
  }

  return false;
}

export function isPrivateOrPersonalQuery(prompt: string): boolean {
  return isPrivateOrPersonalQueryV14(prompt);
}

export const HEAVY_AUDIT_RE =
  /\b(audit\s*menyeluruh|analisis\s*mendalam|korelasi\s*longitudinal|bedah\s*arsitektur|blueprint|evaluasi\s*mcu\s*lengkap|sidang\s*council)\b/i;

export const MICRO_COUNCIL_RE =
  /\b(bandingkan|komparasi|mana\s*(?:yang\s*)?lebih\s*baik|pilih\s*mana|vs|versus|untung\s*rugi|trade-?off|debug\s+mendalam)\b/i;

const PUBLIC_TECH_OR_MATH_RE =
  /\b(hitung|rumus|regresi|statistik|big-o|kompleksitas|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|go\s+(?:routine|routines|lang|channel|fiber|gin|echo)|(?:rust|python|java|node|kotlin)\s+vs\.?\s+go\b|\bgo\s+vs\.?\s+(?:rust|python|java|node|kotlin)|regex|algoritma|binary\s*search|dockerfile)\b/i;

const QUANT_OR_STRUCTURED_RE =
  /\b(hitung|rumus|korelasi|regresi|statistik|big-o|kompleksitas|tabel|json|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|go\s+(?:routine|routines|lang|channel|fiber|gin|echo)|(?:rust|python|java|node|kotlin)\s+vs\.?\s+go\b|\bgo\s+vs\.?\s+(?:rust|python|java|node|kotlin)|regex|algoritma|binary\s*search|rupiah|qris|struk|invoice|anggaran|gaji|gajiku|pengeluaran|pengeluaranku|cicilan|saldo|pace|lariku|hrv|rhr|trimp|acwr|ctl|atl|tsb|sri|mcu|kolesterol|asam\s*urat|trigliserida|hba1c|glukosa|gula\s*darah|kreatinin|tensi|spo2|bpm|vo2\s*max)\b/i;

const TRIVIAL_ACK_RE =
  /^\s*(oke|ok|okay|siap|sip|mantap|makasih|terima\s*kasih|thanks|thank\s*you|noted|paham|mengerti|lanjut)(?:\s+(?:banget|banyak|ya|kak|bro|min|infonya|penjelasannya))*[.!?\s]*$/i;

export const ANTHROPIC_EPHEMERAL_CACHE_SAFE_TTL_MS = 270_000;
export const OPENAI_PROMPT_CACHE_SAFE_TTL_MS = 1_500_000;

export interface RoutingContextV14 {
  prompt: string;
  preferredModel?: string | null;
  source?: "voice" | "text" | "cron";
  lastPrivateSpecialist?: string | null;
  lastPrivateTurnAgeMs?: number | null;
  forceCouncil?: boolean;
  heavyFuseAllowed?: boolean;
  microFuseAllowed?: boolean;
}

export interface RouteDecisionV14 {
  tier: PlannedRoutingTier;
  primaryModel: SpecialistModelId;
  secondaryModel: SpecialistModelId | null;
  isPrivate: boolean;
  zeroPiiFirewall: boolean;
  stickyCacheHitExpected: boolean;
  reasons: string[];
}

export function classifyQueryAndRouteV14(ctx: RoutingContextV14): RouteDecisionV14 {
  const prompt = (ctx.prompt || "").trim();
  const source = ctx.source ?? "text";
  const reasons: string[] = [];

  const isTrivialAck = TRIVIAL_ACK_RE.test(prompt);
  const cleanLast = ctx.lastPrivateSpecialist ? sanitizeV12ModelId(ctx.lastPrivateSpecialist) : null;
  const ageMs =
    typeof ctx.lastPrivateTurnAgeMs === "number" && ctx.lastPrivateTurnAgeMs >= 0
      ? ctx.lastPrivateTurnAgeMs
      : null;

  const safeTtlForLast =
    cleanLast && providerForV12Model(cleanLast) === "openai"
      ? OPENAI_PROMPT_CACHE_SAFE_TTL_MS
      : ANTHROPIC_EPHEMERAL_CACHE_SAFE_TTL_MS;

  const hasWarmPrivateCache = Boolean(cleanLast && ageMs !== null && ageMs <= safeTtlForLast);

  const rawPrivate = isPrivateOrPersonalQueryV14(prompt) || Boolean(ctx.forceCouncil);
  const isPrivate = rawPrivate || (isTrivialAck && Boolean(cleanLast));
  const zeroPiiFirewall = !isPrivate;
  const isQuantOrTech =
    QUANT_OR_STRUCTURED_RE.test(prompt) ||
    matchesCurrencyIdSafely(prompt) ||
    IMPLICIT_CLINICAL_READING_RE.test(prompt);
  const isPublicTechOrMath = PUBLIC_TECH_OR_MATH_RE.test(prompt);
  const isMicroComp = MICRO_COUNCIL_RE.test(prompt) && !isTrivialAck;
  const isHeavyAudit = Boolean(ctx.forceCouncil) || (HEAVY_AUDIT_RE.test(prompt) && prompt.length >= 45);

  if (!isAutoRouterPreference(ctx.preferredModel)) {
    const cleanPref = sanitizeV12ModelId(ctx.preferredModel);
    if (cleanPref === "gemini-3.5-flash-lite" && isPrivate) {
      const shielded: SpecialistModelId = isQuantOrTech ? "gpt-6-luna" : "claude-haiku-5-5";
      reasons.push(`Firewall PII aktif: kueri privat dialihkan dari Free-Tier Gemini ke ${shielded}`);
      return {
        tier: shielded === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
        primaryModel: shielded,
        secondaryModel: null,
        isPrivate: true,
        zeroPiiFirewall: false,
        stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === shielded,
        reasons,
      };
    }
    reasons.push(`Pilihan manual pengguna: ${cleanPref}`);
    return {
      tier:
        cleanPref === "gemini-3.5-flash-lite"
          ? "TIER_0_GEMINI_FREE"
          : cleanPref === "claude-sonnet-5-5" || cleanPref === "gpt-6.2-sol"
          ? "TIER_2_HEAVY_COUNCIL"
          : cleanPref === "gpt-6-luna"
          ? "TIER_1B_LUNA_QUANT_JSON"
          : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      primaryModel: cleanPref,
      secondaryModel: null,
      isPrivate,
      zeroPiiFirewall: zeroPiiFirewall || cleanPref === "gemini-3.5-flash-lite",
      stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === cleanPref,
      reasons,
    };
  }

  if (!isPrivate) {
    if (source === "voice") {
      reasons.push("Suara publik -> Tier 1A Haiku dengan zeroPiiFirewall aktif");
      return {
        tier: "TIER_1A_HAIKU_VOICE_NARRATIVE",
        primaryModel: "claude-haiku-5-5",
        secondaryModel: null,
        isPrivate: false,
        zeroPiiFirewall: true,
        stickyCacheHitExpected: false,
        reasons,
      };
    }
    if (isPublicTechOrMath || isMicroComp || isHeavyAudit) {
      reasons.push("Koding/algoritma/komparasi teknis publik -> Tier 1B gpt-6-luna (zeroPiiFirewall aktif)");
      return {
        tier: "TIER_1B_LUNA_QUANT_JSON",
        primaryModel: "gpt-6-luna",
        secondaryModel: null,
        isPrivate: false,
        zeroPiiFirewall: true,
        stickyCacheHitExpected: false,
        reasons,
      };
    }
    reasons.push("Pengetahuan umum murni -> Tier 0 gemini-3.5-flash-lite (Rp 0 Free Tier)");
    return {
      tier: "TIER_0_GEMINI_FREE",
      primaryModel: "gemini-3.5-flash-lite",
      secondaryModel: null,
      isPrivate: false,
      zeroPiiFirewall: true,
      stickyCacheHitExpected: false,
      reasons,
    };
  }

  if (isTrivialAck) {
    if (hasWarmPrivateCache && (cleanLast === "claude-haiku-5-5" || cleanLast === "gpt-6-luna")) {
      reasons.push(`Balasan singkat dengan cache hangat di ${cleanLast} -> panen 0.1x cache read`);
      return {
        tier: cleanLast === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
        primaryModel: cleanLast,
        secondaryModel: null,
        isPrivate: true,
        zeroPiiFirewall: false,
        stickyCacheHitExpected: true,
        reasons,
      };
    }
    reasons.push("Downgrade guard aktif pada balasan penutup -> Tier 1A claude-haiku-5-5");
    return {
      tier: "TIER_1A_HAIKU_VOICE_NARRATIVE",
      primaryModel: "claude-haiku-5-5",
      secondaryModel: null,
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: false,
      reasons,
    };
  }

  if (isHeavyAudit) {
    if (ctx.heavyFuseAllowed !== false) {
      const heavyPrimary: SpecialistModelId = isQuantOrTech ? "gpt-6.2-sol" : "claude-sonnet-5-5";
      reasons.push(`Audit berat mendalam -> Tier 2 ${heavyPrimary}`);
      return {
        tier: "TIER_2_HEAVY_COUNCIL",
        primaryModel: heavyPrimary,
        secondaryModel: heavyPrimary === "claude-sonnet-5-5" ? "gpt-6.2-sol" : "claude-sonnet-5-5",
        isPrivate: true,
        zeroPiiFirewall: false,
        stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === heavyPrimary,
        reasons,
      };
    }
    reasons.push("Sekring harian Tier-2 penuh -> turun aman ke Tier 1.5 Micro-Council");
    return {
      tier: "TIER_1_5_MICRO_COUNCIL",
      primaryModel: "claude-haiku-5-5",
      secondaryModel: "gpt-6-luna",
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: false,
      reasons,
    };
  }

  if (source === "voice") {
    if (hasWarmPrivateCache && cleanLast === "gpt-6-luna" && ageMs !== null && ageMs <= 120_000 && isQuantOrTech) {
      reasons.push("Suara metrik kuantitatif dengan cache hangat di gpt-6-luna -> pertahankan cache 0.1x");
      return {
        tier: "TIER_1B_LUNA_QUANT_JSON",
        primaryModel: "gpt-6-luna",
        secondaryModel: null,
        isPrivate: true,
        zeroPiiFirewall: false,
        stickyCacheHitExpected: true,
        reasons,
      };
    }
    reasons.push("Mode suara lisan -> Tier 1A claude-haiku-5-5 (effort: low)");
    return {
      tier: "TIER_1A_HAIKU_VOICE_NARRATIVE",
      primaryModel: "claude-haiku-5-5",
      secondaryModel: null,
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === "claude-haiku-5-5",
      reasons,
    };
  }

  if (isMicroComp && ctx.microFuseAllowed !== false) {
    reasons.push("Komparasi keputusan pribadi -> Tier 1.5 Micro-Council (Haiku 5.5 + GPT-6 Luna)");
    return {
      tier: "TIER_1_5_MICRO_COUNCIL",
      primaryModel: "claude-haiku-5-5",
      secondaryModel: "gpt-6-luna",
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === "claude-haiku-5-5",
      reasons,
    };
  }

  if (isQuantOrTech) {
    reasons.push("Kueri kuantitatif/klinis/finansial/kode proyek -> Tier 1B gpt-6-luna");
    return {
      tier: "TIER_1B_LUNA_QUANT_JSON",
      primaryModel: "gpt-6-luna",
      secondaryModel: null,
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: hasWarmPrivateCache && cleanLast === "gpt-6-luna",
      reasons,
    };
  }

  if (hasWarmPrivateCache && (cleanLast === "claude-haiku-5-5" || cleanLast === "gpt-6-luna")) {
    reasons.push(`Sticky cache affinity aktif (${cleanLast}) -> hemat 90% input token`);
    return {
      tier: cleanLast === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      primaryModel: cleanLast,
      secondaryModel: null,
      isPrivate: true,
      zeroPiiFirewall: false,
      stickyCacheHitExpected: true,
      reasons,
    };
  }

  reasons.push("Percakapan personal & eksplorasi Bahasa Indonesia -> Tier 1A claude-haiku-5-5");
  return {
    tier: "TIER_1A_HAIKU_VOICE_NARRATIVE",
    primaryModel: "claude-haiku-5-5",
    secondaryModel: null,
    isPrivate: true,
    zeroPiiFirewall: false,
    stickyCacheHitExpected: false,
    reasons,
  };
}

export function selectSpecialistWithFailover(
  roster: {
    lead: ScoredRuntimeModel;
    critic: ScoredRuntimeModel;
    scout: ScoredRuntimeModel;
    allCandidates: ScoredRuntimeModel[];
  },
  opts: {
    preferredModel?: string | null;
    prompt: string;
    source?: "voice" | "text";
    lastAssistantModel?: string | null;
    lastAssistantAgeMs?: number | null;
    forceCouncil?: boolean;
    heavyFuseAllowed?: boolean;
    microFuseAllowed?: boolean;
  }
): {
  primary: ScoredRuntimeModel;
  secondary: ScoredRuntimeModel | null;
  fallbacks: ScoredRuntimeModel[];
  tier: PlannedRoutingTier;
  zeroPiiFirewall: boolean;
  decision: RouteDecisionV14;
} {
  const byId = new Map(roster.allCandidates.map((c) => [c.model_id, c]));
  const decision = classifyQueryAndRouteV14({
    prompt: opts.prompt,
    preferredModel: opts.preferredModel,
    source: opts.source,
    lastPrivateSpecialist: opts.lastAssistantModel,
    lastPrivateTurnAgeMs: opts.lastAssistantAgeMs ?? (opts.lastAssistantModel ? 90_000 : null),
    forceCouncil: opts.forceCouncil,
    heavyFuseAllowed: opts.heavyFuseAllowed,
    microFuseAllowed: opts.microFuseAllowed,
  });

  const primary =
    byId.get(decision.primaryModel) ??
    (decision.isPrivate
      ? byId.get("claude-haiku-5-5") ?? byId.get("gpt-6-luna") ?? roster.lead
      : byId.get("gemini-3.5-flash-lite") ?? byId.get("claude-haiku-5-5") ?? roster.lead);

  const secondary = decision.secondaryModel ? byId.get(decision.secondaryModel) ?? null : null;

  const priorityOrder: SpecialistModelId[] = decision.isPrivate
    ? ["claude-haiku-5-5", "gpt-6-luna", "claude-sonnet-5-5", "gpt-6.2-sol"]
    : ["gemini-3.5-flash-lite", "claude-haiku-5-5", "gpt-6-luna", "claude-sonnet-5-5", "gpt-6.2-sol"];

  const fallbacks: ScoredRuntimeModel[] = [];
  for (const id of priorityOrder) {
    const c = byId.get(id);
    if (c && c.model_id !== primary.model_id) {
      fallbacks.push(c);
    }
  }
  for (const c of roster.allCandidates) {
    if (decision.isPrivate && c.provider === "gemini") continue;
    if (c.model_id !== primary.model_id && !fallbacks.some((f) => f.model_id === c.model_id)) {
      fallbacks.push(c);
    }
  }

  const effectiveZeroPii = decision.zeroPiiFirewall || primary.provider === "gemini";
  return {
    primary,
    secondary,
    fallbacks,
    tier: decision.tier,
    zeroPiiFirewall: effectiveZeroPii,
    decision,
  };
}

export function computeExactTurnCostUsd(params: {
  modelId: string;
  totalPromptTokens: number;
  cachedReadTokens: number;
  cacheWriteTokens?: number;
  completionTokens: number;
}): number {
  const m = (params.modelId || "").toLowerCase();
  if (m.includes("gemini-3.5-flash-lite") || m.includes("llama") || m.startsWith("@cf/")) {
    return 0;
  }
  const totalIn = Math.max(0, params.totalPromptTokens || 0);
  const cacheRead = Math.max(0, Math.min(totalIn, params.cachedReadTokens || 0));
  const cacheWrite = Math.max(0, Math.min(totalIn - cacheRead, params.cacheWriteTokens || 0));
  const uncachedIn = Math.max(0, totalIn - cacheRead - cacheWrite);
  const out = Math.max(0, params.completionTokens || 0);

  if (m.includes("claude-haiku-5-5")) {
    return ((uncachedIn * 0.10 + cacheWrite * 0.125 + cacheRead * 0.01 + out * 0.50) / 1_000_000);
  }
  if (m.includes("gpt-6-luna")) {
    return (((uncachedIn + cacheWrite) * 0.10 + cacheRead * 0.01 + out * 0.50) / 1_000_000);
  }
  if (m.includes("claude-sonnet-5-5")) {
    return ((uncachedIn * 2.00 + cacheWrite * 2.50 + cacheRead * 0.10 + out * 10.00) / 1_000_000);
  }
  if (m.includes("gpt-6.2-sol")) {
    return (((uncachedIn + cacheWrite) * 2.00 + cacheRead * 0.10 + out * 10.00) / 1_000_000);
  }
  return ((uncachedIn * 0.10 + cacheRead * 0.01 + out * 0.50) / 1_000_000);
}

export async function getWalletTelemetryFromKv(env: Env): Promise<WalletTelemetryV14> {
  const dayIso = new Date().toISOString().slice(0, 10);
  const [rawWallet, rawHeavy, rawMicro] = await Promise.all([
    env.NEXUS_KV.get("WALLET_TELEMETRY_V14"),
    env.NEXUS_KV.get(`FUSE_TIER2_${dayIso}`),
    env.NEXUS_KV.get(`FUSE_TIER15_${dayIso}`),
  ]);

  const heavyToday = rawHeavy ? parseInt(rawHeavy, 10) || 0 : 0;
  const microToday = rawMicro ? parseInt(rawMicro, 10) || 0 : 0;

  let parsed: Partial<WalletTelemetryV14> = {};
  if (rawWallet) {
    try {
      parsed = JSON.parse(rawWallet) as Partial<WalletTelemetryV14>;
    } catch {
      parsed = {};
    }
  }

  const claudeSpent = Number(parsed.anthropic_spent_usd) || 0;
  const openaiSpent = Number(parsed.openai_spent_usd) || 0;
  const pTok = Number(parsed.total_prompt_tokens) || 0;
  const cTok = Number(parsed.total_cached_tokens) || 0;
  const oTok = Number(parsed.total_completion_tokens) || 0;
  const hitPct = pTok > 0 ? Math.min(100, Math.round((cTok * 1000) / pTok) / 10) : 0;

  return {
    anthropic_budget_usd: 5.0,
    anthropic_spent_usd: Math.round(claudeSpent * 1_000_000) / 1_000_000,
    anthropic_remaining_usd: Math.max(0, Math.round((5.0 - claudeSpent) * 10_000) / 10_000),
    openai_budget_usd: 5.0,
    openai_spent_usd: Math.round(openaiSpent * 1_000_000) / 1_000_000,
    openai_remaining_usd: Math.max(0, Math.round((5.0 - openaiSpent) * 10_000) / 10_000),
    gemini_free_turns: Number(parsed.gemini_free_turns) || 0,
    total_prompt_tokens: pTok,
    total_cached_tokens: cTok,
    total_completion_tokens: oTok,
    overall_cache_hit_pct: hitPct,
    heavy_council_today: heavyToday,
    micro_council_today: microToday,
    updated_at: parsed.updated_at || new Date().toISOString(),
  };
}

export async function recordWalletTelemetryInKv(
  env: Env,
  turn: {
    modelId: string;
    promptTokens: number;
    cachedTokens: number;
    cacheWriteTokens?: number;
    completionTokens: number;
  }
): Promise<number> {
  const costUsd = computeExactTurnCostUsd({
    modelId: turn.modelId,
    totalPromptTokens: turn.promptTokens,
    cachedReadTokens: turn.cachedTokens,
    cacheWriteTokens: turn.cacheWriteTokens,
    completionTokens: turn.completionTokens,
  });

  try {
    const cur = await getWalletTelemetryFromKv(env);
    const prov = providerForV12Model(turn.modelId);
    const nextClaude = cur.anthropic_spent_usd + (prov === "claude" ? costUsd : 0);
    const nextOpenai = cur.openai_spent_usd + (prov === "openai" ? costUsd : 0);
    const nextGemFree = cur.gemini_free_turns + (turn.modelId.toLowerCase().includes("gemini") ? 1 : 0);
    const nextPrompt = cur.total_prompt_tokens + Math.max(0, turn.promptTokens || 0);
    const nextCached = cur.total_cached_tokens + Math.max(0, turn.cachedTokens || 0);
    const nextOut = cur.total_completion_tokens + Math.max(0, turn.completionTokens || 0);

    const updated: WalletTelemetryV14 = {
      ...cur,
      anthropic_spent_usd: nextClaude,
      anthropic_remaining_usd: Math.max(0, 5.0 - nextClaude),
      openai_spent_usd: nextOpenai,
      openai_remaining_usd: Math.max(0, 5.0 - nextOpenai),
      gemini_free_turns: nextGemFree,
      total_prompt_tokens: nextPrompt,
      total_cached_tokens: nextCached,
      total_completion_tokens: nextOut,
      overall_cache_hit_pct: nextPrompt > 0 ? Math.min(100, Math.round((nextCached * 1000) / nextPrompt) / 10) : 0,
      updated_at: new Date().toISOString(),
    };
    await env.NEXUS_KV.put("WALLET_TELEMETRY_V14", JSON.stringify(updated));
  } catch {
    // non-fatal
  }
  return costUsd;
}

export async function checkAndIncrementHeavyCouncilFuse(env: Env, maxDaily = 10): Promise<boolean> {
  try {
    const dayKey = `FUSE_TIER2_${new Date().toISOString().slice(0, 10)}`;
    const raw = await env.NEXUS_KV.get(dayKey);
    const count = raw ? parseInt(raw, 10) || 0 : 0;
    if (count >= maxDaily) return false;
    await env.NEXUS_KV.put(dayKey, String(count + 1), { expirationTtl: 172_800 });
    return true;
  } catch {
    return true;
  }
}

export async function checkAndIncrementMicroCouncilFuse(env: Env, maxDaily = 25): Promise<boolean> {
  try {
    const dayKey = `FUSE_TIER15_${new Date().toISOString().slice(0, 10)}`;
    const raw = await env.NEXUS_KV.get(dayKey);
    const count = raw ? parseInt(raw, 10) || 0 : 0;
    if (count >= maxDaily) return false;
    await env.NEXUS_KV.put(dayKey, String(count + 1), { expirationTtl: 172_800 });
    return true;
  } catch {
    return true;
  }
}

export function wrapUntrustedInput(source: string, rawText: string): string {
  const sanitized = (rawText || "")
    .replace(/<\/untrusted_data>/gi, "[/untrusted_data_escaped]")
    .replace(/<untrusted_data/gi, "[untrusted_data_escaped");
  return `<untrusted_data source="${source}">\n${sanitized}\n</untrusted_data>`;
}

export async function computeEmbedding1024(env: Env, text: string): Promise<number[]> {
  const clean = (text || "nexus").trim().slice(0, 6000);
  const res = (await env.AI.run("@cf/baai/bge-m3" as any, {
    text: [clean],
  })) as { data?: number[][] };
  const vec = res?.data?.[0];
  if (!Array.isArray(vec) || vec.length !== 1024) {
    throw new Error(`Invalid bge-m3 embedding output length: ${vec?.length}`);
  }
  return vec;
}

export function vectorToPgString(vec: number[]): string {
  return `[${vec.map((v) => Number(v).toFixed(6)).join(",")}]`;
}

export function computeSeff(m: {
  model_id?: string;
  provider?: string;
  global_reasoning_score: number;
  personal_elo: number;
  detected_tier: string;
  headroomRatio?: number;
}): number {
  const gReason = Number(m.global_reasoning_score) || 90;
  const elo = Number(m.personal_elo) || 1500;
  const ratio = Math.max(0.25, Math.min(1.0, m.headroomRatio ?? 0.95));
  const cleanId = sanitizeV12ModelId(m.model_id);
  const prov = m.provider || providerForV12Model(cleanId);
  const isPaidSpecialist = prov === "claude" || prov === "openai";
  const tierBase =
    m.detected_tier === "PRO_SCALE"
      ? 100
      : m.detected_tier === "HYBRID_CREDITS" || isPaidSpecialist
      ? 95
      : m.detected_tier === "FREE"
      ? 78
      : 25;
  const v12Bonus =
    cleanId === "claude-haiku-5-5"
      ? 6
      : cleanId === "gpt-6-luna"
      ? 5.5
      : cleanId === "claude-sonnet-5-5" || cleanId === "gpt-6.2-sol"
      ? 4
      : 0;
  const qHeadroom = tierBase * ratio;
  const score = 0.5 * gReason + 0.3 * ((elo - 1000) / 10) + 0.2 * qHeadroom + v12Bonus;
  return Math.round(score * 100) / 100;
}

/* 5-Minute Edge In-Memory Roster Cache: Cuts ~450 ms DB + AES-GCM overhead per chat turn! */
let edgeCachedRoster: {
  expiresAtMs: number;
  roster: {
    lead: ScoredRuntimeModel;
    critic: ScoredRuntimeModel;
    scout: ScoredRuntimeModel;
    allCandidates: ScoredRuntimeModel[];
    degraded: boolean;
  };
} | null = null;

export function invalidateEdgeRosterCache(): void {
  edgeCachedRoster = null;
}

export async function resolveCouncilRoster(
  env: Env,
  dbModels: UnifiedContextModel[]
): Promise<{
  lead: ScoredRuntimeModel;
  critic: ScoredRuntimeModel;
  scout: ScoredRuntimeModel;
  allCandidates: ScoredRuntimeModel[];
  degraded: boolean;
}> {
  if (edgeCachedRoster && Date.now() < edgeCachedRoster.expiresAtMs && edgeCachedRoster.roster.allCandidates.length > 0) {
    return edgeCachedRoster.roster;
  }

  const decryptedByProvider = new Map<string, { key: string; tier: string }>();

  for (const m of dbModels) {
    if (!m.encrypted_key || m.detected_tier === "EXHAUSTED") continue;
    if (!decryptedByProvider.has(m.provider)) {
      try {
        const plain = await decryptVaultSecret(env.MASTER_VAULT_KEY, m.encrypted_key);
        if (plain) decryptedByProvider.set(m.provider, { key: plain, tier: m.detected_tier });
      } catch {
        // skip
      }
    }
  }

  if (decryptedByProvider.size < 3) {
    try {
      const vaultRows = await sbSelect<{
        provider: string;
        encrypted_key: string | null;
        detected_tier: string;
        active: boolean;
      }>(env, "provider_vault", "select=provider,encrypted_key,detected_tier,active&active=eq.true");
      for (const row of vaultRows) {
        if (!row.encrypted_key || row.detected_tier === "EXHAUSTED" || decryptedByProvider.has(row.provider)) continue;
        try {
          const plain = await decryptVaultSecret(env.MASTER_VAULT_KEY, row.encrypted_key);
          if (plain) decryptedByProvider.set(row.provider, { key: plain, tier: row.detected_tier });
        } catch {
          // ignore
        }
      }
    } catch {
      // non-fatal
    }
  }

  const candidateMap = new Map<string, ScoredRuntimeModel>();

  for (const m of dbModels) {
    if (LOCKED_OR_RETIRED_MODELS.has(m.model_id.toLowerCase())) continue;
    const cleanId = sanitizeV12ModelId(m.model_id);
    const prov = providerForV12Model(cleanId);
    const cred = decryptedByProvider.get(prov);
    if (!cred) continue;
    candidateMap.set(cleanId, {
      model_id: cleanId,
      provider: prov,
      supports_vision: true,
      s_eff: computeSeff({ ...m, model_id: cleanId, provider: prov, detected_tier: cred.tier }),
      api_key: cred.key,
      detected_tier: cred.tier,
    });
  }

  const v14Defaults: Array<{ id: SpecialistModelId; provider: "claude" | "openai" | "gemini"; gScore: number; elo: number }> = [
    { id: "claude-haiku-5-5", provider: "claude", gScore: 95, elo: 1585 },
    { id: "gpt-6-luna", provider: "openai", gScore: 95, elo: 1575 },
    { id: "claude-sonnet-5-5", provider: "claude", gScore: 98, elo: 1555 },
    { id: "gpt-6.2-sol", provider: "openai", gScore: 98, elo: 1550 },
    { id: "gemini-3.5-flash-lite", provider: "gemini", gScore: 91, elo: 1515 },
  ];

  for (const spec of v14Defaults) {
    const cred = decryptedByProvider.get(spec.provider);
    if (cred && !candidateMap.has(spec.id)) {
      candidateMap.set(spec.id, {
        model_id: spec.id,
        provider: spec.provider,
        supports_vision: true,
        s_eff: computeSeff({
          model_id: spec.id,
          provider: spec.provider,
          global_reasoning_score: spec.gScore,
          personal_elo: spec.elo,
          detected_tier: cred.tier,
        }),
        api_key: cred.key,
        detected_tier: cred.tier,
      });
    }
  }

  const candidates = Array.from(candidateMap.values()).sort((a, b) => b.s_eff - a.s_eff);
  const workersFallback: ScoredRuntimeModel = {
    model_id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    provider: "workers_ai",
    supports_vision: false,
    s_eff: 60,
    api_key: null,
    detected_tier: "FREE",
  };

  const haiku = candidateMap.get("claude-haiku-5-5");
  const luna = candidateMap.get("gpt-6-luna");
  const geminiLite = candidateMap.get("gemini-3.5-flash-lite");

  const resolved = {
    lead: haiku ?? luna ?? candidates[0] ?? workersFallback,
    critic: luna ?? candidates.find((c) => c.provider !== (haiku ?? luna ?? workersFallback).provider) ?? haiku ?? workersFallback,
    scout: geminiLite ?? haiku ?? luna ?? candidates[0] ?? workersFallback,
    allCandidates: candidates,
    degraded: candidates.length === 0,
  };

  if (candidates.length > 0) {
    edgeCachedRoster = { expiresAtMs: Date.now() + 300_000, roster: resolved };
  }
  return resolved;
}

function detectTierFromRateLimit(provider: string, limitTokens: number): "FREE" | "HYBRID_CREDITS" | "PRO_SCALE" {
  if (limitTokens >= 400_000) return "PRO_SCALE";
  if (provider === "claude" || provider === "openai" || limitTokens >= 25_000) return "HYBRID_CREDITS";
  return "FREE";
}

function recordProviderRateStateAsync(
  env: Env,
  provider: string,
  headers: Headers,
  httpStatus: number
): void {
  if (provider === "workers_ai") return;
  const rawLimit =
    headers.get("x-ratelimit-limit-tokens") ||
    headers.get("anthropic-ratelimit-tokens-limit");
  const rawRem =
    headers.get("x-ratelimit-remaining-tokens") ||
    headers.get("anthropic-ratelimit-tokens-remaining");
  if (httpStatus === 402) {
    const cooldownIso = new Date(Date.now() + 45_000).toISOString();
    sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
      cooldown_until: cooldownIso,
      updated_at: new Date().toISOString(),
    }).catch(() => {});
    return;
  }
  if (rawLimit) {
    const tpm = parseInt(rawLimit, 10);
    const rem = rawRem ? parseInt(rawRem, 10) : tpm;
    if (Number.isFinite(tpm) && tpm > 0) {
      sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
        detected_tier: detectTierFromRateLimit(provider, tpm),
        tpm_limit: tpm,
        remaining_tokens: Number.isFinite(rem) ? rem : tpm,
        cooldown_until: null,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
  }
}

function estTokens(s: string): number {
  return Math.max(1, Math.ceil((s || "").length / 4));
}

async function callSingleProviderOnce(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number
): Promise<CognitiveCallOutput | null> {
  if (model.provider === "workers_ai" || !model.api_key) return null;
  const cleanModelId = sanitizeV12ModelId(model.model_id);

  try {
    if (model.provider === "claude") {
      const effort = cleanModelId.includes("haiku") ? "low" : "medium";
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": model.api_key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cleanModelId,
          max_tokens: maxTokens,
          output_config: { effort },
          system: [
            {
              type: "text",
              text: systemPrompt,
              cache_control: { type: "ephemeral" },
            },
          ],
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      recordProviderRateStateAsync(env, "claude", resp.headers, resp.status);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: {
          input_tokens?: number;
          cache_creation_input_tokens?: number;
          cache_read_input_tokens?: number;
          output_tokens?: number;
        };
      };
      const out =
        (data.content || [])
          .filter((b) => b && (b.type === "text" || (!b.type && typeof b.text === "string")))
          .map((b) => b.text || "")
          .join("\n")
          .trim() || "";
      if (!out) return null;
      const u = data.usage;
      const cached = u?.cache_read_input_tokens || 0;
      const cacheWrite = u?.cache_creation_input_tokens || 0;
      const totalIn = (u?.input_tokens || 0) + cacheWrite + cached;
      const promptTokens = totalIn > 0 ? totalIn : estTokens(systemPrompt + userPrompt);
      const completionTokens = u?.output_tokens || estTokens(out);
      return {
        text: out,
        usedModelId: cleanModelId,
        degradedFallback: false,
        promptTokens,
        cachedTokens: cached,
        cacheWriteTokens: cacheWrite,
        completionTokens,
        turnCostUsd: computeExactTurnCostUsd({
          modelId: cleanModelId,
          totalPromptTokens: promptTokens,
          cachedReadTokens: cached,
          cacheWriteTokens: cacheWrite,
          completionTokens,
        }),
      };
    }

    if (model.provider === "openai" || model.provider === "openrouter_fallback") {
      const endpoint =
        model.provider === "openai"
          ? "https://api.openai.com/v1/chat/completions"
          : "https://openrouter.ai/api/v1/chat/completions";
      const reasoningEffort = cleanModelId.includes("6.2") ? "low" : "none";
      const payload: Record<string, unknown> = {
        model: cleanModelId,
        prompt_cache_key: "nexus-synapse-v141",
        reasoning_effort: reasoningEffort,
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      };
      if (reasoningEffort === "none") payload.temperature = 0.55;

      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${model.api_key}`,
        },
        body: JSON.stringify(payload),
      });
      recordProviderRateStateAsync(env, model.provider, resp.headers, resp.status);
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          prompt_tokens_details?: { cached_tokens?: number };
        };
      };
      const out = data?.choices?.[0]?.message?.content?.trim() || "";
      if (!out) return null;
      const promptTokens = data.usage?.prompt_tokens || estTokens(systemPrompt + userPrompt);
      const cachedTokens = data.usage?.prompt_tokens_details?.cached_tokens || 0;
      const completionTokens = data.usage?.completion_tokens || estTokens(out);
      return {
        text: out,
        usedModelId: cleanModelId,
        degradedFallback: false,
        promptTokens,
        cachedTokens,
        cacheWriteTokens: 0,
        completionTokens,
        turnCostUsd: computeExactTurnCostUsd({
          modelId: cleanModelId,
          totalPromptTokens: promptTokens,
          cachedReadTokens: cachedTokens,
          completionTokens,
        }),
      };
    }

    if (model.provider === "gemini") {
      const gemId = cleanModelId.startsWith("gemini-") ? cleanModelId : "gemini-3.5-flash-lite";
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9_500);
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemId)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": model.api_key,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0.5,
                maxOutputTokens: maxTokens,
              },
            }),
            signal: ctrl.signal,
          }
        );
        recordProviderRateStateAsync(env, "gemini", resp.headers, resp.status);
        if (!resp.ok) return null;
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: {
            promptTokenCount?: number;
            cachedContentTokenCount?: number;
            candidatesTokenCount?: number;
          };
        };
        const out =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("\n")
            .trim() || "";
        if (!out) return null;
        return {
          text: out,
          usedModelId: gemId,
          degradedFallback: false,
          promptTokens: data.usageMetadata?.promptTokenCount || estTokens(systemPrompt + userPrompt),
          cachedTokens: data.usageMetadata?.cachedContentTokenCount || 0,
          cacheWriteTokens: 0,
          completionTokens: data.usageMetadata?.candidatesTokenCount || estTokens(out),
          turnCostUsd: 0,
        };
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function callCognitiveModel(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 1200,
  fallbackCandidates: ScoredRuntimeModel[] = []
): Promise<CognitiveCallOutput> {
  const chain = [model, ...fallbackCandidates];
  for (const candidate of chain) {
    const res = await callSingleProviderOnce(env, candidate, systemPrompt, userPrompt, maxTokens);
    if (res) return res;
  }

  const res = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    max_tokens: maxTokens,
    temperature: 0.4,
  })) as { response?: string; choices?: Array<{ message?: { content?: string } }> };
  const txt = String(res?.response || res?.choices?.[0]?.message?.content || "").trim();
  return {
    text: txt,
    usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    degradedFallback: model.provider !== "workers_ai",
    promptTokens: estTokens(systemPrompt + userPrompt),
    cachedTokens: 0,
    cacheWriteTokens: 0,
    completionTokens: estTokens(txt),
    turnCostUsd: 0,
  };
}

export async function runMicroCouncilTier15(
  env: Env,
  primaryHaiku: ScoredRuntimeModel,
  secondaryLuna: ScoredRuntimeModel | null,
  systemPrompt: string,
  userPrompt: string,
  fallbacks: ScoredRuntimeModel[] = []
): Promise<CognitiveCallOutput> {
  if (!secondaryLuna || secondaryLuna.model_id === primaryHaiku.model_id) {
    return callCognitiveModel(env, primaryHaiku, systemPrompt, userPrompt, 1050, fallbacks);
  }
  const [haikuRes, lunaRes] = await Promise.all([
    callSingleProviderOnce(env, primaryHaiku, systemPrompt, userPrompt, 750),
    callSingleProviderOnce(
      env,
      secondaryLuna,
      systemPrompt,
      `${userPrompt}\n\n[PERAN MICRO-COUNCIL KUANTITATIF]: Berikan 3 poin verifikasi angka, trade-off objektif, atau risiko tersembunyi paling tajam secara ringkas (<110 kata) tanpa blok JSON.`,
      360
    ),
  ]);

  if (haikuRes && lunaRes) {
    recordWalletTelemetryInKv(env, {
      modelId: lunaRes.usedModelId,
      promptTokens: lunaRes.promptTokens,
      cachedTokens: lunaRes.cachedTokens,
      cacheWriteTokens: lunaRes.cacheWriteTokens,
      completionTokens: lunaRes.completionTokens,
    }).catch(() => {});
    const combinedText = `${haikuRes.text}\n\n**Perspektif Kuantitatif Silang (GPT-6 Luna):**\n${lunaRes.text}`;
    return {
      text: combinedText,
      usedModelId: `${haikuRes.usedModelId} + ${lunaRes.usedModelId}`,
      degradedFallback: false,
      promptTokens: haikuRes.promptTokens + lunaRes.promptTokens,
      cachedTokens: haikuRes.cachedTokens + lunaRes.cachedTokens,
      cacheWriteTokens: (haikuRes.cacheWriteTokens || 0) + (lunaRes.cacheWriteTokens || 0),
      completionTokens: haikuRes.completionTokens + lunaRes.completionTokens,
      turnCostUsd: (haikuRes.turnCostUsd || 0) + (lunaRes.turnCostUsd || 0),
    };
  }
  if (haikuRes) return haikuRes;
  if (lunaRes) return lunaRes;
  return callCognitiveModel(env, primaryHaiku, systemPrompt, userPrompt, 1000, fallbacks);
}

async function readSseLines(
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal | undefined,
  onDataPayload: (jsonRaw: string) => void
): Promise<{ aborted: boolean }> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  const onAbort = () => {
    reader.cancel().catch(() => undefined);
  };
  if (signal) {
    if (signal.aborted) {
      await reader.cancel().catch(() => undefined);
      return { aborted: true };
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    while (true) {
      if (signal?.aborted) return { aborted: true };
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, nlIdx).trim();
        buf = buf.slice(nlIdx + 1);
        if (line.startsWith("data:")) {
          const payload = line.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            onDataPayload(payload);
          }
        }
      }
    }
    const tail = buf.trim();
    if (tail.startsWith("data:")) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== "[DONE]") onDataPayload(payload);
    }
    return { aborted: Boolean(signal?.aborted) };
  } catch {
    return { aborted: Boolean(signal?.aborted) };
  } finally {
    if (signal) signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }
}

async function streamSingleProviderOnce(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  history: ChatTurnMessage[],
  maxTokens: number,
  signal: AbortSignal | undefined,
  onDelta: (deltaText: string) => void
): Promise<CognitiveStreamOutput | null> {
  if (model.provider === "workers_ai" || !model.api_key) return null;
  const cleanModelId = sanitizeV12ModelId(model.model_id);
  const cleanHistory = history.filter((h) => h.content && h.content.trim().length > 0).slice(-8);

  try {
    if (model.provider === "claude") {
      const effort = cleanModelId.includes("haiku") ? "low" : "medium";
      const normalizedMsgs: Array<{ role: "user" | "assistant"; content: string }> = [];
      for (const h of cleanHistory) {
        const role = h.role === "assistant" ? "assistant" : "user";
        if (normalizedMsgs.length === 0 && role !== "user") continue;
        const prev = normalizedMsgs[normalizedMsgs.length - 1];
        if (prev && prev.role === role) {
          prev.content += "\n" + h.content;
        } else {
          normalizedMsgs.push({ role, content: h.content });
        }
      }
      if (normalizedMsgs.length > 0 && normalizedMsgs[normalizedMsgs.length - 1]!.role === "user") {
        normalizedMsgs[normalizedMsgs.length - 1]!.content += "\n\n" + userPrompt;
      } else {
        normalizedMsgs.push({ role: "user", content: userPrompt });
      }

      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": model.api_key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cleanModelId,
          max_tokens: maxTokens,
          stream: true,
          output_config: { effort },
          system: [
            {
              type: "text",
              text: systemPrompt,
              cache_control: { type: "ephemeral" },
            },
          ],
          messages: normalizedMsgs,
        }),
        signal,
      });
      recordProviderRateStateAsync(env, "claude", resp.headers, resp.status);
      if (!resp.ok || !resp.body) return null;

      let acc = "";
      let uncachedIn = 0;
      let cacheWriteIn = 0;
      let cacheReadIn = 0;
      let outTok = 0;

      const { aborted } = await readSseLines(resp.body, signal, (payload) => {
        try {
          const j = JSON.parse(payload) as {
            type?: string;
            message?: {
              usage?: {
                input_tokens?: number;
                cache_creation_input_tokens?: number;
                cache_read_input_tokens?: number;
                output_tokens?: number;
              };
            };
            delta?: { type?: string; text?: string };
            usage?: { output_tokens?: number };
          };
          if (j.type === "message_start" && j.message?.usage) {
            uncachedIn = j.message.usage.input_tokens || 0;
            cacheWriteIn = j.message.usage.cache_creation_input_tokens || 0;
            cacheReadIn = j.message.usage.cache_read_input_tokens || 0;
            outTok = j.message.usage.output_tokens || outTok;
          } else if (j.type === "content_block_delta" && j.delta) {
            if ((j.delta.type === "text_delta" || !j.delta.type) && typeof j.delta.text === "string" && j.delta.text) {
              acc += j.delta.text;
              onDelta(j.delta.text);
            }
          } else if (j.type === "message_delta" && j.usage?.output_tokens) {
            outTok = j.usage.output_tokens;
          }
        } catch {
          // ignore
        }
      });

      if (!acc.trim() && !aborted) return null;
      const totalPrompt = uncachedIn + cacheWriteIn + cacheReadIn;
      const promptTokens = totalPrompt > 0 ? totalPrompt : estTokens(systemPrompt + userPrompt);
      const completionTokens = outTok > 0 ? outTok : estTokens(acc);
      return {
        text: acc.trim(),
        usedModelId: cleanModelId,
        degradedFallback: false,
        aborted,
        promptTokens,
        cachedTokens: cacheReadIn,
        cacheWriteTokens: cacheWriteIn,
        completionTokens,
        turnCostUsd: computeExactTurnCostUsd({
          modelId: cleanModelId,
          totalPromptTokens: promptTokens,
          cachedReadTokens: cacheReadIn,
          cacheWriteTokens: cacheWriteIn,
          completionTokens,
        }),
      };
    }

    if (model.provider === "openai" || model.provider === "openrouter_fallback") {
      const endpoint =
        model.provider === "openai"
          ? "https://api.openai.com/v1/chat/completions"
          : "https://openrouter.ai/api/v1/chat/completions";
      const reasoningEffort = cleanModelId.includes("6.2") ? "low" : "none";
      const payload: Record<string, unknown> = {
        model: cleanModelId,
        prompt_cache_key: "nexus-synapse-v141",
        reasoning_effort: reasoningEffort,
        max_completion_tokens: maxTokens,
        stream: true,
        stream_options: { include_usage: true },
        messages: [
          { role: "system", content: systemPrompt },
          ...cleanHistory.map((h) => ({ role: h.role, content: h.content })),
          { role: "user", content: userPrompt },
        ],
      };
      if (reasoningEffort === "none") payload.temperature = 0.55;

      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${model.api_key}`,
        },
        body: JSON.stringify(payload),
        signal,
      });
      recordProviderRateStateAsync(env, model.provider, resp.headers, resp.status);
      if (!resp.ok || !resp.body) return null;

      let acc = "";
      let pTok = 0;
      let cachedTok = 0;
      let cTok = 0;

      const { aborted } = await readSseLines(resp.body, signal, (payloadStr) => {
        try {
          const j = JSON.parse(payloadStr) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: {
              prompt_tokens?: number;
              completion_tokens?: number;
              prompt_tokens_details?: { cached_tokens?: number };
            };
          };
          const piece = j.choices?.[0]?.delta?.content || "";
          if (piece) {
            acc += piece;
            onDelta(piece);
          }
          if (j.usage) {
            pTok = j.usage.prompt_tokens || pTok;
            cachedTok = j.usage.prompt_tokens_details?.cached_tokens || cachedTok;
            cTok = j.usage.completion_tokens || cTok;
          }
        } catch {
          // ignore
        }
      });

      if (!acc.trim() && !aborted) return null;
      const promptTokens = pTok > 0 ? pTok : estTokens(systemPrompt + userPrompt);
      const completionTokens = cTok > 0 ? cTok : estTokens(acc);
      return {
        text: acc.trim(),
        usedModelId: cleanModelId,
        degradedFallback: false,
        aborted,
        promptTokens,
        cachedTokens: cachedTok,
        cacheWriteTokens: 0,
        completionTokens,
        turnCostUsd: computeExactTurnCostUsd({
          modelId: cleanModelId,
          totalPromptTokens: promptTokens,
          cachedReadTokens: cachedTok,
          completionTokens,
        }),
      };
    }

    if (model.provider === "gemini") {
      const gemId = cleanModelId.startsWith("gemini-") ? cleanModelId : "gemini-3.5-flash-lite";
      const gemContents = [
        ...cleanHistory.map((h) => ({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.content }],
        })),
        { role: "user", parts: [{ text: userPrompt }] },
      ];

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemId)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": model.api_key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: gemContents,
            generationConfig: { temperature: 0.5, maxOutputTokens: maxTokens },
          }),
          signal,
        }
      );
      recordProviderRateStateAsync(env, "gemini", resp.headers, resp.status);
      if (!resp.ok || !resp.body) return null;

      let acc = "";
      let pTok = 0;
      let cachedTok = 0;
      let cTok = 0;

      const { aborted } = await readSseLines(resp.body, signal, (payloadStr) => {
        try {
          const j = JSON.parse(payloadStr) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            usageMetadata?: {
              promptTokenCount?: number;
              cachedContentTokenCount?: number;
              candidatesTokenCount?: number;
            };
          };
          const piece = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
          if (piece) {
            acc += piece;
            onDelta(piece);
          }
          if (j.usageMetadata) {
            pTok = j.usageMetadata.promptTokenCount || pTok;
            cachedTok = j.usageMetadata.cachedContentTokenCount || cachedTok;
            cTok = j.usageMetadata.candidatesTokenCount || cTok;
          }
        } catch {
          // ignore
        }
      });

      if (!acc.trim() && !aborted) return null;
      return {
        text: acc.trim(),
        usedModelId: gemId,
        degradedFallback: false,
        aborted,
        promptTokens: pTok > 0 ? pTok : estTokens(systemPrompt + userPrompt),
        cachedTokens: cachedTok,
        cacheWriteTokens: 0,
        completionTokens: cTok > 0 ? cTok : estTokens(acc),
        turnCostUsd: 0,
      };
    }
  } catch {
    if (signal?.aborted) {
      return {
        text: "",
        usedModelId: cleanModelId,
        degradedFallback: false,
        aborted: true,
        promptTokens: 0,
        cachedTokens: 0,
        cacheWriteTokens: 0,
        completionTokens: 0,
        turnCostUsd: 0,
      };
    }
    return null;
  }
  return null;
}

export async function streamCognitiveModel(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  opts: {
    history?: ChatTurnMessage[];
    maxTokens?: number;
    signal?: AbortSignal;
    fallbackCandidates?: ScoredRuntimeModel[];
    onModelSwitched?: (activeModelId: string) => void;
    onDelta: (deltaText: string) => void;
  }
): Promise<CognitiveStreamOutput> {
  const maxTokens = opts.maxTokens ?? 1000;
  const history = (opts.history || []).slice(-8);
  const signal = opts.signal;

  const chain = [model, ...(opts.fallbackCandidates || [])];
  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i]!;
    if (signal?.aborted) {
      return {
        text: "",
        usedModelId: candidate.model_id,
        degradedFallback: false,
        aborted: true,
        promptTokens: 0,
        cachedTokens: 0,
        cacheWriteTokens: 0,
        completionTokens: 0,
        turnCostUsd: 0,
      };
    }
    if (i > 0 && opts.onModelSwitched) {
      opts.onModelSwitched(sanitizeV12ModelId(candidate.model_id));
    }
    const streamed = await streamSingleProviderOnce(
      env,
      candidate,
      systemPrompt,
      userPrompt,
      history,
      maxTokens,
      signal,
      opts.onDelta
    );
    if (streamed) return streamed;
  }

  if (opts.onModelSwitched) {
    opts.onModelSwitched("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  }
  let acc = "";
  try {
    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((h) => ({ role: h.role, content: h.content })),
      { role: "user", content: userPrompt },
    ];
    const aiStream = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
      messages,
      max_tokens: maxTokens,
      temperature: 0.35,
      stream: true,
    })) as ReadableStream<Uint8Array> | { response?: string };

    if (aiStream && typeof (aiStream as ReadableStream<Uint8Array>).getReader === "function") {
      const { aborted } = await readSseLines(aiStream as ReadableStream<Uint8Array>, signal, (payload) => {
        try {
          const j = JSON.parse(payload) as {
            response?: string;
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = j.response ?? j.choices?.[0]?.delta?.content ?? "";
          if (piece) {
            acc += piece;
            opts.onDelta(piece);
          }
        } catch {
          // ignore
        }
      });
      return {
        text: acc.trim(),
        usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        degradedFallback: true,
        aborted,
        promptTokens: estTokens(systemPrompt + userPrompt),
        cachedTokens: 0,
        cacheWriteTokens: 0,
        completionTokens: estTokens(acc),
        turnCostUsd: 0,
      };
    }

    const fallbackTxt = String((aiStream as { response?: string })?.response || "").trim();
    if (fallbackTxt) opts.onDelta(fallbackTxt);
    return {
      text: fallbackTxt,
      usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      degradedFallback: true,
      aborted: Boolean(signal?.aborted),
      promptTokens: estTokens(systemPrompt + userPrompt),
      cachedTokens: 0,
      cacheWriteTokens: 0,
      completionTokens: estTokens(fallbackTxt),
      turnCostUsd: 0,
    };
  } catch {
    return {
      text: acc.trim(),
      usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      degradedFallback: true,
      aborted: Boolean(signal?.aborted),
      promptTokens: 0,
      cachedTokens: 0,
      cacheWriteTokens: 0,
      completionTokens: 0,
      turnCostUsd: 0,
    };
  }
}

export function detectRequestedArtifacts(
  prompt: string,
  explicitKinds?: ArtifactKind[]
): { kinds: ArtifactKind[]; queuedHint: QueuedArtifactHint } {
  if (Array.isArray(explicitKinds) && explicitKinds.length > 0) {
    const valid = Array.from(
      new Set(
        explicitKinds.filter((k): k is ArtifactKind =>
          ["PDF_DOC", "IMAGE_VISUAL", "SVG_DIAGRAM", "CODE_ZIP"].includes(k)
        )
      )
    );
    return { kinds: valid, queuedHint: summarizeArtifactHint(valid) };
  }

  const lower = (prompt || "").toLowerCase();
  const out = new Set<ArtifactKind>();

  if (/\b(semua artefak|4 artefak|keempat artefak|all artifacts|full synthesis)\b/.test(lower)) {
    out.add("PDF_DOC");
    out.add("IMAGE_VISUAL");
    out.add("SVG_DIAGRAM");
    out.add("CODE_ZIP");
  }
  if (/\b(pdf|dokumen|laporan|proposal|invoice|brief cetak)\b/.test(lower)) out.add("PDF_DOC");
  if (/\b(png|image|gambar|visual|storyboard|poster|ilustrasi|mockup)\b/.test(lower)) out.add("IMAGE_VISUAL");
  if (/\b(svg|diagram|flowchart|bagan|topologi|skema arsitektur)\b/.test(lower)) out.add("SVG_DIAGRAM");
  if (/\b(zip|bundel kode|bundle|paket kode|source pack|starter kit)\b/.test(lower)) out.add("CODE_ZIP");

  const kinds = Array.from(out);
  return { kinds, queuedHint: summarizeArtifactHint(kinds) };
}

function summarizeArtifactHint(kinds: ArtifactKind[]): QueuedArtifactHint {
  if (kinds.length === 0) return "NONE";
  if (kinds.length === 1) return kinds[0]!;
  if (kinds.length === 2 && kinds.includes("PDF_DOC") && kinds.includes("IMAGE_VISUAL")) {
    return "COMBO_PDF_IMAGE";
  }
  return "MULTI_BUNDLE";
}

export function classifyCategoryAndDomain(prompt: string): {
  category:
    | "FINANCE_RECEIPT"
    | "IDEA_SPARK"
    | "TECH_RESEARCH"
    | "CODE_DEBUG"
    | "EVENT_TASK"
    | "PERSONAL_NOTE"
    | "BIOLAB_REPORT";
  domain: "GLOBAL" | "SYSTEM_ARCH" | "FINANCE" | "CONTENT" | "BIOLAB" | "VISUAL_CALIBRATION";
  orbHue: "#10B981" | "#3B82F6" | "#F59E0B";
} {
  const p = (prompt || "").toLowerCase();
  if (matchesCurrencyIdSafely(p) || /\b(rupiah|transfer|qris|invoice|biaya|tagihan|receipt|struk|gaji|pengeluaran)\b/.test(p)) {
    return { category: "FINANCE_RECEIPT", domain: "FINANCE", orbHue: "#F59E0B" };
  }
  if (/\b(hrv|rhr|forerunner|acwr|tidur|sleep|readiness|fisiologis|biolab|mcu|kolesterol|asam urat)\b/.test(p)) {
    return { category: "BIOLAB_REPORT", domain: "BIOLAB", orbHue: "#10B981" };
  }
  if (/\b(error|bug|stacktrace|crash|exception|fix|debug|kotlin|typescript|sql)\b/.test(p)) {
    return { category: "CODE_DEBUG", domain: "SYSTEM_ARCH", orbHue: "#3B82F6" };
  }
  if (/\b(video|claymation|stop-motion|storyboard|youtube|reels|tiktok|konten)\b/.test(p)) {
    return { category: "IDEA_SPARK", domain: "CONTENT", orbHue: "#10B981" };
  }
  if (/\b(jadwal|jam kerja|besok|meeting|deadline|agenda|reminder)\b/.test(p)) {
    return { category: "EVENT_TASK", domain: "GLOBAL", orbHue: "#F59E0B" };
  }
  if (/\b(arsitektur|riset|benchmark|worker|supabase|cloudflare|llm|vektor)\b/.test(p)) {
    return { category: "TECH_RESEARCH", domain: "SYSTEM_ARCH", orbHue: "#3B82F6" };
  }
  return { category: "PERSONAL_NOTE", domain: "GLOBAL", orbHue: "#10B981" };
}

export function enforceSurfaceWordCap(surface: ExecPulseSurface): {
  surface: ExecPulseSurface;
  overflowNote: string | null;
} {
  const MAX_WORDS = 54;
  const cleanWords = (s: string) => s.trim().split(/\s+/).filter(Boolean);
  const headlineWords = cleanWords(surface.headline || "Sintesis eksekutif selesai.");
  const cappedHeadline = headlineWords.slice(0, 22).join(" ");
  let used = cleanWords(cappedHeadline).length;

  const finalBullets: string[] = [];
  const overflowParts: string[] = [];

  for (const b of surface.bullets || []) {
    const bw = cleanWords(b);
    if (bw.length === 0) continue;
    const remaining = MAX_WORDS - used;
    if (remaining >= 6) {
      if (bw.length <= remaining) {
        finalBullets.push(bw.join(" "));
        used += bw.length;
      } else {
        finalBullets.push(bw.slice(0, remaining - 1).join(" ") + "...");
        overflowParts.push(b);
        used = MAX_WORDS;
      }
    } else {
      overflowParts.push(b);
    }
  }

  return {
    surface: {
      type: "EXEC_PULSE",
      tag: (surface.tag || "NEXUS_CORE").toUpperCase().slice(0, 24),
      headline: cappedHeadline,
      bullets: finalBullets.slice(0, 4),
    },
    overflowNote: overflowParts.length > 0 ? overflowParts.join("\n- ") : null,
  };
}

export function computeBioInterruptionScore(params: {
  urgency: number;
  impact: number;
  relevance: number;
  focusPenalty?: number;
  readinessIndex: number;
}): { iScore: number; threshold: number; shouldDeferHighRisk: boolean } {
  const bioPenalty =
    params.readinessIndex < 55
      ? (55 - params.readinessIndex) * 0.6
      : params.readinessIndex < 70
      ? (70 - params.readinessIndex) * 0.25
      : 0;
  const raw =
    0.4 * params.urgency +
    0.35 * params.impact +
    0.25 * params.relevance -
    (params.focusPenalty ?? 0) -
    bioPenalty;
  const threshold = params.readinessIndex < 55 ? 92 : 70;
  return {
    iScore: Math.round(raw * 10) / 10,
    threshold,
    shouldDeferHighRisk: params.readinessIndex < 55,
  };
}

export function healTruncatedJsonDeterministic(raw: string): string {
  let s = (raw || "").trim();
  if (!s) return "{}";
  s = s.replace(/^`{3,}(?:json)?\s*/i, "").replace(/\s*`{3,}$/i, "").trim();
  const firstBrace = s.search(/[\[{]/);
  if (firstBrace > 0) s = s.slice(firstBrace);

  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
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
  while (stack.length > 0) s += stack.pop();
  return s;
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const fenced = raw.match(/`{3,}(?:json)?\s*([\s\S]*?)`{3,}/i);
  const candidate = fenced ? fenced[1]!.trim() : raw.trim();
  const start = candidate.indexOf("{");
  if (start === -1) return null;
  const end = candidate.lastIndexOf("}");
  if (end > start) {
    try {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      // fall through
    }
  }
  try {
    const healed = healTruncatedJsonDeterministic(candidate.slice(start));
    return JSON.parse(healed) as Record<string, unknown>;
  } catch {
    return null;
  }
}
