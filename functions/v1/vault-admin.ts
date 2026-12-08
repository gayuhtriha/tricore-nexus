import { CLEAN_NATURAL_CORE_DNA_V14, normalizeVaultScopeV14 } from "../lib/biolab-direct";
import {
  computeEmbedding1024,
  computeSeff,
  getWalletTelemetryFromKv,
  invalidateEdgeRosterCache,
  vectorToPgString,
} from "../lib/cognitive";
import { encryptVaultSecret, sha256Hex } from "../lib/crypto";
import { logAuditLedger, sbInsert, sbSelect, sbUpdate } from "../lib/supabase";
import type { CrossSurfaceTurnItem, Env, NexusRequestData } from "../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env } = context;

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
    kvBioFull,
    kvRecentThreads,
    walletTelemetry,
  ] = await Promise.all([
    sbSelect<any>(env, "provider_vault", "select=*&order=provider.asc").catch(() => []),
    sbSelect<any>(env, "frontier_models", "select=*&order=personal_elo.desc").catch(() => []),
    sbSelect<Record<string, unknown>>(
      env,
      "system_audit_ledger",
      "select=id,created_at,trace_id,lead_model,critic_model,event_status,latency_ms,summary,resolved&order=id.desc&limit=40"
    ).catch(() => []),
    sbSelect<Record<string, unknown>>(env, "user_habits", "select=*&active=eq.true&order=updated_at.desc&limit=40").catch(() => []),
    sbSelect<Record<string, unknown>>(
      env,
      "vault_items",
      "select=id,trace_id,source_type,category,title,distilled_summary,structured_data,deliverable_manifest,r2_source_key,is_active,created_at&is_active=eq.true&order=created_at.desc&limit=30"
    ).catch(() => []),
    sbSelect<Record<string, unknown>>(env, "core_dna_capsule", "select=*&id=eq.1").catch(() => []),
    sbSelect<Record<string, unknown>>(env, "biolab_daily_metrics", "select=*&order=metric_date.desc&limit=14").catch(() => []),
    sbSelect<any>(env, "context_entities", "select=id,entity_slug,entity_type,hard_signatures,architecture_map,last_touched_at&order=last_touched_at.desc&limit=25").catch(() => []),
    env.NEXUS_KV.get("BIOLAB_STATE"),
    env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT"),
    env.NEXUS_KV.get("SYNAPSE_RECENT_TURNS"),
    getWalletTelemetryFromKv(env),
  ]);

  let parsedBioFull: unknown = null;
  if (kvBioFull) {
    try { parsedBioFull = JSON.parse(kvBioFull); } catch { parsedBioFull = null; }
  }

  let recentThreads: CrossSurfaceTurnItem[] = [];
  if (kvRecentThreads) {
    try { recentThreads = JSON.parse(kvRecentThreads) as CrossSurfaceTurnItem[]; } catch { recentThreads = []; }
  }

  const providerMap = new Map(providersRaw.map((p: any) => [p.provider, p]));
  const providers = providersRaw.map((p: any) => ({
    provider: p.provider,
    has_encrypted_key: Boolean(p.encrypted_key),
    pending_plain_encryption: Boolean(p.plain_key_input),
    detected_tier: p.detected_tier,
    tpm_limit: p.tpm_limit,
    remaining_tokens: p.remaining_tokens,
    cooldown_until: p.cooldown_until,
    active: p.active,
    updated_at: p.updated_at,
  }));

  const models = modelsRaw.map((m: any) => {
    const pv: any = providerMap.get(m.provider);
    const ratio = pv && pv.tpm_limit > 0 ? Math.min(1, pv.remaining_tokens / pv.tpm_limit) : 0.9;
    return {
      ...m,
      provider_has_key: Boolean(pv?.encrypted_key),
      s_eff: computeSeff({
        model_id: m.model_id,
        provider: m.provider,
        global_reasoning_score: m.global_reasoning_score,
        personal_elo: m.personal_elo,
        detected_tier: pv?.detected_tier || m.min_tier,
        headroomRatio: ratio,
      }),
    };
  });

  return Response.json({
    ok: true,
    version: "1.4.1",
    biolab_kv_state: kvBioState ? JSON.parse(kvBioState) : null,
    biolab_full_context: parsedBioFull,
    wallet_telemetry: walletTelemetry,
    recent_threads: recentThreads,
    providers,
    models,
    system_audit_ledger: ledgerRaw,
    habits: habitsRaw,
    vault_items: vaultItemsRaw,
    core_dna: dnaRaw[0] ?? null,
    biolab_recent: bioRaw,
    entities: entitiesRaw,
  });
};

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env, data, request } = context;

  let body: Record<string, any> = {};
  try {
    const rawStr = typeof data?.rawBody === "string" && data.rawBody.length > 0
      ? data.rawBody
      : await request.text().catch(() => "");
    body = rawStr ? JSON.parse(rawStr) : {};
  } catch {
    return Response.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const validProviders = ["gemini", "claude", "openai", "openrouter_fallback"];

  if (body.action === "CLEAR_PROVIDER_KEY" && data.authMode !== "HMAC") {
    return Response.json({ ok: false, error: "HMAC_REQUIRED_FOR_KEY_CLEAR" }, { status: 403 });
  }

  if (body.action === "SET_PROVIDER_KEY") {
    if (!body.provider || !validProviders.includes(body.provider) || !body.api_key?.trim()) {
      return Response.json({ ok: false, error: "INVALID_PROVIDER_OR_KEY" }, { status: 400 });
    }
    const encrypted = await encryptVaultSecret(env.MASTER_VAULT_KEY, body.api_key.trim());
    await sbUpdate(env, "provider_vault", `provider=eq.${body.provider}`, {
      encrypted_key: encrypted,
      plain_key_input: null,
      cooldown_until: null,
      active: true,
      ...(body.detected_tier ? { detected_tier: body.detected_tier } : {}),
      updated_at: new Date().toISOString(),
    });
    invalidateEdgeRosterCache();
    await logAuditLedger(env, {
      trace_id: `adm_${Date.now()}`,
      event_status: "OK",
      summary: `Vault key rotated & encrypted (AES-256-GCM) for provider: ${body.provider}`,
    });
    return Response.json({ ok: true, provider: body.provider });
  }

  if (body.action === "UPDATE_DNA" || body.action === "OPTIMIZE_V14_CATALOG") {
    const cleanDna = String(body.dna_markdown || CLEAN_NATURAL_CORE_DNA_V14).trim();
    await Promise.allSettled([
      env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ dna_markdown: cleanDna, updated_at: new Date().toISOString() })),
      sbUpdate(env, "core_dna_capsule", "id=eq.1", {
        dna_markdown: cleanDna,
        updated_at: new Date().toISOString(),
      }),
    ]);
    invalidateEdgeRosterCache();
    return Response.json({ ok: true, version: "1.4.1", dna_sterilized: true });
  }

  if (body.action === "ADD_HABIT") {
    const stmt = String(body.rule_statement || "").trim();
    if (!stmt) return Response.json({ ok: false, error: "EMPTY_RULE" }, { status: 400 });
    const scope = normalizeVaultScopeV14(body.domain_scope);
    const inserted = await sbInsert<{ id: string }>(env, "user_habits", {
      domain_scope: scope,
      rule_statement: stmt,
      confidence: 0.99,
      active: true,
      updated_at: new Date().toISOString(),
    });
    try {
      const vec = await computeEmbedding1024(env, stmt);
      const vecStr = vectorToPgString(vec);
      const cHash = await sha256Hex(`HABIT_V141:${scope}:${stmt}`);
      await sbInsert(
        env,
        "vault_items",
        {
          trace_id: `hab_${Date.now()}`,
          entity_id: null,
          source_type: "text",
          category: "PERSONAL_NOTE",
          title: `Memori Permanen (${scope})`,
          distilled_summary: stmt.replace(/^\[PINNED\]\s*/i, ""),
          structured_data: { domain_scope: scope, manual_habit: true },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: cHash,
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      );
    } catch {
      // non-fatal
    }
    return Response.json({ ok: true, id: inserted?.[0]?.id || null, domain_scope: scope });
  }

  if (body.action === "TOGGLE_PIN_HABIT" && body.id) {
    const rows = await sbSelect<{ id: string; rule_statement: string }>(
      env,
      "user_habits",
      `select=id,rule_statement&id=eq.${encodeURIComponent(String(body.id))}`
    );
    const cur = rows[0];
    if (!cur) return Response.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
    const stripped = cur.rule_statement.replace(/^\[PINNED\]\s*/i, "");
    const nextStmt = body.pinned ? `[PINNED] ${stripped}` : stripped;
    await sbUpdate(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, {
      rule_statement: nextStmt,
      updated_at: new Date().toISOString(),
    });
    return Response.json({ ok: true, pinned: Boolean(body.pinned) });
  }

  if (body.action === "EDIT_HABIT" && body.id) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.active === "boolean") patch.active = body.active;
    if (typeof body.rule_statement === "string" && body.rule_statement.trim()) {
      patch.rule_statement = body.rule_statement.trim();
    }
    if (typeof body.domain_scope === "string") {
      patch.domain_scope = normalizeVaultScopeV14(body.domain_scope);
    }
    await sbUpdate(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, patch);
    return Response.json({ ok: true });
  }

  if (body.action === "COMMIT_SHARE_ITEM") {
    const title = String(body.title || "Catatan Bagikan").trim().slice(0, 140);
    const summary = String(body.distilled_summary || "").trim();
    if (!summary) return Response.json({ ok: false, error: "EMPTY_SUMMARY" }, { status: 400 });
    const vec = await computeEmbedding1024(env, `${title}. ${summary}`);
    const vecStr = vectorToPgString(vec);
    const cHash = await sha256Hex(`SHARE_V141:${title}:${summary}`);
    await sbInsert(
      env,
      "vault_items",
      {
        trace_id: `shr_${Date.now()}`,
        entity_id: null,
        source_type: body.source_type || "file",
        category: body.category || "PERSONAL_NOTE",
        title,
        distilled_summary: summary,
        structured_data: { shared_intake: true },
        deliverable_manifest: [],
        r2_source_key: body.r2_source_key || null,
        content_hash: cHash,
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vecStr,
      },
      "content_hash"
    );
    return Response.json({ ok: true });
  }

  return Response.json({ ok: true, noop: true });
};
