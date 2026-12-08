export interface Env {
  AI: Ai;
  NEXUS_KV: KVNamespace;
  VAULT_R2: R2Bucket;

  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  DEVICE_HMAC_SECRET: string;
  MASTER_VAULT_KEY: string;
  BIOLAB_SYNC_TOKEN: string;

  CLOUDFLARE_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  PROJECT_SLUG?: string;
  GITHUB_DISPATCH_TOKEN?: string;
  GITHUB_BIOLAB_REPO?: string;
}

export interface NexusRequestData {
  [key: string]: unknown;
  rawBody: string;
  authMode: "HMAC" | "BIOLAB_TOKEN" | "SIGNED_URL" | "OPTIONS";
  verifiedTimestamp?: number;
}

export type SpecialistModelId =
  | "gemini-3.5-flash-lite"
  | "claude-haiku-5-5"
  | "gpt-6-luna"
  | "claude-sonnet-5-5"
  | "gpt-6.2-sol";

export type PlannedRoutingTier =
  | "TIER_0_GEMINI_FREE"
  | "TIER_1A_HAIKU_VOICE_NARRATIVE"
  | "TIER_1B_LUNA_QUANT_JSON"
  | "TIER_1_5_MICRO_COUNCIL"
  | "TIER_2_HEAVY_COUNCIL";

export type ChatSurfaceKind =
  | "nexus_synapse"
  | "gayuh_health"
  | "biolab"
  | "android"
  | "android_home_wawasan"
  | "web_pc"
  | "incognito_zero_pii"
  | "voice"
  | "http";

export interface WalletTelemetryV14 {
  anthropic_budget_usd: number;
  anthropic_spent_usd: number;
  anthropic_remaining_usd: number;
  openai_budget_usd: number;
  openai_spent_usd: number;
  openai_remaining_usd: number;
  gemini_free_turns: number;
  total_prompt_tokens: number;
  total_cached_tokens: number;
  total_completion_tokens: number;
  overall_cache_hit_pct: number;
  heavy_council_today: number;
  micro_council_today: number;
  updated_at: string;
}

export interface CrossSurfaceTurnItem {
  seq_id: number;
  role: "user" | "assistant";
  content: string;
  model: string;
  tier: string;
  surface: string;
  created_at: string;
}

export type ArtifactKind = "PDF_DOC" | "IMAGE_VISUAL" | "SVG_DIAGRAM" | "CODE_ZIP";

export type QueuedArtifactHint =
  | "NONE"
  | "PDF_DOC"
  | "IMAGE_VISUAL"
  | "SVG_DIAGRAM"
  | "CODE_ZIP"
  | "COMBO_PDF_IMAGE"
  | "MULTI_BUNDLE";

export interface ArtifactDescriptor {
  kind: ArtifactKind;
  fileName: string;
  mimeType: string;
  r2Key: string;
  downloadUrl: string;
  sizeKb: number;
  sizeBytes: number;
}

export interface ExecPulseSurface {
  type: "EXEC_PULSE";
  tag: string;
  headline: string;
  bullets: string[];
}

export type AtomicDeepLayer =
  | {
      type: "METRIC_BENTO";
      items: Array<{ label: string; value: string; tone: "ok" | "warn" | "info" }>;
    }
  | {
      type: "DIFF_MATRIX";
      headers: string[];
      rows: string[][];
    }
  | {
      type: "COPY_DECK";
      label: string;
      content: string;
    }
  | {
      type: "DEEP_ACCORDION";
      title: string;
      markdown: string;
    }
  | {
      type: "TIMELINE_TRACK";
      events: Array<{ step: string; detail: string; status: "done" | "next" }>;
    }
  | {
      type: "ENTITY_DISAMBIGUATION";
      prompt: string;
      candidates: Array<{ slug: string; entity_type: string; score: number }>;
    };

export interface ActionPillGuard {
  type: "ACTION_PILL_GUARD";
  label: string;
  action_token: string;
}

export interface FastAckEvent {
  phase: "FAST_ACK";
  trace_id: string;
  orb_hue: "#10B981" | "#3B82F6" | "#F59E0B";
  headline: string;
  artifact_queued: QueuedArtifactHint;
  readiness_index?: number;
  lead_model?: string;
}

export interface FinalCardEvent {
  phase: "FINAL_CARD";
  trace_id: string;
  lead_model: string;
  critic_model: string;
  surface: ExecPulseSurface;
  artifacts: ArtifactDescriptor[];
  deep_layers: AtomicDeepLayer[];
  pending_action?: ActionPillGuard | null;
  prompt_tokens?: number;
  cached_tokens?: number;
  completion_tokens?: number;
}

export interface UnifiedContextModel {
  model_id: string;
  provider: "gemini" | "claude" | "openai" | "openrouter_fallback";
  supports_vision: boolean;
  global_reasoning_score: number;
  global_speed_score: number;
  personal_elo: number;
  detected_tier: "FREE" | "HYBRID_CREDITS" | "PRO_SCALE" | "EXHAUSTED";
  encrypted_key: string | null;
}

export interface UnifiedContextResponse {
  bio: {
    metric_date: string;
    device_profile: string;
    hrv_overnight_ms?: number;
    hrv_status?: string;
    rhr_bpm?: number;
    recovery_sleep_score?: number;
    training_load_acwr?: number;
    readiness_index: number;
    clinical_flags?: string[];
  } | null;
  models: UnifiedContextModel[];
  entities: Array<{
    id: string;
    entity_slug: string;
    entity_type: string;
    architecture_map: string;
    score: number;
  }>;
  memories: Array<{
    id: string;
    category: string;
    title: string;
    distilled_summary: string;
    structured_data: Record<string, unknown>;
    deliverable_manifest: unknown[];
    similarity: number;
  }>;
  axioms: Array<{
    abstract_pattern_name: string;
    domain_agnostic_rule: string;
    boundary_conditions: string;
  }>;
  habits: Array<{
    domain_scope: string;
    rule_statement: string;
  }>;
}

export type BiolabSemanticTone = "recovery" | "sleep" | "sport" | "context" | "alert";

export type BiolabVisualBlock =
  | {
      type: "CORRELATION_BARS";
      title: string;
      sample_label?: string;
      items: Array<{
        label: string;
        r_value: string;
        pct: number;
        positive: boolean;
        note: string;
      }>;
    }
  | {
      type: "COMPARISON_TABLE";
      title?: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: "TREND_SERIES";
      title: string;
      unit: string;
      baseline_low?: number;
      baseline_high?: number;
      delta_badge?: string;
      points: Array<{ label: string; value: number }>;
    }
  | {
      type: "KPI_GRID";
      items: Array<{
        label: string;
        value: string;
        sub?: string;
        tone: BiolabSemanticTone;
      }>;
    };

export type BiolabLiveClientFrame =
  | { type: "PING"; client_ts?: number }
  | { type: "BARGE_IN"; turn_id?: string }
  | { type: "RESET_HISTORY" }
  | {
      type: "CONTEXT_SYNC";
      segment?: string;
      surface?: string;
      preferred_model?: string;
      unhinged?: boolean;
      local_sqlite_digest?: Record<string, unknown>;
      android_sensors?: Record<string, unknown>;
    }
  | {
      type: "ASK";
      turn_id?: string;
      text?: string;
      question?: string;
      prompt?: string;
      source?: "voice" | "text";
      surface?: string;
      segment?: string;
      preferred_model?: string;
      model_id?: string;
      unhinged?: boolean;
      free_conversation?: boolean;
      suppress_logger?: boolean;
      deep_council?: boolean;
      extra_context?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
    };

export type BiolabLiveServerFrame =
  | {
      type: "SESSION_READY";
      session_id: string;
      protocol: string;
      direct_mode: true;
      readiness_index: number;
      biolab_metric_date: string | null;
      council: { lead: string; critic: string; scout: string };
    }
  | { type: "PONG"; client_ts: number | null; server_ts: number }
  | { type: "CONTEXT_ACK"; updated_at: number; segment: string }
  | { type: "HISTORY_CLEARED"; server_ts: number }
  | { type: "INTERRUPTED"; turn_id: string | null; server_ts: number }
  | {
      type: "TURN_ACK";
      turn_id: string;
      trace_id: string;
      stream_model: string;
      routed_tier?: PlannedRoutingTier;
      zero_pii_firewall?: boolean;
      server_ts: number;
    }
  | {
      type: "MODEL_SWITCHED";
      turn_id: string;
      active_model: string;
    }
  | {
      type: "TOKEN_DELTA";
      turn_id: string;
      delta: string;
      clean_snapshot?: string;
    }
  | {
      type: "TTS_SENTENCE";
      turn_id: string;
      seq: number;
      sentence: string;
    }
  | {
      type: "TURN_DONE";
      turn_id: string;
      trace_id: string;
      answer: string;
      tts_summary: string;
      lead_model: string;
      critic_model?: string;
      scout_model?: string | null;
      routed_tier?: PlannedRoutingTier;
      zero_pii_firewall?: boolean;
      verified?: boolean;
      critic_adjusted?: boolean;
      tone?: BiolabSemanticTone;
      badge?: string;
      visual_block?: BiolabVisualBlock | null;
      follow_ups?: string[];
      prompt_tokens?: number;
      cached_tokens?: number;
      cache_write_tokens?: number;
      completion_tokens?: number;
      turn_cost_usd?: number;
      latency_ms?: number;
    }
  | {
      type: "ERROR";
      turn_id?: string | null;
      code: string;
      message: string;
    };
