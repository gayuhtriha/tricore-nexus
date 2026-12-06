import { computeBioInterruptionScore } from "../lib/cognitive";
import { logAuditLedger, sbInsert } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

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
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { env, data } = context;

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
  await env.NEXUS_KV.put("BIOLAB_STATE", JSON.stringify(record));

  const govSample = computeBioInterruptionScore({
    urgency: 75,
    impact: 75,
    relevance: 80,
    readinessIndex,
  });

  const traceId = `bio_${metricDate.replace(/-/g, "")}`;
  await logAuditLedger(env, {
    trace_id: traceId,
    event_status: "OK",
    latency_ms: Date.now() - startedAt,
    summary: `BioLab synced (${metricDate}): readiness=${readinessIndex}, HRV=${hrvStatus}, threshold=${govSample.threshold}`,
    raw_payload: record,
    resolved: true,
  });

  return new Response(
    JSON.stringify({
      ok: true,
      auth_mode: data.authMode,
      biolab: upserted[0] ?? record,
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
