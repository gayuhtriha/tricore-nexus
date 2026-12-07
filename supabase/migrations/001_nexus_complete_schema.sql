-- Ekstensi Wajib
create extension if not exists vector;
create extension if not exists pgcrypto;

-- 1. Kapsul Identitas Inti (Disinkronkan ke Cloudflare KV)
create table if not exists public.core_dna_capsule (
  id integer primary key default 1 check (id = 1),
  updated_at timestamptz not null default now(),
  dna_markdown text not null default 'Gaya eksekutif super ringkas (<60 kata di permukaan, detail teknis di lipatan). Utamakan modularitas, zero-maintenance jangka panjang, efisiensi free-tier, dan kemandirian penuh dari vendor lock-in.',
  version integer not null default 1
);
insert into public.core_dna_capsule (id) values (1) on conflict do nothing;

-- 2. Brankas Kunci Vendor (1 Kunci Resmi per Provider + Fallback Patuh ToS)
create table if not exists public.provider_vault (
  provider text primary key check (provider in ('gemini', 'claude', 'openai', 'openrouter_fallback')),
  plain_key_input text, -- Diisi via Web Vault/Android; dienkripsi ke encrypted_key (AES-256-GCM) & dikosongkan otomatis
  encrypted_key text,
  detected_tier text not null default 'FREE' check (detected_tier in ('FREE', 'HYBRID_CREDITS', 'PRO_SCALE', 'EXHAUSTED')),
  tpm_limit integer not null default 32000,
  remaining_tokens integer not null default 32000,
  cooldown_until timestamptz,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.provider_vault (provider, detected_tier) values
  ('gemini', 'FREE'),
  ('claude', 'HYBRID_CREDITS'),
  ('openai', 'HYBRID_CREDITS'),
  ('openrouter_fallback', 'FREE')
on conflict (provider) do nothing;

-- 3. Katalog Model Dinamis (Zero-Hardcode Model ID)
create table if not exists public.frontier_models (
  model_id text primary key,
  provider text not null references public.provider_vault(provider) on delete cascade,
  supports_vision boolean not null default false,
  min_tier text not null default 'FREE',
  global_reasoning_score numeric(5,2) not null default 88.00,
  global_speed_score numeric(5,2) not null default 88.00,
  personal_elo numeric(7,2) not null default 1500.00,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.frontier_models (model_id, provider, supports_vision, min_tier, global_reasoning_score, global_speed_score) values
  ('gemini-3.5-flash-lite', 'gemini', true, 'FREE', 90.00, 96.00),
  ('claude-sonnet-5-5', 'gemini', true, 'FREE', 95.00, 84.00),
  ('claude-sonnet-5-5', 'claude', true, 'HYBRID_CREDITS', 96.00, 88.00),
  ('gpt-6-luna', 'openai', true, 'HYBRID_CREDITS', 91.00, 94.00)
on conflict (model_id) do nothing;

-- 4. Registri Entitas Multi-Proyek & Domain Hidup
create table if not exists public.context_entities (
  id uuid primary key default gen_random_uuid(),
  entity_slug text unique not null,
  entity_type text not null check (entity_type in ('APP_PROJECT', 'CONTENT_PIPELINE', 'HEALTH_DOMAIN', 'FINANCE_LEDGER', 'GENERAL')),
  hard_signatures jsonb not null default '[]'::jsonb,
  architecture_map text not null default '',
  reusable_patterns jsonb not null default '[]'::jsonb,
  last_touched_at timestamptz not null default now(),
  entity_embedding vector(1024)
);

-- 5. Indeks Potongan Kode / Dokumen Proyek
create table if not exists public.entity_file_chunks (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.context_entities(id) on delete cascade,
  file_path text not null,
  file_sha256 text not null,
  r2_raw_key text not null,
  symbol_or_section text not null,
  chunk_summary text not null,
  raw_excerpt text not null,
  is_latest boolean not null default true,
  chunk_embedding vector(1024),
  updated_at timestamptz not null default now()
);

-- 6. Brankas Utama Memori Episodik (Vektor Netral 1024-dim @cf/baai/bge-m3)
create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  trace_id text unique not null,
  created_at timestamptz not null default now(),
  entity_id uuid references public.context_entities(id),
  source_type text not null check (source_type in ('screenshot', 'text', 'voice', 'file', 'webhook')),
  category text not null check (category in (
    'FINANCE_RECEIPT', 'IDEA_SPARK', 'TECH_RESEARCH',
    'CODE_DEBUG', 'EVENT_TASK', 'PERSONAL_NOTE', 'BIOLAB_REPORT'
  )),
  title text not null,
  distilled_summary text not null,
  structured_data jsonb not null default '{}'::jsonb,
  deliverable_manifest jsonb not null default '[]'::jsonb,
  r2_source_key text,
  content_hash text unique,
  is_active boolean not null default true,
  superseded_by uuid references public.vault_items(id),
  embedding_version text not null default 'bge-m3-v1',
  embedding vector(1024)
);

-- 7. Aksioma Logika Lintas-Domain (Karantina Rule-of-Three)
create table if not exists public.universal_logic_axioms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  origin_domain text not null,
  abstract_pattern_name text not null,
  domain_agnostic_rule text not null,
  boundary_conditions text not null,
  validation_count integer not null default 1,
  promoted_global boolean generated always as (validation_count >= 3) stored,
  axiom_embedding vector(1024)
);

-- 8. Aturan Kebiasaan Berbasis Domain
create table if not exists public.user_habits (
  id uuid primary key default gen_random_uuid(),
  domain_scope text not null default 'GLOBAL' check (domain_scope in ('GLOBAL', 'SYSTEM_ARCH', 'FINANCE', 'CONTENT', 'BIOLAB', 'VISUAL_CALIBRATION')),
  rule_statement text not null,
  confidence numeric(3,2) not null default 0.80,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 9. Metrik Harian Fisiologis BioLab
create table if not exists public.biolab_daily_metrics (
  metric_date date primary key,
  synced_at timestamptz not null default now(),
  device_profile text default 'Forerunner 965',
  hrv_overnight_ms numeric(5,1),
  hrv_status text check (hrv_status in ('BALANCED', 'UNBALANCED', 'LOW', 'POOR')),
  rhr_bpm integer,
  recovery_sleep_score integer,
  training_load_acwr numeric(4,2),
  readiness_index integer not null default 80,
  clinical_flags jsonb not null default '[]'::jsonb
);

-- 10. System Audit Ledger & Dead-Letter Queue
create table if not exists public.system_audit_ledger (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  trace_id text not null,
  lead_model text,
  critic_model text,
  event_status text not null check (event_status in ('OK', 'DEGRADED_FALLBACK', 'QUEUED_DLQ', 'ACTION_PENDING')),
  latency_ms integer,
  summary text not null,
  raw_payload jsonb,
  resolved boolean not null default true
);

-- Kunci Row-Level Security Ketat di Semua 10 Tabel (Hanya Akses via Service Role dari Cloudflare HMAC)
alter table public.core_dna_capsule enable row level security;
alter table public.provider_vault enable row level security;
alter table public.frontier_models enable row level security;
alter table public.context_entities enable row level security;
alter table public.entity_file_chunks enable row level security;
alter table public.vault_items enable row level security;
alter table public.universal_logic_axioms enable row level security;
alter table public.user_habits enable row level security;
alter table public.biolab_daily_metrics enable row level security;
alter table public.system_audit_ledger enable row level security;

-- Indeks Vektor HNSW & JSONB GIN
create index if not exists idx_vault_vec on public.vault_items using hnsw (embedding vector_cosine_ops) where is_active = true;
create index if not exists idx_entities_vec on public.context_entities using hnsw (entity_embedding vector_cosine_ops);
create index if not exists idx_chunks_vec on public.entity_file_chunks using hnsw (chunk_embedding vector_cosine_ops) where is_latest = true;
create index if not exists idx_axioms_vec on public.universal_logic_axioms using hnsw (axiom_embedding vector_cosine_ops) where promoted_global = true;
create index if not exists idx_vault_jsonb on public.vault_items using gin (structured_data);

-- RPC 1: Penarik Konteks Terpadu Satu Panggilan (<25ms)
create or replace function public.fetch_unified_context(
  q_embedding vector(1024),
  target_domain text default 'GLOBAL',
  match_limit int default 5
)
returns jsonb
language plpgsql
security definer
as $$
begin
  return jsonb_build_object(
    'bio', (select row_to_json(b) from (select * from public.biolab_daily_metrics order by metric_date desc limit 1) b),
    'models', coalesce((
      select jsonb_agg(fm) from (
        select f.model_id, f.provider, f.supports_vision, f.global_reasoning_score, f.global_speed_score, f.personal_elo, p.detected_tier, p.encrypted_key
        from public.frontier_models f
        join public.provider_vault p on p.provider = f.provider
        where f.is_active = true and p.active = true and (p.cooldown_until is null or p.cooldown_until < now())
      ) fm
    ), '[]'::jsonb),
    'entities', coalesce((
      select jsonb_agg(e) from (
        select id, entity_slug, entity_type, architecture_map, round((1 - (entity_embedding <=> q_embedding))::numeric, 3) as score
        from public.context_entities
        where entity_embedding is not null
        order by entity_embedding <=> q_embedding limit 2
      ) e
    ), '[]'::jsonb),
    'memories', coalesce((
      select jsonb_agg(m) from (
        select id, category, title, distilled_summary, structured_data, deliverable_manifest,
               round((1 - (embedding <=> q_embedding))::numeric, 3) as similarity
        from public.vault_items
        where is_active = true and embedding is not null and 1 - (embedding <=> q_embedding) > 0.70
        order by embedding <=> q_embedding limit match_limit
      ) m
    ), '[]'::jsonb),
    'axioms', coalesce((
      select jsonb_agg(ax) from (
        select abstract_pattern_name, domain_agnostic_rule, boundary_conditions
        from public.universal_logic_axioms
        where promoted_global = true and axiom_embedding is not null and 1 - (axiom_embedding <=> q_embedding) > 0.76
        order by axiom_embedding <=> q_embedding limit 2
      ) ax
    ), '[]'::jsonb),
    'habits', coalesce((
      select jsonb_agg(h) from (
        select domain_scope, rule_statement from public.user_habits
        where active = true and domain_scope in ('GLOBAL', target_domain)
        order by confidence desc limit 7
      ) h
    ), '[]'::jsonb)
  );
end;
$$;

-- RPC 2: Pembaruan Personal ELO dari Sinyal Eksplisit Murni
create or replace function public.record_explicit_feedback(
  target_model_id text,
  explicit_outcome numeric
)
returns void
language plpgsql
security definer
as $$
declare
  curr_elo numeric;
  expected numeric;
begin
  select personal_elo into curr_elo from public.frontier_models where model_id = target_model_id;
  if curr_elo is null then return; end if;
  expected := 1.0 / (1.0 + power(10.0, (1500.0 - curr_elo) / 400.0));
  update public.frontier_models
  set personal_elo = round(curr_elo + 16.0 * (explicit_outcome - expected), 2),
      updated_at = now()
  where model_id = target_model_id;
end;
$$;

-- Dec-2026 Active Gemini Frontier Model Catalog Alignment
update public.frontier_models set is_active = false where model_id in ('gemini-3.5-flash-lite', 'claude-sonnet-5-5');
insert into public.frontier_models (model_id, provider, supports_vision, min_tier, global_reasoning_score, global_speed_score, is_active) values
  ('gemini-3.5-flash-lite', 'gemini', true, 'FREE', 93.00, 97.00, true),
  ('claude-haiku-5-5', 'gemini', true, 'FREE', 96.00, 92.00, true)
on conflict (model_id) do update set is_active = true, updated_at = now();

-- Lock out anon & authenticated roles completely, grant full table/sequence/function privileges strictly to service_role
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on routines to service_role;

revoke all on all tables in schema public from anon, authenticated;
