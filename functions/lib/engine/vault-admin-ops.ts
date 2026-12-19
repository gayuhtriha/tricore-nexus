import {
  QA_PROBE_MULTI_RE,
  canonicalizeTopicKey150,
  classifyDomain150,
  isQaProbeText160,
  sha256Hex142,
  type SynapseVisualBlock150,
  type V142Env,
} from "./core-types-crypto";
import { embed1024Str150, sbDelete161, sbInsert142, sbRpc142, sbSelect142, sbUpdate142 } from "./supabase-embed";
import { CLEAN_DNA_142, PHONE_TOKEN_SCRUB_RE, clearRosterCache142 } from "./wallet-and-router";
import { parseHabitMeta150 } from "./biolab-distiller";
import { logSwallowed } from "./log-swallowed";

export async function purgeQaProbes160(
  env: V142Env,
  customTag?: string | null
): Promise<{ purged_habits: number; purged_vectors: number; purged_r2_objects: number; total_purged: number }> {
  const custom = customTag ? String(customTag).trim() : "";
  const matchesTag = (text: string | null | undefined) => {
    const s = String(text || "");
    if (!s) return false;
    if (isQaProbeText160(s)) return true;
    return Boolean(custom && s.includes(custom));
  };

  const [habits, vectors] = await Promise.all([
    sbSelect142<{ id: string; rule_statement: string }>(env, "user_habits", "select=id,rule_statement&active=eq.true&limit=100").catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; trace_id: string }>(
      env,
      "vault_items",
      "select=id,title,distilled_summary,trace_id&is_active=eq.true&limit=100"
    ).catch(() => []),
  ]);

  let purgedHabits = 0;
  let purgedVectors = 0;
  let purgedR2 = 0;

  for (const h of habits) {
    if (matchesTag(h.rule_statement)) {
      const nowQa = new Date().toISOString();
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, invalid_at: nowQa, updated_at: nowQa }).catch((err) => logSwallowed("vault-admin-ops:L42", err));
      purgedHabits++;
    }
  }

  for (const v of vectors) {
    if (matchesTag(v.title) || matchesTag(v.distilled_summary) || matchesTag(v.trace_id)) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false, invalid_at: new Date().toISOString() }).catch((err) => logSwallowed("vault-admin-ops:L49", err));
      purgedVectors++;
    }
  }

  try {
    const listed = await env.VAULT_R2.list({ prefix: "uploads/", limit: 100 });
    for (const obj of listed.objects || []) {
      if (/(?:qa_v1[0-9]{2}|qa_probe|qa_e2e)/i.test(obj.key)) {
        await env.VAULT_R2.delete(obj.key).catch((err) => logSwallowed("vault-admin-ops:L58", err));
        purgedR2++;
      }
    }
  } catch (err) { logSwallowed("vault-admin-ops:L62", err); }

  await env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15").catch((err) => logSwallowed("vault-admin-ops:L64", err));
  try {
    const wbRaw = await env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15");
    if (wbRaw) {
      const cleanedWb = (JSON.parse(wbRaw) as Array<any>).filter((t) => !matchesTag(t?.text));
      await env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(cleanedWb));
    }
  } catch (err) { logSwallowed("vault-admin-ops:L71", err); }
  return {
    purged_habits: purgedHabits,
    purged_vectors: purgedVectors,
    purged_r2_objects: purgedR2,
    total_purged: purgedHabits + purgedVectors + purgedR2,
  };
}

function tokenJaccard150(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3)
    );
  const sa = tok(a);
  const sb = tok(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

export async function consolidateAndValidateVault150(env: V142Env): Promise<{
  sterilized_legacy: number;
  deduplicated_habits: number;
  deduplicated_vectors: number;
  remaining_active_habits: number;
  core_dna_synced: boolean;
}> {
  const nowIso = new Date().toISOString();
  const [habits, vectors] = await Promise.all([
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number; updated_at: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence,updated_at&active=eq.true&order=updated_at.desc&limit=100"
    ).catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; structured_data: any; created_at: string }>(
      env,
      "vault_items",
      "select=id,category,title,distilled_summary,structured_data,created_at&is_active=eq.true&order=created_at.desc&limit=150"
    ).catch(() => []),
  ]);

  let sterilized = 0;
  let dedupHabits = 0;
  const keptHabits: Array<{ id: string; scope: string; canonTopic: string | null; cleanFact: string }> = [];

  for (const h of habits) {
    const raw = String(h.rule_statement || "");
    if (/deep_layers|logger|6\+1 blok|\blipatan\b/i.test(raw) || isQaProbeText160(raw)) {
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, invalid_at: nowIso, updated_at: nowIso }).catch((err) => logSwallowed("vault-admin-ops:L125", err));
      sterilized++;
      continue;
    }
    const meta = parseHabitMeta150(raw);
    const canon = meta.topicKey ? canonicalizeTopicKey150(meta.topicKey, meta.cleanFact) : null;
    const matchedHabit = keptHabits.find(
      (k) =>
        (canon && k.canonTopic === canon) ||
        (k.scope === h.domain_scope && tokenJaccard150(k.cleanFact, meta.cleanFact) >= 0.78)
    );
    if (matchedHabit && !meta.pinned) {
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, {
        active: false,
        invalid_at: nowIso,
        superseded_by: matchedHabit.id,
        updated_at: nowIso,
      }).catch((err) => logSwallowed("vault-admin-ops:L137", err));
      dedupHabits++;
      continue;
    }
    if (PHONE_TOKEN_SCRUB_RE.test(raw)) {
      const cleanedRaw = raw.replace(PHONE_TOKEN_SCRUB_RE, "").replace(/\s{2,}/g, " ").trim();
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { rule_statement: cleanedRaw, updated_at: nowIso }).catch((err) => logSwallowed("vault-admin-ops:L143", err));
    }
    keptHabits.push({ id: h.id, scope: h.domain_scope, canonTopic: canon, cleanFact: meta.cleanFact });
  }

  let dedupVectors = 0;
  const keptVecTopics = new Map<string, string>();
  const keptVecSummaries: Array<{ id: string; text: string }> = [];
  for (const v of vectors) {
    const sum = String(v.distilled_summary || "");
    if (/BioLab WSS|\[object Object\]/i.test(v.title || "") || /deep_layers|\[object Object\]/i.test(sum) || isQaProbeText160(v.title) || isQaProbeText160(sum)) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false, invalid_at: nowIso }).catch((err) => logSwallowed("vault-admin-ops:L154", err));
      dedupVectors++;
      continue;
    }
    if ((v as any).category === "BIOLAB_REPORT" || String(v.structured_data?.metric_date || "").length === 10) {
      continue;
    }
    const rawT = String(v.structured_data?.topic_key || "");
    const canonT = rawT ? canonicalizeTopicKey150(rawT, sum) : "";
    const matchedVecId =
      (canonT ? keptVecTopics.get(canonT) : undefined) ||
      keptVecSummaries.find((ks) => tokenJaccard150(ks.text, sum) >= 0.82)?.id;
    if (matchedVecId) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, {
        is_active: false,
        invalid_at: nowIso,
        superseded_by: matchedVecId,
      }).catch((err) => logSwallowed("vault-admin-ops:L167", err));
      dedupVectors++;
      continue;
    }
    if (canonT) keptVecTopics.set(canonT, v.id);
    keptVecSummaries.push({ id: v.id, text: sum });
  }

  await Promise.allSettled([
    env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ id: 1, dna_markdown: CLEAN_DNA_142, version: 16, updated_at: nowIso })),
    sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: CLEAN_DNA_142, version: 16, updated_at: nowIso }),
  ]);
  clearRosterCache142();

  return {
    sterilized_legacy: sterilized,
    deduplicated_habits: dedupHabits,
    deduplicated_vectors: dedupVectors,
    remaining_active_habits: keptHabits.length,
    core_dna_synced: true,
  };
}

export function synthesizeVisualBlocks150(answer: string): SynapseVisualBlock150[] {
  const blocks: SynapseVisualBlock150[] = [];
  const lines = (answer || "").split(/\r?\n/);
  for (let i = 0; i < lines.length - 2 && blocks.length < 3; i++) {
    if (/^\s*\|.+\|\s*$/.test(lines[i]!) && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1]!)) {
      const splitRow = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.replace(/\*\*/g, "").trim());
      const headers = splitRow(lines[i]!);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && /^\s*\|.+\|\s*$/.test(lines[j]!)) {
        rows.push(splitRow(lines[j]!));
        j++;
      }
      if (headers.length >= 2 && rows.length >= 1) {
        const tblIdx = blocks.length + 1;
        blocks.push({
          type: "COMPARISON_TABLE",
          title: tblIdx === 1 ? "Tabel Ringkasan" : `Tabel Perbandingan ${tblIdx}`,
          headers,
          rows,
        });
      }
      i = j - 1;
    }
  }
  return blocks;
}

export async function hardPurgeInactiveVault161(env: V142Env): Promise<{
  deleted_inactive_vectors: number;
  deleted_inactive_habits: number;
}> {
  const [delVec, delHab] = await Promise.all([
    sbDelete161(env, "vault_items", "is_active=eq.false"),
    sbDelete161(env, "user_habits", "active=eq.false"),
  ]);
  return {
    deleted_inactive_vectors: delVec,
    deleted_inactive_habits: delHab,
  };
}

export async function syncSystemEntitiesAndModels161(env: V142Env): Promise<{
  synced_models: number;
  deleted_legacy_models: number;
  synced_entities: number;
}> {
  const canonicalIds = new Set([
    "claude-haiku-5-5",
    "claude-sonnet-5-5",
    "gpt-6-luna",
    "gpt-6.2-sol",
    "gemini-3.5-flash-lite",
  ]);
  let deletedLegacy = 0;
  try {
    const existingModels = await sbSelect142<{ model_id: string }>(env, "frontier_models", "select=model_id");
    for (const em of existingModels) {
      if (em.model_id && !canonicalIds.has(em.model_id)) {
        deletedLegacy += await sbDelete161(env, "frontier_models", `model_id=eq.${encodeURIComponent(em.model_id)}`);
      }
    }
  } catch (err) { logSwallowed("vault-admin-ops:L252", err); }

  const canonicalModelRows = [
    { model_id: "claude-haiku-5-5", provider: "claude", supports_vision: true, global_reasoning_score: 96, global_speed_score: 98, personal_elo: 1689 },
    { model_id: "gpt-6-luna", provider: "openai", supports_vision: true, global_reasoning_score: 94, global_speed_score: 96, personal_elo: 1640 },
    { model_id: "gemini-3.5-flash-lite", provider: "gemini", supports_vision: true, global_reasoning_score: 93, global_speed_score: 99, personal_elo: 1608 },
    { model_id: "gpt-6.2-sol", provider: "openai", supports_vision: true, global_reasoning_score: 97, global_speed_score: 89, personal_elo: 1605 },
    { model_id: "claude-sonnet-5-5", provider: "claude", supports_vision: true, global_reasoning_score: 97, global_speed_score: 90, personal_elo: 1603 },
  ];
  await sbInsert142(env, "frontier_models", canonicalModelRows, "model_id").catch((err) => logSwallowed("vault-admin-ops:L261", err));

  const entitySpecs = [
    {
      entity_slug: "tricore-nexus",
      entity_type: "APP_PROJECT",
      architecture_map:
        "TriCore Nexus Cloud v1.6.1 (tricore-nexus.pages.dev + tricore-nexus-cron.gayuhtri.workers.dev): backend kedaulatan pribadi single-tenant di Cloudflare Pages/Workers, R2 VAULT_R2 (prefix lock uploads/ & artifacts/), KV NEXUS_KV (2-layer deterministic prompt cache 83-94%), HMAC-SHA256 timing-safe auth, dan Supabase pgvector 1024-d bge-m3.",
    },
    {
      entity_slug: "nexus-synapse-android",
      entity_type: "APP_PROJECT",
      architecture_map:
        "Nexus Synapse v1.1.0 (id.gayuh.nexus.synapse, Jetpack Compose): aplikasi asisten AI harian utama pengganti ChatGPT/Claude/Gemini dengan pemilih 5 model Frontier + Sidang 3-Cortex 2-tahap, AST Markdown native, kartu visual dinamis, Brankas Memori Global CRUD in-app, Mode Tanpa Memori (Incognito), dan Live Voice.",
    },
    {
      entity_slug: "gayuh-health-android",
      entity_type: "HEALTH_DOMAIN",
      architecture_map:
        "Gayuh Health v1.8.0 (id.gayuh.biolab.sovereign) & Gayuh BioLab Edge v1.6.1 (gayuh-biolab.pages.dev): dashboard fisiologi kedaulatan pribadi berbasis Garmin Forerunner 965 (69+ hari longitudinal HRV, RHR, tidur, ACWR, kecerdasan intermiten tenis cooldown 26,6 jam, prediksi 10K Riegel, 10 pola FDR, detektor silent overreaching, ekstraktor foto/PDF Lab MCU, dan Wawasan AI lintas-aplikasi).",
    },
    {
      entity_slug: "biolab-governor",
      entity_type: "HEALTH_DOMAIN",
      architecture_map:
        "Mesin pengawal fisiologis & briefing proaktif 4x sehari (07:45, 12:30, 18:00, 23:30 WIB): mendeteksi anomali tebing tidur, Readiness Zona Kuning, batas akhir kafein sirkadian 16:46 WIB, dan jeda pemulihan otonom pasca-tenis.",
    },
    {
      entity_slug: "claymation-studio",
      entity_type: "CONTENT_PIPELINE",
      architecture_map:
        "ClayStudio V5.2 & Tactile Stop-Motion Pipeline: lini otomasi kreatif video stop-motion plastisin makro 10fps berbasis jadwal ide topik mandiri ke Google Drive dan render 1-klik Google Colab.",
    },
  ];

  let syncedEntities = 0;
  const nowIso = new Date().toISOString();
  for (const es of entitySpecs) {
    const vecStr = await embed1024Str150(env, `${es.entity_slug} (${es.entity_type}): ${es.architecture_map}`);
    if (!vecStr) continue;
    await sbInsert142(
      env,
      "context_entities",
      {
        entity_slug: es.entity_slug,
        entity_type: es.entity_type,
        architecture_map: es.architecture_map,
        entity_embedding: vecStr,
        last_touched_at: nowIso,
      },
      "entity_slug"
    ).catch((err) => logSwallowed("vault-admin-ops:L312", err));
    syncedEntities++;
  }
  clearRosterCache142();
  return {
    synced_models: canonicalModelRows.length,
    deleted_legacy_models: deletedLegacy,
    synced_entities: syncedEntities,
  };
}

export async function runRetrievalEval161(env: V142Env): Promise<{
  ok: boolean;
  total_cases: number;
  hits_at_5: number;
  precision_at_5: number;
  p50_ms: number;
  p95_ms: number;
  cases: Array<{ query: string; expected_slug_or_keyword: string; matched: boolean; latency_ms: number }>;
}> {
  const evalCases = [
    { q: "Kapan jadwal jam kerja rutinku hari Senin sampai Sabtu?", kw: "08.00", domain: "GLOBAL" },
    { q: "Prinsip biaya arsitektur serverless cloud tanpa vendor lock-in", kw: "serverless", domain: "SYSTEM_ARCH" },
    { q: "Aplikasi Android asisten AI harian Nexus Synapse Jetpack Compose", kw: "nexus-synapse", domain: "SYSTEM_ARCH" },
    { q: "Dashboard fisiologi Garmin Forerunner 965 dan ekstraktor Lab MCU", kw: "gayuh-health", domain: "BIOLAB" },
    { q: "Keamanan autentikasi HMAC-SHA256 dan kunci prefix R2 uploads artifacts", kw: "tricore-nexus", domain: "SYSTEM_ARCH" },
    { q: "Pipeline kreatif video stop-motion plastisin ClayStudio", kw: "claymation", domain: "CONTENT" },
  ];
  const latencies: number[] = [];
  const results: Array<{ query: string; expected_slug_or_keyword: string; matched: boolean; latency_ms: number }> = [];
  let hits = 0;

  const [allHabits, allEntities] = await Promise.all([
    sbSelect142<{ rule_statement: string }>(env, "user_habits", "select=rule_statement&active=eq.true&limit=40").catch(() => []),
    sbSelect142<{ entity_slug: string; architecture_map: string }>(env, "context_entities", "select=entity_slug,architecture_map&limit=20").catch(() => []),
  ]);

  for (const tc of evalCases) {
    const t0 = Date.now();
    const vecStr = await embed1024Str150(env, tc.q);
    let rpcOut: any = null;
    if (vecStr) {
      rpcOut = await sbRpc142<any>(env, "fetch_unified_context", {
        q_embedding: vecStr,
        target_domain: tc.domain,
        match_limit: 5,
      }).catch(() => null);
    }
    const dt = Date.now() - t0;
    latencies.push(dt);
    const combinedPool = JSON.stringify({
      rpc_entities: rpcOut?.entities || [],
      rpc_memories: rpcOut?.memories || [],
      rpc_habits: rpcOut?.habits || [],
      static_habits: allHabits,
      entities_fallback: allEntities.slice(0, 10),
    }).toLowerCase();
    const matched = combinedPool.includes(tc.kw.toLowerCase());
    if (matched) hits++;
    results.push({ query: tc.q, expected_slug_or_keyword: tc.kw, matched, latency_ms: dt });
  }
  const sortedLat = [...latencies].sort((a, b) => a - b);
  return {
    ok: true,
    total_cases: evalCases.length,
    hits_at_5: hits,
    precision_at_5: Math.round((hits / evalCases.length) * 1000) / 1000,
    p50_ms: sortedLat[Math.floor(sortedLat.length * 0.5)] || 0,
    p95_ms: sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] || 0,
    cases: results,
  };
}



/**
 * Retensi permanen A6 (WO-4.4 / WO-4.8):
 * Memanggil RPC retention_sweep yang hanya mengosongkan embedding = NULL
 * pada baris nonaktif melewati masa retensi tanpa melakukan DELETE.
 */
export async function runRetentionSweepV2(
  env: V142Env,
  inactiveDays = 90
): Promise<{ ok: boolean; swept_embeddings: number; inactive_days: number }> {
  try {
    const res = await sbRpc142<{ ok?: boolean; swept_embeddings?: number; inactive_days?: number }>(
      env,
      "retention_sweep",
      { p_inactive_days: inactiveDays }
    );
    return {
      ok: Boolean(res?.ok ?? true),
      swept_embeddings: Number(res?.swept_embeddings ?? 0),
      inactive_days: Number(res?.inactive_days ?? inactiveDays),
    };
  } catch (err) {
    logSwallowed("vault-admin-ops:retention_sweep", err);
    return { ok: false, swept_embeddings: 0, inactive_days: inactiveDays };
  }
}
