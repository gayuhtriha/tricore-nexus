import { decryptVaultSecret } from "../crypto";
import { inferCandidateTier } from "../privacy-policy";
import { sbSelect, sbUpdate } from "../supabase";
import type { Env, UnifiedContextModel } from "../types";

export interface ScoredRuntimeModel {
  model_id: string;
  provider: string;
  supports_vision: boolean;
  s_eff: number;
  api_key: string | null;
  detected_tier: string;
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

export function sanitizeOutboundModelId170(provider: string, rawModelId: string): string {
  const m = String(rawModelId || "").trim().toLowerCase();
  if (provider === "claude") {
    if (m === "claude-sonnet-5-5" || m.includes("sonnet")) return "claude-sonnet-5-5";
    return "claude-haiku-5-5";
  }
  if (provider === "openai") {
    if (m === "gpt-6.2-sol" || m.includes("6.2") || m.includes("sol") || (m.startsWith("gpt-4") && !m.includes("mini"))) {
      return "gpt-6.2-sol";
    }
    return "gpt-6-luna";
  }
  if (provider === "gemini") {
    if (m === "gemini-2.5-flash") return "gemini-2.5-flash";
    return "gemini-2.5-flash-lite";
  }
  return rawModelId;
}

const CANONICAL_FRONTIER_SPECS: Array<{
  id: string;
  prov: "claude" | "openai" | "gemini";
  reason: number;
  elo: number;
}> = [
  { id: "claude-haiku-5-5", prov: "claude", reason: 96, elo: 1689 },
  { id: "gpt-6-luna", prov: "openai", reason: 94, elo: 1640 },
  { id: "gemini-3.5-flash-lite", prov: "gemini", reason: 93, elo: 1608 },
  { id: "gpt-6.2-sol", prov: "openai", reason: 97, elo: 1605 },
  { id: "claude-sonnet-5-5", prov: "claude", reason: 97, elo: 1603 },
];

export async function resolveCouncilRoster(
  env: Env,
  _dbModels: UnifiedContextModel[]
): Promise<{
  lead: ScoredRuntimeModel;
  critic: ScoredRuntimeModel;
  scout: ScoredRuntimeModel;
  leadFallbacks: ScoredRuntimeModel[];
  criticFallbacks: ScoredRuntimeModel[];
  degraded: boolean;
}> {
  const candidates: ScoredRuntimeModel[] = [];

  try {
    const vaultRows = await sbSelect<{
      provider: string;
      encrypted_key: string | null;
      detected_tier: string;
      tpm_limit?: number | null;
      remaining_tokens?: number | null;
      active: boolean;
      cooldown_until?: string | null;
    }>(
      env,
      "provider_vault",
      "select=provider,encrypted_key,detected_tier,tpm_limit,remaining_tokens,active,cooldown_until&active=eq.true"
    );

    const byProv = new Map<string, { plain: string; tier: string; ratio: number }>();
    for (const vr of vaultRows) {
      if (!vr.encrypted_key || vr.detected_tier === "EXHAUSTED") continue;
      if (vr.cooldown_until && Date.parse(vr.cooldown_until) > Date.now()) {
        continue;
      }
      if (vr.cooldown_until && Date.parse(vr.cooldown_until) <= Date.now()) {
        sbUpdate(env, "provider_vault", `provider=eq.${encodeURIComponent(vr.provider)}`, {
          cooldown_until: null,
          updated_at: new Date().toISOString(),
        }).catch(() => {});
      }
      try {
        const plain = await decryptVaultSecret(env.MASTER_VAULT_KEY, vr.encrypted_key);
        if (!plain) continue;
        const tpm = Number(vr.tpm_limit) || 64000;
        const rem = Number(vr.remaining_tokens) || tpm;
        const ratio = tpm > 0 ? Math.max(0.2, Math.min(1.0, rem / tpm)) : 0.9;
        byProv.set(vr.provider, {
          plain,
          tier: vr.detected_tier || "PRO_SCALE",
          ratio,
        });
      } catch {}
    }

    for (const spec of CANONICAL_FRONTIER_SPECS) {
      const p = byProv.get(spec.prov);
      if (!p) continue;
      candidates.push({
        model_id: spec.id,
        provider: spec.prov,
        supports_vision: true,
        s_eff: computeSeff({
          global_reasoning_score: spec.reason,
          personal_elo: spec.elo,
          detected_tier: p.tier,
          headroomRatio: p.ratio,
        }),
        api_key: p.plain,
        detected_tier: p.tier,
      });
    }
  } catch {}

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

  const isPaidFrontier = (c: ScoredRuntimeModel) =>
    (c.provider === "claude" || c.provider === "openai") && inferCandidateTier(c) === "PAID";
  const isTier2Model = (id: string) => id === "claude-sonnet-5-5" || id === "gpt-6.2-sol";

  const lead =
    candidates.find((c) => c.model_id === "gpt-6-luna") ??
    candidates.find((c) => isPaidFrontier(c) && c.provider === "openai") ??
    candidates.find((c) => isPaidFrontier(c) && c.provider === "claude") ??
    candidates.find((c) => c.provider === "openai") ??
    candidates.find((c) => c.provider === "claude") ??
    candidates[0] ??
    workersFallback;

  const crossProviderCritic =
    candidates.find((c) => c.provider !== lead.provider && isPaidFrontier(c) && c.model_id === "claude-haiku-5-5") ??
    candidates.find((c) => c.provider !== lead.provider && isPaidFrontier(c) && c.provider === "claude" && !isTier2Model(c.model_id)) ??
    candidates.find((c) => c.provider !== lead.provider && isPaidFrontier(c) && c.provider === "claude") ??
    candidates.find((c) => c.provider !== lead.provider && isPaidFrontier(c) && c.provider === "openai" && !isTier2Model(c.model_id)) ??
    candidates.find((c) => c.provider !== lead.provider && isPaidFrontier(c) && c.provider === "openai") ??
    candidates.find((c) => c.model_id !== lead.model_id && isPaidFrontier(c) && !isTier2Model(c.model_id)) ??
    candidates.find((c) => c.model_id !== lead.model_id && isPaidFrontier(c)) ??
    candidates.find((c) => c.provider !== lead.provider && inferCandidateTier(c) === "PAID") ??
    candidates.find((c) => c.provider !== lead.provider) ??
    workersFallback;

  const leadFallbacks = [
    ...candidates.filter((c) => c.model_id !== lead.model_id && isPaidFrontier(c) && !isTier2Model(c.model_id)),
    ...candidates.filter((c) => c.model_id !== lead.model_id && isPaidFrontier(c) && isTier2Model(c.model_id)),
  ];

  const criticPool = candidates.filter(
    (c) => c.model_id !== crossProviderCritic.model_id && c.model_id !== lead.model_id
  );
  const criticFallbacks = [
    ...criticPool.filter((c) => isPaidFrontier(c) && c.provider !== lead.provider && !isTier2Model(c.model_id)),
    ...criticPool.filter((c) => isPaidFrontier(c) && c.provider !== lead.provider && isTier2Model(c.model_id)),
    ...criticPool.filter((c) => isPaidFrontier(c) && c.provider === lead.provider && !isTier2Model(c.model_id)),
    ...criticPool.filter((c) => isPaidFrontier(c) && c.provider === lead.provider && isTier2Model(c.model_id)),
    ...criticPool.filter((c) => c.provider === "gemini"),
  ];

  const scout =
    candidates.find((c) => c.model_id === "claude-haiku-5-5") ??
    candidates.find((c) => c.model_id === "gpt-6-luna") ??
    candidates[0] ??
    workersFallback;

  return {
    lead,
    critic: crossProviderCritic,
    scout,
    leadFallbacks,
    criticFallbacks,
    degraded: candidates.length === 0,
  };
}
