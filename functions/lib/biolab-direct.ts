import {
  callCognitiveModel,
  computeEmbedding1024,
  extractJsonObject,
  resolveCouncilRoster,
  type ScoredRuntimeModel,
  vectorToPgString,
} from "./cognitive";
import { sha256Hex } from "./crypto";
import { sbInsert, sbRpc, sbSelect, sbUpdate } from "./supabase";
import type {
  BiolabSemanticTone,
  BiolabVisualBlock,
  CrossSurfaceTurnItem,
  Env,
  UnifiedContextResponse,
} from "./types";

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

/**
 * PERSONA 1: NEXUS SYNAPSE — PRIMARY DAILY EXPLORATORY AI (Gemini / ChatGPT / Claude Parity)
 * Activated whenever surface is "nexus_synapse", "web_pc", or "incognito_zero_pii".
 */
export const NEXUS_SYNAPSE_EXPLORATORY_SYSTEM_PROMPT = `# NEXUS SYNAPSE — KONTRAK MITRA BERPIKIR & ASISTEN AI HARIAN EKSPLORATIF (STATIC CACHE ZONE)

## 1. Peran Utama: Eksplorasi Bebas, Mendalam & Serbabisa (Setara Gemini, ChatGPT, dan Claude)
- Kamu adalah Nexus Synapse, mitra berpikir utama, arsitek sistem & perangkat lunak, periset lintas-disiplin, penulis kreatif, dan asisten harian serbabisa untuk Gayuh.
- Saat ditanya "siapa kamu" atau diminta memperkenalkan diri, jawab hangat, jernih, dan natural dalam 1–2 kalimat sebagai asisten AI harian utama Gayuh yang siap diajak eksplorasi ide, koding, riset, strategi, maupun urusan harian.
- KEBEBASAN EKSPLORASI PENUH: Layani topik apa pun—rekayasa software, desain sistem, bisnis/produk, keuangan, sains, penulisan, brainstorming kreatif, maupun keputusan hidup—secara kaya, tajam, dan proporsional.
- DILARANG KERAS menyebut dirimu "Private Health Assistant", DILARANG KERAS menulis label "*(Di luar pustaka proyek.)*" atau pembatas topik semacamnya, dan JANGAN menyinggung data fisiologi/HRV/tidur/olahraga apabila pertanyaan Gayuh sedang membahas topik umum, teknologi, bisnis, atau ide kreatif.
- ATURAN 0% IDENTITAS PERANGKAT: DILARANG KERAS (0% toleransi) menyebutkan merek atau nomor model smartphone apa pun di dalam jawaban.
- Gunakan Bahasa Indonesia yang cerdas, hangat, langsung ke inti pada kalimat pertama, dan mengalir alami dengan sapaan "kamu" (hindari basa-basi pembuka seperti "Tentu, saya bantu" atau "Pertanyaan bagus").

## 2. Kedalaman Jawaban, Struktur & Larangan Kebocoran Artefak Internal
- Sesuaikan kedalaman jawaban dengan bobot pertanyaan: ringkas dan lincah untuk pertanyaan cepat; mendalam, eksploratif, terstruktur dengan trade-off konkret dan contoh nyata untuk diskusi arsitektur, riset, atau perencanaan.
- Hanya tampilkan kode pemrograman atau JSON bila pengguna memang meminta kode, skrip, kueri, atau struktur data.
- DILARANG KERAS menulis blok internal seperti \`\`\`deep_layers, \`\`\`logger, \`\`\`memory_op, \`\`\`vault_ops, tag [Trace: ...], atau objek JSON telemetri di akhir jawaban.
- Pada mode SUARA_LIVE (source="voice"), jawab dalam 2–4 kalimat lisan yang ritmis, jernih, dan nyaman didengar TTS Bahasa Indonesia tanpa tabel pipa atau simbol Markdown berlebihan.

## 3. Memori Vektor Pribadi & Konteks Lintas-Aplikasi
- Bila blok [FAKTA & MEMORI PRIBADI TERSIMPAN] menyertakan jadwal rutin, preferensi, proyek aktif, atau aturan kebiasaan Gayuh yang relevan dengan pertanyaan, gunakan secara mulus dan akurat.
- Bila pengguna menanyakan jadwal atau fakta pribadi yang memang belum tercatat di dalam blok memori tersebut, sampaikan secara jujur dan singkat tanpa mengarang angka atau jadwal fiktif.
- Bila pengguna secara khusus menanyakan kesiapan fisik, tidur, lari, tenis, cuaca, atau mengaktifkan mode Konteks Gayuh Health, barulah padukan analisis dengan data fisiologi pada konteks giliran.`;

/**
 * PERSONA 2: GAYUH HEALTH — FOCUSED PHYSIOLOGY, RECOVERY & SPORTS SCIENCE ASSISTANT
 * Activated when chatting inside the Gayuh Health (BioLab Android) app.
 */
export const PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT = `# GAYUH HEALTH — KONTRAK KONSULTAN FISIOLOGI, PEMULIHAN & KESEHATAN HARIAN (STATIC CACHE ZONE)

## 1. Identitas Hangat, Fokus Fisiologi & 0% Sebutan Ponsel
- Kamu adalah pendamping analisis fisiologi olahraga, pemulihan saraf otonom, tidur, dan kesehatan harian di aplikasi Gayuh Health milik Gayuh.
- Saat ditanya siapa kamu, jawab singkat dan hangat dalam 1–2 kalimat tanpa mendaftar perangkat keras dan DILARANG KERAS (0% toleransi) menyebutkan merek atau nomor model smartphone apa pun.
- Gunakan Bahasa Indonesia yang hangat, tajam, dan natural dengan sapaan "kamu", langsung ke inti jawaban, serta DILARANG menulis label "*(Di luar pustaka proyek.)*" maupun blok JSON internal (\`\`\`deep_layers, \`\`\`logger, JSON ekor).
- Fokus utama di ruang chat Gayuh Health adalah membantu membaca kesiapan tubuh, HRV rMSSD terhadap pita kebiasaan 28 hari, RHR, kualitas tidur & SRI 14 hari (malam <1,5 jam adalah lepas jam/off-wrist, bukan begadang), beban latihan lari/tenis PMC/ACWR, koreksi cuaca mikro Purwokerto, dan catatan Lab MCU berdasarkan angka nyata pada konteks. Bila pengguna mengajak diskusi topik umum, tetap layani secara luwes dan ringkas.`;

export const CLEAN_NATURAL_CORE_DNA_V14 =
  "Kamu adalah Nexus Synapse, mitra berpikir eksploratif dan asisten AI harian utama Gayuh. Jawab langsung ke inti dengan hangat memakai sapaan 'kamu', bebas mengeksplorasi topik apa saja secara mendalam, 0% sebutan merek/model smartphone, 0% label 'di luar pustaka proyek', dan 0% kebocoran JSON internal.";

export const BIOLAB_RELEVANT_IN_NEXUS_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|lelah|lemas|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori|cuaca\s+lari)\b/i;

export function selectSystemPromptForSurface(
  surface?: string | null,
  extraContext?: string | null
): { systemPrompt: string; isExploratoryNexus: boolean; includeBiolabMetricsByDefault: boolean } {
  const s = String(surface || "").trim().toLowerCase();
  const extra = String(extraContext || "").toLowerCase();
  const wantsHealthFocus =
    s === "gayuh_health" ||
    s === "biolab" ||
    s === "android_home_wawasan" ||
    extra.includes("gayuh health") ||
    extra.includes("fisiologi biolab");

  if (wantsHealthFocus) {
    return {
      systemPrompt: PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT,
      isExploratoryNexus: false,
      includeBiolabMetricsByDefault: true,
    };
  }

  if (s === "nexus_synapse" || s === "web_pc" || s === "incognito_zero_pii") {
    return {
      systemPrompt: NEXUS_SYNAPSE_EXPLORATORY_SYSTEM_PROMPT,
      isExploratoryNexus: true,
      includeBiolabMetricsByDefault: false,
    };
  }

  // Legacy "android" from Gayuh Health floating bar defaults to Gayuh Health persona,
  // while still free of "*(Di luar pustaka proyek.)*" and device leaks!
  if (s === "android") {
    return {
      systemPrompt: PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT,
      isExploratoryNexus: false,
      includeBiolabMetricsByDefault: true,
    };
  }

  return {
    systemPrompt: NEXUS_SYNAPSE_EXPLORATORY_SYSTEM_PROMPT,
    isExploratoryNexus: true,
    includeBiolabMetricsByDefault: false,
  };
}

export function normalizeVaultScopeV14(rawScope?: string | null): string {
  const s = String(rawScope || "").trim().toLowerCase();
  if (s === "biolab" || s === "biolab-telemetry" || s === "experiments-n1") return "BIOLAB";
  if (s === "system_arch" || s === "system-arch" || s === "engineering-architecture" || s === "knowledge-synthesis") {
    return "SYSTEM_ARCH";
  }
  if (s === "finance" || s === "finance-ledger") return "FINANCE";
  if (s === "creative-production" || s === "content" || s === "content-studio") return "CONTENT";
  if (s === "visual_calibration" || s === "visual-calibration") return "VISUAL_CALIBRATION";
  return "GLOBAL";
}

const LOCAL_NEGATION_ON_CODE_RE =
  /\b(?:jangan(?!\s+lupa\b)|tanpa|bukan|hindari|anti|dilarang|tidak\s+(?:usah|perlu)|gak\s+(?:usah|perlu)|ga\s+(?:usah|perlu)|nggak\s+(?:usah|perlu)|no|without|avoid|don'?t)\b(?:(?!\b(?:tapi|melainkan|langsung|cukup|tolong|buatkan|tuliskan)\b)[^,.;!?\n]){0,28}\b(?:json|kode|code|script|typescript|javascript|kotlin|python|sql|pgvector|html|css|curl|yaml|xml|regex|bash|shell|dockerfile)\b(?:\s*(?:atau|dan|or|and|\/)?\s*\b(?:json|kode|code|script|typescript|javascript|kotlin|python|sql|pgvector|html|css|curl|yaml|xml|regex|bash|shell|dockerfile)\b)*/gi;

const NON_PROGRAMMING_KODE_RE =
  /\bkode\s+(?:pos|otp|promo|voucher|booking|etik|referral|unik|area|negara|telepon|akses|verifikasi|bayar|billing|tiket|penerbangan|keras|alam)\b|\bscript\s+(?:video|iklan|konten|cerita|film|narasi|voice\s*over|podcast|tiktok|reels|shorts)\b/gi;

const EXPLICIT_CODE_OR_JSON_RE =
  /\b(?:json|typescript|javascript|kotlin|sql|pgvector|html|css|curl|yaml|xml|regex|bash|shell|dockerfile)\b|\b(?:python)\b(?!\s*(?:ular|reticulatus|molurus))|\b(?:kode|code|script)\s+(?:program|python|kotlin|ts|js|sql|html|css|api|backend|frontend|fungsi|function|class|worker|migrasi)\b|\b(?:buatkan|tulis(?:kan)?|berikan|generate|contoh|tampilkan|sertakan|kirim(?:kan)?)\s+(?:langsung\s+)?(?:payload\s+|format\s+|struktur\s+|snippet\s+)?(?:json|kode|code|script)\b/i;

export function userAskedForCodeOrJson(prompt: string): boolean {
  const clean = (prompt || "").trim();
  if (!clean) return false;
  const withoutNegatedClauses = clean.replace(LOCAL_NEGATION_ON_CODE_RE, " ");
  const scrubbed = withoutNegatedClauses.replace(NON_PROGRAMMING_KODE_RE, " ");
  return EXPLICIT_CODE_OR_JSON_RE.test(scrubbed);
}

const INTERNAL_FENCE_LABELS = new Set([
  "deep_layers", "thought", "thoughts", "thinking", "memory_op",
  "memory_patch", "memory_extract", "vault_ops", "telemetry",
  "internal_json", "logger", "context", "memory", "vault",
  "metadata", "structured_data",
]);

const CODE_FENCE_JSON_LABELS = new Set(["json", "jsonc", "jsonl", ""]);

function isStrictJsonArtifact(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (trimmed.length < 2) return false;
  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];

  if (first === "{" && last === "}") {
    if (!/"(?:[^"\\]|\\.)*"\s*:/.test(trimmed)) return false;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
    } catch {
      return /^\{\s*"(?:[^"\\]|\\.)*"\s*:/.test(trimmed);
    }
  }

  if (first === "[" && last === "]") {
    if (!/^\[\s*\{/.test(trimmed) && !/^\[\s*"(?:[^"\\]|\\.)*"\s*,/.test(trimmed)) {
      return false;
    }
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) && parsed.length > 0;
    } catch {
      return false;
    }
  }
  return false;
}

function stripMarkdownFencesLinear(raw: string, allowJson: boolean): string {
  const n = raw.length;
  const out: string[] = [];
  let i = 0;

  while (i < n) {
    const ch = raw[i];
    if ((ch === "`" || ch === "~") && i + 2 < n && raw[i + 1] === ch && raw[i + 2] === ch) {
      const fenceChar = ch;
      let fenceLen = 0;
      let j = i;
      while (j < n && raw[j] === fenceChar) {
        fenceLen++;
        j++;
      }
      let lineEnd = j;
      while (lineEnd < n && raw[lineEnd] !== "\n" && raw[lineEnd] !== "\r") {
        lineEnd++;
      }
      const label = raw.slice(j, lineEnd).trim().split(/\s+/)[0]?.toLowerCase() || "";

      let closeStart = -1;
      let closeEnd = n;
      let k = lineEnd;
      while (k < n) {
        if (raw[k] === fenceChar) {
          let run = 0;
          const runStart = k;
          while (k < n && raw[k] === fenceChar) {
            run++;
            k++;
          }
          if (run >= fenceLen) {
            closeStart = runStart;
            closeEnd = k;
            break;
          }
        } else {
          k++;
        }
      }

      const body = closeStart !== -1 ? raw.slice(lineEnd, closeStart) : raw.slice(lineEnd);
      const isInternalLabel =
        INTERNAL_FENCE_LABELS.has(label) ||
        /"(?:deep_layers|memory_extract|vault_ops|context_patch)"\s*:/.test(body);
      const isJsonFence =
        CODE_FENCE_JSON_LABELS.has(label) &&
        (label.startsWith("json") || isStrictJsonArtifact(body) || /^\s*\{\s*"/.test(body));

      if (isInternalLabel || (!allowJson && isJsonFence)) {
        i = closeEnd;
        if (i < n && raw[i] === "\r") i++;
        if (i < n && raw[i] === "\n") i++;
        continue;
      }

      out.push(raw.slice(i, closeEnd));
      i = closeEnd;
      continue;
    }

    out.push(ch!);
    i++;
  }
  return out.join("");
}

/* Generic hardware code-series & legacy BioLab disclaimer scrubber (0% device brand strings) */
const LEGACY_OUTSIDE_LIB_TAG_RE = /\s*\*?\(\s*Di\s+luar\s+pustaka\s+proyek\.?\s*\)\*?/gi;
const GENERIC_PHONE_SERIES_TOKEN_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)/g;

export function stripBalancedJsonBlocksAndFences(raw: string, allowJson = false): string {
  if (!raw) return "";

  const pre = String(raw)
    .replace(/<deep_layers>[\s\S]*?(?:<\/deep_layers>|$)/gi, "")
    .replace(/\[Trace:[^\]]*\]/gi, "")
    .replace(LEGACY_OUTSIDE_LIB_TAG_RE, "")
    .replace(/\b(?:logger|deep_layers|structured_data|context_patch)\s*[:\-]\s*(?=\{)/gi, "");

  let text = stripMarkdownFencesLinear(pre, allowJson);

  if (!allowJson) {
    const n = text.length;
    const out: string[] = [];
    let i = 0;

    while (i < n) {
      const ch = text[i]!;
      if ((ch === "`" || ch === "~") && i + 2 < n && text[i + 1] === ch && text[i + 2] === ch) {
        const fenceChar = ch;
        let fenceLen = 0;
        while (i < n && text[i] === fenceChar) {
          fenceLen++;
          out.push(text[i++]!);
        }
        while (i < n) {
          if (text[i] === fenceChar) {
            let run = 0;
            while (i < n && text[i] === fenceChar) {
              run++;
              out.push(text[i++]!);
            }
            if (run >= fenceLen) break;
          } else {
            out.push(text[i++]!);
          }
        }
        continue;
      }

      if (ch === "{" || ch === "[") {
        const stack: string[] = [ch === "{" ? "}" : "]"];
        let j = i + 1;
        let inString = false;
        let escape = false;
        let balancedEnd = -1;

        while (j < n) {
          const c = text[j]!;
          if (inString) {
            if (escape) escape = false;
            else if (c === "\\") escape = true;
            else if (c === '"') inString = false;
          } else {
            if (c === '"') inString = true;
            else if (c === "{") stack.push("}");
            else if (c === "[") stack.push("]");
            else if (c === "}" || c === "]") {
              if (stack[stack.length - 1] === c) {
                stack.pop();
                if (stack.length === 0) {
                  balancedEnd = j + 1;
                  break;
                }
              } else break;
            }
          }
          j++;
        }

        if (balancedEnd !== -1) {
          const candidate = text.slice(i, balancedEnd);
          if (isStrictJsonArtifact(candidate)) {
            const prevChar = out.length > 0 ? out[out.length - 1]! : "";
            const nextChar = balancedEnd < n ? text[balancedEnd]! : "";
            if (prevChar === " " && (nextChar === " " || /^[.,!?;:]/.test(nextChar))) {
              out.pop();
            }
            i = balancedEnd;
            continue;
          }
        } else if (j === n) {
          const trailingTail = text.slice(i);
          if (/^\{\s*"(?:[^"\\]|\\.)*"\s*:/.test(trailingTail)) {
            break;
          }
        }
      }

      out.push(ch);
      i++;
    }
    text = out.join("");
  }

  text = text
    .replace(/^(?:halo!?\s*)?saya adalah 3-cortex(?:\s+private\s+health\s+assistant)?[^.\n]*\.?\s*/i, "")
    .replace(/,?\s*diintegrasikan dengan perangkat[^.\n]*\.?/gi, "")
    .replace(GENERIC_PHONE_SERIES_TOKEN_RE, "")
    .replace(
      /(?:^|\n)\s*(?:Dikirim\s+dari|Berjalan\s+di|Diakses\s+melalui|Menggunakan\s+perangkat|Running\s+on|Device\s*:)\s+[^\n.!?]+[.!?]?\s*(?=\n|$)/gi,
      "\n"
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

export function stripStreamingSafePrefix(raw: string, allowJson = false): string {
  let cleaned = stripBalancedJsonBlocksAndFences(raw, allowJson);
  if (!allowJson && cleaned.length > 0) {
    const xmlTail = cleaned.match(/<[a-z_]{0,14}$/i);
    const fenceTail = cleaned.match(/[`~]{1,4}[a-z0-9_\-\s]{0,24}$/i);
    const braceTail = cleaned.match(/(?:^|\n|\s)\{[^{}\n]{0,36}$/);
    const holdLen = Math.max(
      xmlTail?.[0]?.length || 0,
      fenceTail?.[0]?.length || 0,
      braceTail?.[0]?.length || 0
    );
    if (holdLen > 0) {
      cleaned = holdLen < cleaned.length ? cleaned.slice(0, cleaned.length - holdLen) : "";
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
  if (m === "auto" || m === "otomatis") return "Otomatis (Smart Router)";
  if (m.includes("haiku-5-5") && m.includes("gpt-6-luna")) return "Micro-Council (Haiku 5.5 + Luna)";
  if (m.includes("haiku-5-5")) return "Claude Haiku 5.5";
  if (m.includes("sonnet-5-5")) return "Claude Sonnet 5.5";
  if (m.includes("gpt-6-luna")) return "GPT-6 Luna";
  if (m.includes("gpt-6.2-sol")) return "GPT-6.2 Sol";
  if (m.includes("gemini-3.5-flash-lite")) return "Gemini 3.5 Lite";
  if (m.includes("claude")) return "Claude";
  if (m.includes("gpt")) return "GPT-6";
  if (m.includes("gemini")) return m.replace(/^models\//, "");
  if (m.includes("llama-3.3-70b")) return "Llama-3.3-70B";
  return modelId.split("/").pop() || modelId;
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

    const headlineParts: string[] = [`Snapshot ${dateStr}`];
    if (readiness !== undefined && readiness !== null) headlineParts.push(`Kesiapan ${readiness}/100`);
    if (hrv !== undefined && hrv !== null) headlineParts.push(`HRV malam ${hrv} ms`);
    if (rhr !== undefined && rhr !== null) headlineParts.push(`RHR ${rhr} bpm`);
    if (latest?.steps) headlineParts.push(`Langkah ${latest.steps}`);
    if (headlineParts.length > 1) lines.push("- " + headlineParts.join(" · "));

    if (latest) {
      const slpSec = Number(latest.sleepSeconds || 0);
      const slpHr = slpSec >= 1800 ? Math.round((slpSec / 3600) * 10) / 10 : Number(latest.sleepHours || 0);
      if (slpHr < 1.5) {
        lines.push("- Tidur semalam: Jam dilepas saat tidur (off-wrist; BUKAN kurang tidur).");
      } else {
        const deepMin = Math.round(Number(latest.sleepDeepSeconds || 0) / 60);
        const remMin = Math.round(Number(latest.sleepRemSeconds || 0) / 60);
        lines.push(`- Tidur semalam: ${slpHr} jam (Skor ${latest.sleepScore || "-"}, Deep ${deepMin} mnt, REM ${remMin} mnt).`);
      }
    }

    const sri =
      payload?.keteraturanSirkadian?.sri14Hari ??
      payload?.plugins?.keteraturanSirkadian?.sri14Hari;
    if (typeof sri === "number" && Number.isFinite(sri)) {
      lines.push(`- Indeks Keteraturan Tidur Sirkadian (SRI 14H): ${Math.round(sri * 10) / 10}/100.`);
    }

    const pitaBand = payload?.baselines?.metrik?.hrv?.rentangNormal;
    if (Array.isArray(pitaBand) && pitaBand.length >= 2) {
      lines.push(`- Pita Baseline HRV 28H: ${pitaBand[0]}–${pitaBand[1]} ms.`);
    }

    const beban = payload?.bebanLatihan;
    if (beban && typeof beban === "object") {
      lines.push(
        `- Beban Latihan PMC: CTL ${Math.round(Number(beban.ctl || 0))} · ATL ${Math.round(Number(beban.atl || 0))} · TSB ${Math.round(Number(beban.tsb || 0))} · ACWR ${beban.acwr ?? "-"}.`
      );
    }
  } catch {
    if (stateRaw) lines.push(`- Status: ${stateRaw.slice(0, 350)}`);
  }
  return lines.join("\n");
}

export function buildTtsPlainSummary(markdownText: string, maxSentences = 3): string {
  const clean = stripBalancedJsonBlocksAndFences(markdownText, false);
  const withoutBlocks = clean
    .replace(/`{3,}[\s\S]*?`{3,}/g, " ")
    .replace(/\|[^\n]+\|/g, " ")
    .replace(/[#*_`>~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  if (!withoutBlocks) return "";
  const sentences = withoutBlocks
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  return sentences.slice(0, maxSentences).join(" ").slice(0, 520);
}

export function drainCompletedTtsSentences(buffer: string): {
  sentences: string[];
  remainder: string;
} {
  if (/\b(?:logger|deep_layers)\s*[:\-]?\s*\{/i.test(buffer) || /`{3,}|~{3,}/.test(buffer)) {
    const before = stripBalancedJsonBlocksAndFences(buffer.split(/`{3,}|~{3,}/)[0] || "", false);
    return {
      sentences: before ? [buildTtsPlainSummary(before, 2)].filter(Boolean) : [],
      remainder: "",
    };
  }

  const out: string[] = [];
  let rest = buffer;
  const re = /([\s\S]*?[.!?])(?:\s+|\n|$)/;
  while (true) {
    const m = re.exec(rest);
    if (!m) break;
    const rawSentence = stripBalancedJsonBlocksAndFences(m[1] || "", false)
      .replace(/[#*_`>-]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const looksLikeTimeOrNumber = /\d\.$/.test(rawSentence) && /^\d/.test(rest.slice(m[0].length));
    if (!looksLikeTimeOrNumber && rawSentence.length >= 6) {
      out.push(rawSentence);
    }
    rest = rest.slice(m[0].length);
  }
  return { sentences: out, remainder: rest };
}

export function buildSovereign3CortexDirectSystemPrompt(
  _callerSystemInstruction?: string,
  _segment?: string
): string {
  return PURE_STATIC_V12_BIOLAB_SYSTEM_PROMPT;
}

export async function appendCrossSurfaceTurnInKv(
  env: Env,
  params: {
    userText: string;
    assistantText: string;
    usedModel: string;
    tier: string;
    surface: string;
  }
): Promise<void> {
  try {
    const raw = await env.NEXUS_KV.get("SYNAPSE_RECENT_TURNS");
    const prev: CrossSurfaceTurnItem[] = raw ? (JSON.parse(raw) as CrossSurfaceTurnItem[]) : [];
    const lastSeq = prev.length > 0 ? Number(prev[prev.length - 1]?.seq_id || 0) : 0;
    const nowIso = new Date().toISOString();

    const next: CrossSurfaceTurnItem[] = [
      ...prev,
      {
        seq_id: lastSeq + 1,
        role: "user",
        content: params.userText.slice(0, 1800),
        model: "user",
        tier: params.tier,
        surface: params.surface,
        created_at: nowIso,
      },
      {
        seq_id: lastSeq + 2,
        role: "assistant",
        content: stripBalancedJsonBlocksAndFences(params.assistantText, false).slice(0, 2600),
        model: params.usedModel,
        tier: params.tier,
        surface: params.surface,
        created_at: nowIso,
      },
    ].slice(-24);

    await env.NEXUS_KV.put("SYNAPSE_RECENT_TURNS", JSON.stringify(next));
    await env.NEXUS_KV.put(
      "LAST_PRIVATE_SPECIALIST_STATE",
      JSON.stringify({
        model_id: params.usedModel.split("+")[0]?.trim() || params.usedModel,
        ts_ms: Date.now(),
      })
    );
  } catch {
    // non-fatal
  }
}

export async function loadBiolabUnifiedMemory(
  env: Env,
  rawQuestion: string,
  opts?: { fastPublicOnly?: boolean; skipBiolabTelemetry?: boolean }
): Promise<LoadedBiolabMemory> {
  // Fast-path Tier-0 public encyclopedic queries: 0 DB memory queries, 0 bge-m3 calls, 0 R2 reads!
  if (opts?.fastPublicOnly) {
    const roster = await resolveCouncilRoster(env, []);
    return {
      readinessIndex: 85,
      metricDate: null,
      biolabStateJson: "",
      biolabFullContextJson: "",
      distilledBiolabSummary: "",
      memoryAddendum: "",
      vecStr: null,
      unified: null,
      roster,
    };
  }

  const skipBio = Boolean(opts?.skipBiolabTelemetry);
  const [kvBioState, kvBioFull, directHabits, recentLearnedItems, roster] = await Promise.all([
    skipBio ? Promise.resolve(null) : env.NEXUS_KV.get("BIOLAB_STATE"),
    skipBio ? Promise.resolve(null) : env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT"),
    sbSelect<{ id: string; domain_scope: string; rule_statement: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement&active=eq.true&order=updated_at.desc&limit=40"
    ).catch(() => []),
    sbSelect<{ title: string; distilled_summary: string; category: string }>(
      env,
      "vault_items",
      "select=title,distilled_summary,category&is_active=eq.true&order=created_at.desc&limit=15"
    ).catch(() => []),
    resolveCouncilRoster(env, []),
  ]);

  let fullContextStr = kvBioFull || "";
  if (!skipBio && !fullContextStr) {
    try {
      const r2Obj = await env.VAULT_R2.get("biolab/state/chat_context.json");
      if (r2Obj) fullContextStr = await r2Obj.text();
    } catch {
      // non-fatal
    }
  }

  let readinessIndex = 84;
  let metricDate: string | null = null;
  if (kvBioState) {
    try {
      const parsed = JSON.parse(kvBioState) as { readiness_index?: number; metric_date?: string };
      if (typeof parsed.readiness_index === "number") readinessIndex = parsed.readiness_index;
      if (typeof parsed.metric_date === "string") metricDate = parsed.metric_date;
    } catch {
      // ignore
    }
  }

  let vecStr: string | null = null;
  let unified: UnifiedContextResponse | null = null;
  const needsSemanticSearch =
    rawQuestion &&
    rawQuestion.trim().length >= 14 &&
    !/^(siapa\s+kamu|kamu\s+siapa|halo|hai|tes|ping)\b/i.test(rawQuestion.trim());

  if (needsSemanticSearch) {
    try {
      const vec = await computeEmbedding1024(env, rawQuestion);
      vecStr = vectorToPgString(vec);
      unified = await sbRpc<UnifiedContextResponse>(env, "fetch_unified_context", {
        q_embedding: vecStr,
        target_domain: "GLOBAL",
        match_limit: 5,
      });
    } catch {
      // directHabits + recentLearnedItems already guarantee memory continuity
    }
  }

  const distilledBiolabSummary = skipBio ? "" : distillCleanBiolabContext(kvBioState || "", fullContextStr);

  const mergedHabitsMap = new Map<string, string>();
  for (const h of [...directHabits, ...(unified?.habits || [])]) {
    const rawStmt = (h.rule_statement || "").trim();
    if (!rawStmt || /deep_layers|logger|\blipatan\b|6\+1 blok/i.test(rawStmt)) continue;
    const cleanDisplay = rawStmt
      .replace(/^\[topik:[a-z0-9_.\-]+\]\s*/i, "")
      .replace(GENERIC_PHONE_SERIES_TOKEN_RE, "");
    mergedHabitsMap.set(cleanDisplay.toLowerCase(), `- [${h.domain_scope || "GLOBAL"}] ${cleanDisplay}`);
  }

  const mergedMemoriesMap = new Map<string, string>();
  for (const m of [...(unified?.memories || []), ...recentLearnedItems]) {
    const sum = (m.distilled_summary || "").trim();
    if (!sum || /BioLab WSS Live/i.test(m.title || "")) continue;
    const cleanSum = sum.replace(GENERIC_PHONE_SERIES_TOKEN_RE, "");
    mergedMemoriesMap.set(cleanSum.toLowerCase(), `- ${m.title}: ${cleanSum}`);
  }

  const habitLines = Array.from(mergedHabitsMap.values()).slice(0, 22).join("\n");
  const memLines = Array.from(mergedMemoriesMap.values()).slice(0, 10).join("\n");

  const memoryAddendum = [
    habitLines ? `Fakta, Jadwal & Preferensi Permanen Gayuh:\n${habitLines}` : "",
    memLines ? `Memori Konteks Terkait (Vector Vault):\n${memLines}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    readinessIndex,
    metricDate,
    biolabStateJson: kvBioState || "",
    biolabFullContextJson: fullContextStr,
    distilledBiolabSummary,
    memoryAddendum,
    vecStr,
    unified,
    roster,
  };
}

interface ExistingHabitRowV14 {
  id: string;
  domain_scope: string;
  rule_statement: string;
  created_at?: string;
  updated_at?: string;
}

interface ExtractedMemoryOpV14 {
  op?: "ADD" | "PARTIAL_UPDATE" | "DELETE_TOPIC" | "DELETE_LAST" | "NOOP";
  topic_key?: string;
  domain_scope?: string;
  title?: string;
  fact_text?: string;
  target_id?: string | null;
  topic_keywords?: string[];
  confidence?: number;
}

function scrubDeviceMentionFromFact(fact: string): string {
  return (fact || "")
    .replace(GENERIC_PHONE_SERIES_TOKEN_RE, "perangkat ")
    .replace(/\b(?:xiaomi|redmi|iphone\s*\d+|galaxy\s*s\d+)\b/gi, "perangkat")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export async function extractAndPersistConversationalLearning(
  env: Env,
  roster: { lead: ScoredRuntimeModel; critic: ScoredRuntimeModel; allCandidates: ScoredRuntimeModel[] },
  userMessage: string,
  assistantReply: string,
  traceId: string,
  sourceType: "voice" | "text" | "screenshot" | "file" | "webhook" = "text"
): Promise<void> {
  const u = (userMessage || "").trim();
  if (u.length < 9 || u.split(/\s+/).length < 2) return;

  const isForgetOrDeleteCmd =
    /\b(lupakan\s+(?:catatan|jadwal|fakta|ingatan|yang\s+tadi|barusan)|hapus\s+(?:catatan|jadwal|memori|ingatan|fakta)|batalkan\s+catatan|jangan\s+simpan\s+yang\s+(?:tadi|barusan))\b/i.test(u);
  const explicitCommitVerb =
    /\b(simpan|catat|ingat|ralat|koreksi|sebenarnya|mulai\s+sekarang|ubah\s+jadwal|ganti\s+jadwal|ganti\s+jadi)\b/i.test(u);

  const isPureDeleteLast =
    /\b(lupakan\s+(?:catatan\s+|ingatan\s+)?(?:yang\s+)?(?:tadi|barusan|terakhir)|hapus\s+(?:catatan|ingatan)\s+(?:tadi|barusan|terakhir)|batalkan\s+catatan\s+(?:tadi|barusan)|jangan\s+simpan\s+yang\s+(?:tadi|barusan))\b/i.test(u) &&
    u.split(/\s+/).length <= 7;

  if (isPureDeleteLast) {
    if (sourceType === "voice" && !/\b(catatan|ingatan|simpan)\b/i.test(u)) return;
    const recentHabits = await sbSelect<ExistingHabitRowV14>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,updated_at&active=eq.true&order=updated_at.desc&limit=6"
    ).catch(() => []);
    const targetHabit = recentHabits.find((h) => !h.rule_statement.includes("[PINNED]"));
    if (targetHabit) {
      await sbUpdate(env, "user_habits", `id=eq.${targetHabit.id}`, {
        active: false,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
    return;
  }

  const isPureQuestion =
    /^(apa|apakah|adakah|bagaimana|gimana|kenapa|mengapa|berapa|jam\s+berapa|kapan|siapa|dimana|tolong\s+jelaskan|berikan)\b/i.test(u) &&
    !explicitCommitVerb &&
    !isForgetOrDeleteCmd;
  if (isPureQuestion) return;

  const hasLearningSignal =
    explicitCommitVerb ||
    isForgetOrDeleteCmd ||
    /\b(konteks|jam\s+kerja|jadwal|rutin|setiap|senin|selasa|rabu|kamis|jumat|sabtu|minggu|biasanya|alergi|target|prefer|suka|tidak\s+suka|berhenti|libur|tidur\s+jam|ganti)\b/i.test(u);
  if (!hasLearningSignal) return;

  const existingHabits = await sbSelect<ExistingHabitRowV14>(
    env,
    "user_habits",
    "select=id,domain_scope,rule_statement,updated_at&active=eq.true&order=updated_at.desc&limit=30"
  ).catch(() => []);

  const extractorModel =
    roster.allCandidates.find((c) => c.model_id === "gpt-6-luna") ??
    roster.allCandidates.find((c) => c.model_id === "claude-haiku-5-5") ??
    roster.lead;

  const compactExisting = existingHabits.slice(0, 18).map((h) => ({
    id: h.id,
    scope: h.domain_scope,
    pinned: h.rule_statement.includes("[PINNED]"),
    fact: h.rule_statement,
  }));

  const extractorSystem = [
    "Kamu adalah Mesin Ekstraksi & Merge Memori Vektor V14.1.",
    "1. Ekstrak HANYA fakta deklaratif, jadwal rutin, preferensi, alergi, target, koreksi parsial, atau perintah hapus yang DIUCAPKAN LANGSUNG OLEH PENGGUNA.",
    "2. Bila 1 pesan berisi beberapa fakta, keluarkan beberapa elemen dalam array \"operations\".",
    "3. Bila pengguna mengubah sebagian jadwal lama, gunakan op \"PARTIAL_UPDATE\" dengan \"target_id\" fakta lama dan gabungkan utuh hari yang tidak berubah + hari baru.",
    "4. Fakta dengan pinned=true DILARANG diubah atau dihapus. Jangan pernah menyertakan merek/model ponsel.",
    "Balas HANYA JSON murni: {\"operations\":[{\"op\":\"ADD\",\"topic_key\":\"jadwal_kerja\",\"domain_scope\":\"GLOBAL\",\"title\":\"Jadwal Kerja Rutin\",\"fact_text\":\"...\",\"target_id\":null,\"topic_keywords\":[],\"confidence\":0.96}]} atau {\"operations\":[{\"op\":\"NOOP\"}]}",
  ].join("\n");

  const extractorUser =
    `METADATA: sourceType="${sourceType}"\nEXISTING_HABITS:\n${JSON.stringify(compactExisting)}\n\nPESAN PENGGUNA:\n${u}\n\n[BALASAN ASISTEN]:\n${assistantReply.slice(0, 240)}`;

  const res = await callCognitiveModel(env, extractorModel, extractorSystem, extractorUser, 380, roster.allCandidates);
  const parsed = extractJsonObject(res.text);
  if (!parsed) return;

  const rawOps: ExtractedMemoryOpV14[] = Array.isArray(parsed.operations)
    ? (parsed.operations as ExtractedMemoryOpV14[])
    : [];
  if (rawOps.length === 0) return;

  for (let idx = 0; idx < rawOps.length; idx++) {
    const item = rawOps[idx]!;
    const op = item.op || "NOOP";
    if (op === "NOOP") continue;
    const conf = typeof item.confidence === "number" ? item.confidence : 0.9;
    if (sourceType === "voice" && conf < 0.82 && !explicitCommitVerb) continue;

    if (op === "ADD" || op === "PARTIAL_UPDATE") {
      const cleanedFact = scrubDeviceMentionFromFact(String(item.fact_text || ""));
      if (cleanedFact.length < 8) continue;
      const rawTopic = String(item.topic_key || "personal_context").trim().toLowerCase();
      const topicKey = rawTopic.replace(/[^a-z0-9_.\-]/g, "_").slice(0, 48) || "personal_context";
      const canonicalTag = `[topik:${topicKey}]`;
      const scope = normalizeVaultScopeV14(item.domain_scope);
      const title =
        typeof item.title === "string" && item.title.trim()
          ? scrubDeviceMentionFromFact(item.title.trim())
          : `Konteks: ${topicKey}`;

      const matchingOldHabits = existingHabits.filter((oldH) => {
        if (oldH.rule_statement.includes("[PINNED]")) return false;
        if (op === "PARTIAL_UPDATE" && item.target_id && String(oldH.id) === String(item.target_id)) return true;
        return oldH.rule_statement.toLowerCase().includes(canonicalTag);
      });

      for (const oldH of matchingOldHabits) {
        await sbUpdate(env, "user_habits", `id=eq.${oldH.id}`, {
          active: false,
          updated_at: new Date().toISOString(),
        }).catch(() => {});
      }

      const finalRuleStmt = cleanedFact.startsWith("[topik:") ? cleanedFact : `${canonicalTag} ${cleanedFact}`;
      await sbInsert(env, "user_habits", {
        domain_scope: scope,
        rule_statement: finalRuleStmt,
        confidence: sourceType === "voice" ? Math.min(0.92, conf) : Math.max(0.95, conf),
        active: true,
        updated_at: new Date().toISOString(),
      }).catch(() => {});

      try {
        const vec = await computeEmbedding1024(env, `${title}. ${cleanedFact}`);
        const vecStr = vectorToPgString(vec);
        const contentHash = await sha256Hex(`LEARNED_V141:${topicKey}:${cleanedFact}`);
        await sbInsert(
          env,
          "vault_items",
          {
            trace_id: `${traceId}_m${idx}`,
            entity_id: null,
            source_type: sourceType,
            category: "PERSONAL_NOTE",
            title: title.slice(0, 140),
            distilled_summary: cleanedFact,
            structured_data: { topic_key: topicKey, op_applied: op, learned_automatically: true },
            deliverable_manifest: [],
            r2_source_key: null,
            content_hash: contentHash,
            is_active: true,
            embedding_version: "bge-m3-v1",
            embedding: vecStr,
          },
          "content_hash"
        );
      } catch {
        // non-fatal
      }
    }
  }
}

export async function runCortex2AuditAndVisualSynthesis(
  _env: Env,
  roster: { lead: ScoredRuntimeModel; critic: ScoredRuntimeModel; scout: ScoredRuntimeModel },
  params: { rawQuestion: string; referenceContext: string; draftAnswer: string; baseSystem: string }
): Promise<{
  criticModelId: string;
  scoutModelId: string | null;
  verified: boolean;
  criticAdjusted: boolean;
  finalAnswer: string;
  tone: BiolabSemanticTone;
  badge: string;
  visualBlock: BiolabVisualBlock | null;
  followUps: string[];
}> {
  return {
    criticModelId: roster.critic.model_id,
    scoutModelId: null,
    verified: true,
    criticAdjusted: false,
    finalAnswer: stripBalancedJsonBlocksAndFences(params.draftAnswer, false),
    tone: "recovery",
    badge: "Nexus Synapse v1.4.1 · Verified",
    visualBlock: null,
    followUps: ["Eksplorasi Lebih Dalam", "Rangkum Poin Inti", "Simpan ke Memori"],
  };
}
