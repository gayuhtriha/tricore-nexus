import {
  BIOLAB_RELEVANT_IN_NEXUS_RE,
  appendCrossSurfaceTurnInKv,
  buildTtsPlainSummary,
  drainCompletedTtsSentences,
  extractAndPersistConversationalLearning,
  loadBiolabUnifiedMemory,
  selectSystemPromptForSurface,
  shortModelLabel,
  stripBalancedJsonBlocksAndFences,
  stripStreamingSafePrefix,
  userAskedForCodeOrJson,
} from "../lib/biolab-direct";
import {
  isAutoRouterPreference,
  isPrivateOrPersonalQueryV14,
  recordWalletTelemetryInKv,
  sanitizeV12ModelId,
  selectSpecialistWithFailover,
  streamCognitiveModel,
  type ChatTurnMessage,
} from "../lib/cognitive";
import type { BiolabLiveClientFrame, BiolabLiveServerFrame, Env, NexusRequestData } from "../lib/types";

function makeHexId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `${prefix}_${Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { request, env } = context;
  if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
    return Response.json({ ok: true, endpoint: "/v1/biolab-live", protocol: "wss-nexus-synapse-v1.4.1", direct_mode: true });
  }

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  const sessionId = makeHexId("ws");
  let activeSegment = "hari_ini";
  let sessionSurface = "nexus_synapse";
  let sessionPreferredModel = "auto";
  let conversationTurns: ChatTurnMessage[] = [];
  let activeAbort: AbortController | null = null;
  let activeTurnId: string | null = null;

  const sendFrame = (frame: BiolabLiveServerFrame) => {
    try { server.send(JSON.stringify(frame)); } catch {}
  };

  sendFrame({
    type: "SESSION_READY",
    session_id: sessionId,
    protocol: "wss-nexus-synapse-v1.4.1",
    direct_mode: true,
    readiness_index: 85,
    biolab_metric_date: null,
    council: { lead: "claude-haiku-5-5", critic: "gpt-6-luna", scout: "gemini-3.5-flash-lite" },
  });

  server.addEventListener("message", (event) => {
    let msg: BiolabLiveClientFrame | null = null;
    try {
      const raw = typeof event.data === "string" ? event.data : new TextDecoder().decode(event.data as ArrayBuffer);
      msg = JSON.parse(raw) as BiolabLiveClientFrame;
    } catch { return; }
    if (!msg || typeof msg !== "object" || !("type" in msg)) return;

    if (msg.type === "PING") {
      sendFrame({ type: "PONG", client_ts: typeof msg.client_ts === "number" ? msg.client_ts : null, server_ts: Date.now() });
      return;
    }
    if (msg.type === "BARGE_IN") {
      if (activeAbort) { activeAbort.abort(); activeAbort = null; sendFrame({ type: "INTERRUPTED", turn_id: activeTurnId, server_ts: Date.now() }); }
      return;
    }
    if (msg.type === "RESET_HISTORY") {
      conversationTurns = [];
      sendFrame({ type: "HISTORY_CLEARED", server_ts: Date.now() });
      return;
    }
    if (msg.type === "CONTEXT_SYNC") {
      if (msg.segment) { activeSegment = String(msg.segment); sessionSurface = "gayuh_health"; }
      if (msg.surface) sessionSurface = String(msg.surface);
      if (msg.preferred_model) sessionPreferredModel = isAutoRouterPreference(msg.preferred_model) ? "auto" : sanitizeV12ModelId(msg.preferred_model);
      sendFrame({ type: "CONTEXT_ACK", updated_at: Date.now(), segment: activeSegment });
      return;
    }
    if (msg.type === "ASK") {
      const userQuestion = (msg.text || msg.question || msg.prompt || "").trim();
      if (!userQuestion) {
        sendFrame({ type: "ERROR", turn_id: msg.turn_id || null, code: "EMPTY_QUESTION", message: "Pertanyaan kosong." });
        return;
      }
      if (activeAbort) activeAbort.abort();
      const turnId = (msg.turn_id || makeHexId("turn")).slice(0, 48);
      const traceId = makeHexId("wss");
      const activeSurface = msg.surface || (msg.segment ? "gayuh_health" : sessionSurface);
      const rawPref = msg.preferred_model ?? msg.model_id ?? sessionPreferredModel;
      const turnAbort = new AbortController();
      activeAbort = turnAbort;
      activeTurnId = turnId;

      (async () => {
        const startedAt = Date.now();
        try {
          const isEligiblePrivate = isPrivateOrPersonalQueryV14(userQuestion);
          const { systemPrompt, isExploratoryNexus, includeBiolabMetricsByDefault } = selectSystemPromptForSurface(activeSurface, msg.extra_context);
          const shouldLoadBio = isEligiblePrivate && (includeBiolabMetricsByDefault || BIOLAB_RELEVANT_IN_NEXUS_RE.test(userQuestion));
          const mem = await loadBiolabUnifiedMemory(env, userQuestion, { fastPublicOnly: !isEligiblePrivate, skipBiolabTelemetry: !shouldLoadBio });
          if (turnAbort.signal.aborted) return;

          const { primary, fallbacks, tier, zeroPiiFirewall } = selectSpecialistWithFailover(mem.roster, {
            preferredModel: rawPref,
            prompt: userQuestion,
            source: msg.source || "text",
          });

          sendFrame({ type: "TURN_ACK", turn_id: turnId, trace_id: traceId, stream_model: primary.model_id, routed_tier: tier, zero_pii_firewall: zeroPiiFirewall, server_ts: Date.now() });

          const allowJson = userAskedForCodeOrJson(userQuestion);
          const footer = zeroPiiFirewall
            ? "Jawab langsung memakai sapaan 'kamu' TANPA label '(Di luar pustaka proyek)', TANPA sebut merek/model HP, dan TANPA JSON."
            : [
                "Jawab tajam dan hangat memakai sapaan 'kamu' TANPA sebut merek/model HP, TANPA label '(Di luar pustaka proyek)', dan TANPA JSON.",
                mem.memoryAddendum ? `[FAKTA & MEMORI PRIBADI TERSIMPAN]:\n${mem.memoryAddendum}` : "",
                shouldLoadBio && mem.distilledBiolabSummary ? `[DATA FISIOLOGI TERVERIFIKASI]:\n${mem.distilledBiolabSummary}` : "",
              ].filter(Boolean).join("\n\n");

          let rawAcc = "", ttsBuf = "", ttsSeq = 0;
          const streamOut = await streamCognitiveModel(env, primary, systemPrompt, `${userQuestion}\n\n---\n${footer}`, {
            history: zeroPiiFirewall ? [] : conversationTurns,
            maxTokens: msg.source === "voice" ? 380 : isExploratoryNexus ? 1450 : 980,
            signal: turnAbort.signal,
            fallbackCandidates: fallbacks,
            onDelta: (piece) => {
              rawAcc += piece;
              ttsBuf += piece;
              sendFrame({ type: "TOKEN_DELTA", turn_id: turnId, delta: piece, clean_snapshot: stripStreamingSafePrefix(rawAcc, allowJson) });
              if (msg.source === "voice") {
                const drained = drainCompletedTtsSentences(ttsBuf);
                ttsBuf = drained.remainder;
                for (const s of drained.sentences) sendFrame({ type: "TTS_SENTENCE", turn_id: turnId, seq: ++ttsSeq, sentence: s });
              }
            },
          });
          if (turnAbort.signal.aborted || streamOut.aborted) return;

          const finalClean = stripBalancedJsonBlocksAndFences(streamOut.text || rawAcc, allowJson);
          if (!zeroPiiFirewall) {
            conversationTurns = [...conversationTurns, { role: "user", content: userQuestion }, { role: "assistant", content: finalClean }].slice(-12);
          }

          sendFrame({
            type: "TURN_DONE",
            turn_id: turnId,
            trace_id: traceId,
            answer: finalClean,
            tts_summary: buildTtsPlainSummary(finalClean, 3),
            lead_model: streamOut.usedModelId,
            routed_tier: tier,
            zero_pii_firewall: zeroPiiFirewall,
            verified: true,
            badge: shortModelLabel(streamOut.usedModelId),
            prompt_tokens: streamOut.promptTokens,
            cached_tokens: streamOut.cachedTokens,
            completion_tokens: streamOut.completionTokens,
            latency_ms: Date.now() - startedAt,
          });

          const bg = Promise.allSettled([
            recordWalletTelemetryInKv(env, { modelId: streamOut.usedModelId, promptTokens: streamOut.promptTokens, cachedTokens: streamOut.cachedTokens, completionTokens: streamOut.completionTokens }),
            !zeroPiiFirewall ? extractAndPersistConversationalLearning(env, mem.roster, userQuestion, finalClean, traceId, msg.source === "voice" ? "voice" : "text") : Promise.resolve(),
            !zeroPiiFirewall ? appendCrossSurfaceTurnInKv(env, { userText: userQuestion, assistantText: finalClean, usedModel: streamOut.usedModelId, tier, surface: activeSurface }) : Promise.resolve(),
          ]);
          if (typeof context.waitUntil === "function") context.waitUntil(bg);
        } catch (err: any) {
          sendFrame({ type: "ERROR", turn_id: turnId, code: "STREAM_ERR", message: err?.message || "Gangguan streaming." });
        }
      })();
    }
  });

  return new Response(null, { status: 101, webSocket: client });
};
