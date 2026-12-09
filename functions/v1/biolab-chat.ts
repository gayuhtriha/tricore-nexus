import {
  captureEpisodicConversation170,
  readBodyAndPromptUniversal142,
  recordWorkingTurnKv150,
  runChatTurn150,
  runEpistemicMemoryLifecycle150,
  sbInsert142,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body, prompt } = await readBodyAndPromptUniversal142(request, data);

  if (!prompt) {
    return Response.json(
      { ok: false, error: "EMPTY_PROMPT", version: "1.7.0", received_keys: Object.keys(body || {}) },
      { status: 400 }
    );
  }

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceId = "nx_" + Array.from(traceBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const srcMod = body.source === "voice" ? "voice" : "text";
  const surf = String(body.surface || "nexus_synapse");
  const r2Key = body.r2_key || body.r2_source_key || body.r2_object_key || null;

  const memPromise =
    surf !== "incognito_zero_pii"
      ? runEpistemicMemoryLifecycle150(env, prompt, traceId, srcMod).catch(() => ({
          saved: false,
          opSummary: [] as string[],
          facts: [] as string[],
        }))
      : Promise.resolve({ saved: false, opSummary: [] as string[], facts: [] as string[] });

  const out = await runChatTurn150(env, {
    prompt,
    preferredModel: body.preferred_model || body.model_id || body.modelId || "auto",
    surface: surf,
    source: srcMod,
    extraContext: body.extra_context || null,
    r2Key,
    history: Array.isArray(body.history) ? body.history : [],
  });

  const graceTimer = new Promise<{ timeout: true }>((r) => setTimeout(() => r({ timeout: true }), 420));
  const raced = await Promise.race([memPromise, graceTimer]);
  const memDone = "timeout" in raced ? { saved: false, opSummary: ["COMMITTING_ASYNC"], facts: [] } : raced;

  const bgTasks = Promise.allSettled([
    memPromise,
    !out.zero_pii_firewall ? recordWorkingTurnKv150(env, prompt, out.answer, out.lead_model) : Promise.resolve(),
    surf !== "incognito_zero_pii" ? captureEpisodicConversation170(env, prompt, out.answer, out.lead_model, surf) : Promise.resolve(),
    sbInsert142(env, "system_audit_ledger", {
      trace_id: traceId,
      lead_model: out.lead_model,
      critic_model: out.routed_tier.toLowerCase(),
      event_status: "OK",
      latency_ms: out.latency_ms,
      summary: `[v1.7.0${memDone.saved ? " +" + memDone.opSummary.join(",") : ""}] ${out.answer.slice(0, 95)}`,
      resolved: true,
    }),
  ]);

  if (typeof context.waitUntil === "function") context.waitUntil(bgTasks);

  return Response.json({
    ...out,
    trace_id: traceId,
    badge: out.lead_model,
    council_badge: out.lead_model,
    memory_saved: memDone.saved,
    memory_ops: memDone.opSummary,
    saved_facts: memDone.facts,
  });
};
