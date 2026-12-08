import {
  extractAndPersistMemory143,
  readBodyAndPromptUniversal142,
  runChatTurn142,
  sbInsert142,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body, prompt } = await readBodyAndPromptUniversal142(request, data);

  if (!prompt) {
    return Response.json(
      { ok: false, error: "EMPTY_PROMPT", version: "1.4.3", received_keys: Object.keys(body || {}) },
      { status: 400 }
    );
  }

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceId = "nx_" + Array.from(traceBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const srcMod = body.source === "voice" ? "voice" : "text";
  const surf = String(body.surface || "nexus_synapse");

  const out = await runChatTurn142(env, {
    prompt,
    preferredModel: body.preferred_model || body.model_id || body.modelId || "auto",
    surface: surf,
    source: srcMod,
    extraContext: body.extra_context || null,
    history: Array.isArray(body.history) ? body.history : [],
  });

  if (typeof context.waitUntil === "function") {
    context.waitUntil(
      Promise.allSettled([
        surf !== "incognito_zero_pii"
          ? extractAndPersistMemory143(env, prompt, out.answer, traceId, srcMod)
          : Promise.resolve(),
        sbInsert142(env, "system_audit_ledger", {
          trace_id: traceId,
          lead_model: out.lead_model,
          critic_model: out.routed_tier.toLowerCase(),
          event_status: "OK",
          latency_ms: out.latency_ms,
          summary: `[v1.4.3 ${out.surface_mode}] ${out.answer.slice(0, 100)}`,
          resolved: true,
        }),
      ])
    );
  }

  return Response.json({
    ...out,
    trace_id: traceId,
    badge: out.lead_model,
  });
};
