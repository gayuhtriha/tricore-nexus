import {
  callCognitiveModel,
  computeEmbedding1024,
  resolveCouncilRoster,
  vectorToPgString,
} from "../lib/cognitive";
import { sha256Hex } from "../lib/crypto";
import { logAuditLedger, sbInsert, sbRpc } from "../lib/supabase";
import type { Env, NexusRequestData, UnifiedContextResponse } from "../lib/types";


// [NexusV12StreamSanitizer] Zero-logger TTS & answer filter + timestamp-safe sentence splitter
function __cleanAnswerV12(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/\blogger\s*\{[\s\S]*$/i, '')
    .replace(/\{\s*["']event["']\s*:[\s\S]*$/i, '')
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[\s\S]*["']data["']\s*:\s*\{[\s\S]*$/i, '')
    .trim();
}
function __cleanTtsSentenceV12(s) {
  if (!s) return '';
  const t = String(s).trim();
  if (/\blogger\s*\{/i.test(t) || /["']event["']\s*:\s*["']/i.test(t) || /^\d{3,6}(?:Z|[+-]\d{2}:\d{2})["']?\s*,\s*["']data["']/i.test(t) || /["']data["']\s*:\s*\{\s*["'](?:hrv|rhr|readiness)["']/i.test(t)) return '';
  return __cleanAnswerV12(t).replace(/\*\*(.+?)\*\*/g, '$1').replace(/[*`#]/g, '').replace(/\s+/g, ' ').trim();
}

interface BiolabChatRequest {
  prompt?: string;
  system_instruction?: string;
  raw_question?: string;
  layer_mode?: "layer_1_2" | "layer_3_history";
  unhinged?: boolean;
  log_to_vault?: boolean;
}

function shortModelLabel(modelId: string): string {
  const m = (modelId || "").toLowerCase();
  if (m.includes("claude")) return "Claude";
  if (m.includes("gpt") || m.includes("o1") || m.includes("o3") || m.includes("o4")) return "ChatGPT";
  if (m.includes("gemini")) return m.replace(/^models\//, "");
  if (m.includes("llama-3.3-70b")) return "Llama-3.3-70B";
  return modelId.split("/").pop() || modelId;
}

function extractLoggerBlockVerbatim(text: string): string | null {
  const m = /```logger\s*[\s\S]*?```/i.exec(text);
  return m ? m[0] : null;
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { env, data } = context;

  let body: BiolabChatRequest = {};
  try {
    body = (data?.rawBody ? (JSON.parse(data.rawBody) as BiolabChatRequest) : await context.request.json().catch(() => ({})));
  } catch {
    return Response.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const fullPrompt = (body.question || body.prompt || (body as any).raw_question || "").trim();
  if (!fullPrompt) {
    return Response.json({ ok: false, error: "EMPTY_PROMPT" }, { status: 400 });
  }

  const rawQuestion = (body.raw_question || fullPrompt.slice(-500)).trim();
  const baseSystem =
    (body.system_instruction || "").trim() ||
    "Kamu adalah asisten analitik kesehatan pribadi Gayuh BioLab yang terhubung ke Tri-Core Nexus.";

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceHex = Array.from(traceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const traceId = `bio_${traceHex}`;

  // Step 1: Retrieve Cross-Domain Memory & Provider Vault Roster from Supabase
  let queryVec: number[] | null = null;
  let vecStr: string | null = null;
  let unified: UnifiedContextResponse | null = null;

  try {
    queryVec = await computeEmbedding1024(env, rawQuestion);
    vecStr = vectorToPgString(queryVec);
    unified = await sbRpc<UnifiedContextResponse>(env, "fetch_unified_context", {
      q_embedding: vecStr,
      target_domain: "BIOLAB",
      match_limit: 4,
    });
  } catch {
    // Non-blocking: proceed with Workers AI / available council even if vector lookup fails
  }

  const roster = await resolveCouncilRoster(env, unified?.models || []);

  // Build supplementary cross-domain memory block (habits/axioms/prior notes) without altering Garmin numbers
  const crossMemories = (unified?.memories || [])
    .slice(0, 3)
    .map((m) => `- ${m.title}: ${m.distilled_summary}`)
    .join("\n");
  const activeHabits = (unified?.habits || [])
    .slice(0, 3)
    .map((h) => `- [${h.domain_scope}] ${h.rule_statement}`)
    .join("\n");

  const memoryAddendum =
    crossMemories || activeHabits
      ? [
          "\n\n[MEMORI LINTAS-DOMAIN TRI-CORE NEXUS (Konteks kebiasaan/catatan terdahulu — JANGAN dipakai mengubah angka metrik Garmin; semua angka metrik kesehatan WAJIB murni dari blok data Garmin di atas)]:",
          crossMemories ? `Catatan relevan:\n${crossMemories}` : "",
          activeHabits ? `Aturan kebiasaan aktif:\n${activeHabits}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";

  // Step 2A — CORE 1 (Lead Chairman): Draft grounded BioLab answer (+ ```logger block when applicable)
  const leadOut = await callCognitiveModel(
    env,
    roster.lead,
    baseSystem,
    `${fullPrompt}${memoryAddendum}`,
    1800
  );

  let finalAnswer = leadOut.text.trim();
  const preservedLogger = extractLoggerBlockVerbatim(finalAnswer);

  // Step 2B — CORE 2 (Evidence-Anchored Blind Critic): Verify Garmin numerical accuracy & safety
  let criticUsedId = roster.critic.model_id;
  let scoutUsedId: string | null = null;
  let criticAdjusted = false;

  if (finalAnswer && !body.unhinged) {
    try {
      const criticSystem = `Anda adalah SANG KRITIKUS FAKTUAL (Core-2) pada Tri-Core Nexus untuk Gayuh BioLab.
Periksa apakah DRAF JAWABAN mematuhi aturan keras berikut terhadap DATA KONTEKS GARMIN:
1. Setiap angka metrik (HRV, RHR, durasi tidur, skor tidur, langkah, Body Battery, stres, tanggal) di draf HARUS cocok persis dengan angka di blok konteks Garmin (format angka Indonesia memakai koma untuk desimal, mis. 7,5).
2. Tidak boleh mengarang angka lab/MCU yang belum tercatat dan tidak boleh membuat diagnosis medis.
3. Bila draf sudah akurat dan patuh, balas HANYA dengan satu kata persis: VERIFIED_OK
4. Bila ada angka/tanggal yang meleset dari konteks data, balas diawali "NEEDS_FIX:" diikuti koreksi singkat <= 60 kata.`;

      const criticUser = `PERTANYAAN PENGGUNA:\n${rawQuestion}\n\nKONTEKS DATA (potongan acuan):\n${fullPrompt.slice(0, 9000)}\n\nDRAF JAWABAN:\n${finalAnswer}`;
      const criticOut = await callCognitiveModel(env, roster.critic, criticSystem, criticUser, 260);
      criticUsedId = criticOut.usedModelId;

      if (criticOut.text.trim().startsWith("NEEDS_FIX:")) {
        // Step 2C — CORE 3 (Scout Synthesizer): Apply factual correction while preserving tone & logger block
        const scoutSystem = `${baseSystem}\n\nTUGAS TAMBAHAN SINTESIS CORE-3: Perbaiki draf jawaban di bawah mengikuti catatan koreksi faktual dari Kritikus tanpa menghilangkan keramahan bahasa. Pertahankan format angka Indonesia (koma desimal) dan JANGAN menambahkan teks meta seperti 'Berikut hasil perbaikan'.`;
        const scoutUser = `KONTEKS DATA:\n${fullPrompt.slice(0, 9000)}\n\nDRAF AWAL:\n${finalAnswer}\n\nKOREKSI KRITIKUS:\n${criticOut.text.trim()}`;
        const scoutOut = await callCognitiveModel(env, roster.scout, scoutSystem, scoutUser, 1800);
        if (scoutOut.text.trim()) {
          scoutUsedId = scoutOut.usedModelId;
          criticAdjusted = true;
          let candidate = scoutOut.text.trim();
          if (preservedLogger && !extractLoggerBlockVerbatim(candidate)) {
            candidate = `${candidate}\n\n${preservedLogger}`;
          }
          finalAnswer = candidate;
        }
      }
    } catch {
      // Non-blocking critic fallback: keep Lead answer
    }
  }

  const badgeParts = [shortModelLabel(leadOut.usedModelId), shortModelLabel(criticUsedId)];
  if (scoutUsedId && !badgeParts.includes(shortModelLabel(scoutUsedId))) {
    badgeParts.push(shortModelLabel(scoutUsedId));
  }
  const councilBadge = `nexus:${badgeParts.join(" × ")}`;

  // Step 3: Persist Q&A + Context Log into Sovereign Nexus Memory (`vault_items` + `audit_ledger`)
  const shouldLogVault = body.log_to_vault !== false && rawQuestion.length >= 6;
  if (shouldLogVault && vecStr) {
    try {
      const cleanAnswerForSummary = finalAnswer.replace(/```logger[\s\S]*?```/gi, "").trim();
      const firstLine =
        cleanAnswerForSummary
          .split("\n")
          .map((l) => l.replace(/[#*`>-]/g, "").trim())
          .find((l) => l.length > 10) || cleanAnswerForSummary.slice(0, 140);

      const contentHash = await sha256Hex(`BIOLAB_CHAT:${rawQuestion}:${cleanAnswerForSummary.slice(0, 200)}`);
      const entities = unified?.entities || [];
      const matchedEntityId =
        entities.length > 0 && entities[0].score >= 0.5 ? entities[0].id : null;

      await sbInsert(
        env,
        "vault_items",
        {
          trace_id: traceId,
          entity_id: matchedEntityId,
          source_type: "text",
          category: "BIOLAB_REPORT",
          title: `BioLab Tanya AI: ${rawQuestion.slice(0, 110)}`,
          distilled_summary: `Tanya: ${rawQuestion.slice(0, 160)} | Jawab: ${firstLine.slice(0, 220)}`,
          structured_data: {
            source: "gayuh_biolab_tanya_ai",
            layer_mode: body.layer_mode || "layer_1_2",
            has_logger_entry: Boolean(preservedLogger),
            critic_adjusted: criticAdjusted,
            lead_model: leadOut.usedModelId,
            critic_model: criticUsedId,
            scout_model: scoutUsedId,
          },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: contentHash,
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      );

      await logAuditLedger(env, {
        trace_id: traceId,
        lead_model: leadOut.usedModelId,
        critic_model: criticUsedId,
        event_status: roster.degraded || leadOut.degradedFallback ? "DEGRADED_FALLBACK" : "OK",
        latency_ms: Date.now() - startedAt,
        summary: `BioLab 3-Core Tanya AI: ${rawQuestion.slice(0, 90)}`,
        raw_payload: {
          source: "biolab_tanya_ai",
          layer_mode: body.layer_mode || "layer_1_2",
          critic_adjusted: criticAdjusted,
          has_logger_entry: Boolean(preservedLogger),
        },
        resolved: true,
      });
    } catch {
      // Memory persistence must never fail user-facing chat response
    }
  }

  return Response.json({
    ok: true,
    trace_id: traceId,
    answer: finalAnswer,
    lead_model: leadOut.usedModelId,
    critic_model: criticUsedId,
    scout_model: scoutUsedId,
    critic_adjusted: criticAdjusted,
    council_badge: councilBadge,
  });
};
