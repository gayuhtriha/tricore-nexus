import { computeEmbedding1024, vectorToPgString } from "../functions/lib/cognitive";
import { encryptVaultSecret, sha256Hex, timingSafeEqualStr, verifyNexusHmac } from "../functions/lib/crypto";
import { logAuditLedger, sbInsert, sbSelect, sbUpdate } from "../functions/lib/supabase";
import type { Env } from "../functions/lib/types";

const BIOLAB_CRONS = new Set(["45 0 * * *", "30 5 * * *", "0 11 * * *", "30 16 * * *"]);

interface MaintenanceSummary {
  ran_at: string;
  trigger: string;
  supabase_heartbeat: boolean;
  keys_encrypted: number;
  kv_dna_synced: boolean;
  kv_biolab_synced: boolean;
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
}

async function dispatchBiolabSync(
  env: Env,
  cronSource: string,
  force = false
): Promise<BiolabDispatchSummary> {
  const startedAt = Date.now();
  const ghToken = (env.GITHUB_DISPATCH_TOKEN || "").trim();
  const repo = (env.GITHUB_BIOLAB_REPO || "gayuhtriha/gayuh_personal_biolab").trim();

  if (!ghToken) {
    return {
      ran_at: new Date().toISOString(),
      cron: cronSource,
      dispatched: false,
      skipped_recent: false,
      http_status: null,
      detail: "GITHUB_DISPATCH_TOKEN belum disetel pada Cron Worker",
    };
  }

  // Deduplicate if GitHub's native schedule already finished a sync in the last 20 minutes
  if (!force) {
    try {
      const stObj = await env.VAULT_R2.get("biolab/state/sync_status.json");
      if (stObj) {
        const st = (await stObj.json()) as { status?: string; finishedAt?: string };
        if (st.status === "sukses" && st.finishedAt) {
          const finMs = Date.parse(st.finishedAt);
          if (Number.isFinite(finMs) && Date.now() - finMs < 20 * 60_000) {
            return {
              ran_at: new Date().toISOString(),
              cron: cronSource,
              dispatched: false,
              skipped_recent: true,
              http_status: 200,
              detail: `Dilewati: sinkron baru saja selesai pada ${st.finishedAt}`,
            };
          }
        }
      }
    } catch {
      // Proceed with dispatch if R2 check fails
    }
  }

  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/biolab-sync.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "TriCore-Nexus-Precision-Cron/1.0",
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

  try {
    await logAuditLedger(env, {
      trace_id: `biocron_${Date.now()}`,
      event_status: ok ? "OK" : "DEGRADED_FALLBACK",
      latency_ms: Date.now() - startedAt,
      summary: `BioLab Precision Cron (${cronSource}): ${detail}`,
      raw_payload: {
        cron: cronSource,
        dispatched: ok,
        http_status: res.status,
      },
      resolved: ok,
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    ran_at: new Date().toISOString(),
    cron: cronSource,
    dispatched: ok,
    skipped_recent: false,
    http_status: res.status,
    detail,
  };
}

async function runMaintenanceCycle(env: Env, trigger: string): Promise<MaintenanceSummary> {
  const startedAt = Date.now();
  let keysEncrypted = 0;
  let kvDnaSynced = false;
  let kvBiolabSynced = false;
  let dlqRetried = 0;
  let dlqRecovered = 0;

  // 1. Auto-encrypt any plain_key_input rows in provider_vault (AES-256-GCM) & wipe plain text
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

  // 2. Active Anti-Pause Supabase Heartbeat + Sync CORE_DNA & BIOLAB_STATE to NEXUS_KV
  const dnaRows = await sbSelect<{
    id: number;
    dna_markdown: string;
    version: number;
    updated_at: string;
  }>(env, "core_dna_capsule", "select=*&id=eq.1");

  if (dnaRows.length > 0) {
    const nowIso = new Date().toISOString();
    await sbUpdate(env, "core_dna_capsule", "id=eq.1", { updated_at: nowIso });
    await env.NEXUS_KV.put(
      "CORE_DNA",
      JSON.stringify({ ...dnaRows[0], updated_at: nowIso })
    );
    kvDnaSynced = true;
  }

  const bioRows = await sbSelect<Record<string, unknown>>(
    env,
    "biolab_daily_metrics",
    "select=*&order=metric_date.desc&limit=1"
  );
  if (bioRows.length > 0) {
    await env.NEXUS_KV.put("BIOLAB_STATE", JSON.stringify(bioRows[0]));
    kvBiolabSynced = true;
  }

  // 3. Dead-Letter Queue (QUEUED_DLQ) Retry Processor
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

      await sbUpdate(env, "system_audit_ledger", `id=eq.${item.id}`, {
        resolved: true,
      });
      dlqRecovered++;
    } catch {
      // Keep unresolved for next scheduled cycle
    }
  }

  await logAuditLedger(env, {
    trace_id: `cron_${Date.now()}`,
    event_status: "OK",
    latency_ms: Date.now() - startedAt,
    summary: `Cron maintenance (${trigger}): heartbeat=OK, encrypted=${keysEncrypted}, dlq=${dlqRecovered}/${dlqRetried}`,
    raw_payload: {
      trigger,
      keys_encrypted: keysEncrypted,
      kv_dna_synced: kvDnaSynced,
      kv_biolab_synced: kvBiolabSynced,
      dlq_retried: dlqRetried,
      dlq_recovered: dlqRecovered,
    },
    resolved: true,
  });

  return {
    ran_at: new Date().toISOString(),
    trigger,
    supabase_heartbeat: true,
    keys_encrypted: keysEncrypted,
    kv_dna_synced: kvDnaSynced,
    kv_biolab_synced: kvBiolabSynced,
    dlq_retried: dlqRetried,
    dlq_recovered: dlqRecovered,
  };
}

async function isAuthorizedRequest(request: Request, env: Env, rawBody: string): Promise<boolean> {
  const bioHeader = request.headers.get("X-Biolab-Token");
  if (bioHeader && env.BIOLAB_SYNC_TOKEN && timingSafeEqualStr(bioHeader.trim(), env.BIOLAB_SYNC_TOKEN)) {
    return true;
  }
  const hmacCheck = await verifyNexusHmac(
    env.DEVICE_HMAC_SECRET,
    request.headers.get("X-Nexus-Timestamp"),
    request.headers.get("X-Nexus-Signature"),
    rawBody
  );
  return hmacCheck.ok;
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    if (BIOLAB_CRONS.has(event.cron)) {
      ctx.waitUntil(dispatchBiolabSync(env, event.cron, false));
      return;
    }
    ctx.waitUntil(runMaintenanceCycle(env, `cron:${event.cron}`));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return new Response(
        JSON.stringify({
          ok: true,
          worker: "tricore-nexus-cron",
          schedules: ["0 20 */3 * *", "45 0 * * *", "30 5 * * *", "0 11 * * *", "30 16 * * *"],
          biolab_dispatch_ready: Boolean(env.GITHUB_DISPATCH_TOKEN),
        }),
        { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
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
      return new Response(JSON.stringify({ ok: result.dispatched, result }), {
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

      const result = await runMaintenanceCycle(env, "manual_probe");
      return new Response(JSON.stringify({ ok: true, result }), {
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
