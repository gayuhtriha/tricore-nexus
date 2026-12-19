import { computeEmbedding1024, vectorToPgString } from "../lib/engine/supabase-embed";
import { sha256Hex, verifyActionToken } from "../lib/crypto";
import { logSwallowed } from "../lib/engine/log-swallowed";
import { logAuditLedger, sbInsert, sbRpc, sbSelect, sbUpdate } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

interface ExecuteActionBody {
  action_token?: string;
  model_id?: string;
  feedback_outcome?: number; // 1.0 (approved/copied/downloaded) or 0.0 (corrected/rejected)
}

// Strict outbound HTTPS webhook host allowlist (WO-2.8 | B5 anti-SSRF)
const ALLOWED_WEBHOOK_HOSTS = new Set([
  "api.github.com",
  "api.telegram.org",
  "ntfy.sh",
  "hooks.slack.com",
  "discord.com",
]);

export function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    // Explicitly block localhost, loopback, and raw IP literals
    if (host === "localhost" || host.endsWith(".local") || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":")) {
      return false;
    }
    return ALLOWED_WEBHOOK_HOSTS.has(host);
  } catch {
    return false;
  }
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env, data } = context;

  let body: ExecuteActionBody = {};
  try {
    body = data.rawBody ? (JSON.parse(data.rawBody) as ExecuteActionBody) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  let executedResult: Record<string, unknown> | null = null;
  let targetModelForElo = body.model_id || "";
  let outcomeVal =
    typeof body.feedback_outcome === "number"
      ? Math.max(0, Math.min(1, body.feedback_outcome))
      : null;

  if (body.action_token) {
    const verified = await verifyActionToken(env.DEVICE_HMAC_SECRET, body.action_token);
    if (!verified) {
      return new Response(
        JSON.stringify({ ok: false, error: "INVALID_OR_EXPIRED_ACTION_TOKEN" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }
      );
    }

    // WO-2.8: Enforce single-use action_token via atomic claim_nonce RPC
    const tokenHash = await sha256Hex(body.action_token);
    try {
      const claimed = await sbRpc<boolean>(env, "claim_nonce", {
        p_nonce: `act:${tokenHash.slice(0, 64)}`,
        p_ttl_seconds: 86_400,
      });
      if (!claimed) {
        return new Response(
          JSON.stringify({ ok: false, error: "ACTION_TOKEN_ALREADY_CONSUMED" }),
          { status: 409, headers: { "Content-Type": "application/json; charset=utf-8" } }
        );
      }
    } catch (err) {
      logSwallowed("execute-action:claim_nonce", err);
      return new Response(
        JSON.stringify({ ok: false, error: "ACTION_TOKEN_REPLAY_CHECK_FAILED" }),
        { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    targetModelForElo = targetModelForElo || verified.lead_model;
    if (outcomeVal === null) outcomeVal = 1.0;

    if (verified.action_type === "SAVE_HABIT") {
      const domainScope = String(verified.data.domain_scope || "GLOBAL");
      // Preserve full SAVE_HABIT statement without silent truncation
      const ruleStatement = String(verified.data.rule_statement || "").trim();
      if (ruleStatement) {
        const rows = await sbInsert(env, "user_habits", {
          domain_scope: [
            "GLOBAL",
            "SYSTEM_ARCH",
            "FINANCE",
            "CONTENT",
            "BIOLAB",
            "VISUAL_CALIBRATION",
          ].includes(domainScope)
            ? domainScope
            : "GLOBAL",
          rule_statement: ruleStatement,
          confidence: 0.9,
          active: true,
        });
        executedResult = { action: "SAVE_HABIT", inserted: rows[0] ?? null };
      }
    } else if (verified.action_type === "PROMOTE_AXIOM") {
      const patternName = String(verified.data.abstract_pattern_name || "Nexus Pattern");
      const ruleText = String(verified.data.domain_agnostic_rule || "");
      const boundary = String(verified.data.boundary_conditions || "General");
      const originDomain = String(verified.data.origin_domain || "SYSTEM_ARCH");
      const existing = await sbSelect<{ id: string; validation_count: number }>(
        env,
        "universal_logic_axioms",
        `select=id,validation_count&abstract_pattern_name=eq.${encodeURIComponent(patternName)}`
      );
      if (existing.length > 0) {
        const nextCount = (existing[0].validation_count || 1) + 1;
        const updated = await sbUpdate(
          env,
          "universal_logic_axioms",
          `id=eq.${existing[0].id}`,
          { validation_count: nextCount }
        );
        executedResult = { action: "PROMOTE_AXIOM", updated: updated[0] ?? null };
      } else {
        const vec = await computeEmbedding1024(env, `${patternName}: ${ruleText}`);
        const inserted = await sbInsert(env, "universal_logic_axioms", {
          origin_domain: originDomain,
          abstract_pattern_name: patternName,
          domain_agnostic_rule: ruleText,
          boundary_conditions: boundary,
          validation_count: 1,
          axiom_embedding: vectorToPgString(vec),
        });
        executedResult = { action: "PROMOTE_AXIOM", inserted: inserted[0] ?? null };
      }
    } else if (verified.action_type === "UPDATE_ENTITY") {
      const slug = String(verified.data.entity_slug || "general");
      const archMap = String(verified.data.architecture_map || "");
      const vec = await computeEmbedding1024(env, `${slug}: ${archMap}`);
      const upserted = await sbInsert(
        env,
        "context_entities",
        {
          entity_slug: slug,
          entity_type: String(verified.data.entity_type || "APP_PROJECT"),
          architecture_map: archMap,
          entity_embedding: vectorToPgString(vec),
          last_touched_at: new Date().toISOString(),
        },
        "entity_slug"
      );
      executedResult = { action: "UPDATE_ENTITY", entity: upserted[0] ?? null };
    } else if (verified.action_type === "WEBHOOK_DISPATCH") {
      const webhookUrl = String(verified.data.webhook_url || "").trim();
      if (!isAllowedWebhookUrl(webhookUrl)) {
        return new Response(
          JSON.stringify({ ok: false, error: "DISALLOWED_WEBHOOK_URL" }),
          { status: 403, headers: { "Content-Type": "application/json; charset=utf-8" } }
        );
      }
      const wr = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(verified.data.payload ?? {}),
      });
      executedResult = { action: "WEBHOOK_DISPATCH", status: wr.status };
    }

    await sbUpdate(
      env,
      "system_audit_ledger",
      `trace_id=eq.${encodeURIComponent(verified.trace_id)}`,
      {
        event_status: "OK",
        resolved: true,
      }
    );

    await logAuditLedger(env, {
      trace_id: verified.trace_id,
      lead_model: verified.lead_model,
      event_status: "OK",
      summary: `Yellow-Zone action executed: ${verified.action_type}`,
      raw_payload: executedResult || {},
      resolved: true,
    });
  }

  // Personal ELO explicit signal calibration (K = 16)
  let eloUpdated = false;
  if (targetModelForElo && outcomeVal !== null && !targetModelForElo.startsWith("@cf/")) {
    try {
      await sbRpc(env, "record_explicit_feedback", {
        target_model_id: targetModelForElo,
        explicit_outcome: outcomeVal,
      });
      eloUpdated = true;
    } catch (err) {
      logSwallowed("execute-action:record_explicit_feedback", err);
      eloUpdated = false;
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      executed: executedResult,
      elo_calibrated: eloUpdated,
      model_id: targetModelForElo || null,
      outcome: outcomeVal,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};
