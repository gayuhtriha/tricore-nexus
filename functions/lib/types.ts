export interface Env {
  AI: Ai;
  NEXUS_KV: KVNamespace;
  VAULT_R2: R2Bucket;

  // Secrets configured in Cloudflare Pages & Cron Worker
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  DEVICE_HMAC_SECRET: string;
  MASTER_VAULT_KEY: string;
  BIOLAB_SYNC_TOKEN: string;

  // Optional S3 R2 Presign credentials (automatic HMAC R2 proxy fallback when empty)
  CLOUDFLARE_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  PROJECT_SLUG?: string;
  GITHUB_DISPATCH_TOKEN?: string;
  GITHUB_BIOLAB_REPO?: string;
  PRIVACY_GATE_MODE?: string;
}

export interface NexusRequestData {
  [key: string]: unknown;
  rawBody: string;
  authMode: "HMAC" | "BIOLAB_TOKEN" | "SIGNED_URL" | "OPTIONS";
  authVersion?: string;
  authSubject?: string;
  tokenScopes?: string[];
  verifiedTimestamp?: number;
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
}

export interface FinalCardEvent {
  phase: "FINAL_CARD";
  trace_id: string;
  version?: string;
  lead_model: string;
  critic_model: string;
  surface: ExecPulseSurface;
  artifacts: ArtifactDescriptor[];
  deep_layers: AtomicDeepLayer[];
  pending_action?: ActionPillGuard | null;
  prompt_tokens?: number;
  cached_tokens?: number;
  completion_tokens?: number;
  memory_saved?: boolean;
  memory_ops?: string[];
  latency_ms?: number;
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
