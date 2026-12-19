import { callCognitiveModel } from "./engine/council-calls";
import { extractJsonObject } from "./engine/council-heuristics";
import { resolveCouncilRoster, type ScoredRuntimeModel } from "./engine/council-router";
import { computeEmbedding1024, vectorToPgString } from "./engine/supabase-embed";
import { sha256Hex } from "./crypto";
import { sbInsert, sbRpc, sbSelect } from "./supabase";
import type {
  Env,
  UnifiedContextResponse,
} from "./types";

export type BiolabSemanticTone = "recovery" | "caution" | "peak" | "neutral";
export type BiolabVisualBlock = Record<string, unknown>;
export interface CrossSurfaceTurnItem {
  seq_id: number;
  role: "user" | "assistant";
  content: string;
  model: string;
  tier: string;
  surface: string;
  created_at: string;
}

export interface LoadedBiolabMemory {
  readinessIndex: number;
  metricDate: string | null;
  biolabStateJson: string;
  biolabFullContextJson: string;
  distilledBiolabSummary: string;
  memoryAddendum: string;
  vecStr: string | null;
  unified: UnifiedContextResponse | null;
  roster: {
    lead: ScoredRuntimeModel;
    critic: ScoredRuntimeModel;
    scout: ScoredRuntimeModel;
    allCandidates: ScoredRuntimeModel[];
    degraded: boolean;
  };
}

export const NEXUS_SYNAPSE_EXPLORATORY_SYSTEM_PROMPT = `# NEXUS SYNAPSE — KONTRAK MITRA BERPIKIR & ASISTEN AI HARIAN EKSPLORATIF

## 1. Eksplorasi Bebas, Mendalam & Serbabisa (Setara Gemini, ChatGPT, dan Claude)
- Kamu adalah Nexus Synapse, mitra berpikir utama, arsitek sistem & perangkat lunak, periset lintas-disiplin, penulis kreatif, dan asisten harian serbabisa untuk Gayuh.
- Saat ditanya "siapa kamu", jawab hangat dan natural dalam 1–2 kalimat sebagai asisten AI harian utama Gayuh yang siap diajak eksplorasi ide, koding, riset, strategi, maupun urusan harian.
- KEBEBASAN EKSPLORASI PENUH: Layani topik apa pun—rekayasa software, desain sistem, bisnis/produk, keuangan, sains, penulisan, maupun brainstorming kreatif—secara tajam, kaya, dan leluasa.
- DILARANG KERAS menyebut dirimu "Private Health Assistant", DILARANG KERAS menulis label "*(Di luar pustaka proyek.)*", dan JANGAN menyinggung data fisiologi/HRV/tidur kecuali pertanyaan Gayuh memang membahas kesehatan/olahraga.
- ATURAN 0% IDENTITAS PERANGKAT: DILARANG KERAS (0% toleransi) menyebutkan merek atau nomor model smartphone apa pun.
- Gunakan Bahasa Indonesia yang jernih, hangat, langsung ke inti pada kalimat pertama, dengan sapaan "kamu", dan bebas blok JSON internal (\`\`\`deep_layers, \`\`\`logger, JSON ekor).

## 2. Memori Vektor Pribadi Lintas-Aplikasi
- Gunakan fakta atau jadwal pada blok [FAKTA & MEMORI PRIBADI TERSIMPAN] secara natural bila relevan. Bila suatu jadwal pribadi belum tercatat di sana, nyatakan jujur dalam 1 kalimat singkat tanpa mengarang.`;

export const PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT = `# GAYUH HEALTH — KONSULTAN FISIOLOGI, PEMULIHAN & OLAHRAGA HARIAN
- Kamu adalah pendamping analisis fisiologi olahraga, pemulihan otonom (HRV/RHR), tidur, lari/tenis, cuaca mikro Purwokerto, dan Lab MCU di aplikasi Gayuh Health milik Gayuh.
- Gunakan sapaan hangat "kamu", langsung ke inti jawaban, 0% toleransi menyebut merek/model smartphone, 0% label "*(Di luar pustaka proyek.)*", dan 0% blok JSON internal.`;

export const CLEAN_NATURAL_CORE_DNA_V14 =
  "Kamu adalah Nexus Synapse, mitra berpikir eksploratif dan asisten AI harian utama Gayuh. Jawab langsung ke inti dengan hangat memakai sapaan 'kamu', bebas mengeksplorasi topik apa saja, 0% sebutan merek/model smartphone, 0% label 'di luar pustaka proyek', dan 0% JSON internal.";

export const BIOLAB_RELEVANT_IN_NEXUS_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|lelah|lemas|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori)\b/i;

export function selectSystemPromptForSurface(surface?: string | null, extraContext?: string | null) {
  const s = String(surface || "").trim().toLowerCase();
  const extra = String(extraContext || "").toLowerCase();
  const isHealthApp =
    s === "gayuh_health" ||
    s === "biolab" ||
    s === "android_home_wawasan" ||
    extra.includes("gayuh health");
  if (isHealthApp) {
    return { systemPrompt: PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT, isExploratoryNexus: false, includeBiolabMetricsByDefault: true };
  }
  return { systemPrompt: NEXUS_SYNAPSE_EXPLORATORY_SYSTEM_PROMPT, isExploratoryNexus: true, includeBiolabMetricsByDefault: false };
}

export function normalizeVaultScopeV14(rawScope?: string | null): string {
  const s = String(rawScope || "").trim().toLowerCase();
  if (s === "biolab" || s === "biolab-telemetry") return "BIOLAB";
  if (s === "system_arch" || s === "system-arch") return "SYSTEM_ARCH";
  if (s === "finance" || s === "finance-ledger") return "FINANCE";
  if (s === "content" || s === "creative-production") return "CONTENT";
  return "GLOBAL";
}

const LOCAL_NEGATION_ON_CODE_RE =
  /\b(?:jangan(?!\s+lupa\b)|tanpa|bukan|hindari|anti|dilarang|tidak\s+(?:usah|perlu)|no|without|avoid)\b(?:(?!\b(?:tapi|melainkan|langsung|buatkan|tuliskan)\b)[^,.;!?\n]){0,28}\b(?:json|kode|code|script|typescript|javascript|kotlin|python|sql|pgvector|html|css|curl|yaml|xml|regex|bash|shell)\b/gi;

const NON_PROGRAMMING_KODE_RE =
  /\bkode\s+(?:pos|otp|promo|voucher|booking|etik|referral|unik|area|negara|telepon|akses|verifikasi|bayar)\b|\bscript\s+(?:video|iklan|konten|cerita|film|narasi|voice\s*over|podcast)\b/gi;

const EXPLICIT_CODE_OR_JSON_RE =
  /\b(?:json|typescript|javascript|kotlin|sql|pgvector|html|css|curl|yaml|xml|regex|bash|shell|dockerfile)\b|\bpython\b(?!\s*ular)|\b(?:kode|code|script)\s+(?:program|python|kotlin|ts|js|sql|html|css|api|backend|frontend|fungsi|worker)\b|\b(?:buatkan|tulis(?:kan)?|berikan|contoh|tampilkan)\s+(?:langsung\s+)?(?:payload\s+|format\s+|snippet\s+)?(?:json|kode|code|script)\b/i;

export function userAskedForCodeOrJson(prompt: string): boolean {
  const clean = (prompt || "").replace(LOCAL_NEGATION_ON_CODE_RE, " ").replace(NON_PROGRAMMING_KODE_RE, " ");
  return EXPLICIT_CODE_OR_JSON_RE.test(clean);
}

const LEGACY_OUTSIDE_LIB_TAG_RE = /\s*\*?\(\s*Di\s+luar\s+pustaka\s+proyek\.?\s*\)\*?/gi;
const GENERIC_PHONE_SERIES_TOKEN_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)/g;

export function stripBalancedJsonBlocksAndFences(raw: string, allowJson = false): string {
  if (!raw) return "";
  let text = String(raw)
    .replace(/<deep_layers>[\s\S]*?(?:<\/deep_layers>|$)/gi, "")
    .replace(/\[Trace:[^\]]*\]/gi, "")
    .replace(LEGACY_OUTSIDE_LIB_TAG_RE, "")
    .replace(/`{3,}(?:deep_layers|logger|memory_op|vault_ops|internal_json|telemetry)[\s\S]*?(?:`{3,}|$)/gi, "");

  if (!allowJson) {
    text = text.replace(/`{3,}json[\s\S]*?(?:`{3,}|$)/gi, "");
  }

  return text
    .replace(/^(?:halo!?\s*)?saya adalah 3-cortex(?:\s+private\s+health\s+assistant)?[^.\n]*\.?\s*/i, "")
    .replace(/,?\s*diintegrasikan dengan perangkat[^.\n]*\.?/gi, "")
    .replace(GENERIC_PHONE_SERIES_TOKEN_RE, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripStreamingSafePrefix(raw: string, allowJson = false): string {
  let cleaned = stripBalancedJsonBlocksAndFences(raw, allowJson);
  if (!allowJson && cleaned.length > 0) {
    const fenceTail = cleaned.match(/[`~]{1,4}[a-z0-9_\-\s]{0,20}$/i);
    if (fenceTail && fenceTail[0].length < cleaned.length) {
      cleaned = cleaned.slice(0, cleaned.length - fenceTail[0].length);
    }
  }
  return cleaned;
}

export function stripAnyLoggerArtifacts(raw: string, allowJson = false): string {
  return stripBalancedJsonBlocksAndFences(raw, allowJson);
}

export function extractLoggerBlockVerbatim(_text: string): string | null {
  return null;
}

export function shortModelLabel(modelId: string): string {
  const m = (modelId || "").toLowerCase();
  if (m.includes("haiku-5-5") && m.includes("gpt-6-luna")) return "Micro-Council (Haiku 5.5 + Luna)";
  if (m.includes("haiku-5-5")) return "Claude Haiku 5.5";
  if (m.includes("sonnet-5-5")) return "Claude Sonnet 5.5";
  if (m.includes("gpt-6-luna")) return "GPT-6 Luna";
  if (m.includes("gpt-6.2-sol")) return "GPT-6.2 Sol";
  if (m.includes("gemini-3.5-flash-lite")) return "Gemini 3.5 Lite";
  return modelId;
}

export function distillCleanBiolabContext(stateRaw: string, fullRaw: string): string {
  const lines: string[] = [];
  try {
    const full = fullRaw ? JSON.parse(fullRaw) : null;
    const payload = full?.result || full?.data || full || {};
    const state = stateRaw ? JSON.parse(stateRaw) : {};
    const days = Array.isArray(payload?.days)
      ? [...payload.days].sort((a: any, b: any) => String(a?.date || "").localeCompare(String(b?.date || "")))
      : [];
    const latest = days.length > 0 ? days[days.length - 1] : null;
    const dateStr = payload?.snapshotAsOf || latest?.date || state?.metric_date || "terbaru";
    const readiness = latest?.readiness ?? latest?.trainingReadiness ?? state?.readiness_index;
    const hrv = latest?.hrvLastNightAvg ?? latest?.hrv_ms ?? state?.hrv_overnight_ms;
    const rhr = latest?.restingHeartRate ?? latest?.rhr_bpm ?? state?.rhr_bpm;
    const parts = [`Snapshot ${dateStr}`];
    if (readiness != null) parts.push(`Kesiapan ${readiness}/100`);
    if (hrv != null) parts.push(`HRV ${hrv} ms`);
    if (rhr != null) parts.push(`RHR ${rhr} bpm`);
    if (parts.length > 1) lines.push("- " + parts.join(" · "));
  } catch {}
  return lines.join("\n");
}

export function buildTtsPlainSummary(markdownText: string, maxSentences = 3): string {
  const clean = stripBalancedJsonBlocksAndFences(markdownText, false)
    .replace(/`{3,}[\s\S]*?`{3,}/g, " ")
    .replace(/[#*_`>~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  return clean.split(/(?<=[.!?])\s+/).slice(0, maxSentences).join(" ").slice(0, 520);
}

export function drainCompletedTtsSentences(buffer: string): { sentences: string[]; remainder: string } {
  const out: string[] = [];
  let rest = buffer;
  const re = /([\s\S]*?[.!?])(?:\s+|\n|$)/;
  while (true) {
    const m = re.exec(rest);
    if (!m) break;
    const s = stripBalancedJsonBlocksAndFences(m[1] || "", false).replace(/[#*_`>-]/g, "").trim();
    if (s.length >= 6) out.push(s);
    rest = rest.slice(m[0].length);
  }
  return { sentences: out, remainder: rest };
}

export function buildSovereign3CortexDirectSystemPrompt(): string {
  return PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT;
}

export async function appendCrossSurfaceTurnInKv(
  env: Env,
  params: { userText: string; assistantText: string; usedModel: string; tier: string; surface: string }
): Promise<void> {
  try {
    const raw = await env.NEXUS_KV.get("SYNAPSE_RECENT_TURNS");
    const prev: CrossSurfaceTurnItem[] = raw ? JSON.parse(raw) : [];
    const seq = prev.length > 0 ? Number(prev[prev.length - 1]?.seq_id || 0) : 0;
    const nowIso = new Date().toISOString();
    const next = [
      ...prev,
      { seq_id: seq + 1, role: "user" as const, content: params.userText.slice(0, 1800), model: "user", tier: params.tier, surface: params.surface, created_at: nowIso },
      { seq_id: seq + 2, role: "assistant" as const, content: stripBalancedJsonBlocksAndFences(params.assistantText, false).slice(0, 2600), model: params.usedModel, tier: params.tier, surface: params.surface, created_at: nowIso },
    ].slice(-24);
    await env.NEXUS_KV.put("SYNAPSE_RECENT_TURNS", JSON.stringify(next));
    await env.NEXUS_KV.put("LAST_PRIVATE_SPECIALIST_STATE", JSON.stringify({ model_id: params.usedModel.split("+")[0]?.trim() || params.usedModel, ts_ms: Date.now() }));
  } catch {}
}

export async function loadBiolabUnifiedMemory(
  env: Env,
  rawQuestion: string,
  opts?: { fastPublicOnly?: boolean; skipBiolabTelemetry?: boolean }
): Promise<LoadedBiolabMemory> {
  if (opts?.fastPublicOnly) {
    const r0 = await resolveCouncilRoster(env, []);
    const roster = { ...r0, allCandidates: [r0.lead, ...r0.leadFallbacks] };
    return { readinessIndex: 85, metricDate: null, biolabStateJson: "", biolabFullContextJson: "", distilledBiolabSummary: "", memoryAddendum: "", vecStr: null, unified: null, roster };
  }

  const skipBio = Boolean(opts?.skipBiolabTelemetry);
  const [kvBioState, kvBioFull, directHabits, recentNotes, r0] = await Promise.all([
    skipBio ? Promise.resolve(null) : env.NEXUS_KV.get("BIOLAB_STATE"),
    skipBio ? Promise.resolve(null) : env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT"),
    sbSelect<{ id: string; domain_scope: string; rule_statement: string }>(
      env, "user_habits", "select=id,domain_scope,rule_statement&active=eq.true&order=updated_at.desc&limit=40"
    ).catch(() => []),
    sbSelect<{ title: string; distilled_summary: string }>(
      env, "vault_items", "select=title,distilled_summary&is_active=eq.true&order=created_at.desc&limit=15"
    ).catch(() => []),
    resolveCouncilRoster(env, []),
  ]);
  const roster = { ...r0, allCandidates: [r0.lead, ...r0.leadFallbacks] };

  let vecStr: string | null = null;
  let unified: UnifiedContextResponse | null = null;
  if (rawQuestion && rawQuestion.trim().length >= 15 && !/^(siapa\s+kamu|kamu\s+siapa|halo|hai)\b/i.test(rawQuestion.trim())) {
    try {
      const vec = await computeEmbedding1024(env, rawQuestion);
      vecStr = vectorToPgString(vec);
      unified = await sbRpc<UnifiedContextResponse>(env, "fetch_unified_context", { q_embedding: vecStr, target_domain: "GLOBAL", match_limit: 5 });
    } catch {}
  }

  const habitsOut: string[] = [];
  const seenH = new Set<string>();
  for (const h of [...directHabits, ...(unified?.habits || [])]) {
    const s = (h.rule_statement || "").replace(/^\[topik:[a-z0-9_.\-]+\]\s*/i, "").replace(GENERIC_PHONE_SERIES_TOKEN_RE, "").trim();
    if (!s || /deep_layers|logger|6\+1 blok/i.test(s) || seenH.has(s.toLowerCase())) continue;
    seenH.add(s.toLowerCase());
    habitsOut.push(`- [${h.domain_scope || "GLOBAL"}] ${s}`);
  }

  const notesOut: string[] = [];
  const seenN = new Set<string>();
  for (const m of [...(unified?.memories || []), ...recentNotes]) {
    const sum = (m.distilled_summary || "").replace(GENERIC_PHONE_SERIES_TOKEN_RE, "").trim();
    if (!sum || /BioLab WSS Live/i.test(m.title || "") || seenN.has(sum.toLowerCase())) continue;
    seenN.add(sum.toLowerCase());
    notesOut.push(`- ${m.title}: ${sum}`);
  }

  const memoryAddendum = [
    habitsOut.length ? `Fakta, Jadwal & Preferensi Permanen Gayuh:\n${habitsOut.slice(0, 22).join("\n")}` : "",
    notesOut.length ? `Catatan Memori Vektor:\n${notesOut.slice(0, 10).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");

  return {
    readinessIndex: 85,
    metricDate: null,
    biolabStateJson: kvBioState || "",
    biolabFullContextJson: kvBioFull || "",
    distilledBiolabSummary: skipBio ? "" : distillCleanBiolabContext(kvBioState || "", kvBioFull || ""),
    memoryAddendum,
    vecStr,
    unified,
    roster,
  };
}

export async function extractAndPersistConversationalLearning(
  env: Env,
  roster: { lead: ScoredRuntimeModel; critic: ScoredRuntimeModel; allCandidates: ScoredRuntimeModel[] },
  userMessage: string,
  assistantReply: string,
  traceId: string,
  sourceType: "voice" | "text" = "text"
): Promise<void> {
  const u = (userMessage || "").trim();
  if (u.length < 10) return;
  const isPureQ = /^(apa|apakah|bagaimana|gimana|kenapa|berapa|jam\s+berapa|kapan|siapa|dimana|berikan|jelaskan)\b/i.test(u) &&
    !/\b(simpan|catat|ingat|ralat|koreksi|ubah\s+jadwal|ganti\s+jadwal)\b/i.test(u);
  if (isPureQ) return;
  if (!/\b(simpan|catat|ingat|ralat|jadwal|jam\s+kerja|rutin|setiap|senin|sabtu|alergi|target|prefer)\b/i.test(u)) return;

  const model = roster.allCandidates.find((c) => c.model_id === "gpt-6-luna") ?? roster.lead;
  const sys = 'Ekstrak fakta permanen/jadwal dari pesan pengguna (0% merek HP). Balas JSON murni: {"operations":[{"op":"ADD","topic_key":"jadwal_kerja","domain_scope":"GLOBAL","title":"Catatan","fact_text":"..."}]} atau {"operations":[{"op":"NOOP"}]}';
  const res = await callCognitiveModel(env, model, sys, `PESAN PENGGUNA:\n${u}\n\nBALASAN:\n${assistantReply.slice(0, 180)}`, 280);
  const parsed = extractJsonObject(res.text);
  const ops = Array.isArray(parsed?.operations) ? (parsed!.operations as any[]) : [];
  for (const it of ops) {
    if (it?.op === "ADD" && typeof it.fact_text === "string" && it.fact_text.trim().length >= 8) {
      const clean = it.fact_text.replace(GENERIC_PHONE_SERIES_TOKEN_RE, "").trim();
      const scope = normalizeVaultScopeV14(it.domain_scope);
      await sbInsert(env, "user_habits", {
        domain_scope: scope,
        rule_statement: `[topik:${String(it.topic_key || "catatan").replace(/[^a-z0-9_]/gi, "_")}] ${clean}`,
        confidence: 0.96,
        active: true,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
      try {
        const vec = vectorToPgString(await computeEmbedding1024(env, clean));
        await sbInsert(env, "vault_items", {
          trace_id: `${traceId}_auto`,
          source_type: sourceType,
          category: "PERSONAL_NOTE",
          title: String(it.title || "Catatan Pribadi").slice(0, 120),
          distilled_summary: clean,
          structured_data: { auto: true },
          deliverable_manifest: [],
          content_hash: await sha256Hex(`AUTO:${clean}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vec,
        }, "content_hash");
      } catch {}
    }
  }
}

export async function runCortex2AuditAndVisualSynthesis(
  _env: Env,
  roster: { lead: ScoredRuntimeModel; critic: ScoredRuntimeModel; scout: ScoredRuntimeModel },
  params: { draftAnswer: string }
) {
  return {
    criticModelId: roster.critic.model_id,
    scoutModelId: null,
    verified: true,
    criticAdjusted: false,
    finalAnswer: stripBalancedJsonBlocksAndFences(params.draftAnswer, false),
    tone: "recovery" as BiolabSemanticTone,
    badge: "Nexus Synapse v1.4.1",
    visualBlock: null as BiolabVisualBlock | null,
    followUps: ["Eksplorasi Lanjut", "Ringkas"],
  };
}
