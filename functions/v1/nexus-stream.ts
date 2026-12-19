import {
  CLEAN_DNA_142,
  isQaProbeText160,
  captureEpisodicConversation170,
  loadContext150,
  recordWalletTelemetry160,
  recordWorkingTurnKv150,
  runEpistemicMemoryLifecycle150,
} from "../lib/synapse-v142-engine";
import { callCognitiveModel } from "../lib/engine/council-calls";
import {
  classifyCategoryAndDomain,
  computeBioInterruptionScore,
  detectRequestedArtifacts,
  extractJsonObject,
  formatCurrentWibContext161,
  isHighRiskMutationOrIntenseTraining161,
  isSystemArchitectureSelfQuery161,
  wrapUntrustedInput,
} from "../lib/engine/council-heuristics";
import {
  buildCouncilCardPayload,
  buildCouncilContextAndLeadPrompts,
  buildCouncilCriticPrompts,
  buildFallbackErrorCard,
  normalizeLeadDraft,
} from "../lib/engine/nexus-stream-cards";
import { resolveCouncilRoster } from "../lib/engine/council-router";
import { computeEmbedding1024, vectorToPgString } from "../lib/engine/supabase-embed";
import { createActionToken, sha256Hex } from "../lib/crypto";
import { classifyDataServerSide } from "../lib/privacy-policy";
import { resolveR2Attachment160 } from "../lib/r2-vision-pdf-v160";
import { logAuditLedger, sbInsert, sbRpc, sbSelect, sbUpdate } from "../lib/supabase";
import { runAsymmetricSynthesis } from "../lib/synthesis";
import type {
  ArtifactKind,
  Env,
  FastAckEvent,
  FinalCardEvent,
  NexusRequestData,
  UnifiedContextResponse,
} from "../lib/types";

interface NexusStreamInput {
  prompt?: string;
  surface?: string;
  source_type?: "screenshot" | "text" | "voice" | "file" | "webhook";
  r2_source_key?: string;
  r2_key?: string;
  force_council?: boolean;
  requested_artifacts?: ArtifactKind[];
  structured_hint?: Record<string, unknown>;
  supersedes_trace_id?: string;
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const startedAt = Date.now();
  const { request, env, data } = context;
  const origin = new URL(request.url).origin;

  let body: NexusStreamInput = {};
  try {
    body = data?.rawBody
      ? (JSON.parse(data.rawBody) as NexusStreamInput)
      : ((await request.clone().json().catch(() => ({}))) as NexusStreamInput);
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON_BODY" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const incomingPromptFull = String(
    body.prompt || (body as any).question || (body as any).raw_question || (body as any).text || (body as any).message || ""
  ).trim();
  const footerMatch161 = incomingPromptFull.match(/\n*\[(Mode:\s*(?:Teks|Suara)[\s\S]*?)\]\s*$/i);
  const clientInlineFooter = footerMatch161?.[1]?.trim() || "";
  const rawPrompt = incomingPromptFull.replace(/\n*\[Mode:\s*(?:Teks|Suara)[\s\S]*?\]\s*$/i, "").trim() || incomingPromptFull;
  if (!rawPrompt) {
    return new Response(JSON.stringify({ ok: false, error: "EMPTY_PROMPT" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const traceBytes = crypto.getRandomValues(new Uint8Array(4));
  const traceHex = Array.from(traceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const traceId = `nxs_${traceHex}`;
  const isIncognito = String(body.surface || "").toLowerCase() === "incognito_zero_pii";

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  (async () => {
    try {
      const triage = classifyCategoryAndDomain(rawPrompt);
      const artPlan = detectRequestedArtifacts(rawPrompt, body.requested_artifacts);
      const isSelfArchQuery = isSystemArchitectureSelfQuery161(rawPrompt);

      const needBio =
        !isIncognito &&
        (triage.domain === "BIOLAB" ||
          /\b(kesehatan|tidur|hrv|rhr|lari|tenis|olahraga|latihan|pulih|pemulihan|stres|lelah|badan|fisik|mcu|jantung|langkah|kalori|readiness|kesiapan|kopi|kafein|espresso|lembur|begadang|hidrasi|elektrolit|energi)\b/i.test(
            rawPrompt
          ));

      // Run Epistemic Memory Lifecycle, R2 Attachment load, KV DNA/Bio, and Full Sovereign Memory Context (loadContext150) concurrently at t=0ms!
      const memPromise = !isIncognito
        ? runEpistemicMemoryLifecycle150(
            env as any,
            rawPrompt,
            traceId,
            body.source_type === "voice" ? "voice" : "text"
          ).catch(() => ({ saved: false, opSummary: [] as string[], facts: [] as string[] }))
        : Promise.resolve({ saved: false, opSummary: [] as string[], facts: [] as string[] });

      const attachmentPromise = resolveR2Attachment160(env.VAULT_R2, {
        r2Key: body.r2_source_key || body.r2_key || (body as any).r2_object_key || null,
        prompt: rawPrompt,
      }).catch(() => null);

      const [kvDnaRaw, kvBioRaw, fullSovereignCtx, allEntitiesRaw] = await Promise.all([
        env.NEXUS_KV.get("CORE_DNA"),
        env.NEXUS_KV.get("BIOLAB_STATE"),
        loadContext150(env as any, rawPrompt, !isIncognito, needBio, false).catch(() => null),
        !isIncognito
          ? sbSelect<{ id: string; entity_slug: string; entity_type: string; architecture_map: string }>(
              env,
              "context_entities",
              "select=id,entity_slug,entity_type,architecture_map&order=last_touched_at.desc&limit=8"
            ).catch(() => [])
          : Promise.resolve([]),
      ]);

      let coreDnaText = CLEAN_DNA_142;
      if (kvDnaRaw) {
        try {
          const parsedDna = JSON.parse(kvDnaRaw) as { dna_markdown?: string };
          if (parsedDna.dna_markdown) coreDnaText = parsedDna.dna_markdown;
        } catch {
          coreDnaText = kvDnaRaw;
        }
      }

      let readinessIndex = 80;
      if (kvBioRaw) {
        try {
          const parsedBio = JSON.parse(kvBioRaw) as { readiness_index?: number };
          if (typeof parsedBio.readiness_index === "number") {
            readinessIndex = parsedBio.readiness_index;
          }
        } catch {}
      }

      const showBioWarning =
        !isIncognito &&
        readinessIndex < 55 &&
        isHighRiskMutationOrIntenseTraining161(rawPrompt, triage.domain);
      const effectiveOrbHue = showBioWarning ? "#F59E0B" : triage.orbHue;

      const fastHeadline =
        artPlan.kinds.length > 0
          ? `Memetakan konteks ${triage.domain} & merakit artefak ${artPlan.kinds.join(" + ")}...`
          : `Memetakan Memori Vektor Global (${triage.domain}) & menjalankan sidang 2-tahap...`;

      const fastAck: FastAckEvent = {
        phase: "FAST_ACK",
        trace_id: traceId,
        orb_hue: effectiveOrbHue,
        headline: fastHeadline,
        artifact_queued: artPlan.queuedHint,
        readiness_index: readinessIndex,
      };
      await writer.write(encoder.encode(JSON.stringify(fastAck) + "\n"));

      const queryVec = await computeEmbedding1024(env, rawPrompt);
      const vecStr = vectorToPgString(queryVec);

      const [unified, r2Attachment, roster] = await Promise.all([
        sbRpc<UnifiedContextResponse>(env, "fetch_unified_context", {
          q_embedding: vecStr,
          target_domain: triage.domain,
          match_limit: 6,
        }).catch(() => null),
        attachmentPromise,
        resolveCouncilRoster(env, []),
      ]);

      if (unified?.bio?.readiness_index !== undefined) {
        readinessIndex = Number(unified.bio.readiness_index) || readinessIndex;
      }

      const bioGov = computeBioInterruptionScore({
        urgency: triage.category === "CODE_DEBUG" || triage.category === "EVENT_TASK" ? 85 : 68,
        impact: artPlan.kinds.length > 0 || body.force_council ? 88 : 72,
        relevance: 90,
        readinessIndex,
      });

      const shieldedInput = wrapUntrustedInput(body.source_type || "text", rawPrompt);
      const wibNowStr = formatCurrentWibContext161();

      // Merge matched RPC entities with full active project entities so entity context is NEVER empty on abstract queries!
      const mergedEntities =
        (unified?.entities && unified.entities.length > 0)
          ? unified.entities.slice(0, 4)
          : allEntitiesRaw.slice(0, 5).map((e) => ({
              id: e.id,
              entity_slug: e.entity_slug,
              entity_type: e.entity_type,
              architecture_map: e.architecture_map,
              score: 0.72,
            }));

      const { contextDigest, leadSystem, leadUser } = buildCouncilContextAndLeadPrompts({
        wibNowStr,
        isSelfArchQuery,
        isIncognito,
        memoryText: fullSovereignCtx?.memoryText,
        bioText: fullSovereignCtx?.bioText,
        mergedEntities,
        readinessIndex,
        clientInlineFooter,
        coreDnaText,
        shieldedInput,
      });

      const councilDataClass = classifyDataServerSide({
        prompt: rawPrompt,
        extraContext: contextDigest,
        hasAttachment: Boolean(r2Attachment),
        hasBioContext: Boolean(unified?.bio || fullSovereignCtx?.bioText),
        hasVaultContext: !isIncognito,
        clientSurface: isIncognito ? "incognito_zero_pii" : "nexus_council",
      });

      // Stage 1: Run Frontier Lead with generous 2,400-token ceiling + strict JSON mode (0% truncation!)
      const leadOut = await callCognitiveModel(
        env,
        roster.lead,
        leadSystem,
        leadUser,
        2400,
        r2Attachment,
        { jsonMode: true, fallbackModels: roster.leadFallbacks, dataClass: councilDataClass }
      );

      const parsed = extractJsonObject(leadOut.text) || {};

      const { rawHeadline, rawBullets, baseDeepMd } = normalizeLeadDraft({
        parsed,
        leadText: leadOut.text,
        leadUsedModelId: leadOut.usedModelId,
        readinessIndex,
        showBioWarning,
        shouldDeferHighRisk: bioGov.shouldDeferHighRisk,
      });

      const isComplex =
        Boolean(body.force_council) ||
        artPlan.kinds.length > 0 ||
        rawPrompt.length > 65 ||
        triage.category === "TECH_RESEARCH" ||
        triage.category === "CODE_DEBUG" ||
        triage.category === "BIOLAB_REPORT";

      // Stage 2 (CTX-161-03): Evidence-Anchored Cross-Provider Frontier Critic — directly audits Lead's actual draft!
      const { criticSystem, criticUser } = buildCouncilCriticPrompts({
        contextDigest,
        shieldedInput,
        leadUsedModelId: leadOut.usedModelId,
        rawHeadline,
        rawBullets,
        baseDeepMd,
      });

      const criticOut = isComplex
        ? await callCognitiveModel(
            env,
            roster.critic,
            criticSystem,
            criticUser,
            2048,
            r2Attachment,
            { jsonMode: false, fallbackModels: roster.criticFallbacks, dataClass: councilDataClass, claudeEffort: "low" }
          )
        : null;

      const criticUsedId = criticOut ? criticOut.usedModelId : roster.critic.model_id;
      const critiqueNotes = criticOut ? criticOut.text : "";
      const degradedAny = roster.degraded || leadOut.degradedFallback || Boolean(criticOut?.degradedFallback);

      const totalPromptTokens = leadOut.promptTokens + (criticOut?.promptTokens || 0);
      const totalCachedTokens = leadOut.cachedTokens + (criticOut?.cachedTokens || 0);
      const totalCompletionTokens = leadOut.completionTokens + (criticOut?.completionTokens || 0);

      await Promise.allSettled([
        recordWalletTelemetry160(
          env as any,
          leadOut.usedModelId,
          leadOut.promptTokens,
          leadOut.cachedTokens,
          leadOut.completionTokens
        ),
        criticOut
          ? recordWalletTelemetry160(
              env as any,
              criticOut.usedModelId,
              criticOut.promptTokens,
              criticOut.cachedTokens,
              criticOut.completionTokens
            )
          : Promise.resolve(),
        !isIncognito
          ? recordWorkingTurnKv150(
              env as any,
              rawPrompt,
              `${rawHeadline}\n${baseDeepMd.slice(0, 650)}`,
              `${leadOut.usedModelId}+${criticUsedId}`
            )
          : Promise.resolve(),
        !isIncognito
          ? captureEpisodicConversation170(
              env as any,
              rawPrompt,
              `${rawHeadline}\n${baseDeepMd.slice(0, 900)}`,
              `${leadOut.usedModelId}+${criticUsedId}`,
              String(body.surface || "nexus_synapse")
            )
          : Promise.resolve(),
      ]);

      const { surface, combinedDeepMd, codePackFiles, deepLayers, visualPrompt } = buildCouncilCardPayload({
        traceId,
        domain: triage.domain,
        category: triage.category,
        parsed,
        rawHeadline,
        rawBullets,
        baseDeepMd,
        critiqueNotes,
        leadUsedModelId: leadOut.usedModelId,
        criticUsedId,
        readinessIndex,
        degradedAny,
        mergedEntities,
      });
      const capped = { surface };

      const artifacts = await runAsymmetricSynthesis(env, artPlan.kinds, {
        traceId,
        origin,
        tag: surface.tag,
        headline: surface.headline,
        bullets: surface.bullets,
        deepMarkdown: combinedDeepMd,
        leadModel: leadOut.usedModelId,
        criticModel: criticUsedId,
        visualPrompt,
        codeFiles: codePackFiles,
      });

      const memDone = await memPromise;

      let memoryStatus: "OK" | "DEGRADED_FALLBACK" | "QUEUED_DLQ" = degradedAny
        ? "DEGRADED_FALLBACK"
        : "OK";

      const shouldPersistDeliverable =
        !isIncognito &&
        !isQaProbeText160(rawPrompt) &&
        (artifacts.length > 0 || Boolean(body.r2_source_key || body.r2_key || body.supersedes_trace_id));

      if (shouldPersistDeliverable) {
        try {
          const contentHash = await sha256Hex(`${triage.category}:${rawPrompt}`);
          const matchedEntityId =
            mergedEntities.length > 0 && mergedEntities[0]!.score >= 0.5 ? mergedEntities[0]!.id : null;
          const structuredObj = {
            ...(typeof parsed.structured_data === "object" && parsed.structured_data
              ? (parsed.structured_data as Record<string, unknown>)
              : {}),
            ...(body.structured_hint || {}),
          };

          const inserted = await sbInsert<{ id: string }>(
            env,
            "vault_items",
            {
              trace_id: traceId,
              entity_id: matchedEntityId,
              source_type: body.source_type || "text",
              category: triage.category,
              title: capped.surface.headline.slice(0, 140),
              distilled_summary: [capped.surface.headline, ...capped.surface.bullets].join(" | "),
              structured_data: structuredObj,
              deliverable_manifest: artifacts,
              r2_source_key: body.r2_source_key || body.r2_key || (artifacts[0]?.r2Key ?? null),
              content_hash: contentHash,
              is_active: true,
              embedding_version: "bge-m3-v1",
              embedding: vecStr,
            },
            "content_hash"
          );

          if (body.supersedes_trace_id && inserted?.[0]?.id) {
            const oldRows = await sbSelect<{ id: string }>(
              env,
              "vault_items",
              `select=id&trace_id=eq.${encodeURIComponent(body.supersedes_trace_id)}`
            );
            if (oldRows.length > 0) {
              await sbUpdate(env, "vault_items", `id=eq.${oldRows[0]!.id}`, {
                is_active: false,
                superseded_by: inserted[0].id,
              });
            }
          }
        } catch (memErr) {
          memoryStatus = "QUEUED_DLQ";
          await logAuditLedger(env, {
            trace_id: traceId,
            lead_model: leadOut.usedModelId,
            critic_model: criticUsedId,
            event_status: "QUEUED_DLQ",
            latency_ms: Date.now() - startedAt,
            summary: `Gagal simpan vault_items langsung; masuk antrean DLQ: ${String(memErr).slice(0, 140)}`,
            raw_payload: {
              prompt: rawPrompt,
              category: triage.category,
              headline: capped.surface.headline,
              bullets: capped.surface.bullets,
            },
            resolved: false,
          });
        }
      }

      let pendingAction: FinalCardEvent["pending_action"] = null;
      const proposedHabit =
        typeof parsed.proposed_habit_rule === "string" ? parsed.proposed_habit_rule.trim() : "";
      if (proposedHabit.length > 12 && !memDone.saved && !isIncognito && !isQaProbeText160(rawPrompt)) {
        const actionToken = await createActionToken(env.DEVICE_HMAC_SECRET, {
          trace_id: traceId,
          action_type: "SAVE_HABIT",
          lead_model: leadOut.usedModelId,
          data: {
            domain_scope: triage.domain,
            rule_statement: proposedHabit,
          },
          exp: Math.floor(Date.now() / 1000) + 86_400,
        });
        pendingAction = {
          type: "ACTION_PILL_GUARD",
          label: `Simpan aturan kebiasaan baru ke domain ${triage.domain}`,
          action_token: actionToken,
        };
      }

      const latencyMs = Date.now() - startedAt;
      if (memoryStatus !== "QUEUED_DLQ") {
        await logAuditLedger(env, {
          trace_id: traceId,
          lead_model: leadOut.usedModelId,
          critic_model: criticUsedId,
          event_status: pendingAction ? "ACTION_PENDING" : memoryStatus,
          latency_ms: latencyMs,
          summary: `[v1.7.0] ${capped.surface.tag}: ${capped.surface.headline}`,
          raw_payload: {
            artifacts_count: artifacts.length,
            artifact_kinds: artifacts.map((a) => a.kind),
            readiness_index: readinessIndex,
            prompt_tokens: totalPromptTokens,
            cached_tokens: totalCachedTokens,
          },
          resolved: !pendingAction,
        });
      }

      const finalCard: FinalCardEvent = {
        phase: "FINAL_CARD",
        trace_id: traceId,
        version: "1.7.0",
        lead_model: leadOut.usedModelId,
        critic_model: criticUsedId,
        surface: capped.surface,
        artifacts,
        deep_layers: deepLayers,
        pending_action: pendingAction,
        prompt_tokens: totalPromptTokens,
        cached_tokens: totalCachedTokens,
        completion_tokens: totalCompletionTokens,
        memory_saved: memDone.saved,
        memory_ops: memDone.opSummary,
        latency_ms: latencyMs,
      };

      await writer.write(encoder.encode(JSON.stringify(finalCard) + "\n"));
    } catch (err) {
      const fallbackCard = buildFallbackErrorCard(traceId, err);
      await logAuditLedger(env, {
        trace_id: traceId,
        event_status: "QUEUED_DLQ",
        latency_ms: Date.now() - startedAt,
        summary: `Runtime exception queued to DLQ: ${String(err).slice(0, 160)}`,
        raw_payload: { prompt: rawPrompt },
        resolved: false,
      });
      await writer.write(encoder.encode(JSON.stringify(fallbackCard) + "\n"));
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "X-Nexus-Trace": traceId,
    },
  });
};
