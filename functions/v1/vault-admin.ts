import {
  CLEAN_DNA_142,
  clearRosterCache142,
  encryptSecret142,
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
      sbSelect142(env, "user_habits", "select=*&active=eq.true&order=updated_at.desc&limit=40").catch(() => []),
      sbSelect142(env, "vault_items", "select=id,trace_id,source_type,category,title,distilled_summary,is_active,created_at&is_active=eq.true&order=created_at.desc&limit=25").catch(() => []),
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
    version: "1.4.2",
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

  if (body.action === "UPDATE_DNA" || body.action === "OPTIMIZE_V14_CATALOG") {
    const cleanDna = String(body.dna_markdown || CLEAN_DNA_142).trim();
    await Promise.allSettled([
      env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ dna_markdown: cleanDna, updated_at: new Date().toISOString() })),
      sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: cleanDna, updated_at: new Date().toISOString() }),
    ]);
    clearRosterCache142();
    return Response.json({ ok: true, version: "1.4.2", dna_sterilized: true });
  }

  if (body.action === "ADD_HABIT") {
    const stmt = String(body.rule_statement || "").trim();
    if (!stmt) return Response.json({ ok: false, error: "EMPTY_RULE" }, { status: 400 });
    const scope = String(body.domain_scope || "GLOBAL").toUpperCase();
    const ins = await sbInsert142(env, "user_habits", {
      domain_scope: scope,
      rule_statement: stmt,
      confidence: 0.99,
      active: true,
      updated_at: new Date().toISOString(),
    });
    try {
      const embRes: any = await env.AI.run("@cf/baai/bge-m3", { text: [stmt] });
      const vec = embRes?.data?.[0];
      if (Array.isArray(vec) && vec.length === 1024) {
        await sbInsert142(
          env,
          "vault_items",
          {
            trace_id: `hab_${Date.now()}`,
            source_type: "text",
            category: "PERSONAL_NOTE",
            title: `Memori Permanen (${scope})`,
            distilled_summary: stmt.replace(/^\[PINNED\]\s*/i, ""),
            structured_data: { domain_scope: scope },
            deliverable_manifest: [],
            content_hash: await sha256Hex142(`HABIT:${scope}:${stmt}`),
            is_active: true,
            embedding_version: "bge-m3-v1",
            embedding: `[${vec.map((v: number) => Number(v).toFixed(6)).join(",")}]`,
          },
          "content_hash"
        );
      }
    } catch {}
    return Response.json({ ok: true, id: ins?.[0]?.id || null });
  }

  if (body.action === "TOGGLE_PIN_HABIT" && body.id) {
    const rows = await sbSelect142(env, "user_habits", `select=id,rule_statement&id=eq.${encodeURIComponent(String(body.id))}`);
    if (!rows[0]) return Response.json({ ok: false }, { status: 404 });
    const stripped = String(rows[0].rule_statement || "").replace(/^\[PINNED\]\s*/i, "");
    await sbUpdate142(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, {
      rule_statement: body.pinned ? `[PINNED] ${stripped}` : stripped,
      updated_at: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  }

  if (body.action === "EDIT_HABIT" && body.id) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.active === "boolean") patch.active = body.active;
    if (typeof body.rule_statement === "string") patch.rule_statement = body.rule_statement.trim();
    await sbUpdate142(env, "user_habits", `id=eq.${encodeURIComponent(String(body.id))}`, patch);
    return Response.json({ ok: true });
  }

  return Response.json({ ok: true });
};
