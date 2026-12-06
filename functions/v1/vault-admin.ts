import { computeEmbedding1024, computeSeff, vectorToPgString } from "../lib/cognitive";
import { encryptVaultSecret } from "../lib/crypto";
import { logAuditLedger, sbInsert, sbSelect, sbUpdate } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env } = context;

  const [providersRaw, modelsRaw, ledgerRaw, habitsRaw, dnaRaw, bioRaw, entitiesRaw] =
    await Promise.all([
      sbSelect<{
        provider: string;
        encrypted_key: string | null;
        plain_key_input: string | null;
        detected_tier: string;
        tpm_limit: number;
        remaining_tokens: number;
        cooldown_until: string | null;
        active: boolean;
        updated_at: string;
      }>(env, "provider_vault", "select=*&order=provider.asc"),
      sbSelect<{
        model_id: string;
        provider: string;
        supports_vision: boolean;
        min_tier: string;
        global_reasoning_score: number;
        global_speed_score: number;
        personal_elo: number;
        is_active: boolean;
        updated_at: string;
      }>(env, "frontier_models", "select=*&order=personal_elo.desc"),
      sbSelect<Record<string, unknown>>(
        env,
        "system_audit_ledger",
        "select=id,created_at,trace_id,lead_model,critic_model,event_status,latency_ms,summary,resolved&order=id.desc&limit=40"
      ),
      sbSelect<Record<string, unknown>>(
        env,
        "user_habits",
        "select=*&order=updated_at.desc&limit=25"
      ),
      sbSelect<Record<string, unknown>>(env, "core_dna_capsule", "select=*&id=eq.1"),
      sbSelect<Record<string, unknown>>(
        env,
        "biolab_daily_metrics",
        "select=*&order=metric_date.desc&limit=7"
      ),
      sbSelect<{
        id: string;
        entity_slug: string;
        entity_type: string;
        hard_signatures: unknown[];
        architecture_map: string;
        last_touched_at: string;
      }>(
        env,
        "context_entities",
        "select=id,entity_slug,entity_type,hard_signatures,architecture_map,last_touched_at&order=last_touched_at.desc&limit=20"
      ),
    ]);

  const providerMap = new Map(providersRaw.map((p) => [p.provider, p]));
  const providers = providersRaw.map((p) => ({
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

  const models = modelsRaw.map((m) => {
    const pv = providerMap.get(m.provider);
    const ratio =
      pv && pv.tpm_limit > 0 ? Math.min(1, pv.remaining_tokens / pv.tpm_limit) : 0.9;
    return {
      ...m,
      provider_has_key: Boolean(pv?.encrypted_key),
      s_eff: computeSeff({
        global_reasoning_score: m.global_reasoning_score,
        personal_elo: m.personal_elo,
        detected_tier: pv?.detected_tier || m.min_tier,
        headroomRatio: ratio,
      }),
    };
  });

  const kvBioState = await env.NEXUS_KV.get("BIOLAB_STATE");
  return new Response(
    JSON.stringify({
      ok: true,
      biolab_kv_state: kvBioState ? JSON.parse(kvBioState) : null,
      providers,
      models,
      system_audit_ledger: ledgerRaw,
      habits: habitsRaw,
      core_dna: dnaRaw[0] ?? null,
      biolab_recent: bioRaw,
      entities: entitiesRaw,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};

interface VaultAdminCommand {
  action?:
    | "SET_PROVIDER_KEY"
    | "CLEAR_PROVIDER_KEY"
    | "UPSERT_MODEL"
    | "TOGGLE_MODEL"
    | "UPDATE_DNA"
    | "ADD_HABIT"
    | "UPSERT_ENTITY";
  provider?: "gemini" | "claude" | "openai" | "openrouter_fallback";
  api_key?: string;
  detected_tier?: "FREE" | "HYBRID_CREDITS" | "PRO_SCALE";
  model_id?: string;
  supports_vision?: boolean;
  global_reasoning_score?: number;
  global_speed_score?: number;
  is_active?: boolean;
  dna_markdown?: string;
  domain_scope?: string;
  rule_statement?: string;
  entity_slug?: string;
  entity_type?: string;
  architecture_map?: string;
  hard_signatures?: string[];
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env, data } = context;

  let body: VaultAdminCommand = {};
  try {
    body = data.rawBody ? (JSON.parse(data.rawBody) as VaultAdminCommand) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const validProviders = ["gemini", "claude", "openai", "openrouter_fallback"];

  if (body.action === "SET_PROVIDER_KEY") {
    if (!body.provider || !validProviders.includes(body.provider) || !body.api_key?.trim()) {
      return new Response(JSON.stringify({ ok: false, error: "INVALID_PROVIDER_OR_KEY" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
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
    await logAuditLedger(env, {
      trace_id: `adm_${Date.now()}`,
      event_status: "OK",
      summary: `Vault key rotated & encrypted (AES-256-GCM) for provider: ${body.provider}`,
    });
    return new Response(JSON.stringify({ ok: true, provider: body.provider, encrypted: true }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "CLEAR_PROVIDER_KEY") {
    if (!body.provider || !validProviders.includes(body.provider)) {
      return new Response(JSON.stringify({ ok: false, error: "INVALID_PROVIDER" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    await sbUpdate(env, "provider_vault", `provider=eq.${body.provider}`, {
      encrypted_key: null,
      plain_key_input: null,
      cooldown_until: null,
      updated_at: new Date().toISOString(),
    });
    return new Response(JSON.stringify({ ok: true, provider: body.provider, cleared: true }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "UPSERT_MODEL") {
    if (!body.model_id || !body.provider || !validProviders.includes(body.provider)) {
      return new Response(JSON.stringify({ ok: false, error: "INVALID_MODEL_PARAMS" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    const rows = await sbInsert(
      env,
      "frontier_models",
      {
        model_id: body.model_id.trim(),
        provider: body.provider,
        supports_vision: Boolean(body.supports_vision),
        min_tier: body.detected_tier || "FREE",
        global_reasoning_score: Number(body.global_reasoning_score) || 90,
        global_speed_score: Number(body.global_speed_score) || 90,
        is_active: body.is_active !== false,
        updated_at: new Date().toISOString(),
      },
      "model_id"
    );
    return new Response(JSON.stringify({ ok: true, model: rows[0] ?? null }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "TOGGLE_MODEL" && body.model_id) {
    const rows = await sbUpdate(
      env,
      "frontier_models",
      `model_id=eq.${encodeURIComponent(body.model_id)}`,
      {
        is_active: Boolean(body.is_active),
        updated_at: new Date().toISOString(),
      }
    );
    return new Response(JSON.stringify({ ok: true, model: rows[0] ?? null }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "UPDATE_DNA" && body.dna_markdown?.trim()) {
    const existing = await sbSelect<{ version: number }>(
      env,
      "core_dna_capsule",
      "select=version&id=eq.1"
    );
    const nextVersion = (existing[0]?.version || 1) + 1;
    const nowIso = new Date().toISOString();
    const updated = await sbUpdate(env, "core_dna_capsule", "id=eq.1", {
      dna_markdown: body.dna_markdown.trim(),
      version: nextVersion,
      updated_at: nowIso,
    });
    await env.NEXUS_KV.put(
      "CORE_DNA",
      JSON.stringify({
        id: 1,
        dna_markdown: body.dna_markdown.trim(),
        version: nextVersion,
        updated_at: nowIso,
      })
    );
    return new Response(JSON.stringify({ ok: true, core_dna: updated[0] ?? null }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "ADD_HABIT" && body.rule_statement?.trim()) {
    const validScopes = [
      "GLOBAL",
      "SYSTEM_ARCH",
      "FINANCE",
      "CONTENT",
      "BIOLAB",
      "VISUAL_CALIBRATION",
    ];
    const scope = validScopes.includes(body.domain_scope || "") ? body.domain_scope! : "GLOBAL";
    const rows = await sbInsert(env, "user_habits", {
      domain_scope: scope,
      rule_statement: body.rule_statement.trim(),
      confidence: 0.9,
      active: true,
    });
    return new Response(JSON.stringify({ ok: true, habit: rows[0] ?? null }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "UPSERT_ENTITY" && body.entity_slug?.trim()) {
    const slug = body.entity_slug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "-");
    const arch = (body.architecture_map || "").trim();
    const sigs = Array.isArray(body.hard_signatures) ? body.hard_signatures : [];
    const vec = await computeEmbedding1024(env, `${slug} ${arch} ${sigs.join(" ")}`);
    const rows = await sbInsert(
      env,
      "context_entities",
      {
        entity_slug: slug,
        entity_type: [
          "APP_PROJECT",
          "CONTENT_PIPELINE",
          "HEALTH_DOMAIN",
          "FINANCE_LEDGER",
          "GENERAL",
        ].includes(body.entity_type || "")
          ? body.entity_type
          : "APP_PROJECT",
        hard_signatures: sigs,
        architecture_map: arch,
        entity_embedding: vectorToPgString(vec),
        last_touched_at: new Date().toISOString(),
      },
      "entity_slug"
    );
    return new Response(JSON.stringify({ ok: true, entity: rows[0] ?? null }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  return new Response(JSON.stringify({ ok: false, error: "UNSUPPORTED_ADMIN_ACTION" }), {
    status: 400,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
