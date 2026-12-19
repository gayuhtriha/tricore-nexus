import { computeSeff } from "../lib/engine/council-router";
import {
  CLEAN_DNA_142,
  backfillBiolabHistoryFromR2_160,
  canonicalizeTopicKey150,
  clearRosterCache142,
  consolidateAndValidateVault150,
  embed1024Str150,
  hardPurgeInactiveVault161,
  parseHabitMeta150,
  runRetrievalEval161,
  syncSystemEntitiesAndModels161,
  encryptSecret142,
  normalizeScope150,
  purgeQaProbes160,
  readBodyAndPromptUniversal142,
  sbInsert142,
  sbSelect142,
  sbUpdate142,
  sha256Hex142,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestGet: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { env, request } = context;
  const url = new URL(request.url);
  const histLimit = Math.max(14, Math.min(365, Number(url.searchParams.get("history_limit")) || 90));

  const [
    providersRaw,
    modelsRaw,
    ledgerRaw,
    habitsRaw,
    vaultItemsRaw,
    dnaRaw,
    bioRaw,
    entitiesRaw,
    kvBioState,
    kvWallet,
    kvHistSeries,
    kvProactiveCoach,
    bioVecRows,
  ] = await Promise.all([
    sbSelect142(env, "provider_vault", "select=*&order=provider.asc").catch(() => []),
    sbSelect142(env, "frontier_models", "select=*&order=personal_elo.desc").catch(() => []),
    sbSelect142(env, "system_audit_ledger", "select=id,created_at,trace_id,lead_model,critic_model,event_status,latency_ms,summary,resolved&order=id.desc&limit=30").catch(() => []),
    sbSelect142(env, "user_habits", "select=*&active=eq.true&order=updated_at.desc&limit=50").catch(() => []),
    sbSelect142(env, "vault_items", "select=id,trace_id,source_type,category,title,distilled_summary,structured_data,deliverable_manifest,r2_source_key,is_active,created_at&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=50").catch(() => []),
    sbSelect142(env, "core_dna_capsule", "select=*&id=eq.1").catch(() => []),
    sbSelect142(env, "biolab_daily_metrics", `select=*&order=metric_date.desc&limit=${histLimit}`).catch(() => []),
    sbSelect142(env, "context_entities", "select=*&order=last_touched_at.desc&limit=20").catch(() => []),
    env.NEXUS_KV.get("BIOLAB_STATE"),
    env.NEXUS_KV.get("WALLET_TELEMETRY_V14"),
    env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES"),
    env.NEXUS_KV.get("PROACTIVE_COACH_FEED_V17"),
    sbSelect142(env, "vault_items", "select=id,trace_id,source_type,category,title,distilled_summary,structured_data,deliverable_manifest,r2_source_key,is_active,created_at&is_active=eq.true&category=eq.BIOLAB_REPORT&order=trace_id.desc&limit=120").catch(() => []),
  ]);

  let wt: any = {
    anthropic_remaining_usd: 5.0,
    openai_remaining_usd: 5.0,
    overall_cache_hit_pct: 0,
  };
  if (kvWallet) {
    try {
      wt = { ...wt, ...JSON.parse(kvWallet) };
    } catch {}
  }

  const provMap = new Map<string, any>();
  for (const p of providersRaw) {
    provMap.set(p.provider, p);
    if (p.cooldown_until && Date.parse(p.cooldown_until) < Date.now()) {
      sbUpdate142(env, "provider_vault", `provider=eq.${encodeURIComponent(p.provider)}`, {
        cooldown_until: null,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
  }

  const enrichedModels = modelsRaw.map((m: any) => {
    const prov = provMap.get(m.provider);
    const hasKey = Boolean(prov?.encrypted_key);
    const tier = prov?.detected_tier || m.min_tier || "FREE";
    const tpm = Number(prov?.tpm_limit) || 32000;
    const rem = Number(prov?.remaining_tokens) || tpm;
    const headroomRatio = tpm > 0 ? Math.max(0.1, Math.min(1.0, rem / tpm)) : 0.9;
    return {
      ...m,
      detected_tier: tier,
      provider_has_key: hasKey,
      s_eff: computeSeff({
        global_reasoning_score: Number(m.global_reasoning_score) || 90,
        personal_elo: Number(m.personal_elo) || 1500,
        detected_tier: tier,
        headroomRatio,
      }),
    };
  });

  return Response.json({
    ok: true,
    version: "2.0.0",
    architecture: "sovereign-bitemporal-graph-rag-v2.0.0",
    biolab_kv_state: kvBioState ? JSON.parse(kvBioState) : null,
    biolab_history_summary: kvHistSeries ? JSON.parse(kvHistSeries) : null,
    biolab_total_days: bioRaw.length,
    biolab_vectorized_days: bioVecRows.length,
    proactive_coach_latest: kvProactiveCoach ? JSON.parse(kvProactiveCoach) : null,
    wallet_telemetry: wt,
    providers: providersRaw.map((p: any) => ({
      provider: p.provider,
      has_encrypted_key: Boolean(p.encrypted_key),
      detected_tier: p.detected_tier,
      tpm_limit: p.tpm_limit,
      remaining_tokens: p.remaining_tokens,
      active: p.active,
    })),
    models: enrichedModels,
    system_audit_ledger: ledgerRaw,
    habits: habitsRaw,
    vault_items: [...vaultItemsRaw, ...bioVecRows],
    episodic_vault_items: vaultItemsRaw,
    biolab_daily_vectors: bioVecRows,
    core_dna: dnaRaw[0] ?? null,
    biolab_recent: bioRaw,
    entities: entitiesRaw,
  });
};

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body } = await readBodyAndPromptUniversal142(request, data);

  if (body.action === "SET_PROVIDER_KEY" || body.action === "UPDATE_DNA") {
    if (data.authMode !== "HMAC") {
      return Response.json(
        {
          ok: false,
          error: "FORBIDDEN_AUTH_TIER",
          reason: "Mutasi kunci provider dan CORE_DNA wajib menggunakan autentikasi HMAC-SHA256 perangkat utama.",
          version: "2.0.0",
        },
        { status: 403 }
      );
    }
  }

  if (
    body.action === "CONSOLIDATE_MEMORY_VAULT" ||
    body.action === "OPTIMIZE_V14_CATALOG" ||
    body.action === "OPTIMIZE_V15_SOVEREIGN_MEMORY" ||
    body.action === "OPTIMIZE_V16_SOVEREIGN_MEMORY"
  ) {
    const [report, hardPurge, manifestSync] = await Promise.all([
      consolidateAndValidateVault150(env),
      hardPurgeInactiveVault161(env),
      syncSystemEntitiesAndModels161(env),
    ]);
    return Response.json({ ok: true, version: "2.0.0", ...report, ...hardPurge, ...manifestSync });
  }

  if (body.action === "BACKFILL_BIOLAB_HISTORY") {
    const report = await backfillBiolabHistoryFromR2_160(env);
    return Response.json({ version: "2.0.0", ...report });
  }

  if (body.action === "PURGE_QA_PROBES") {
    const res = await purgeQaProbes160(env, body.probe_tag || null);
    const hardPurged = await hardPurgeInactiveVault161(env);
    return Response.json({
      ok: true,
      version: "2.0.0",
      purged_qa_rows: res.total_purged,
      ...res,
      ...hardPurged,
    });
  }

  if (body.action === "HARD_PURGE_INACTIVE_VECTORS") {
    const res = await hardPurgeInactiveVault161(env);
    return Response.json({ ok: true, version: "2.0.0", ...res });
  }

  if (body.action === "SYNC_SYSTEM_MANIFEST") {
    const res = await syncSystemEntitiesAndModels161(env);
    return Response.json({ ok: true, version: "2.0.0", ...res });
  }

  if (body.action === "RUN_RETRIEVAL_EVAL") {
    const res = await runRetrievalEval161(env);
    return Response.json({ version: "2.0.0", ...res });
  }

  if (body.action === "SET_PROVIDER_KEY" && body.provider && body.api_key?.trim()) {
    const encrypted = await encryptSecret142(env.MASTER_VAULT_KEY, body.api_key.trim());
    await sbUpdate142(env, "provider_vault", `provider=eq.${body.provider}`, {
      encrypted_key: encrypted,
      plain_key_input: null,
      cooldown_until: null,
      active: true,
      updated_at: new Date().toISOString(),
    });
    clearRosterCache142();
    return Response.json({ ok: true, version: "2.0.0" });
  }

  if (body.action === "UPDATE_DNA") {
    const cleanDna = String(body.dna_markdown || CLEAN_DNA_142).trim();
    await Promise.allSettled([
      env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ dna_markdown: cleanDna, version: 16, updated_at: new Date().toISOString() })),
      sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: cleanDna, version: 16, updated_at: new Date().toISOString() }),
    ]);
    clearRosterCache142();
    return Response.json({ ok: true, version: "2.0.0", dna_sterilized: true });
  }

  if (body.action === "ADD_HABIT") {
    const nowIso = new Date().toISOString();
    const rawStmt = String(body.rule_statement || "").trim();
    if (!rawStmt) return Response.json({ ok: false, error: "EMPTY_RULE" }, { status: 400 });
    const pinned = rawStmt.includes("[PINNED]");
    const cleanFact = rawStmt.replace(/\[PINNED\]\s*/gi, "").trim();
    const scope = normalizeScope150(body.domain_scope, cleanFact);
    const topicKey = canonicalizeTopicKey150(body.topic_key || "", cleanFact);

    // Idempotent bi-temporal superseding of any prior habit/vector with identical topic_key
    const [oldHabits, oldVecs] = await Promise.all([
      sbSelect142<{ id: string; rule_statement: string }>(env, "user_habits", "select=id,rule_statement&active=eq.true&limit=60").catch(() => []),
      sbSelect142<{ id: string; structured_data: any }>(env, "vault_items", "select=id,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&limit=80").catch(() => []),
    ]);
    let maxVer = 0;
    for (const oh of oldHabits) {
      const m = parseHabitMeta150(oh.rule_statement);
      if (m.topicKey && canonicalizeTopicKey150(m.topicKey, m.cleanFact) === topicKey) {
        const ohPinned = String(oh.rule_statement || "").includes("[PINNED]");
        if (m.cleanFact.trim() === cleanFact && ohPinned === pinned) {
          return Response.json({
            ok: true,
            id: oh.id,
            domain_scope: scope,
            topic_key: topicKey,
            version: m.version,
            unchanged: true,
          });
        }
        maxVer = Math.max(maxVer, m.version);
        await sbUpdate142(env, "user_habits", `id=eq.${oh.id}`, { active: false, updated_at: nowIso }).catch(() => {});
      }
    }
    const nextVer = maxVer + 1;
    const finalStmt = `${pinned ? "[PINNED] " : ""}[topik:${topicKey}] [v${nextVer}] ${cleanFact}`;

    const ins = await sbInsert142(env, "user_habits", {
      domain_scope: scope,
      rule_statement: finalStmt,
      confidence: pinned ? 1.0 : 0.98,
      active: true,
      updated_at: nowIso,
    });
    const vecStr = await embed1024Str150(env, `[${scope}] ${cleanFact}`);
    let newVid: string | null = null;
    if (vecStr) {
      const vIns = await sbInsert142<{ id: string }>(
        env,
        "vault_items",
        {
          trace_id: `hab_${topicKey}_v${nextVer}`,
          entity_id: null,
          source_type: "text",
          category: "PERSONAL_NOTE",
          title: `Memori Global (${scope}): ${topicKey}`,
          distilled_summary: cleanFact,
          structured_data: {
            topic_key: topicKey,
            domain_scope: scope,
            version: nextVer,
            pinned,
            global_sovereign_memory: true,
            valid_at: nowIso,
            invalid_at: null,
            superseded_by: null,
          },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`HABIT200:${topicKey}:v${nextVer}:${cleanFact}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => []);
      newVid = vIns?.[0]?.id || null;
    }
    for (const ov of oldVecs) {
      if (newVid && ov.id === newVid) continue;
      if (String(ov.structured_data?.topic_key || "") === topicKey) {
        await sbUpdate142(env, "vault_items", `id=eq.${ov.id}`, {
          is_active: false,
          structured_data: { ...(ov.structured_data || {}), invalid_at: nowIso, superseded_by: newVid },
        }).catch(() => {});
      }
    }
    return Response.json({ ok: true, id: ins?.[0]?.id || null, domain_scope: scope, topic_key: topicKey, version: nextVer });
  }

  if (body.action === "TOGGLE_PIN_HABIT" && body.id) {
    const rows = await sbSelect142(env, "user_habits", `select=id,rule_statement&id=eq.${encodeURIComponent(String(body.id))}`);
    if (!rows[0]) return Response.json({ ok: false }, { status: 404 });
    const stripped = String(rows[0].rule_statement || "").replace(/^\[PINNED\]\s*/i, "");
    await sbUpdate142(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, {
      rule_statement: body.pinned ? `[PINNED] ${stripped}` : stripped,
      confidence: body.pinned ? 1.0 : 0.96,
      updated_at: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  }

  if (body.action === "EDIT_HABIT" && body.id) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.active === "boolean") patch.active = body.active;
    if (typeof body.rule_statement === "string") patch.rule_statement = body.rule_statement.trim();
    if (body.domain_scope) patch.domain_scope = normalizeScope150(body.domain_scope);
    await sbUpdate142(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, patch);
    return Response.json({ ok: true });
  }

  if (body.action === "EDIT_VAULT_ITEM" && body.id) {
    const patch: Record<string, unknown> = {};
    if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
    if (typeof body.title === "string") patch.title = body.title.trim().slice(0, 140);
    if (typeof body.distilled_summary === "string" && body.distilled_summary.trim()) {
      patch.distilled_summary = body.distilled_summary.trim();
      const vecStr = await embed1024Str150(env, `${body.title || "Memori"}. ${patch.distilled_summary}`);
      if (vecStr) patch.embedding = vecStr;
    }
    await sbUpdate142(env, "vault_items", `id=eq.${encodeURIComponent(String(body.id))}`, patch);
    return Response.json({ ok: true });
  }

  return Response.json({ ok: true, version: "2.0.0" });
};
