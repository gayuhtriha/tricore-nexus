import { computeEmbedding1024, vectorToPgString } from "../functions/lib/engine/supabase-embed";
import { encryptVaultSecret, sha256Hex, timingSafeEqualStr, verifyNexusHmac } from "../functions/lib/crypto";
import {
  backfillBiolabHistoryFromR2_160,
  composeHolisticProactiveCoach170,
  consolidateAndValidateVault150,
  syncSystemEntitiesAndModels161,
  hardPurgeInactiveVault161,
  runRetentionSweepV2,
  purgeQaProbes160,
  runRetrievalEval161,
} from "../functions/lib/synapse-v142-engine";
import { logAuditLedger, sbInsert, sbSelect, sbUpdate } from "../functions/lib/supabase";
import type { Env } from "../functions/lib/types";
import { logSwallowed } from "../functions/lib/engine/log-swallowed";
import { decryptTelegramTokenFailClosed, sanitizePushPayloadText, validateSafeWebhookUrl } from "../functions/lib/push-privacy";

const BIOLAB_CRONS = new Set(["45 0 * * *", "30 5 * * *", "0 11 * * *", "30 16 * * *"]);
const R2_UPLOADS_TTL_MS = 30 * 86_400_000; // 30-day TTL strictly for temporary uploads/*
const WEEKLY_EVAL_INTERVAL_MS = 7 * 86_400_000; // 7-day cadence ($0 Workers AI bge-m3 + Supabase pgvector)
const WEEKLY_EVAL_KV_KEY = "RETRIEVAL_EVAL_WEEKLY_STATE_V161";
const MIN_PRECISION_AT_5 = 0.85;
const MAX_P95_LATENCY_MS = 2000;

interface WeeklyRetrievalEvalSummary {
  executed: boolean;
  skipped_not_due: boolean;
  healthy: boolean;
  ran_at: string;
  next_due_at: string;
  schedule_note: string;
  cost_usd: number;
  trace_id: string | null;
  precision_at_5: number;
  hits_at_5: number;
  total_cases: number;
  p50_ms: number;
  p95_ms: number;
}

interface MaintenanceSummary {
  ran_at: string;
  version: string;
  trigger: string;
  supabase_heartbeat: boolean;
  keys_encrypted: number;
  kv_dna_synced: boolean;
  kv_biolab_synced: boolean;
  biolab_summary_preserved: boolean;
  history_backfilled_days: number;
  vault_compacted: {
    sterilized_legacy: number;
    deduplicated_habits: number;
    deduplicated_vectors: number;
    remaining_active_habits: number;
  };
  qa_probes_purged: number;
  retention_swept_embeddings: number;
  r2_expired_uploads_deleted: number;
  weekly_retrieval_eval: WeeklyRetrievalEvalSummary;
  proactive_briefing: {
    mode: "morning" | "evening" | "anomaly" | "steady";
    anomalies: string[];
    title: string;
    push_sent: number;
  };
  dlq_retried: number;
  dlq_recovered: number;
}

interface BiolabDispatchSummary {
  ran_at: string;
  cron: string;
  dispatched: boolean;
  skipped_recent: boolean;
  http_status: number | null;
  detail: string;
  weekly_retrieval_eval?: WeeklyRetrievalEvalSummary | null;
}

async function sendConfiguredPush(
  env: Env,
  title: string,
  bodyText: string,
  urlTarget = "https://gayuh-biolab.pages.dev"
): Promise<number> {
  let sent = 0;
  try {
    const rawCfg = await env.NEXUS_KV.get("PUSH_CHANNELS");
    if (!rawCfg) return 0;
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
          headers: { Title: title, Click: urlTarget, Tags: "heart_pulse,bell" },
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
        const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram_chat_id,
            text: `*${title}*\n${safeBody}\n${urlTarget}`,
            parse_mode: "Markdown",
          }),
        });
        if (r.ok) sent++;
      } catch (err) { logSwallowed("cron:telegram_decrypt_or_send", err); }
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
  } catch (err) { logSwallowed("index:L125", err); }
  return sent;
}

/* Weekly $0 Retrieval Health Guard: Runs every Sunday 07:45 WIB (45 0 * * *) or whenever >= 7 days elapsed */
async function maybeRunWeeklyRetrievalEval(
  env: Env,
  trigger: string,
  forceEval = false
): Promise<WeeklyRetrievalEvalSummary> {
  const nowMs = Date.now();
  const wibDate = new Date(nowMs + 7 * 3600_000);
  const isSundayMorningCron = trigger === "45 0 * * *" && wibDate.getUTCDay() === 0;
  const scheduleNote = "Otomatis setiap Minggu 07:45 WIB (atau setiap 7 hari) tanpa biaya LLM ($0)";

  let prevState: Record<string, any> | null = null;
  try {
    const rawPrev = await env.NEXUS_KV.get(WEEKLY_EVAL_KV_KEY);
    if (rawPrev) prevState = JSON.parse(rawPrev);
  } catch (err) { logSwallowed("index:L144", err); }

  const lastRanMs = prevState?.ran_at ? Date.parse(String(prevState.ran_at)) : 0;
  const ageMs = lastRanMs > 0 ? nowMs - lastRanMs : Number.POSITIVE_INFINITY;
  const isDue =
    forceEval ||
    !Number.isFinite(lastRanMs) ||
    lastRanMs <= 0 ||
    ageMs >= WEEKLY_EVAL_INTERVAL_MS ||
    (isSundayMorningCron && ageMs >= 20 * 3600_000);

  if (!isDue && prevState) {
    return {
      executed: false,
      skipped_not_due: true,
      healthy: Boolean(prevState.healthy ?? true),
      ran_at: String(prevState.ran_at),
      next_due_at: String(prevState.next_due_at || new Date(lastRanMs + WEEKLY_EVAL_INTERVAL_MS).toISOString()),
      schedule_note: scheduleNote,
      cost_usd: 0,
      trace_id: prevState.trace_id || null,
      precision_at_5: Number(prevState.precision_at_5 ?? 1),
      hits_at_5: Number(prevState.hits_at_5 ?? 6),
      total_cases: Number(prevState.total_cases ?? 6),
      p50_ms: Number(prevState.p50_ms ?? 0),
      p95_ms: Number(prevState.p95_ms ?? 0),
    };
  }

  const ev = await runRetrievalEval161(env as any);
  const healthy = ev.precision_at_5 >= MIN_PRECISION_AT_5 && ev.p95_ms <= MAX_P95_LATENCY_MS;
  const traceId = `reteval_${nowMs}`;
  const ranIso = new Date(nowMs).toISOString();
  const nextDueIso = new Date(nowMs + WEEKLY_EVAL_INTERVAL_MS).toISOString();

  const summaryLine = `Weekly Retrieval Eval v1.7.0 ($0 · ${trigger}): precision@5=${ev.precision_at_5} (${ev.hits_at_5}/${ev.total_cases}), p50=${ev.p50_ms}ms, p95=${ev.p95_ms}ms [${healthy ? "HEALTHY" : "BELOW_THRESHOLD"}]`;

  await logAuditLedger(env, {
    trace_id: traceId,
    lead_model: "@cf/baai/bge-m3",
    critic_model: "pgvector-hnsw-1024",
    event_status: healthy ? "OK" : "DEGRADED_FALLBACK",
    latency_ms: ev.p95_ms,
    summary: summaryLine,
    raw_payload: {
      trigger,
      cost_usd: 0,
      healthy,
      thresholds: {
        min_precision_at_5: MIN_PRECISION_AT_5,
        max_p95_ms: MAX_P95_LATENCY_MS,
      },
      precision_at_5: ev.precision_at_5,
      hits_at_5: ev.hits_at_5,
      total_cases: ev.total_cases,
      p50_ms: ev.p50_ms,
      p95_ms: ev.p95_ms,
      cases: ev.cases,
      next_due_at: nextDueIso,
    },
    resolved: healthy,
  });

  const savedRecord = {
    version: "1.7.0",
    trace_id: traceId,
    trigger,
    healthy,
    cost_usd: 0,
    ran_at: ranIso,
    next_due_at: nextDueIso,
    schedule_note: scheduleNote,
    thresholds: {
      min_precision_at_5: MIN_PRECISION_AT_5,
      max_p95_ms: MAX_P95_LATENCY_MS,
    },
    ...ev,
  };
  await env.NEXUS_KV.put(WEEKLY_EVAL_KV_KEY, JSON.stringify(savedRecord));

  if (!healthy && !forceEval) {
    await sendConfiguredPush(
      env,
      `Peringatan Retrieval Memori Nexus (precision@5=${ev.precision_at_5})`,
      `Evaluasi mingguan mendeteksi penurunan kualitas atau latensi indeks pgvector: precision@5=${ev.precision_at_5} (${ev.hits_at_5}/${ev.total_cases}), p95=${ev.p95_ms} ms.`,
      "https://tricore-nexus.pages.dev"
    ).catch((err) => logSwallowed("index:L230", err));
  }

  return {
    executed: true,
    skipped_not_due: false,
    healthy,
    ran_at: ranIso,
    next_due_at: nextDueIso,
    schedule_note: scheduleNote,
    cost_usd: 0,
    trace_id: traceId,
    precision_at_5: ev.precision_at_5,
    hits_at_5: ev.hits_at_5,
    total_cases: ev.total_cases,
    p50_ms: ev.p50_ms,
    p95_ms: ev.p95_ms,
  };
}

/* SRV-FEAT-04: Proactive Morning/Evening Briefing & Physiology Anomaly Detector */
async function buildAndPublishProactiveBriefing(
  env: Env,
  cronOrTrigger: string,
  pushIfScheduled = false
): Promise<{
  mode: "morning" | "evening" | "anomaly" | "steady";
  anomalies: string[];
  title: string;
  body: string;
  push_sent: number;
}> {
  let snap: Record<string, any> | null = null;
  let kvState: Record<string, any> | null = null;
  try {
    const [snapObj, kvRaw] = await Promise.all([
      env.VAULT_R2.get("biolab/state/snapshot.json"),
      env.NEXUS_KV.get("BIOLAB_STATE"),
    ]);
    if (snapObj) snap = (await snapObj.json()) as Record<string, any>;
    if (kvRaw) kvState = JSON.parse(kvRaw);
  } catch (err) { logSwallowed("index:L271", err); }

  const kes = snap?.kesiapan || {};
  const tid = snap?.pelatihTidur || {};
  const beb = snap?.bebanLatihan || {};
  const pita = snap?.pitaHrv || {};
  const over = snap?.detektorOverreaching || {};
  const sum = kvState?.summary || {};

  const metricDate = String(kvState?.metric_date || snap?.generatedForDate || new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10));
  const readiness = Number(kvState?.readiness_index ?? kes?.skor ?? 80);
  const zona = String(sum?.zona || kes?.zona || (readiness < 55 ? "kuning" : "hijau"));
  const hrvMs = Number(kvState?.hrv_overnight_ms ?? pita?.hrvMalamTerakhir?.hrvMs ?? 0) || null;
  const rhrBpm = Number(kvState?.rhr_bpm ?? snap?.atAGlance?.heartRate?.resting ?? 0) || null;
  const sleepH =
    typeof sum?.sleep_hours === "number"
      ? sum.sleep_hours
      : snap?.atAGlance?.sleepScore?.durationSeconds
      ? Math.round((Number(snap.atAGlance.sleepScore.durationSeconds) / 3600) * 10) / 10
      : null;
  const acwr = Number(kvState?.training_load_acwr ?? beb?.acwr ?? 1.0);
  const bandLow = Number(pita?.batasBawah || 0) || null;

  const anomalies: string[] = [];
  if (sleepH !== null && sleepH >= 1.5 && sleepH < 5.0) {
    anomalies.push(`SLEEP_CLIFF (${sleepH} jam < 5.0 jam)`);
  }
  if (readiness < 50) {
    anomalies.push(`LOW_READINESS (${readiness}/100 · Zona ${zona})`);
  }
  if (hrvMs !== null && bandLow !== null && hrvMs < bandLow) {
    anomalies.push(`HRV_BELOW_PERSONAL_BAND (${hrvMs} ms < ${bandLow} ms)`);
  }
  if (acwr > 1.38) {
    anomalies.push(`HIGH_ACWR_LOAD (${acwr})`);
  }
  if (over?.status && /waspada|risiko|tinggi/i.test(String(over.status))) {
    anomalies.push(`OVERREACHING_ALERT (${over.status})`);
  }

  const jktHour = new Date(Date.now() + 7 * 3600_000).getUTCHours();
  const isMorning = cronOrTrigger === "45 0 * * *" || (jktHour >= 5 && jktHour <= 10);
  const isEvening = cronOrTrigger === "30 16 * * *" || jktHour >= 21 || jktHour <= 1;

  const mode: "morning" | "evening" | "anomaly" | "steady" =
    isMorning ? "morning" : isEvening ? "evening" : anomalies.length > 0 ? "anomaly" : "steady";

  const targetTidur = snap?.kartuHarian?.sore?.targetTidurJam || tid?.jamTidurTarget || tid?.targetTidur || tid?.jamTidurIdeal || "22:15 WIB";
  const batasKopi = snap?.kartuHarian?.sore?.jamKopiTerakhir || tid?.batasKopi || tid?.cutoffKafein || "14:00 WIB";
  const arah = kes?.arahAktivitas || sum?.insight_headline || sum?.ai_recommendation || `Kesiapan ${readiness}/100 (Zona ${zona}).`;

  const title =
    mode === "morning"
      ? `Brief Pagi Gayuh Health (${metricDate}): Kesiapan ${readiness}/100`
      : mode === "evening"
      ? `Brief Malam Gayuh Health (${metricDate}): Target Tidur ${targetTidur}`
      : anomalies.length > 0
      ? `Peringatan Fisiologi BioLab (${metricDate}): Kesiapan ${readiness}/100`
      : `Status Fisiologi BioLab (${metricDate}): Kesiapan ${readiness}/100`;

  const bodyParts = [
    `${arah}`,
    hrvMs ? `HRV ${hrvMs} ms${rhrBpm ? ` · RHR ${rhrBpm} bpm` : ""}${sleepH && sleepH >= 1.5 ? ` · Tidur ${sleepH} jam` : ""}.` : "",
    mode === "morning"
      ? `Batas akhir kafein hari ini ${batasKopi} (ACWR ${acwr}).`
      : mode === "evening"
      ? `Siapkan wind-down menuju target tidur ${targetTidur} untuk memulihkan kesiapan besok.`
      : "",
    anomalies.length > 0 ? `Deteksi anomali: ${anomalies.join(", ")}.` : "",
  ].filter(Boolean);

  const bodyText = bodyParts.join(" ").slice(0, 420);

  const notifPayload = {
    id: `bio_brief_${Date.now()}`,
    version: "1.7.0",
    created_at: new Date().toISOString(),
    metric_date: metricDate,
    mode,
    anomalies,
    title,
    body: bodyText,
    readiness_index: readiness,
    hrv_ms: hrvMs,
    rhr_bpm: rhrBpm,
    sleep_hours: sleepH,
    acwr,
    target_tidur: targetTidur,
    batas_kopi: batasKopi,
    dashboard_url: "https://gayuh-biolab.pages.dev",
  };

  await Promise.allSettled([
    env.NEXUS_KV.put("BIOLAB_LATEST_NOTIFICATION", JSON.stringify(notifPayload)),
    env.NEXUS_KV.put("BIOLAB_PROACTIVE_BRIEFING_V16", JSON.stringify(notifPayload)),
  ]);

  let pushSent = 0;
  if (pushIfScheduled && (isMorning || isEvening || anomalies.length > 0)) {
    pushSent = await sendConfiguredPush(env, title, bodyText);
  }

  return { mode, anomalies, title, body: bodyText, push_sent: pushSent };
}

async function dispatchBiolabSync(
  env: Env,
  cronSource: string,
  force = false
): Promise<BiolabDispatchSummary> {
  const startedAt = Date.now();
  const ghToken = (env.GITHUB_DISPATCH_TOKEN || "").trim();
  const repo = (env.GITHUB_BIOLAB_REPO || "gayuhtriha/gayuh_personal_biolab").trim();

  // Check if Sunday morning 07:45 WIB (or >= 7 days elapsed) weekly $0 retrieval eval is due
  let weeklyEvalSummary: WeeklyRetrievalEvalSummary | null = null;
  if (cronSource === "45 0 * * *") {
    weeklyEvalSummary = await maybeRunWeeklyRetrievalEval(env, cronSource, false).catch(() => null);
  }

  if (!ghToken) {
    return {
      ran_at: new Date().toISOString(),
      cron: cronSource,
      dispatched: false,
      skipped_recent: false,
      http_status: null,
      detail: "GITHUB_DISPATCH_TOKEN belum disetel pada Cron Worker",
      weekly_retrieval_eval: weeklyEvalSummary,
    };
  }

  if (!force) {
    try {
      const stObj = await env.VAULT_R2.get("biolab/state/sync_status.json");
      if (stObj) {
        const st = (await stObj.json()) as { status?: string; finishedAt?: string };
        if (st.status === "sukses" && st.finishedAt) {
          const finMs = Date.parse(st.finishedAt);
          if (Number.isFinite(finMs) && Date.now() - finMs < 20 * 60_000) {
            await Promise.allSettled([
              buildAndPublishProactiveBriefing(env, cronSource, false),
              composeHolisticProactiveCoach170(env as any, cronSource, true),
            ]);
            return {
              ran_at: new Date().toISOString(),
              cron: cronSource,
              dispatched: false,
              skipped_recent: true,
              http_status: 200,
              detail: `Dilewati: sinkron baru saja selesai pada ${st.finishedAt} (proactive briefing diperbarui)`,
              weekly_retrieval_eval: weeklyEvalSummary,
            };
          }
        }
      }
    } catch (err) { logSwallowed("index:L427", err); }
  }

  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/biolab-sync.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "TriCore-Nexus-Precision-Cron/1.6.1",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          trigger: "otomatis",
          days: "0",
        },
      }),
    }
  );

  const ok = res.status === 204 || res.ok;
  const detail = ok
    ? `Berhasil memicu workflow_dispatch otomatis di ${repo} (HTTP ${res.status})`
    : `Gagal memicu workflow_dispatch (HTTP ${res.status}): ${(await res.text()).slice(0, 140)}`;

  await Promise.allSettled([
    buildAndPublishProactiveBriefing(env, cronSource, false),
    composeHolisticProactiveCoach170(env as any, cronSource, true),
  ]);

  try {
    await logAuditLedger(env, {
      trace_id: `biocron_${Date.now()}`,
      event_status: ok ? "OK" : "DEGRADED_FALLBACK",
      latency_ms: Date.now() - startedAt,
      summary: `BioLab Precision Cron v1.7.0 (${cronSource}): ${detail}`,
      raw_payload: {
        cron: cronSource,
        dispatched: ok,
        http_status: res.status,
      },
      resolved: ok,
    });
  } catch (err) { logSwallowed("index:L474", err); }

  return {
    ran_at: new Date().toISOString(),
    cron: cronSource,
    dispatched: ok,
    skipped_recent: false,
    http_status: res.status,
    detail,
    weekly_retrieval_eval: weeklyEvalSummary,
  };
}

async function collectExpiredR2Uploads(env: Env): Promise<number> {
  let deleted = 0;
  try {
    const cutoffMs = Date.now() - R2_UPLOADS_TTL_MS;
    const listed = await env.VAULT_R2.list({ prefix: "uploads/", limit: 200 });
    for (const obj of listed.objects || []) {
      if (!obj.key.startsWith("uploads/")) continue;
      if (obj.uploaded && obj.uploaded.getTime() < cutoffMs) {
        await env.VAULT_R2.delete(obj.key);
        deleted++;
      }
    }
  } catch (err) { logSwallowed("index:L499", err); }
  return deleted;
}

async function runMaintenanceCycle(env: Env, trigger: string, forceEval = false): Promise<MaintenanceSummary> {
  const startedAt = Date.now();
  let keysEncrypted = 0;
  let kvDnaSynced = false;
  let kvBiolabSynced = false;
  let summaryPreserved = false;
  let historyBackfilledDays = 0;
  let dlqRetried = 0;
  let dlqRecovered = 0;

  // 1. Auto-encrypt any plain_key_input rows in provider_vault & clear expired cooldowns
  const pendingVaultRows = await sbSelect<{
    provider: string;
    plain_key_input: string | null;
    cooldown_until: string | null;
  }>(env, "provider_vault", "select=provider,plain_key_input,cooldown_until");

  for (const row of pendingVaultRows) {
    if (row.plain_key_input && row.plain_key_input.trim().length > 0) {
      const encrypted = await encryptVaultSecret(env.MASTER_VAULT_KEY, row.plain_key_input.trim());
      await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(row.provider)}`, {
        encrypted_key: encrypted,
        plain_key_input: null,
        cooldown_until: null,
        active: true,
        updated_at: new Date().toISOString(),
      });
      keysEncrypted++;
    } else if (row.cooldown_until && new Date(row.cooldown_until).getTime() < Date.now()) {
      await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(row.provider)}`, {
        cooldown_until: null,
        updated_at: new Date().toISOString(),
      });
    }
  }

  // 2. Active Anti-Pause Supabase Heartbeat + Sync CORE_DNA
  const dnaRows = await sbSelect<{
    id: number;
    dna_markdown: string;
    version: number;
    updated_at: string;
  }>(env, "core_dna_capsule", "select=*&id=eq.1");

  if (dnaRows.length > 0) {
    const nowIso = new Date().toISOString();
    await sbUpdate(env, "core_dna_capsule", "id=eq.1", { updated_at: nowIso });
    await env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ ...dnaRows[0], updated_at: nowIso }));
    kvDnaSynced = true;
  }

  // 3. Auto-backfill longitudinal Garmin history from VAULT_R2 if biolab_daily_metrics has < 15 rows
  const recentBioRows = await sbSelect<Record<string, any>>(
    env,
    "biolab_daily_metrics",
    "select=*&order=metric_date.desc&limit=20"
  ).catch(() => []);

  if (recentBioRows.length < 15) {
    const bf = await backfillBiolabHistoryFromR2_160(env as any).catch(() => null);
    if (bf?.ok) historyBackfilledDays = bf.upserted_days;
  }

  // 4. Sync BIOLAB_STATE to NEXUS_KV while PRESERVING existing summary
  const latestBioRow =
    recentBioRows[0] ||
    (
      await sbSelect<Record<string, any>>(
        env,
        "biolab_daily_metrics",
        "select=*&order=metric_date.desc&limit=1"
      ).catch(() => [])
    )[0];

  if (latestBioRow) {
    let existingSummary: Record<string, any> | null = null;
    try {
      const prevRaw = await env.NEXUS_KV.get("BIOLAB_STATE");
      if (prevRaw) {
        const prev = JSON.parse(prevRaw);
        if (prev?.summary && typeof prev.summary === "object") {
          existingSummary = prev.summary;
        }
      }
    } catch (err) { logSwallowed("index:L587", err); }

    if (!existingSummary) {
      try {
        const snapObj = await env.VAULT_R2.get("biolab/state/snapshot.json");
        if (snapObj) {
          const snap = (await snapObj.json()) as Record<string, any>;
          const slpSec = Number(snap?.atAGlance?.sleepScore?.durationSeconds || 0);
          existingSummary = {
            sync_id: snap?.syncGate?.syncId ?? null,
            synced_at: snap?.asOf ?? new Date().toISOString(),
            zona: snap?.kesiapan?.zona ?? null,
            status_label: snap?.kesiapan?.status ?? null,
            sleep_hours: slpSec >= 1800 ? Math.round((slpSec / 3600) * 10) / 10 : null,
            body_battery_wake: snap?.atAGlance?.bodyBattery?.atWake ?? snap?.atAGlance?.bodyBattery?.highest ?? null,
            atl: snap?.bebanLatihan?.atl ?? null,
            ctl: snap?.bebanLatihan?.ctl ?? null,
            tsb: snap?.bebanLatihan?.tsb ?? null,
            acwr_label: snap?.bebanLatihan?.acwrLabel ?? null,
            insight_headline: snap?.kesiapan?.arahAktivitas || snap?.kesiapan?.alasan || null,
            biolab_dashboard_url: "https://gayuh-biolab.pages.dev",
          };
        }
      } catch (err) { logSwallowed("index:L610", err); }
    }

    summaryPreserved = Boolean(existingSummary);
    await env.NEXUS_KV.put(
      "BIOLAB_STATE",
      JSON.stringify({
        ...latestBioRow,
        ...(existingSummary ? { summary: existingSummary } : {}),
      })
    );
    kvBiolabSynced = true;
  }

  // 5. Autonomous Memory Vault Compaction, QA Cleaner, Hard-Purge Inactive Vectors & R2 30-Day Ephemeral Uploads GC
  const [compaction, qaPurge, r2Deleted] = await Promise.all([
    consolidateAndValidateVault150(env as any).catch(() => ({
      sterilized_legacy: 0,
      deduplicated_habits: 0,
      deduplicated_vectors: 0,
      remaining_active_habits: 0,
      core_dna_synced: false,
    })),
    purgeQaProbes160(env as any).catch(() => ({
      purged_habits: 0,
      purged_vectors: 0,
      purged_r2_objects: 0,
      total_purged: 0,
    })),
    collectExpiredR2Uploads(env),
  ]);
  const [retentionResult] = await Promise.all([
    runRetentionSweepV2(env as any, 90),
    ((env as any).HARD_PURGE_ENABLED === "1" ? hardPurgeInactiveVault161(env as any) : Promise.resolve({ skipped: true, reason: "HARD_PURGE_DISABLED_BY_DEFAULT" })),
    syncSystemEntitiesAndModels161(env as any),
  ]);

  // 6. Weekly $0 Automated Retrieval Evaluation (precision@5 & p95 latency logged to system_audit_ledger)
  const weeklyEval = await maybeRunWeeklyRetrievalEval(env, trigger, forceEval);

  // 7. Refresh Proactive Briefing & Holistic Life-Work Coach Feed
  const [briefing] = await Promise.all([
    buildAndPublishProactiveBriefing(env, trigger, false),
    composeHolisticProactiveCoach170(env as any, trigger, false).catch(() => null),
  ]);

  // 8. Dead-Letter Queue (QUEUED_DLQ) Retry Processor
  const dlqItems = await sbSelect<{
    id: number;
    trace_id: string;
    raw_payload: {
      prompt?: string;
      category?: string;
      headline?: string;
      bullets?: string[];
    } | null;
  }>(
    env,
    "system_audit_ledger",
    "select=id,trace_id,raw_payload&event_status=eq.QUEUED_DLQ&resolved=eq.false&order=id.asc&limit=10"
  );

  for (const item of dlqItems) {
    dlqRetried++;
    try {
      const promptText = item.raw_payload?.prompt || item.trace_id;
      const vec = await computeEmbedding1024(env, promptText);
      const hash = await sha256Hex(`DLQ:${item.trace_id}:${promptText}`);
      const headline = item.raw_payload?.headline || promptText.slice(0, 120);
      const category = item.raw_payload?.category || "PERSONAL_NOTE";

      await sbInsert(
        env,
        "vault_items",
        {
          trace_id: item.trace_id,
          source_type: "webhook",
          category,
          title: headline,
          distilled_summary: headline,
          structured_data: { recovered_by_cron: true },
          deliverable_manifest: [],
          content_hash: hash,
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vectorToPgString(vec),
        },
        "content_hash"
      );

      await sbUpdate(env, "system_audit_ledger", `id=eq.${item.id}`, { resolved: true });
      dlqRecovered++;
    } catch (err) { logSwallowed("index:L701", err); }
  }

  await logAuditLedger(env, {
    trace_id: `cron_${Date.now()}`,
    event_status: "OK",
    latency_ms: Date.now() - startedAt,
    summary: `Cron v1.7.0 (${trigger}): summary_kept=${summaryPreserved}, eval_exec=${weeklyEval.executed} (p@5=${weeklyEval.precision_at_5}, p95=${weeklyEval.p95_ms}ms), qa_purged=${qaPurge.total_purged}, r2_gc=${r2Deleted}`,
    raw_payload: {
      trigger,
      keys_encrypted: keysEncrypted,
      biolab_summary_preserved: summaryPreserved,
      history_backfilled_days: historyBackfilledDays,
      compaction,
      qa_purged: qaPurge.total_purged,
      retention_swept_embeddings: retentionResult.swept_embeddings,
      r2_expired_uploads_deleted: r2Deleted,
      weekly_retrieval_eval: weeklyEval,
      anomalies: briefing.anomalies,
      dlq_retried: dlqRetried,
      dlq_recovered: dlqRecovered,
    },
    resolved: true,
  });

  return {
    ran_at: new Date().toISOString(),
    version: "1.7.0",
    trigger,
    supabase_heartbeat: true,
    keys_encrypted: keysEncrypted,
    kv_dna_synced: kvDnaSynced,
    kv_biolab_synced: kvBiolabSynced,
    biolab_summary_preserved: summaryPreserved,
    history_backfilled_days: historyBackfilledDays,
    vault_compacted: {
      sterilized_legacy: compaction.sterilized_legacy,
      deduplicated_habits: compaction.deduplicated_habits,
      deduplicated_vectors: compaction.deduplicated_vectors,
      remaining_active_habits: compaction.remaining_active_habits,
    },
    qa_probes_purged: qaPurge.total_purged,
    retention_swept_embeddings: retentionResult.swept_embeddings,
    r2_expired_uploads_deleted: r2Deleted,
    weekly_retrieval_eval: weeklyEval,
    proactive_briefing: {
      mode: briefing.mode,
      anomalies: briefing.anomalies,
      title: briefing.title,
      push_sent: briefing.push_sent,
    },
    dlq_retried: dlqRetried,
    dlq_recovered: dlqRecovered,
  };
}

async function isAuthorizedRequest(request: Request, env: Env, rawBody: string): Promise<boolean> {
  const hasHmacHeaders = request.headers.has("X-Nexus-Timestamp") || request.headers.has("X-Nexus-Signature");
  if (hasHmacHeaders) {
    const hmacCheck = await verifyNexusHmac(
      env.DEVICE_HMAC_SECRET,
      request.headers.get("X-Nexus-Timestamp"),
      request.headers.get("X-Nexus-Signature"),
      rawBody
    );
    return hmacCheck.ok;
  }
  const bioHeader = request.headers.get("X-Biolab-Token");
  if (bioHeader && env.BIOLAB_SYNC_TOKEN && timingSafeEqualStr(bioHeader.trim(), env.BIOLAB_SYNC_TOKEN)) {
    return true;
  }
  return false;
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    if (BIOLAB_CRONS.has(event.cron)) {
      ctx.waitUntil(dispatchBiolabSync(env, event.cron, false));
      return;
    }
    ctx.waitUntil(runMaintenanceCycle(env, `cron:${event.cron}`, false));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return new Response(
        JSON.stringify({
          ok: true,
          worker: "tricore-nexus-cron",
          version: "1.7.0",
          schedules: ["0 20 */3 * *", "45 0 * * *", "30 5 * * *", "0 11 * * *", "30 16 * * *"],
          weekly_retrieval_eval_enabled: true,
          weekly_retrieval_eval_cost_usd: 0,
          biolab_dispatch_ready: Boolean(env.GITHUB_DISPATCH_TOKEN),
        }),
        { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    if (request.method === "GET" && url.pathname === "/retrieval-eval") {
      if (!(await isAuthorizedRequest(request, env, ""))) {
        return new Response(JSON.stringify({ ok: false, error: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const cachedEval = await env.NEXUS_KV.get(WEEKLY_EVAL_KV_KEY);
      if (cachedEval) {
        return new Response(cachedEval, {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const freshEval = await maybeRunWeeklyRetrievalEval(env, "on_demand_get", true);
      return Response.json({ ok: true, version: "1.7.0", ...freshEval });
    }

    if (request.method === "GET" && url.pathname === "/briefing") {
      if (!(await isAuthorizedRequest(request, env, ""))) {
        return new Response(JSON.stringify({ ok: false, error: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const cached = await env.NEXUS_KV.get("BIOLAB_PROACTIVE_BRIEFING_V16");
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const fresh = await buildAndPublishProactiveBriefing(env, "on_demand_briefing", false);
      return Response.json({ ok: true, version: "1.7.0", ...fresh });
    }

    if (request.method === "POST" && url.pathname === "/dispatch-biolab") {
      const rawBody = await request.text();
      if (!(await isAuthorizedRequest(request, env, rawBody))) {
        return new Response(JSON.stringify({ ok: false, error: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const result = await dispatchBiolabSync(env, "manual_precision_probe", true);
      return new Response(JSON.stringify({ ok: result.dispatched, version: "1.7.0", result }), {
        status: result.dispatched ? 200 : 502,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }

    if (request.method === "POST" && url.pathname === "/run") {
      const rawBody = await request.text();
      if (!(await isAuthorizedRequest(request, env, rawBody))) {
        return new Response(JSON.stringify({ ok: false, error: "UNAUTHORIZED" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      let forceEval = false;
      try {
        const parsed = rawBody ? JSON.parse(rawBody) : {};
        forceEval = Boolean(parsed?.force_eval);
      } catch (err) { logSwallowed("index:L863", err); }

      const result = await runMaintenanceCycle(env, forceEval ? "manual_forced_eval" : "manual_probe", forceEval);
      return new Response(JSON.stringify({ ok: true, version: "1.7.0", result }), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }

    return new Response(JSON.stringify({ ok: false, error: "NOT_FOUND" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  },
};
