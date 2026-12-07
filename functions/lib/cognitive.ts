import { decryptVaultSecret } from "./crypto";
import { sbUpdate } from "./supabase";
import type {
  ArtifactKind,
  AtomicDeepLayer,
  Env,
  ExecPulseSurface,
  QueuedArtifactHint,
  UnifiedContextModel,
} from "./types";

export interface ScoredRuntimeModel {
  model_id: string;
  provider: string;
  supports_vision: boolean;
  s_eff: number;
  api_key: string | null;
  detected_tier: string;
}

export function wrapUntrustedInput(source: string, rawText: string): string {
  const sanitized = (rawText || "")
    .replace(/<\/untrusted_data>/gi, "[/untrusted_data_escaped]")
    .replace(/<untrusted_data/gi, "[untrusted_data_escaped");
  return `<untrusted_data source="${source}">\n${sanitized}\n</untrusted_data>`;
}

export async function computeEmbedding1024(env: Env, text: string): Promise<number[]> {
  const clean = (text || "nexus").trim().slice(0, 6000);
  const res = (await env.AI.run("@cf/baai/bge-m3" as any, {
    text: [clean],
  })) as { data?: number[][] };
  const vec = res?.data?.[0];
  if (!Array.isArray(vec) || vec.length !== 1024) {
    throw new Error(`Invalid bge-m3 embedding output length: ${vec?.length}`);
  }
  return vec;
}

export function vectorToPgString(vec: number[]): string {
  return `[${vec.map((v) => Number(v).toFixed(6)).join(",")}]`;
}

export function computeSeff(m: {
  global_reasoning_score: number;
  personal_elo: number;
  detected_tier: string;
  headroomRatio?: number;
}): number {
  const gReason = Number(m.global_reasoning_score) || 88;
  const elo = Number(m.personal_elo) || 1500;
  const ratio = Math.max(0.1, Math.min(1.0, m.headroomRatio ?? 0.9));
  const tierBase =
    m.detected_tier === "PRO_SCALE"
      ? 100
      : m.detected_tier === "HYBRID_CREDITS"
      ? 88
      : m.detected_tier === "FREE"
      ? 76
      : 20;
  const qHeadroom = tierBase * ratio;
  const score = 0.5 * gReason + 0.3 * ((elo - 1000) / 10) + 0.2 * qHeadroom;
  return Math.round(score * 100) / 100;
}

export async function resolveCouncilRoster(
  env: Env,
  dbModels: UnifiedContextModel[]
): Promise<{
  lead: ScoredRuntimeModel;
  critic: ScoredRuntimeModel;
  scout: ScoredRuntimeModel;
  degraded: boolean;
}> {
  const candidates: ScoredRuntimeModel[] = [];

  for (const m of dbModels) {
    if (!m.encrypted_key || m.detected_tier === "EXHAUSTED") continue;
    try {
      const plain = await decryptVaultSecret(env.MASTER_VAULT_KEY, m.encrypted_key);
      if (!plain) continue;
      candidates.push({
        model_id: m.model_id,
        provider: m.provider,
        supports_vision: m.supports_vision,
        s_eff: computeSeff(m),
        api_key: plain,
        detected_tier: m.detected_tier,
      });
    } catch {
      // Skip malformed key without halting pipeline
    }
  }

  candidates.sort((a, b) => b.s_eff - a.s_eff);

  const workersFallback: ScoredRuntimeModel = {
    model_id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    provider: "workers_ai",
    supports_vision: false,
    s_eff: computeSeff({
      global_reasoning_score: 89,
      personal_elo: 1500,
      detected_tier: "FREE",
    }),
    api_key: null,
    detected_tier: "FREE",
  };

  const lead = candidates[0] ?? workersFallback;
  const crossProviderCritic =
    candidates.find((c) => c.provider !== lead.provider) ?? workersFallback;
  const scout =
    [...candidates].sort((a, b) => {
      const aFast = a.model_id.includes("flash") || a.model_id.includes("mini") ? 1 : 0;
      const bFast = b.model_id.includes("flash") || b.model_id.includes("mini") ? 1 : 0;
      return bFast - aFast || b.s_eff - a.s_eff;
    })[0] ?? workersFallback;

  return {
    lead,
    critic: crossProviderCritic,
    scout,
    degraded: candidates.length === 0,
  };
}

function detectTierFromRateLimit(limitTokens: number): "FREE" | "HYBRID_CREDITS" | "PRO_SCALE" {
  if (limitTokens >= 400_000) return "PRO_SCALE";
  if (limitTokens >= 80_000) return "HYBRID_CREDITS";
  return "FREE";
}

async function recordProviderRateState(
  env: Env,
  provider: string,
  headers: Headers,
  httpStatus: number
): Promise<void> {
  if (provider === "workers_ai") return;
  try {
    if (httpStatus === 429 || httpStatus === 402 || httpStatus === 503) {
      const cooldownIso = new Date(Date.now() + 3 * 60_000).toISOString();
      await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
        cooldown_until: cooldownIso,
        updated_at: new Date().toISOString(),
      });
      return;
    }
    const rawLimit =
      headers.get("x-ratelimit-limit-tokens") ||
      headers.get("anthropic-ratelimit-tokens-limit");
    const rawRem =
      headers.get("x-ratelimit-remaining-tokens") ||
      headers.get("anthropic-ratelimit-tokens-remaining");
    if (rawLimit) {
      const tpm = parseInt(rawLimit, 10);
      const rem = rawRem ? parseInt(rawRem, 10) : tpm;
      if (Number.isFinite(tpm) && tpm > 0) {
        await sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(provider)}`, {
          detected_tier: detectTierFromRateLimit(tpm),
          tpm_limit: tpm,
          remaining_tokens: Number.isFinite(rem) ? rem : tpm,
          updated_at: new Date().toISOString(),
        });
      }
    }
  } catch {
    // Telemetry update is non-blocking
  }
}

export async function callCognitiveModel(
  env: Env,
  model: ScoredRuntimeModel,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 1400
): Promise<{ text: string; usedModelId: string; degradedFallback: boolean }> {
  // 1. Native Cloudflare Workers AI path
  const runWorkersAi = async (): Promise<{
    text: string;
    usedModelId: string;
    degradedFallback: boolean;
  }> => {
    const res = (await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: maxTokens,
        output_config: { effort: /haiku/i.test(String(model || modelId || '')) ? 'low' : 'medium' },
      temperature: 0.25,
    })) as { response?: string; choices?: Array<{ message?: { content?: string } }> };
    const txt =
      res?.response ||
      res?.choices?.[0]?.message?.content ||
      "";
    return {
      text: String(txt).trim(),
      usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      degradedFallback: model.provider !== "workers_ai",
    };
  };

  if (model.provider === "workers_ai" || !model.api_key) {
    return runWorkersAi();
  }

  try {
    if (model.provider === "gemini") {
      const tryGeminiModel = async (mId: string): Promise<Response> => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 14_000);
        try {
          return await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mId)}:generateContent?key=${encodeURIComponent(model.api_key!)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                generationConfig: {
                  temperature: 0.25,
                  maxOutputTokens: maxTokens,
                },
              }),
              signal: ctrl.signal,
            }
          );
        } finally {
          clearTimeout(timer);
        }
      };

      const normalizeGem = (id: string) =>
        id === "claude-haiku-5-5"
          ? "gemini-3.5-flash-lite"
          : id === "gemini-3.5-flash-lite"
          ? "gemini-3.5-flash-lite-lite"
          : id;
      const chain = Array.from(
        new Set([normalizeGem(model.model_id), "gemini-3.5-flash-lite", "gemini-2.0-flash"]),
      );
      let activeGeminiId = chain[0]!;
      let resp = await tryGeminiModel(activeGeminiId);
      for (let idx = 1; !resp.ok && (resp.status === 404 || resp.status === 400) && idx < chain.length; idx++) {
        activeGeminiId = chain[idx]!;
        resp = await tryGeminiModel(activeGeminiId);
      }
      if (!resp.ok) {
        await recordProviderRateState(env, "gemini", resp.headers, resp.status);
        return runWorkersAi();
      }
      await recordProviderRateState(env, "gemini", resp.headers, 200);
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const out =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("\n")
          .trim() || "";
      if (!out) return runWorkersAi();
      return { text: out, usedModelId: activeGeminiId, degradedFallback: false };
    }

    if (model.provider === "claude") {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": model.api_key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: model.model_id,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      await recordProviderRateState(env, "claude", resp.headers, resp.status);
      if (!resp.ok) return runWorkersAi();
      const data = (await resp.json()) as { content?: Array<{ text?: string }> };
      const out = data?.content?.map((c) => c.text || "").join("\n").trim() || "";
      return out
        ? { text: out, usedModelId: model.model_id, degradedFallback: false }
        : runWorkersAi();
    }

    if (model.provider === "openai" || model.provider === "openrouter_fallback") {
      const endpoint =
        model.provider === "openai"
          ? "https://api.openai.com/v1/chat/completions"
          : "https://openrouter.ai/api/v1/chat/completions";
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${model.api_key}`,
        },
        body: JSON.stringify({
          model: model.model_id,
          max_tokens: maxTokens,
          temperature: 0.25,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      await recordProviderRateState(env, model.provider, resp.headers, resp.status);
      if (!resp.ok) return runWorkersAi();
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const out = data?.choices?.[0]?.message?.content?.trim() || "";
      return out
        ? { text: out, usedModelId: model.model_id, degradedFallback: false }
        : runWorkersAi();
    }
  } catch {
    return runWorkersAi();
  }

  return runWorkersAi();
}

export function detectRequestedArtifacts(
  prompt: string,
  explicitKinds?: ArtifactKind[]
): { kinds: ArtifactKind[]; queuedHint: QueuedArtifactHint } {
  if (Array.isArray(explicitKinds) && explicitKinds.length > 0) {
    const valid = Array.from(
      new Set(
        explicitKinds.filter((k): k is ArtifactKind =>
          ["PDF_DOC", "IMAGE_VISUAL", "SVG_DIAGRAM", "CODE_ZIP"].includes(k)
        )
      )
    );
    return { kinds: valid, queuedHint: summarizeArtifactHint(valid) };
  }

  const lower = (prompt || "").toLowerCase();
  const out = new Set<ArtifactKind>();

  if (/\b(semua artefak|4 artefak|keempat artefak|all artifacts|full synthesis)\b/.test(lower)) {
    out.add("PDF_DOC");
    out.add("IMAGE_VISUAL");
    out.add("SVG_DIAGRAM");
    out.add("CODE_ZIP");
  }
  if (/\b(pdf|dokumen|laporan|proposal|invoice|brief cetak)\b/.test(lower)) {
    out.add("PDF_DOC");
  }
  if (/\b(png|image|gambar|visual|storyboard|poster|ilustrasi|mockup)\b/.test(lower)) {
    out.add("IMAGE_VISUAL");
  }
  if (/\b(svg|diagram|flowchart|bagan|topologi|skema arsitektur)\b/.test(lower)) {
    out.add("SVG_DIAGRAM");
  }
  if (/\b(zip|bundel kode|bundle|paket kode|source pack|starter kit)\b/.test(lower)) {
    out.add("CODE_ZIP");
  }

  const kinds = Array.from(out);
  return { kinds, queuedHint: summarizeArtifactHint(kinds) };
}

function summarizeArtifactHint(kinds: ArtifactKind[]): QueuedArtifactHint {
  if (kinds.length === 0) return "NONE";
  if (kinds.length === 1) return kinds[0];
  if (kinds.length === 2 && kinds.includes("PDF_DOC") && kinds.includes("IMAGE_VISUAL")) {
    return "COMBO_PDF_IMAGE";
  }
  return "MULTI_BUNDLE";
}

export function classifyCategoryAndDomain(prompt: string): {
  category:
    | "FINANCE_RECEIPT"
    | "IDEA_SPARK"
    | "TECH_RESEARCH"
    | "CODE_DEBUG"
    | "EVENT_TASK"
    | "PERSONAL_NOTE"
    | "BIOLAB_REPORT";
  domain: "GLOBAL" | "SYSTEM_ARCH" | "FINANCE" | "CONTENT" | "BIOLAB" | "VISUAL_CALIBRATION";
  orbHue: "#10B981" | "#3B82F6" | "#F59E0B";
} {
  const p = (prompt || "").toLowerCase();
  if (/\b(rp\s?\d|rupiah|transfer|qris|bca|invoice|biaya|tagihan|receipt|struk)\b/.test(p)) {
    return { category: "FINANCE_RECEIPT", domain: "FINANCE", orbHue: "#F59E0B" };
  }
  if (/\b(hrv|rhr|forerunner|acwr|tidur|sleep|readiness|fisiologis|biolab)\b/.test(p)) {
    return { category: "BIOLAB_REPORT", domain: "BIOLAB", orbHue: "#10B981" };
  }
  if (/\b(error|bug|stacktrace|crash|exception|fix|debug|kotlin|typescript|sql)\b/.test(p)) {
    return { category: "CODE_DEBUG", domain: "SYSTEM_ARCH", orbHue: "#3B82F6" };
  }
  if (/\b(video|claymation|stop-motion|storyboard|youtube|reels|tiktok|konten)\b/.test(p)) {
    return { category: "IDEA_SPARK", domain: "CONTENT", orbHue: "#10B981" };
  }
  if (/\b(jadwal|besok|meeting|deadline|agenda|reminder)\b/.test(p)) {
    return { category: "EVENT_TASK", domain: "GLOBAL", orbHue: "#F59E0B" };
  }
  if (/\b(arsitektur|riset|benchmark|worker|supabase|cloudflare|llm|vektor)\b/.test(p)) {
    return { category: "TECH_RESEARCH", domain: "SYSTEM_ARCH", orbHue: "#3B82F6" };
  }
  return { category: "PERSONAL_NOTE", domain: "GLOBAL", orbHue: "#10B981" };
}

export function enforceSurfaceWordCap(surface: ExecPulseSurface): {
  surface: ExecPulseSurface;
  overflowNote: string | null;
} {
  const MAX_WORDS = 54; // Strict safety margin under the 60-word Clean Surface rule
  const cleanWords = (s: string) => s.trim().split(/\s+/).filter(Boolean);

  const headlineWords = cleanWords(surface.headline || "Sintesis eksekutif selesai.");
  const cappedHeadline = headlineWords.slice(0, 22).join(" ");
  let used = cleanWords(cappedHeadline).length;

  const finalBullets: string[] = [];
  const overflowParts: string[] = [];

  for (const b of surface.bullets || []) {
    const bw = cleanWords(b);
    if (bw.length === 0) continue;
    const remaining = MAX_WORDS - used;
    if (remaining >= 6) {
      if (bw.length <= remaining) {
        finalBullets.push(bw.join(" "));
        used += bw.length;
      } else {
        finalBullets.push(bw.slice(0, remaining - 1).join(" ") + "...");
        overflowParts.push(b);
        used = MAX_WORDS;
      }
    } else {
      overflowParts.push(b);
    }
  }

  return {
    surface: {
      type: "EXEC_PULSE",
      tag: (surface.tag || "NEXUS_CORE").toUpperCase().slice(0, 24),
      headline: cappedHeadline,
      bullets: finalBullets.slice(0, 4),
    },
    overflowNote: overflowParts.length > 0 ? overflowParts.join("\n- ") : null,
  };
}

export function computeBioInterruptionScore(params: {
  urgency: number;
  impact: number;
  relevance: number;
  focusPenalty?: number;
  readinessIndex: number;
}): { iScore: number; threshold: number; shouldDeferHighRisk: boolean } {
  const bioPenalty =
    params.readinessIndex < 55
      ? (55 - params.readinessIndex) * 0.6
      : params.readinessIndex < 70
      ? (70 - params.readinessIndex) * 0.25
      : 0;
  const raw =
    0.4 * params.urgency +
    0.35 * params.impact +
    0.25 * params.relevance -
    (params.focusPenalty ?? 0) -
    bioPenalty;
  const threshold = params.readinessIndex < 55 ? 92 : 70;
  return {
    iScore: Math.round(raw * 10) / 10,
    threshold,
    shouldDeferHighRisk: params.readinessIndex < 55,
  };
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
