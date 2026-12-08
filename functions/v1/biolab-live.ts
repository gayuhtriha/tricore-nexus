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
  HEAVY_AUDIT_RE,
  MICRO_COUNCIL_RE,
  checkAndIncrementHeavyCouncilFuse,
  checkAndIncrementMicroCouncilFuse,
  isAutoRouterPreference,
  isPrivateOrPersonalQueryV14,
  recordWalletTelemetryInKv,
  sanitizeV12ModelId,
  selectSpecialistWithFailover,
  streamCognitiveModel,
  type ChatTurnMessage,
} from "../lib/cognitive";
import { logAuditLedger } from "../lib/supabase";
import type {
  BiolabLiveClientFrame,
  BiolabLiveServerFrame,
  Env,
  NexusRequestData,
} from "../lib/types";

function makeHexId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `${prefix}_${Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { request, env } = context;
  const upgradeHeader = (request.headers.get("Upgrade") || "").toLowerCase();

  if (upgradeHeader !== "websocket") {
    return Response.json({
      ok: true,
      endpoint: "/v1/biolab-live",
      protocol: "wss-nexus-synapse-v1.4.1",
      direct_mode: true,
    });
  }

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  const sessionId = makeHexId("ws");
  let activeSegment = "hari_ini";
  let sessionSurface = "nexus_synapse";
  let sessionPreferredModel = "auto";
  let lastSessionUsedModel: string | null = null;
  let lastSessionTurnTsMs: number | null = null;
  let localSqliteDigest: Record<string, unknown> = {};
  let androidSensors: Record<string, unknown> = {};
  let conversationTurns: ChatTurnMessage[] = [];
  let activeAbort: AbortController | null = null;
  let activeTurnId: string | null = null;

  const sendFrame = (frame: BiolabLiveServerFrame) => {
    try {
      server.send(JSON.stringify(frame));
    } catch {
      // closed
    }
  };

  loadBiolabUnifiedMemory(env, "", { fastPublicOnly: true })
    .then((mem) => {
      sendFrame({
        type: "SESSION_READY",
        session_id: sessionId,
        protocol: "wss-nexus-synapse-v1.4.1",
        direct_mode: true,
        readiness_index: mem.readinessIndex,
        biolab_metric_date: mem.metricDate,
        council: {
          lead: mem.roster.lead.model_id,
          critic: mem.roster.critic.model_id,
          scout: mem.roster.scout.model_id,
        },
      });
    })
    .catch(() => {
      sendFrame({
        type: "SESSION_READY",
        session_id: sessionId,
        protocol: "wss-nexus-synapse-v1.4.1",
        direct_mode: true,
        readiness_index: 85,
        biolab_metric_date: null,
        council: {
          lead: "claude-haiku-5-5",
          critic: "gpt-6-luna",
          scout: "gemini-3.5-flash-lite",
        },
      });
    });

  const abortActiveStream = (notifyClient: boolean) => {
    if (activeAbort) {
      const interruptedId = activeTurnId;
      activeAbort.abort();
      activeAbort = null;
      activeTurnId = null;
      if (notifyClient) {
        sendFrame({ type: "INTERRUPTED", turn_id: interruptedId, server_ts: Date.now() });
      }
    }
  };

  server.addEventListener("message", (event) => {
    let msg: BiolabLiveClientFrame | null = null;
    try {
      const raw =
        typeof event.data === "string"
          ? event.data
          : new TextDecoder().decode(event.data as ArrayBuffer);
      msg = JSON.parse(raw) as BiolabLiveClientFrame;
    } catch {
      sendFrame({ type: "ERROR", code: "INVALID_JSON_FRAME", message: "Invalid JSON frame." });
      return;
    }

    if (!msg || typeof msg !== "object" || !("type" in msg)) return;

    if (msg.type === "PING") {
      sendFrame({
        type: "PONG",
        client_ts: typeof msg.client_ts === "number" ? msg.client_ts : null,
        server_ts: Date.now(),
      });
      return;
    }

    if (msg.type === "BARGE_IN") {
      abortActiveStream(true);
      return;
    }

    if (msg.type === "RESET_HISTORY") {
      abortActiveStream(false);
      conversationTurns = [];
      lastSessionUsedModel = null;
      lastSessionTurnTsMs = null;
      sendFrame({ type: "HISTORY_CLEARED", server_ts: Date.now() });
      return;
    }

    if (msg.type === "CONTEXT_SYNC") {
      if (msg.segment) {
        activeSegment = String(msg.segment).slice(0, 32);
        sessionSurface = "gayuh_health";
      }
      if (msg.surface) sessionSurface = String(msg.surface).slice(0, 32);
      if (msg.preferred_model !== undefined) {
        sessionPreferredModel = isAutoRouterPreference(msg.preferred_model)
          ? "auto"
          : sanitizeV12ModelId(msg.preferred_model);
      }
      if (msg.local_sqlite_digest && typeof msg.local_sqlite_digest === "object") {
        localSqliteDigest = msg.local_sqlite_digest;
      }
      if (msg.android_sensors && typeof msg.android_sensors === "object") {
        androidSensors = msg.android_sensors;
      }
      sendFrame({ type: "CONTEXT_ACK", updated_at: Date.now(), segment: activeSegment });
      return;
    }

    if (msg.type === "ASK") {
      // Accepts text, question, OR prompt simultaneously!
      const userQuestion = (msg.text || msg.question || msg.prompt || "").trim();
      if (!userQuestion) {
        sendFrame({
          type: "ERROR",
          turn_id: msg.turn_id || null,
          code: "EMPTY_QUESTION",
          message: "Pertanyaan tidak boleh kosong.",
        });
        return;
      }

      abortActiveStream(true);

      const turnId = (msg.turn_id || makeHexId("turn")).slice(0, 48);
      const traceId = makeHexId("wss");
      const activeSurface = msg.surface || (msg.segment ? "gayuh_health" : sessionSurface);
      const rawPref = msg.preferred_model ?? msg.model_id ?? sessionPreferredModel;
      const effectivePref = isAutoRouterPreference(rawPref) ? "auto" : sanitizeV12ModelId(rawPref);

      const effectiveHistory: ChatTurnMessage[] =
        Array.isArray(msg.history) && msg.history.length > 0
          ? msg.history
              .filter((h) => h && typeof h.content === "string" && h.content.trim().length > 0)
              .slice(-8)
              .map((h) => ({
                role: (h.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
                content: stripBalancedJsonBlocksAndFences(h.content, false),
              }))
              .filter((h) => h.content.length > 0)
          : conversationTurns;

      const turnAbort = new AbortController();
      activeAbort = turnAbort;
      activeTurnId = turnId;

      (async () => {
        const startedAt = Date.now();
        try {
          const isAuto = isAutoRouterPreference(effectivePref);
          const isEligiblePrivate = isPrivateOrPersonalQueryV14(userQuestion) || Boolean(msg.deep_council);
          const { systemPrompt, isExploratoryNexus, includeBiolabMetricsByDefault } =
            selectSystemPromptForSurface(activeSurface, msg.extra_context);
          const shouldLoadBio =
            isEligiblePrivate &&
            (includeBiolabMetricsByDefault || BIOLAB_RELEVANT_IN_NEXUS_RE.test(userQuestion));

          const mem = await loadBiolabUnifiedMemory(env, userQuestion, {
            fastPublicOnly: !isEligiblePrivate,
            skipBiolabTelemetry: !shouldLoadBio,
          });
          if (turnAbort.signal.aborted) return;

          const looksHeavy =
            isAuto &&
            isEligiblePrivate &&
            (Boolean(msg.deep_council) || (HEAVY_AUDIT_RE.test(userQuestion) && userQuestion.length >= 45));
          const looksMicro =
            isAuto &&
            isEligiblePrivate &&
            !looksHeavy &&
            msg.source !== "voice" &&
            MICRO_COUNCIL_RE.test(userQuestion);

          const [heavyOk, microOk] = await Promise.all([
            looksHeavy ? checkAndIncrementHeavyCouncilFuse(env, 10) : Promise.resolve(true),
            looksMicro ? checkAndIncrementMicroCouncilFuse(env, 25) : Promise.resolve(true),
          ]);

          const sessionAgeMs =
            lastSessionTurnTsMs !== null ? Math.max(0, startedAt - lastSessionTurnTsMs) : null;

          const { primary, fallbacks, tier, zeroPiiFirewall } = selectSpecialistWithFailover(
            mem.roster,
            {
              preferredModel: effectivePref,
              prompt: userQuestion,
              source: msg.source || "text",
              lastAssistantModel: effectiveHistory.length >= 2 ? lastSessionUsedModel : null,
              lastAssistantAgeMs: sessionAgeMs,
              forceCouncil: msg.deep_council,
              heavyFuseAllowed: heavyOk,
              microFuseAllowed: microOk,
            }
          );

          sendFrame({
            type: "TURN_ACK",
            turn_id: turnId,
            trace_id: traceId,
            stream_model: primary.model_id,
            routed_tier: tier,
            zero_pii_firewall: zeroPiiFirewall,
            server_ts: Date.now(),
          });

          const allowJson = userAskedForCodeOrJson(userQuestion);
          const sqliteHint =
            !zeroPiiFirewall && shouldLoadBio && Object.keys(localSqliteDigest).length > 0
              ? `Ringkasan Lokal Perangkat: ${JSON.stringify(localSqliteDigest)}`
              : "";
          const sensorHint =
            !zeroPiiFirewall && shouldLoadBio && Object.keys(androidSensors).length > 0
              ? `Iklim Lokal: ${JSON.stringify(androidSensors)}`
              : "";

          const dynamicFooter = zeroPiiFirewall
            ? "Jawab langsung inti pertanyaan memakai sapaan 'kamu' TANPA label '(Di luar pustaka proyek)', TANPA sebut merek/model HP, dan TANPA blok JSON internal."
            : [
                "Jawab tajam dan hangat memakai sapaan 'kamu' TANPA sebut merek/model HP, TANPA label '(Di luar pustaka proyek)', dan TANPA blok JSON internal.",
                mem.memoryAddendum ? `[FAKTA & MEMORI PRIBADI TERSIMPAN]:\n${mem.memoryAddendum}` : "",
                shouldLoadBio && mem.distilledBiolabSummary
                  ? `[DATA FISIOLOGI TERVERIFIKASI]:\n${mem.distilledBiolabSummary}`
                  : "",
                sqliteHint,
                sensorHint,
                msg.extra_context ? `[KONTEKS TAMBAHAN]: ${msg.extra_context}` : "",
              ]
                .filter(Boolean)
                .join("\n\n");

          const userPrompt = `${userQuestion}\n\n---\n${dynamicFooter}`;
          let rawAcc = "";
          let ttsBuf = "";
          let ttsSeq = 0;

          const streamOut = await streamCognitiveModel(env, primary, systemPrompt, userPrompt, {
            history: zeroPiiFirewall ? [] : effectiveHistory,
            maxTokens: msg.source === "voice" ? 380 : isExploratoryNexus ? 1450 : 980,
            signal: turnAbort.signal,
            fallbackCandidates: fallbacks,
            onModelSwitched: (newModel) => {
              sendFrame({ type: "MODEL_SWITCHED", turn_id: turnId, active_model: newModel });
            },
            onDelta: (piece) => {
              rawAcc += piece;
              ttsBuf += piece;
              const cleanSnap = stripStreamingSafePrefix(rawAcc, allowJson);
              sendFrame({
                type: "TOKEN_DELTA",
                turn_id: turnId,
                delta: piece,
                clean_snapshot: cleanSnap,
              });

              if (msg.source === "voice") {
                const drained = drainCompletedTtsSentences(ttsBuf);
                ttsBuf = drained.remainder;
                for (const s of drained.sentences) {
                  ttsSeq++;
                  sendFrame({ type: "TTS_SENTENCE", turn_id: turnId, seq: ttsSeq, sentence: s });
                }
              }
            },
          });

          if (turnAbort.signal.aborted || streamOut.aborted) return;

          const finalClean = stripBalancedJsonBlocksAndFences(streamOut.text || rawAcc, allowJson);
          if (msg.source === "voice" && ttsBuf.trim()) {
            const tailClean = buildTtsPlainSummary(ttsBuf, 2);
            if (tailClean) {
              ttsSeq++;
              sendFrame({ type: "TTS_SENTENCE", turn_id: turnId, seq: ttsSeq, sentence: tailClean });
            }
          }

          if (!zeroPiiFirewall) {
            lastSessionUsedModel = streamOut.usedModelId;
            lastSessionTurnTsMs = Date.now();
            conversationTurns = [
              ...effectiveHistory,
              { role: "user", content: userQuestion },
              { role: "assistant", content: finalClean },
            ].slice(-12);
          }

          const latencyMs = Date.now() - startedAt;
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
            cache_write_tokens: streamOut.cacheWriteTokens || 0,
            completion_tokens: streamOut.completionTokens,
            turn_cost_usd: streamOut.turnCostUsd || 0,
            latency_ms: latencyMs,
          });

          const bg = Promise.allSettled([
            recordWalletTelemetryInKv(env, {
              modelId: streamOut.usedModelId,
              promptTokens: streamOut.promptTokens,
              cachedTokens: streamOut.cachedTokens,
              cacheWriteTokens: streamOut.cacheWriteTokens,
              completionTokens: streamOut.completionTokens,
            }),
            !zeroPiiFirewall
              ? extractAndPersistConversationalLearning(
                  env,
                  mem.roster,
                  userQuestion,
                  finalClean,
                  traceId,
                  msg.source === "voice" ? "voice" : "text"
                )
              : Promise.resolve(),
            !zeroPiiFirewall
              ? appendCrossSurfaceTurnInKv(env, {
                  userText: userQuestion,
                  assistantText: finalClean,
                  usedModel: streamOut.usedModelId,
                  tier,
                  surface: activeSurface,
                })
              : Promise.resolve(),
            logAuditLedger(env, {
              trace_id: traceId,
              lead_model: streamOut.usedModelId,
              critic_model: tier.toLowerCase(),
              event_status: streamOut.degradedFallback ? "DEGRADED_FALLBACK" : "OK",
              latency_ms: latencyMs,
              summary: `${shortModelLabel(streamOut.usedModelId)} [${tier}] (wss:${activeSurface}): ${finalClean.slice(0, 100)}`,
              resolved: true,
            }),
          ]);
          if (typeof context.waitUntil === "function") context.waitUntil(bg);
        } catch (err: any) {
          if (!turnAbort.signal.aborted) {
            sendFrame({
              type: "ERROR",
              turn_id: turnId,
              code: "STREAM_EXCEPTION",
              message: err?.message || "Gangguan saat memproses streaming AI.",
            });
          }
        }
      })();
    }
  });

  return new Response(null, { status: 101, webSocket: client });
};
