import { computeBioInterruptionScore } from "../lib/cognitive";
import { sha256Hex } from "../lib/crypto";
import { logAuditLedger, sbInsert } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

interface BiolabSummaryMeta {
  sync_id?: number;
  synced_at?: string;
  zona?: string;
  status_label?: string;
  sleep_hours?: number;
  body_battery_wake?: number;
  atl?: number;
  ctl?: number;
  tsb?: number;
  acwr_label?: string;
  insight_headline?: string;
  ai_recommendation?: string;
  biolab_dashboard_url?: string;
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
}

async function generateShortBioInsight(
  env: Env,
  record: Record<string, unknown>,
  summary: BiolabSummaryMeta
): Promise<string> {
  try {
    const prompt = `Data kesiapan harian: Readiness=${record.readiness_index}/100 (zona=${summary.zona || "-"}), HRV=${record.hrv_overnight_ms} ms (${record.hrv_status}), RHR=${record.rhr_bpm} bpm, Skor Tidur=${record.recovery_sleep_score} (${summary.sleep_hours || "-"} jam), ACWR=${record.training_load_acwr} (${summary.acwr_label || "-"}), Arah pipeline="${summary.insight_headline || ""}".
Tulis TEPAT 1 kalimat rekomendasi kesehatan/latihan harian yang tajam, konkret, dan ramah dalam Bahasa Indonesia (maksimal 22 kata, tanpa markdown/bullet).`;
    const res = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
      messages: [
        {
          role: "system",
          content: "Anda gubernur fisiologis BioLab di Tri-Core Nexus. Berikan 1 kalimat ringkas berdasarkan angka nyata tanpa mengarang.",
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
      telegram_bot_token?: string;
      telegram_chat_id?: string;
      webhook_url?: string;
    };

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
          body: bodyText,
        });
        if (r.ok) sent++;
      }
    }

    if (cfg.telegram_bot_token && cfg.telegram_chat_id) {
      const r = await fetch(
        `https://api.telegram.org/bot${cfg.telegram_bot_token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram_chat_id,
            text: `*${title}*\n${bodyText}\n${urlTarget}`,
            parse_mode: "Markdown",
          }),
        }
      );
      if (r.ok) sent++;
    }

    if (cfg.webhook_url && cfg.webhook_url.startsWith("https://")) {
      const r = await fetch(cfg.webhook_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body: bodyText, url: urlTarget, ts: Date.now() }),
      });
      if (r.ok) sent++;
    }
  } catch {
    // non-fatal push delivery
  }
  return { sent };
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { request, env, data } = context;
  const url = new URL(request.url);

  // Mode khusus 1x bootstrap: unggah berkas garth_session_r2.tar.gz.enc dari PC lokal langsung ke VAULT_R2
  if (url.searchParams.get("mode") === "upload_session") {
    const ab = await request.arrayBuffer();
    const bytes = new Uint8Array(ab);
    // Validasi header OpenSSL "Salted__"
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

  const record = {
    metric_date: metricDate,
    synced_at: new Date().toISOString(),
    device_profile: (body.device_profile || "Forerunner 965").slice(0, 64),
    hrv_overnight_ms:
      typeof body.hrv_overnight_ms === "number" ? body.hrv_overnight_ms : 62.5,
    hrv_status: hrvStatus,
    rhr_bpm: typeof body.rhr_bpm === "number" ? Math.round(body.rhr_bpm) : 52,
    recovery_sleep_score: sleepScore,
    training_load_acwr: acwr,
    readiness_index: readinessIndex,
    clinical_flags: Array.isArray(body.clinical_flags) ? body.clinical_flags : [],
  };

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

  // Simpan 100% konteks padat BioLab (chat_context.json) ke KV & R2 agar otak Nexus memegang 100% data kesehatan penuh
  if (body.chat_context_capsule && typeof body.chat_context_capsule === "object") {
    const capsuleStr = JSON.stringify(body.chat_context_capsule);
    await Promise.all([
      env.NEXUS_KV.put("BIOLAB_FULL_CONTEXT", capsuleStr),
      env.VAULT_R2.put("biolab/state/chat_context.json", capsuleStr, {
        httpMetadata: { contentType: "application/json" },
      }),
    ]);
  }

  const govSample = computeBioInterruptionScore({
    urgency: readinessIndex < 55 || acwr > 1.35 ? 88 : 74,
    impact: 82,
    relevance: 92,
    readinessIndex,
  });

  // Simpan juga notifikasi terbaru untuk polling Android WorkManager / Web Push Service Worker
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
    summary: `BioLab synced (${metricDate}): readiness=${readinessIndex}, HRV=${hrvStatus}, push_sent=${pushResult.sent}`,
    raw_payload: { ...record, ai_recommendation: aiInsight },
    resolved: true,
  });

  return new Response(
    JSON.stringify({
      ok: true,
      auth_mode: data.authMode,
      biolab: upserted[0] ?? record,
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
