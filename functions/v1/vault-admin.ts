import {
  CLEAN_DNA_142,
  canonicalizeTopicKey150,
  clearRosterCache142,
  consolidateAndValidateVault150,
  embed1024Str150,
  encryptSecret142,
  normalizeScope150,
  readBodyAndPromptUniversal142,
  sbInsert142,
  sbSelect142,
  sbUpdate142,
  sha256Hex142,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestGet: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { env } = context;
  const [providersRaw, modelsRaw, ledgerRaw, habitsRaw, vaultItemsRaw, dnaRaw, bioRaw, entitiesRaw, kvBioState, kvWallet] =
    await Promise.all([
      sbSelect142(env, "provider_vault", "select=*&order=provider.asc").catch(() => []),
      sbSelect142(env, "frontier_models", "select=*&order=personal_elo.desc").catch(() => []),
      sbSelect142(env, "system_audit_ledger", "select=id,created_at,trace_id,lead_model,critic_model,event_status,latency_ms,summary,resolved&order=id.desc&limit=30").catch(() => []),
      sbSelect142(env, "user_habits", "select=*&active=eq.true&order=updated_at.desc&limit=50").catch(() => []),
      sbSelect142(env, "vault_items", "select=id,trace_id,source_type,category,title,distilled_summary,structured_data,is_active,created_at&is_active=eq.true&order=created_at.desc&limit=30").catch(() => []),
      sbSelect142(env, "core_dna_capsule", "select=*&id=eq.1").catch(() => []),
      sbSelect142(env, "biolab_daily_metrics", "select=*&order=metric_date.desc&limit=14").catch(() => []),
      sbSelect142(env, "context_entities", "select=*&order=last_touched_at.desc&limit=20").catch(() => []),
      env.NEXUS_KV.get("BIOLAB_STATE"),
      env.NEXUS_KV.get("WALLET_TELEMETRY_V14"),
    ]);

  let wt: any = { anthropic_remaining_usd: 5.0, openai_remaining_usd: 5.0, overall_cache_hit_pct: 0 };
  if (kvWallet) { try { wt = { ...wt, ...JSON.parse(kvWallet) }; } catch {} }

  return Response.json({
    ok: true,
    version: "1.5.0",
    architecture: "sovereign-llm-agnostic-vector-v1.5.0",
    biolab_kv_state: kvBioState ? JSON.parse(kvBioState) : null,
    wallet_telemetry: wt,
    providers: providersRaw.map((p: any) => ({
      provider: p.provider,
      has_encrypted_key: Boolean(p.encrypted_key),
      detected_tier: p.detected_tier,
      tpm_limit: p.tpm_limit,
      remaining_tokens: p.remaining_tokens,
      active: p.active,
    })),
    models: modelsRaw,
    system_audit_ledger: ledgerRaw,
    habits: habitsRaw,
    vault_items: vaultItemsRaw,
    core_dna: dnaRaw[0] ?? null,
    biolab_recent: bioRaw,
    entities: entitiesRaw,
  });
};

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body } = await readBodyAndPromptUniversal142(request, data);

  if (body.action === "CONSOLIDATE_MEMORY_VAULT" || body.action === "OPTIMIZE_V14_CATALOG" || body.action === "OPTIMIZE_V15_SOVEREIGN_MEMORY") {
    const report = await consolidateAndValidateVault150(env);
    return Response.json({ ok: true, version: "1.5.0", ...report });
  }

  if (body.action === "PURGE_QA_PROBES") {
    const tag = String(body.probe_tag || "[QA_V150]");
    const [habits, vectors] = await Promise.all([
      sbSelect142<{ id: string; rule_statement: string }>(env, "user_habits", "select=id,rule_statement&active=eq.true&limit=60").catch(() => []),
      sbSelect142<{ id: string; title: string; distilled_summary: string }>(env, "vault_items", "select=id,title,distilled_summary&is_active=eq.true&limit=60").catch(() => []),
    ]);
    let cleaned = 0;
    for (const h of habits) {
      if (String(h.rule_statement || "").includes(tag)) {
        await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
        cleaned++;
      }
    }
    for (const v of vectors) {
      if (String(v.title || "").includes(tag) || String(v.distilled_summary || "").includes(tag)) {
        await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
        cleaned++;
      }
    }
    await env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15").catch(() => {});
    return Response.json({ ok: true, purged_qa_rows: cleaned });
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
    return Response.json({ ok: true });
  }

  if (body.action === "UPDATE_DNA") {
    const cleanDna = String(body.dna_markdown || CLEAN_DNA_142).trim();
    await Promise.allSettled([
      env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ dna_markdown: cleanDna, version: 15, updated_at: new Date().toISOString() })),
      sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: cleanDna, updated_at: new Date().toISOString() }),
    ]);
    clearRosterCache142();
    return Response.json({ ok: true, version: "1.5.0", dna_sterilized: true });
  }

  if (body.action === "ADD_HABIT") {
    const rawStmt = String(body.rule_statement || "").trim();
    if (!rawStmt) return Response.json({ ok: false, error: "EMPTY_RULE" }, { status: 400 });
    const pinned = rawStmt.includes("[PINNED]");
    const cleanFact = rawStmt.replace(/\[PINNED\]\s*/gi, "").trim();
    const scope = normalizeScope150(body.domain_scope, cleanFact);
    const topicKey = canonicalizeTopicKey150(body.topic_key || "", cleanFact);
    const finalStmt = `${pinned ? "[PINNED] " : ""}[topik:${topicKey}] [v1] ${cleanFact}`;

    const ins = await sbInsert142(env, "user_habits", {
      domain_scope: scope,
      rule_statement: finalStmt,
      confidence: pinned ? 1.0 : 0.98,
      active: true,
      updated_at: new Date().toISOString(),
    });
    const vecStr = await embed1024Str150(env, `[${scope}] ${cleanFact}`);
    if (vecStr) {
      await sbInsert142(
        env,
        "vault_items",
        {
          trace_id: `hab_${Date.now()}`,
          entity_id: null,
          source_type: "text",
          category: "PERSONAL_NOTE",
          title: `Memori Global (${scope})`,
          distilled_summary: cleanFact,
          structured_data: { topic_key: topicKey, domain_scope: scope, version: 1, global_sovereign_memory: true },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`HABIT150:${topicKey}:${cleanFact}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => {});
    }
    return Response.json({ ok: true, id: ins?.[0]?.id || null, domain_scope: scope, topic_key: topicKey });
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

  return Response.json({ ok: true });
};
