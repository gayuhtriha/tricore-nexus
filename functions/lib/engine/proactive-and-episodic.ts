import { composeRealisticIndonesianBrief182 } from "../humanizer-id-v182";
import {
  canonicalizeTopicKey150,
  classifyDomain150,
  isQaProbeText160,
  sha256Hex142,
  stripAttachmentsAndHints150,
  type V142Env,
} from "./core-types-crypto";
import { embed1024Str150, sbInsert142, sbSelect142 } from "./supabase-embed";
import { PHONE_TOKEN_SCRUB_RE } from "./wallet-and-router";
import { ID_DAYS_170, formatIndonesianDateLabel170 } from "./biolab-narrative";
import { computeHolisticTrendAndWorkCoach170 } from "./context-loader";

export async function captureEpisodicConversation170(
  env: V142Env,
  rawPrompt: string,
  assistantAnswer: string,
  usedModel: string,
  surface = "nexus_synapse"
): Promise<{ captured: boolean; trace_id?: string; topic_slug?: string; category?: string }> {
  if (String(surface || "").toLowerCase() === "incognito_zero_pii") return { captured: false };
  const { userStatementOnlyForMemory } = stripAttachmentsAndHints150(rawPrompt);
  const u = (userStatementOnlyForMemory || rawPrompt || "").trim();
  const a = String(assistantAnswer || "").trim();
  if (u.length < 18 || a.length < 40) return { captured: false };
  if (/PARAMETER\s*\|\s*NILAI_DAN_SATUAN/i.test(u)) return { captured: false };
  if (/^\s*(?:lupakan|hapus|jangan\s+simpan|batalkan\s+catatan|halo|hai|tes|ping|oke|terima\s*kasih|makasih)\b/i.test(u) || /\b(?:lupakan\s+catatan|hapus\s+memori|hapus\s+catatan|masih\s+bodoh|tidak\s+bisa\s+merecall)\b/i.test(u)) return { captured: false };

  const hasQaTag = isQaProbeText160(rawPrompt);
  const qaPrefixMatch = rawPrompt.match(/\[QA_[^\]]+\]/i);
  const qaPrefix = hasQaTag ? `${qaPrefixMatch ? qaPrefixMatch[0] : "[QA_V170]"} ` : "";

  try {
    const [kvState, kvHist] = await Promise.all([
      env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
      env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
    ]);
    const coach = computeHolisticTrendAndWorkCoach170(kvState, kvHist, []);
    const wibNow = new Date(Date.now() + 7 * 3600_000);
    const wibDateIso = wibNow.toISOString().slice(0, 10);
    const wibCompact = wibDateIso.replace(/-/g, "");
    const { fullDate } = formatIndonesianDateLabel170(wibDateIso);

    const distillRes: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        {
          role: "system",
          content:
            "Kamu kurator memori episodik asisten pribadi Gayuh. Rangkum inti percakapan (topik belajar, keputusan kerja/teknis, cerita hidup/rutinitas, atau evaluasi kesehatan) menjadi 1 objek JSON murni tanpa teks lain: " +
            '{"worth_saving":true,"topic_slug":"2_sampai_4_kata_snake_case","category":"TECH_RESEARCH|CODE_DEBUG|IDEA_SPARK|EVENT_TASK|PERSONAL_NOTE","title":"Judul Spesifik <=68 karakter","summary":"1-2 kalimat Bahasa Indonesia sehari-hari yang lugas langsung pada inti pembahasan (tanpa awalan Gayuh mempelajari atau Pengguna membahas)","key_points":["Poin mekanisme/konsep 1","Poin mekanisme/konsep 2"],"related_topics":["Konsep Terkait 1","Konsep Terkait 2"]}. ' +
            'Jika hanya basa-basi sepele atau murni pertanyaan cek memori yang belum ada isinya, kembalikan {"worth_saving":false}. Dilarang menyebut merek smartphone.',
        },
        {
          role: "user",
          content: `PERTANYAAN/CERITA GAYUH:\n${u.slice(0, 700)}\n\nINTI JAWABAN ASISTEN:\n${a.slice(0, 950)}`,
        },
      ],
      max_tokens: 220,
      temperature: 0.15,
    });

    const rawResp = distillRes?.response ?? distillRes?.choices?.[0]?.message?.content ?? "";
    const parsed =
      rawResp && typeof rawResp === "object"
        ? rawResp
        : (() => {
            const jm = String(rawResp).trim().match(/\{[\s\S]*\}/);
            return jm ? JSON.parse(jm[0]) : null;
          })();
    if (!parsed) return { captured: false };
    if (!parsed?.worth_saving || !parsed?.summary) return { captured: false };

    const validCats = new Set(["TECH_RESEARCH", "CODE_DEBUG", "IDEA_SPARK", "EVENT_TASK", "PERSONAL_NOTE"]);
    const category = validCats.has(String(parsed.category)) ? String(parsed.category) : "TECH_RESEARCH";
    const slug = String(parsed.topic_slug || "diskusi_harian")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 38) || "diskusi_harian";

    const bioContextStamp = coach
      ? ` [Konteks saat diskusi (${fullDate}): Kesiapan ${coach.readinessToday}/100 Zona ${coach.zonaToday}, ${coach.trendBadge.split("(")[0]?.trim()}]`
      : ` [${fullDate}]`;

    const cleanTitle = `${qaPrefix}Memori Episodik (${wibDateIso}): ${String(parsed.title || slug).replace(PHONE_TOKEN_SCRUB_RE, "").trim()}`.slice(0, 138);
    const cleanSummary = `${qaPrefix}${String(parsed.summary).replace(PHONE_TOKEN_SCRUB_RE, "").trim()}`;
    const traceId = hasQaTag ? `ep_qa_${Date.now()}_${slug.slice(0, 16)}` : `ep_${wibCompact}_${slug}`;
    const cHash = await sha256Hex142(`EP170:${traceId}`);
    const vecStr = await embed1024Str150(env, `${cleanTitle}. ${cleanSummary}`);
    if (!vecStr) return { captured: false };

    await sbInsert142(
      env,
      "vault_items",
      {
        trace_id: traceId,
        entity_id: null,
        source_type: "text",
        category,
        title: cleanTitle,
        distilled_summary: cleanSummary,
        structured_data: {
          episodic_conversation: true,
          wiki_page: true,
          wiki_title: String(parsed.title || slug).replace(PHONE_TOKEN_SCRUB_RE, "").trim().slice(0, 72),
          key_points: Array.isArray(parsed.key_points) ? parsed.key_points.slice(0, 4) : [],
          related_topics: Array.isArray(parsed.related_topics) ? parsed.related_topics.slice(0, 4) : [],
          topic_key: `ep_${slug}`,
          topic_slug: slug,
          wib_date: wibDateIso,
          surface,
          model: usedModel,
          readiness_at_turn: coach?.readinessToday ?? null,
          trend_at_turn: coach?.trendCode ?? null,
          version: "1.8.0",
        },
        deliverable_manifest: [],
        r2_source_key: null,
        content_hash: cHash,
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vecStr,
      },
      "trace_id"
    );
    return { captured: true, trace_id: traceId, topic_slug: slug, category };
  } catch {
    return { captured: false };
  }
}

export async function composeHolisticProactiveCoach170(
  env: V142Env,
  slotHint = "auto",
  dispatchPush = false
): Promise<{
  id: string;
  version: string;
  created_at: string;
  slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery";
  trend_code: string;
  trend_badge: string;
  readiness_index: number;
  metric_date: string;
  title: string;
  body: string;
  focus_window: string;
  recommended_chat_prompt: string;
  active_topics: string[];
  push_sent: number;
}> {
  const [kvState, kvHist, recentNotes, rawPushCfg] = await Promise.all([
    env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
    env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
    sbSelect142<{ title: string; distilled_summary: string; structured_data: any }>(
      env,
      "vault_items",
      "select=title,distilled_summary,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=8"
    ).catch(() => []),
    env.NEXUS_KV.get("PUSH_CHANNELS").catch(() => null),
  ]);

  const coach = computeHolisticTrendAndWorkCoach170(kvState, kvHist, recentNotes);
  const wibNow = new Date(Date.now() + 7 * 3600_000);
  const hr = wibNow.getUTCHours();
  const dowName = ID_DAYS_170[wibNow.getUTCDay()] || "Hari Ini";

  const slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery" =
    slotHint === "morning" || slotHint === "45 0 * * *"
      ? "morning_focus"
      : slotHint === "midday" || slotHint === "30 5 * * *"
      ? "midday_pacing"
      : slotHint === "evening" || slotHint === "0 11 * * *"
      ? "evening_wrap"
      : slotHint === "night" || slotHint === "30 16 * * *"
      ? "night_recovery"
      : hr >= 5 && hr < 11
      ? "morning_focus"
      : hr >= 11 && hr < 16
      ? "midday_pacing"
      : hr >= 16 && hr < 21
      ? "evening_wrap"
      : "night_recovery";

  const rdy = coach?.readinessToday ?? 75;
  const trendCode = coach?.trendCode || "TREN_MODERAT_TERKENDALI";
  const trendBadge = coach?.trendBadge || "Stabil Moderat";
  const isUnfit = trendCode === "TREN_KURANG_FIT_UTANG_TIDUR";
  const kopi = coach?.batasKopiWib || "16:46";
  const tidur = coach?.targetTidurWib || "22:46";
  const topics = coach?.recentTopics || [];
  const topTopicHint = topics[0] ? ` (termasuk lanjutan "${topics[0].slice(0, 48)}")` : "";

  let stCoach: any = null;
  let hsCoach: any = null;
  try { stCoach = kvState ? JSON.parse(kvState) : null; } catch {}
  try { hsCoach = kvHist ? JSON.parse(kvHist) : null; } catch {}
  const recDaysCoach: Array<any> = Array.isArray(hsCoach?.recent_days) ? hsCoach.recent_days : [];
  const latestRecCoach = recDaysCoach.length > 0 ? recDaysCoach[recDaysCoach.length - 1] : null;
  const bedWibCoach = stCoach?.summary?.sleep_start_wib || latestRecCoach?.bedWib || null;
  const wakeWibCoach = stCoach?.summary?.sleep_end_wib || latestRecCoach?.wakeWib || null;
  const todaySlpCoach = typeof stCoach?.summary?.sleep_hours === "number" ? stCoach.summary.sleep_hours : (latestRecCoach?.sleepH ?? null);
  const deepMinCoach = stCoach?.summary?.sleep_deep_min ?? latestRecCoach?.deepMin ?? null;

  const humanBrief = composeRealisticIndonesianBrief182({
    slot,
    dowIdx: wibNow.getUTCDay(),
    dowName,
    readiness: rdy,
    avgSleep3d: coach?.avgSleep3d ?? null,
    todaySleepH: todaySlpCoach,
    bedWib: bedWibCoach,
    wakeWib: wakeWibCoach,
    deepMin: deepMinCoach,
    hrvToday: coach?.hrvToday ?? null,
    hrvMedian: coach?.hrvMedian ?? null,
    sleepDebt7d: coach?.sleepDebt7d ?? null,
    batasKopiWib: kopi,
    targetTidurWib: tidur,
    isUnfit,
    isTuesdayTennisDay: Boolean(coach?.isTuesdayTennisDay),
  });
  const title = humanBrief.title;
  const body = humanBrief.body;
  const recommendedPrompt = humanBrief.recommendedPrompt;

  let pushSent = 0;
  if (dispatchPush && rawPushCfg) {
    try {
      const cfg = JSON.parse(rawPushCfg);
      if (cfg.ntfy_topic) {
        const cleanTopic = String(cfg.ntfy_topic).replace(/[^a-zA-Z0-9_-]/g, "");
        if (cleanTopic) {
          const r = await fetch(`https://ntfy.sh/${cleanTopic}`, {
            method: "POST",
            headers: {
              Title: title,
              Click: "https://tricore-nexus.pages.dev",
              Tags: slot === "morning_focus" ? "brain,sunny" : "heart_pulse,clock",
            },
            body,
          });
          if (r.ok) pushSent++;
        }
      }
      if (cfg.telegram_bot_token && cfg.telegram_chat_id) {
        const r = await fetch(`https://api.telegram.org/bot${cfg.telegram_bot_token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram_chat_id,
            text: `*${title}*\n${body}`,
            parse_mode: "Markdown",
          }),
        });
        if (r.ok) pushSent++;
      }
      if (cfg.webhook_url && String(cfg.webhook_url).startsWith("https://")) {
        const r = await fetch(cfg.webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body, slot, trend_code: trendCode, recommended_chat_prompt: recommendedPrompt }),
        });
        if (r.ok) pushSent++;
      }
    } catch {}
  }

  const payload = {
    id: `coach_${slot}_${coach?.metricDate || "today"}`,
    version: "1.8.0",
    created_at: new Date().toISOString(),
    slot,
    trend_code: trendCode,
    trend_badge: trendBadge,
    readiness_index: rdy,
    metric_date: coach?.metricDate || wibNow.toISOString().slice(0, 10),
    title,
    body,
    focus_window: humanBrief.focusWindow,
    recommended_chat_prompt: recommendedPrompt,
    active_topics: topics,
    push_sent: pushSent,
  };

  await Promise.allSettled([
    env.NEXUS_KV.put("PROACTIVE_COACH_FEED_V17", JSON.stringify(payload)),
    env.NEXUS_KV.put("BIOLAB_LATEST_NOTIFICATION", JSON.stringify({ ...payload, dashboard_url: "https://gayuh-biolab.pages.dev" })),
  ]);

  return payload;
}

export async function recordWorkingTurnKv150(
  env: V142Env,
  userText: string,
  assistantText: string,
  usedModel: string
): Promise<void> {
  // Record turns including E2E QA probes (auto-cleaned by purgeQaProbes160)
  try {
    const primaryModel = usedModel.split("+")[0]?.trim() || usedModel;
    const prevRaw = await env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15");
    const prev = prevRaw ? (JSON.parse(prevRaw) as Array<{ role: string; text: string; model: string; ts: number }>) : [];
    const now = Date.now();
    const next = [
      ...prev,
      { role: "user", text: userText.slice(0, 600), model: "user", ts: now },
      { role: "assistant", text: assistantText.slice(0, 900), model: primaryModel, ts: now },
    ].slice(-12);
    await Promise.allSettled([
      env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(next)),
      env.NEXUS_KV.put("LAST_PRIVATE_SPECIALIST_STATE", JSON.stringify({ model_id: primaryModel, ts_ms: now })),
    ]);
  } catch {}
}

