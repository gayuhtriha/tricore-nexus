import {
  captureEpisodicConversation170,
  readBodyAndPromptUniversal142,
  recordWorkingTurnKv150,
  runEpistemicMemoryLifecycle150,
  sbInsert142,
  streamChatTurn160,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body, prompt } = await readBodyAndPromptUniversal142(request, data);

  if (!prompt) {
    return Response.json({ ok: false, error: "EMPTY_PROMPT", version: "2.0.0" }, { status: 400 });
  }

  const wantsSse =
    (request.headers.get("Accept") || "").includes("text/event-stream") ||
    body.format === "sse";

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceId = "cs_" + Array.from(traceBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const srcMod = body.source === "voice" ? "voice" : "text";
  const surf = String(body.surface || "nexus_synapse");
  const r2Key = body.r2_key || body.r2_source_key || body.r2_object_key || null;

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const emitEvent = async (eventType: string, payload: Record<string, unknown>) => {
    const obj = { type: eventType, ...payload };
    const chunk = wantsSse
      ? `event: ${eventType}\ndata: ${JSON.stringify(obj)}\n\n`
      : `${JSON.stringify(obj)}\n`;
    await writer.write(encoder.encode(chunk));
  };

  (async () => {
    try {
      await emitEvent("ACK", {
        trace_id: traceId,
        version: "2.0.0",
        surface: surf,
        preferred_model: body.preferred_model || body.model_id || "auto",
        server_ts: Date.now(),
      });

      await emitEvent("AGENT_PROGRESS", {
        trace_id: traceId,
        stage: "MEMUAT_KONTEKS_GRAF_DAN_MEMORI",
        label: r2Key ? "Membaca berkas R2 & graf memori..." : "Memuat konteks & graf 1-hop...",
      });

      const memPromise =
        surf !== "incognito_zero_pii"
          ? runEpistemicMemoryLifecycle150(env, prompt, traceId, srcMod).catch(() => ({
              saved: false,
              opSummary: [] as string[],
              facts: [] as string[],
            }))
          : Promise.resolve({ saved: false, opSummary: [] as string[], facts: [] as string[] });

      let deltaChain = Promise.resolve();
      let emittedGeneratingStage = false;

      const out = await streamChatTurn160(env, {
        prompt,
        preferredModel: body.preferred_model || body.model_id || body.modelId || "auto",
        surface: surf,
        source: srcMod,
        extraContext:
          [
            body.extra_context || "",
            Array.isArray(body.stt_alternatives) && body.stt_alternatives.length > 0
              ? `[ALTERNATIF TRANSKRIP AKUSTIK STT PENGGUNA]: ${body.stt_alternatives.slice(0, 5).join(" | ")}`
              : "",
          ]
            .filter(Boolean)
            .join("\n") || null,
        r2Key,
        clientLinkPreviews: body.client_link_previews,
        history: Array.isArray(body.history) ? body.history : [],
        signal: request.signal,
        onTokenDelta: (delta, cleanSnapshot, ttfbMs) => {
          if (!emittedGeneratingStage) {
            emittedGeneratingStage = true;
            deltaChain = deltaChain.then(() =>
              emitEvent("AGENT_PROGRESS", {
                trace_id: traceId,
                stage: "MENYUSUN_JAWABAN",
                label: "Menyusun jawaban...",
                ttfb_ms: ttfbMs,
              }).catch(() => {})
            );
          }
          deltaChain = deltaChain.then(() =>
            emitEvent("TOKEN_DELTA", {
              trace_id: traceId,
              delta,
              clean_snapshot: cleanSnapshot,
              ttfb_ms: ttfbMs,
            }).catch(() => {})
          );
        },
        onTtsSentence: (sentence, index, isFinal, ttfbMs) => {
          deltaChain = deltaChain.then(() =>
            emitEvent("TTS_SENTENCE", {
              trace_id: traceId,
              index,
              text: sentence,
              is_final: isFinal,
              ttfb_ms: ttfbMs,
            }).catch(() => {})
          );
        },
      });

      await deltaChain;

      const memRaced = await Promise.race([
        memPromise,
        new Promise<{ timeout: true }>((r) => setTimeout(() => r({ timeout: true }), 4500)),
      ]);
      const memDone = "timeout" in memRaced ? { saved: false, opSummary: ["COMMITTING_ASYNC"], facts: [] } : memRaced;
      const isDelOp = (memDone.opSummary || []).some((op) => String(op).startsWith("DELETE"));

      const postRaced = await Promise.race([
        Promise.all([
          surf !== "incognito_zero_pii" && !out.zero_pii_firewall && !isDelOp ? recordWorkingTurnKv150(env, prompt, out.answer, out.lead_model) : Promise.resolve(),
          surf !== "incognito_zero_pii" && !memDone.saved && !isDelOp
            ? captureEpisodicConversation170(env, prompt, out.answer, out.lead_model, surf)
            : Promise.resolve({ captured: false }),
        ]),
        new Promise<{ timeout: true }>((r) => setTimeout(() => r({ timeout: true }), 3500)),
      ]);
      const epDone = "timeout" in postRaced ? { captured: false } : postRaced[1];
      const anySaved = Boolean(memDone.saved || (epDone as any)?.captured);
      const mergedOps = [
        ...(memDone.opSummary || []),
        ...((epDone as any)?.captured && (!memDone.opSummary || memDone.opSummary.length === 0)
          ? [`EPISODIC:${(epDone as any).topic_slug || "diskusi"}:v1`]
          : []),
      ];

      if (anySaved || mergedOps.length > 0) {
        await emitEvent("MEMORY_COMMITTED", {
          trace_id: traceId,
          memory_saved: anySaved,
          memory_ops: mergedOps,
          saved_facts: memDone.facts,
        });
      }

      await emitEvent("DONE", {
        ...out,
        trace_id: traceId,
        badge: out.lead_model,
        memory_saved: anySaved,
        memory_ops: mergedOps,
        saved_facts: memDone.facts,
      });

      const bg = Promise.allSettled([
        sbInsert142(env, "system_audit_ledger", {
          trace_id: traceId,
          lead_model: out.lead_model,
          critic_model: out.routed_tier.toLowerCase(),
          event_status: "OK",
          latency_ms: out.latency_ms,
          summary: `[chat-stream v2.0.0] ${out.answer.slice(0, 95)}`,
          resolved: true,
        }),
      ]);
      if (typeof context.waitUntil === "function") context.waitUntil(bg);
      else await bg;
    } catch (err: any) {
      await emitEvent("ERROR", {
        trace_id: traceId,
        ok: false,
        error: err?.message || "STREAM_FAILED",
      }).catch(() => {});
    } finally {
      await writer.close().catch(() => {});
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": wantsSse ? "text/event-stream; charset=utf-8" : "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "X-Nexus-Trace": traceId,
    },
  });
};
