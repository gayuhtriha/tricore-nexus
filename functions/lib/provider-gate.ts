/**
 * WO-3.2 & WO-3.5 | C1, C2 — Single Privacy Gate for ALL Outbound AI Provider HTTP Calls
 * No other module in functions/ or cron-worker/ may call fetch() against AI provider APIs.
 */
import { logSwallowed } from "./engine/log-swallowed";
import {
  evaluatePrivacyPolicy,
  type DataClass,
  type PrivacyPolicyDecision,
  type ProviderName,
} from "./privacy-policy";

export type PrivacyGateMode = "enforce" | "log-only";

export interface ProviderGateRequest {
  dataClass: DataClass;
  provider: ProviderName | string;
  explicitTier?: string | null;
  modelId?: string;
  hasInlineImage?: boolean;
  purpose?: string;
}

export class PrivacyGateError extends Error {
  public readonly decision: PrivacyPolicyDecision;
  constructor(decision: PrivacyPolicyDecision) {
    super(`PRIVACY_GATE_BLOCKED:${decision.reason}`);
    this.name = "PrivacyGateError";
    this.decision = decision;
  }
}

export function getPrivacyGateMode(env?: { PRIVACY_GATE_MODE?: string }): PrivacyGateMode {
  const raw = String(env?.PRIVACY_GATE_MODE ?? "").trim().toLowerCase();
  if (raw === "log-only" || raw === "log_only" || raw === "shadow") {
    return "log-only";
  }
  return "enforce";
}

function logPrivacyViolation(
  mode: PrivacyGateMode,
  decision: PrivacyPolicyDecision,
  purpose?: string
): void {
  try {
    console.warn(
      JSON.stringify({
        level: "warn",
        event: "privacy_gate_violation",
        mode,
        data_class: decision.dataClass,
        provider: decision.provider,
        provider_tier: decision.providerTier,
        reason: decision.reason,
        purpose: purpose || "llm_call",
        ts: new Date().toISOString(),
      })
    );
  } catch {
    // Non-fatal logging guard
  }
}

/**
 * Evaluates and enforces the privacy policy before any provider call.
 * Throws PrivacyGateError in "enforce" mode (default); logs structured metadata
 * (zero sensitive text) in "log-only" mode.
 */
export function assertProviderAllowed(
  req: ProviderGateRequest,
  provider?: ProviderName | string,
  env?: { PRIVACY_GATE_MODE?: string }
): PrivacyPolicyDecision {
  const targetProvider = provider ?? req.provider;
  const decision = evaluatePrivacyPolicy({
    dataClass: req.dataClass,
    provider: targetProvider,
    explicitTier: req.explicitTier,
  });

  if (!decision.allowed) {
    const mode = getPrivacyGateMode(env);
    logPrivacyViolation(mode, decision, req.purpose);
    if (mode === "enforce") {
      throw new PrivacyGateError(decision);
    }
  }
  return decision;
}

// ============================================================================
// PRIVATE HTTP TRANSPORT — The ONLY place allowed to fetch AI provider endpoints
// ============================================================================

const PROVIDER_URLS = {
  claude: "https://api.anthropic.com/v1/messages",
  openai: "https://api.openai.com/v1/chat/completions",
  openrouter_fallback: "https://openrouter.ai/api/v1/chat/completions",
} as const;

function buildGeminiEndpoint(modelId: string, stream: boolean): string {
  const safeId = encodeURIComponent(modelId);
  return stream
    ? `https://generativelanguage.googleapis.com/v1beta/models/${safeId}:streamGenerateContent?alt=sse`
    : `https://generativelanguage.googleapis.com/v1beta/models/${safeId}:generateContent`;
}

async function doProviderFetch(
  url: string,
  init: RequestInit
): Promise<Response> {
  return fetch(url, init);
}

export interface GatedProviderHttpParams {
  env?: { PRIVACY_GATE_MODE?: string };
  dataClass: DataClass;
  provider: "claude" | "openai" | "gemini" | "openrouter_fallback";
  explicitTier?: string | null;
  apiKey: string;
  modelId: string;
  body: Record<string, unknown>;
  stream?: boolean;
  hasInlineImage?: boolean;
  signal?: AbortSignal;
  purpose?: string;
}

/**
 * Single gated entrypoint for all outbound AI provider HTTP calls.
 * Always executes assertProviderAllowed() before sending any network request.
 */
export async function callGatedProviderHttp(
  params: GatedProviderHttpParams
): Promise<Response> {
  assertProviderAllowed(
    {
      dataClass: params.dataClass,
      provider: params.provider,
      explicitTier: params.explicitTier,
      modelId: params.modelId,
      hasInlineImage: params.hasInlineImage,
      purpose: params.purpose,
    },
    params.provider,
    params.env
  );

  if (params.provider === "claude") {
    return doProviderFetch(PROVIDER_URLS.claude, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": params.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(params.body),
      signal: params.signal,
    });
  }

  if (params.provider === "openai" || params.provider === "openrouter_fallback") {
    const url =
      params.provider === "openai" ? PROVIDER_URLS.openai : PROVIDER_URLS.openrouter_fallback;
    return doProviderFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify(params.body),
      signal: params.signal,
    });
  }

  // Gemini
  const url = buildGeminiEndpoint(params.modelId, Boolean(params.stream));
  return doProviderFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify(params.body),
    signal: params.signal,
  });
}

/**
 * WO-3.6: Safe Workers AI fallback wrapper with structured error handling
 * so a transient edge AI failure never causes an unhandled crash.
 */
export async function safeWorkersAiRun(
  env: { AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> } },
  payload: Record<string, unknown>,
  contextLabel: string,
  modelId = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
): Promise<{ ok: boolean; text: string; error?: string }> {
  if (!env?.AI) {
    return { ok: false, text: "", error: "WORKERS_AI_BINDING_MISSING" };
  }
  try {
    const res = (await env.AI.run(modelId, payload)) as {
      response?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = String(res?.response ?? res?.choices?.[0]?.message?.content ?? "").trim();
    if (!text) return { ok: false, text: "", error: "WORKERS_AI_EMPTY_RESPONSE" };
    return { ok: true, text };
  } catch (err) {
    logSwallowed(`workers_ai:${contextLabel}`, err);
    return { ok: false, text: "", error: "WORKERS_AI_FAILED" };
  }
}
