import { computeBioInterruptionScore } from "../lib/engine/council-heuristics";
import { sha256Hex } from "../lib/crypto";
import { backfillBiolabHistoryFromR2_160, composeHolisticProactiveCoach170, upsertSingleDailyBiolabVector170 } from "../lib/synapse-v142-engine";
import { logAuditLedger, sbInsert } from "../lib/supabase";
import { decryptTelegramTokenFailClosed, sanitizePushPayloadText, validateSafeWebhookUrl } from "../lib/push-privacy";
import type { Env, NexusRequestData } from "../lib/types";
import { logSwallowed } from "../lib/engine/log-swallowed";

interface BiolabSummaryMeta {
  sync_id?: number;
  synced_at?: string;
  zona?: string;
  status_label?: string;
  sleep_hours?: number;
  sleep_start_wib?: string | null;
  sleep_end_wib?: string | null;
  sleep_start_local?: string | null;
  sleep_end_local?: string | null;
  sleep_deep_min?: number | null;
  sleep_rem_min?: number | null;
  sleep_light_min?: number | null;
  sleep_awake_min?: number | null;
  sleep_spo2_avg?: number | null;
  sleep_hr_avg?: number | null;
  sleep_respiration_avg?: number | null;
  body_battery_wake?: number;
  atl?: number;
  ctl?: number;
  tsb?: number;
  acwr_label?: string;
  insight_headline?: string;
  ai_recommendation?: string;
  biolab_dashboard_url?: string;
}

interface BiolabHistoryRowInput {
  metric_date: string;
  device_profile?: string;
  hrv_overnight_ms?: number | null;
  hrv_status?: "BALANCED" | "UNBALANCED" | "LOW" | "POOR";
  rhr_bpm?: number | null;
  recovery_sleep_score?: number | null;
  training_load_acwr?: number | null;
  readiness_index?: number;
  clinical_flags?: string[];
}

interface BiolabSyncPayload {
  metric_date?: string;
  device_profile?: string;
  hrv_overnight_ms?: number;
  hrv_status?: "BALANCED" | "UNBALANCED" | "LOW" | "POOR";
  rhr_bpm?: number;
  recovery_sleep_score?: number;
  training_load_acwr?: number;
  readiness_index?: number;
  clinical_flags?: string[];
  biolab_summary?: BiolabSummaryMeta;
  chat_context_capsule?: Record<string, unknown>;
  history_batch?: BiolabHistoryRowInput[];
}

async function generateShortBioInsight(
  env: Env,
  record: Record<string, unknown>,
  summary: BiolabSummaryMeta
): Promise<string> {
  try {
    const sleepWin =
      summary.sleep_start_wib && summary.sleep_end_wib
        ? `, Jam Tidur=${summary.sleep_start_wib}–${summary.sleep_end_wib} WIB`
        : "";
    const sleepStg =
      summary.sleep_deep_min != null || summary.sleep_rem_min != null
        ? `, Deep=${summary.sleep_deep_min ?? "-"} mnt, REM=${summary.sleep_rem_min ?? "-"} mnt`
        : "";
    const prompt = `Data kesiapan harian: Readiness=${record.readiness_index}/100 (zona=${summary.zona || "-"}), HRV=${record.hrv_overnight_ms} ms (${record.hrv_status}), RHR=${record.rhr_bpm} bpm, Skor Tidur=${record.recovery_sleep_score} (${summary.sleep_hours || "-"} jam${sleepWin}${sleepStg}), ACWR=${record.training_load_acwr} (${summary.acwr_label || "-"}), Arah pipeline="${summary.insight_headline || ""}".
Tulis TEPAT 1 kalimat singkat Bahasa Indonesia sehari-hari yang wajar dan membumi memakai 'kamu' (maksimal 22 kata, tanpa markdown, tanpa istilah 'jendela emas'/'korteks'/'bukan sekadar', dan ingat jam 08:00-16:00 adalah kerja kantor meja sedangkan olahraga/ngulik proyek dilakukan sore-malam).`;
    const res = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
      messages: [
        {
          role: "system",
          content: "Kamu asisten kesehatan harian Gayuh yang bicara lugas seperti teman dekat berdasarkan angka nyata tanpa mengarang.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 80,
      temperature: 0.2,
    })) as { response?: string; choices?: Array<{ message?: { content?: string } }> };
    const out = (res?.response || res?.choices?.[0]?.message?.content || "").trim();
    return out.replace(/^["']|["']$/g, "").slice(0, 220);
  } catch {
    return summary.insight_headline || `Kesiapan ${record.readiness_index}/100 (${record.hrv_status}).`;
  }
}

async function dispatchProactivePush(
  env: Env,
  title: string,
  bodyText: string,
  urlTarget: string
): Promise<{ sent: number }> {
  let sent = 0;
  try {
    const rawCfg = await env.NEXUS_KV.get("PUSH_CHANNELS");
    if (!rawCfg) return { sent: 0 };
    const cfg = JSON.parse(rawCfg) as {
      ntfy_topic?: string;
      telegram_bot_token_enc?: string;
      telegram_chat_id?: string;
      webhook_url?: string;
    };
    const safeBody = sanitizePushPayloadText(bodyText);

    if (cfg.ntfy_topic) {
      const topicClean = cfg.ntfy_topic.replace(/[^a-zA-Z0-9_-]/g, "");
      if (topicClean) {
        const r = await fetch(`https://ntfy.sh/${topicClean}`, {
          method: "POST",
          headers: {
            Title: title,
            Click: urlTarget,
            Tags: "heart_pulse,sparkles",
          },
          body: safeBody,
        });
        if (r.ok) sent++;
      }
    }

    if (cfg.telegram_bot_token_enc && cfg.telegram_chat_id) {
      try {
        const botToken = await decryptTelegramTokenFailClosed(
          env.MASTER_VAULT_KEY,
          cfg.telegram_bot_token_enc
        );
        const r = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: cfg.telegram_chat_id,
              text: `*${title}*\n${safeBody}\n${urlTarget}`,
              parse_mode: "Markdown",
            }),
          }
        );
        if (r.ok) sent++;
      } catch (err) {
        logSwallowed("biolab-sync:telegram_decrypt_or_send", err);
      }
    }

    if (cfg.webhook_url) {
      const check = validateSafeWebhookUrl(cfg.webhook_url);
      if (check.ok && check.normalized) {
        const r = await fetch(check.normalized, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body: safeBody, url: urlTarget, ts: Date.now() }),
        });
        if (r.ok) sent++;
      }
    }
  } catch (err) { logSwallowed("biolab-sync:L153", err); }
  return { sent };
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { request, env, data } = context;
  const url = new URL(request.url);

  if (url.searchParams.get("mode") === "backfill_r2") {
    const bf = await backfillBiolabHistoryFromR2_160(env as any);
    const coach = await composeHolisticProactiveCoach170(env as any, "auto", false).catch(() => null);
    return new Response(
      JSON.stringify({
        ...bf,
        version: "1.8.2",
        mode: "backfill_r2",
        coach_refreshed: Boolean(coach),
        latency_ms: Date.now() - startedAt,
      }),
      { status: bf.ok ? 200 : 404, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  if (url.searchParams.get("mode") === "upload_session") {
    const ab = await request.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const headerAscii = new TextDecoder().decode(bytes.subarray(0, 8));
    if (bytes.byteLength < 32 || headerAscii !== "Salted__") {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "INVALID_OPENSSL_ENCRYPTED_BUNDLE",
          hint: "Pastikan terenkripsi dengan AES-256-CBC PBKDF2 format Salted__.",
        }),
        { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }
    const r2Key = "biolab/secrets/garth_session_r2.tar.gz.enc";
    await env.VAULT_R2.put(r2Key, bytes, {
      httpMetadata: { contentType: "application/octet-stream" },
    });
    const sha = await sha256Hex(bytes);
    await logAuditLedger(env, {
      trace_id: `garth_seed_${Date.now()}`,
      event_status: "OK",
      latency_ms: Date.now() - startedAt,
      summary: `Garmin encrypted session bundle seeded to VAULT_R2 (${bytes.byteLength} bytes)`,
      raw_payload: { r2Key, bytes: bytes.byteLength, sha256: sha },
      resolved: true,
    });
    return new Response(
      JSON.stringify({
        ok: true,
        r2Key,
        bytes: bytes.byteLength,
        sha256: sha,
        message: "Bundel sesi Garmin terenkripsi tersimpan di VAULT_R2 dan siap dipakai GitHub Actions.",
      }),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  let body: BiolabSyncPayload = {};
  try {
    body = data.rawBody ? (JSON.parse(data.rawBody) as BiolabSyncPayload) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const metricDate =
    body.metric_date && /^\d{4}-\d{2}-\d{2}$/.test(body.metric_date)
      ? body.metric_date
      : new Date().toISOString().slice(0, 10);

  const validStatuses = ["BALANCED", "UNBALANCED", "LOW", "POOR"] as const;
  const hrvStatus = validStatuses.includes(body.hrv_status as any)
    ? body.hrv_status!
    : "BALANCED";

  const sleepScore =
    typeof body.recovery_sleep_score === "number"
      ? Math.max(0, Math.min(100, Math.round(body.recovery_sleep_score)))
      : 80;
  const acwr =
    typeof body.training_load_acwr === "number"
      ? Math.round(body.training_load_acwr * 100) / 100
      : 1.02;

  let readinessIndex =
    typeof body.readiness_index === "number"
      ? Math.max(1, Math.min(100, Math.round(body.readiness_index)))
      : Math.round(
          sleepScore * 0.55 +
            (hrvStatus === "BALANCED"
              ? 40
              : hrvStatus === "UNBALANCED"
              ? 28
              : hrvStatus === "LOW"
              ? 18
              : 10) -
            (acwr > 1.4 ? 12 : 0)
        );
  readinessIndex = Math.max(1, Math.min(100, readinessIndex));

  const syncedIso = new Date().toISOString();
  const record = {
    metric_date: metricDate,
    synced_at: syncedIso,
    device_profile: (body.device_profile || "Garmin Forerunner 965").slice(0, 64),
    hrv_overnight_ms:
      typeof body.hrv_overnight_ms === "number" ? body.hrv_overnight_ms : 62.5,
    hrv_status: hrvStatus,
    rhr_bpm: typeof body.rhr_bpm === "number" ? Math.round(body.rhr_bpm) : 52,
    recovery_sleep_score: sleepScore,
    training_load_acwr: acwr,
    readiness_index: readinessIndex,
    clinical_flags: Array.isArray(body.clinical_flags) ? body.clinical_flags : [],
  };

  let historyUpsertedCount = 0;
  if (Array.isArray(body.history_batch) && body.history_batch.length > 0) {
    const cleanBatch = body.history_batch
      .filter((r) => r && typeof r.metric_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.metric_date) && r.metric_date !== metricDate)
      .map((r) => ({
        metric_date: r.metric_date,
        synced_at: syncedIso,
        device_profile: (r.device_profile || "Garmin Forerunner 965").slice(0, 64),
        hrv_overnight_ms: typeof r.hrv_overnight_ms === "number" ? r.hrv_overnight_ms : null,
        hrv_status: validStatuses.includes(r.hrv_status as any) ? r.hrv_status! : "BALANCED",
        rhr_bpm: typeof r.rhr_bpm === "number" ? Math.round(r.rhr_bpm) : null,
        recovery_sleep_score:
          typeof r.recovery_sleep_score === "number"
            ? Math.max(0, Math.min(100, Math.round(r.recovery_sleep_score)))
            : null,
        training_load_acwr:
          typeof r.training_load_acwr === "number" ? Math.round(r.training_load_acwr * 100) / 100 : 1.0,
        readiness_index:
          typeof r.readiness_index === "number" ? Math.max(1, Math.min(100, Math.round(r.readiness_index))) : 76,
        clinical_flags: Array.isArray(r.clinical_flags) ? r.clinical_flags : [],
      }));

    for (let i = 0; i < cleanBatch.length; i += 50) {
      await sbInsert(env, "biolab_daily_metrics", cleanBatch.slice(i, i + 50), "metric_date");
    }
    historyUpsertedCount = cleanBatch.length;
  }

  const upserted = await sbInsert(env, "biolab_daily_metrics", record, "metric_date");

  const summaryMeta: BiolabSummaryMeta = {
    ...(body.biolab_summary || {}),
    biolab_dashboard_url:
      body.biolab_summary?.biolab_dashboard_url || "https://gayuh-biolab.pages.dev",
  };
  const aiInsight = await generateShortBioInsight(env, record, summaryMeta);
  summaryMeta.ai_recommendation = aiInsight;

  const kvStatePayload = {
    ...record,
    summary: summaryMeta,
  };
  await env.NEXUS_KV.put("BIOLAB_STATE", JSON.stringify(kvStatePayload));

  if (body.chat_context_capsule && typeof body.chat_context_capsule === "object") {
    const capsuleStr = JSON.stringify(body.chat_context_capsule);
    await Promise.all([
      env.NEXUS_KV.put("BIOLAB_FULL_CONTEXT", capsuleStr),
      env.VAULT_R2.put("biolab/state/chat_context.json", capsuleStr, {
        httpMetadata: { contentType: "application/json" },
      }),
    ]);
  }

  const bgVectorAndCoachPromise = Promise.allSettled([
    upsertSingleDailyBiolabVector170(env as any, {
      metric_date: metricDate,
      readiness_index: readinessIndex,
      hrv_overnight_ms: record.hrv_overnight_ms,
      hrv_status: record.hrv_status,
      rhr_bpm: record.rhr_bpm,
      recovery_sleep_score: record.recovery_sleep_score,
      training_load_acwr: record.training_load_acwr,
      sleep_h: summaryMeta.sleep_hours ?? null,
      bed_wib: summaryMeta.sleep_start_wib ?? null,
      wake_wib: summaryMeta.sleep_end_wib ?? null,
      deep_min: summaryMeta.sleep_deep_min ?? null,
      rem_min: summaryMeta.sleep_rem_min ?? null,
      light_min: summaryMeta.sleep_light_min ?? null,
      awake_min: summaryMeta.sleep_awake_min ?? null,
      spo2_avg: summaryMeta.sleep_spo2_avg ?? null,
      sleep_hr_avg: summaryMeta.sleep_hr_avg ?? null,
      respirasi_tidur: summaryMeta.sleep_respiration_avg ?? null,
    }),
    backfillBiolabHistoryFromR2_160(env as any),
    composeHolisticProactiveCoach170(env as any, "auto", false),
  ]);
  if (typeof context.waitUntil === "function") context.waitUntil(bgVectorAndCoachPromise);

  const govSample = computeBioInterruptionScore({
    urgency: readinessIndex < 55 || acwr > 1.35 ? 88 : 74,
    impact: 82,
    relevance: 92,
    readinessIndex,
  });

  const latestNotification = {
    id: `bio_notif_${Date.now()}`,
    created_at: new Date().toISOString(),
    metric_date: metricDate,
    title: `BioLab Pulse: Readiness ${readinessIndex}/100 (${hrvStatus})`,
    body: aiInsight,
    readiness_index: readinessIndex,
    hrv_ms: record.hrv_overnight_ms,
    acwr: record.training_load_acwr,
    dashboard_url: summaryMeta.biolab_dashboard_url,
  };
  await env.NEXUS_KV.put("BIOLAB_LATEST_NOTIFICATION", JSON.stringify(latestNotification));

  const pushResult = await dispatchProactivePush(
    env,
    latestNotification.title,
    latestNotification.body,
    summaryMeta.biolab_dashboard_url || "https://gayuh-biolab.pages.dev"
  );

  const traceId = `bio_${metricDate.replace(/-/g, "")}`;
  await logAuditLedger(env, {
    trace_id: traceId,
    event_status: "OK",
    latency_ms: Date.now() - startedAt,
    summary: `BioLab synced (${metricDate}): readiness=${readinessIndex}, HRV=${hrvStatus}, sleep=${summaryMeta.sleep_start_wib || "-"}..${summaryMeta.sleep_end_wib || "-"} WIB, history_batch=${historyUpsertedCount}`,
    raw_payload: { ...record, history_upserted: historyUpsertedCount, ai_recommendation: aiInsight },
    resolved: true,
  });

  return new Response(
    JSON.stringify({
      ok: true,
      version: "1.8.2",
      auth_mode: data.authMode,
      biolab: upserted[0] ?? record,
      history_upserted: historyUpsertedCount,
      summary: summaryMeta,
      push_dispatched: pushResult.sent,
      governor: {
        interruption_threshold: govSample.threshold,
        sample_i_score: govSample.iScore,
        defer_high_risk_decisions: govSample.shouldDeferHighRisk,
      },
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};
