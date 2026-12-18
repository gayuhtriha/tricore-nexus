import {
  captureEpisodicConversation170,
  recordWorkingTurnKv150,
  runEpistemicMemoryLifecycle150,
  streamChatTurn160,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestGet: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env } = context;
  if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
    return Response.json({
      ok: true,
      endpoint: "/v1/biolab-live",
      protocol: "wss-nexus-synapse-v1.8.0",
      version: "1.8.0",
    });
  }

  let liveReadiness = 80;
  let liveMetricDate: string | null = null;
  let liveZona: string | null = null;
  try {
    const kvBio = await env.NEXUS_KV.get("BIOLAB_STATE");
    if (kvBio) {
      const parsed = JSON.parse(kvBio);
      if (typeof parsed?.readiness_index === "number") liveReadiness = parsed.readiness_index;
      if (typeof parsed?.metric_date === "string") liveMetricDate = parsed.metric_date;
      if (typeof parsed?.summary?.zona === "string") liveZona = parsed.summary.zona;
    }
  } catch {}

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  let sessionSurface = "nexus_synapse";
  let sessionModel = "auto";
  let activeAbort: AbortController | null = null;
  let activeTurnId: string | null = null;
  const history: Array<{ role: string; content: string }> = [];
  const send = (obj: unknown) => {
    try {
      server.send(JSON.stringify(obj));
    } catch {}
  };

  send({
    type: "SESSION_READY",
    session_id: "ws_" + Date.now(),
    protocol: "wss-nexus-synapse-v1.8.0",
    version: "1.8.0",
    direct_mode: true,
    readiness_index: liveReadiness,
    biolab_metric_date: liveMetricDate,
    zona: liveZona,
    council: { lead: "claude-haiku-5-5", critic: "gpt-6-luna", scout: "gemini-3.5-flash-lite" },
  });

  server.addEventListener("close", () => {
    if (activeAbort) {
      try {
        activeAbort.abort("WS_CLOSED");
      } catch {}
      activeAbort = null;
    }
  });

  server.addEventListener("message", (ev) => {
    let msg: any = null;
    try {
      const raw = typeof ev.data === "string" ? ev.data : new TextDecoder().decode(ev.data as ArrayBuffer);
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "PING") {
      send({ type: "PONG", client_ts: msg.client_ts ?? null, server_ts: Date.now() });
      return;
    }
    if (msg.type === "RESET_HISTORY") {
      history.length = 0;
      send({ type: "HISTORY_CLEARED", server_ts: Date.now() });
      return;
    }
    if (msg.type === "CONTEXT_SYNC") {
      if (msg.segment) sessionSurface = "gayuh_health";
      if (msg.surface) sessionSurface = String(msg.surface);
      if (msg.preferred_model) sessionModel = String(msg.preferred_model);
      send({ type: "CONTEXT_ACK", updated_at: Date.now(), segment: msg.segment || "main" });
      return;
    }
    if (msg.type === "BARGE_IN" || msg.type === "CANCEL" || msg.type === "INTERRUPT" || msg.type === "STOP") {
      const interruptedTurn = msg.turn_id || activeTurnId || null;
      if (activeAbort) {
        try {
          activeAbort.abort("BARGE_IN");
        } catch {}
        activeAbort = null;
        activeTurnId = null;
      }
      send({
        type: "INTERRUPTED",
        turn_id: interruptedTurn,
        reason: "BARGE_IN",
        server_ts: Date.now(),
      });
      return;
    }
    if (msg.type === "ASK") {
      const q = String(msg.text || msg.question || msg.prompt || msg.message || msg.query || "").trim();
      const turnId = String(msg.turn_id || "turn_" + Date.now());
      if (!q) {
        send({ type: "ERROR", turn_id: turnId, code: "EMPTY_QUESTION", message: "Pertanyaan kosong." });
        return;
      }

      // Auto-interrupt any still-streaming previous turn if user barges in with a new question
      if (activeAbort) {
        const prevTurn = activeTurnId;
        try {
          activeAbort.abort("SUPERSEDED_BY_NEW_ASK");
        } catch {}
        if (prevTurn) {
          send({ type: "INTERRUPTED", turn_id: prevTurn, reason: "SUPERSEDED_BY_NEW_ASK", server_ts: Date.now() });
        }
      }

      const turnAbort = new AbortController();
      activeAbort = turnAbort;
      activeTurnId = turnId;

      const srcMod = msg.source === "voice" ? "voice" : "text";
      const surf = String(msg.surface || (msg.segment ? "gayuh_health" : sessionSurface));
      const r2Key = msg.r2_key || msg.r2_source_key || msg.r2_object_key || null;

      (async () => {
        try {
          const traceId = "ws_" + Date.now();
          send({
            type: "TURN_ACK",
            turn_id: turnId,
            trace_id: traceId,
            stream_model: msg.preferred_model || msg.model_id || sessionModel,
            server_ts: Date.now(),
          });

          const memPromise =
            surf !== "incognito_zero_pii"
              ? runEpistemicMemoryLifecycle150(env, q, traceId, srcMod).catch(() => ({
                  saved: false,
                  opSummary: [] as string[],
                  facts: [] as string[],
                }))
              : Promise.resolve({ saved: false, opSummary: [] as string[], facts: [] as string[] });

          const out = await streamChatTurn160(env, {
            prompt: q,
            preferredModel: msg.preferred_model || msg.model_id || sessionModel,
            surface: surf,
            source: srcMod,
            extraContext:
              [
                msg.extra_context || "",
                Array.isArray(msg.stt_alternatives) && msg.stt_alternatives.length > 0
                  ? `[ALTERNATIF TRANSKRIP AKUSTIK STT PENGGUNA]: ${msg.stt_alternatives.slice(0, 5).join(" | ")} (Pilih kata yang paling masuk akal secara semantik bila transkrip utama salah dengar seperti headset vs heart rate)`
                  : "",
              ]
                .filter(Boolean)
                .join("\n") || null,
            r2Key,
            clientLinkPreviews: msg.client_link_previews,
            history: Array.isArray(msg.history) && msg.history.length > 0 ? msg.history : history,
            signal: turnAbort.signal,
            onTokenDelta: (delta, cleanSnapshot, ttfbMs) => {
              if (turnAbort.signal.aborted) return;
              send({
                type: "TOKEN_DELTA",
                turn_id: turnId,
                delta,
                clean_snapshot: cleanSnapshot,
                ttfb_ms: ttfbMs,
              });
            },
            onTtsSentence: (sentence, index, isFinal, ttfbMs) => {
              if (turnAbort.signal.aborted) return;
              send({
                type: "TTS_SENTENCE",
                turn_id: turnId,
                index,
                text: sentence,
                sentence,
                is_final: isFinal,
                ttfb_ms: ttfbMs,
              });
            },
          });

          if (turnAbort.signal.aborted) return;

          const memRace = await Promise.race([
            memPromise,
            new Promise<{ timeout: true }>((r) => setTimeout(() => r({ timeout: true }), 4500)),
          ]);
          const memDone =
            "timeout" in memRace
              ? { saved: false, opSummary: ["COMMITTING_ASYNC"], facts: [] }
              : memRace;
          const isDelOp = (memDone.opSummary || []).some((op) => String(op).startsWith("DELETE"));

          const postRace = await Promise.race([
            Promise.all([
              surf !== "incognito_zero_pii" && !out.zero_pii_firewall && !isDelOp ? recordWorkingTurnKv150(env, q, out.answer, out.lead_model) : Promise.resolve(),
              surf !== "incognito_zero_pii" && !memDone.saved && !isDelOp
                ? captureEpisodicConversation170(env, q, out.answer, out.lead_model, surf)
                : Promise.resolve({ captured: false }),
            ]),
            new Promise<{ timeout: true }>((r) => setTimeout(() => r({ timeout: true }), 3500)),
          ]);
          const epDone = "timeout" in postRace ? { captured: false } : postRace[1];
          const anySaved = Boolean(memDone.saved || (epDone as any)?.captured);
          const mergedOps = [
            ...(memDone.opSummary || []),
            ...((epDone as any)?.captured && (!memDone.opSummary || memDone.opSummary.length === 0)
              ? [`EPISODIC:${(epDone as any).topic_slug || "diskusi"}:v1`]
              : []),
          ];

          history.push({ role: "user", content: q }, { role: "assistant", content: out.answer });
          if (history.length > 14) history.splice(0, history.length - 14);

          send({
            type: "TURN_DONE",
            turn_id: turnId,
            trace_id: traceId,
            version: "1.8.0",
            answer: out.answer,
            tts_summary: out.tts_summary,
            visual_blocks: out.visual_blocks,
            android_actions: out.android_actions,
            links_read: out.links_read,
            lead_model: out.lead_model,
            routed_tier: out.routed_tier,
            zero_pii_firewall: out.zero_pii_firewall,
            memory_saved: anySaved,
            memory_ops: mergedOps,
            verified: true,
            badge: out.lead_model,
            prompt_tokens: out.prompt_tokens,
            cached_tokens: out.cached_tokens,
            completion_tokens: out.completion_tokens,
            ttfb_ms: out.ttfb_ms,
            latency_ms: out.latency_ms,
          });

          if (activeAbort === turnAbort) {
            activeAbort = null;
            activeTurnId = null;
          }
        } catch (e: any) {
          if (turnAbort.signal.aborted || String(e?.message || "").includes("BARGE_IN")) {
            return;
          }
          send({ type: "ERROR", turn_id: turnId, code: "WS_ERR", message: e?.message || "Gangguan koneksi AI." });
        } finally {
          if (activeAbort === turnAbort) {
            activeAbort = null;
            activeTurnId = null;
          }
        }
      })();
    }
  });

  return new Response(null, { status: 101, webSocket: client });
};
