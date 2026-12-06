# MASTER ARCHITECTURAL BLUEPRINT: TRI-CORE NEXUS (SOVEREIGN EXOCORTEX v1.0)
**Document Role:** Universal LLM Context Bootstrap & Deterministic Full-Stack Specification  
**System Classification:** Mobile-First Autonomous Multi-LLM Orchestrator, Cross-Domain Memory Cortex & Asymmetric Synthesis Engine  
**Target Infrastructure:** Cloudflare Pages (+ Pages Functions) + Companion Cron Worker + Cloudflare KV & R2 + Workers AI + Supabase (`PostgreSQL` + `pgvector`) + Android Native (`Kotlin` / `Jetpack Compose`)  
**Target Recurring Infrastructure Cost:** $0.00 / Month (Zero-Server, Free-Tier Optimized, Paid-Tier Elastic)

---

## 0. INSTRUKSI KONTEKS UNTUK AGENT EKSEKUTOR (SYSTEM HANDOFF DIRECTIVE)
Jika Anda (Autonomous CLI Agent / Mode Task / Coding LLM) membaca dokumen ini:
1. **Dokumen ini adalah Single Source of Truth (SSOT)** yang telah melewati 3 putaran audit *red-team* independen.
2. **Aturan Mutlak yang Dilarang Dilanggar:**
   - **Patuh ToS Vendor:** Gunakan maksimal 1 kunci resmi per vendor (`gemini`, `claude`, `openai`) ditambah *open-weight fallback* (`Workers AI` / `openrouter_fallback`). Dilarang membuat rotasi banyak akun gratis pada satu vendor yang sama.
   - **Bebas Timeout 30 Detik:** Dilarang menaruh rantai pemanggilan multi-LLM di dalam `ctx.waitUntil()`. Gunakan aliran terbuka **Two-Phase NDJSON Streaming** (`FAST_ACK` diikuti `FINAL_CARD`).
   - **Bebas Vendor Lock-In:** Seluruh vektor memori wajib memakai model netral `@cf/baai/bge-m3` (`vector(1024)`) di Workers AI, bukan embedding berpemilik salah satu vendor chat.
   - **Zero-Mock Gate:** Dilarang meninggalkan `TODO`, fungsi *stub*, atau mengklaim selesai tanpa pengujian langsung (*Live HTTP Probe*) terhadap URL publik produksi.
   - **Clean Surface UI:** Permukaan respons utama (`EXEC_PULSE`) wajib di bawah 60 kata; seluruh rincian panjang diletakkan di lipatan `deep_layers`.

---

## 1. VISI & LIMA PRINSIP ARSITEKTUR INTI

**Tri-Core Nexus** adalah *Sovereign Exocortex* pribadi yang menyatukan tiga keluarga model berbeda (**Google Gemini + Anthropic Claude + OpenAI ChatGPT** + fallback *open-weight*) menjadi satu kesadaran tunggal berlatensi rendah.

1. **Zero-Button Void UI (Clean Surface, Infinite Depth):**
   Antarmuka Android hanya berupa kanvas hitam `#07090D` dengan **Tri-Core Nexus Orb** reaktif tanpa menu navigasi atau pemilih model manual. Seluruh tampilan informasi dirender secara dinamis dari server melalui **6+1 Blok Atomik**.
2. **Stateless Brains, Sovereign Memory:**
   LLM diperlakukan murni sebagai pemroses kognitif tanpa ingatan. 100% memori episodik, indeks potongan kode proyek, buku besar Rupiah, metrik fisiologis harian, dan aturan kebiasaan tersimpan di **Supabase + Cloudflare R2 + KV** milik pemilik sistem.
3. **Two-Zone Action Gate:**
   - **Zona Hijau (Otomatis Penuh):** Klasifikasi arsip, pencatatan bukti transfer, ekstraksi fakta, dan pengindeksan berkas proyek.
   - **Zona Kuning (Konfirmasi 1-Sentuh):** Aksi keluar (webhook Telegram, komit GitHub, penjadwalan, eksekusi mutasi eksternal) wajib melalui kapsul persetujuan `ACTION_PILL_GUARD`.
4. **Asymmetric Synthesis (Input Mentah -> Artefak Matang):**
   Input tak beraturan (suara singkat, *screenshot* tanpa teks, atau potongan kode) diolah menjadi ringkasan tajam sekaligus berkas fisik siap unduh di R2 berupa **Dokumen PDF (`pdf-lib`)**, **Gambar Visual/Storyboard (`PNG`)**, **Diagram Vektor (`SVG`)**, atau **Bundel Kode Tervalidasi (`.zip`)**.
5. **Dual-Sync Encrypted Vault & Hidden Biometric Ledger:**
   Manajemen API Key dan pemantauan antrean sistem (`system_audit_ledger`) dapat diakses melalui **Obsidian Web Vault Console** di akar domain Cloudflare Pages maupun melalui gestur rahasia **ketuk 5x cepat (<1,8 detik)** pada inti Nexus Orb di Android yang dikunci sidik jari (`BiometricPrompt`).

---

## 2. TOPOLOGI SISTEM & ALIRAN DATA END-TO-END

1. **Ingress Multi-Pintu:**
   - Android Native: *Share-Sheet* (`ACTION_SEND` gambar/PDF/teks lewat `Expedited WorkManager`), *Quick Settings Tile*, tangkapan suara pada *Nexus Orb*, atau balasan notifikasi 2-arah FCM.
   - Web / Desktop: *Obsidian Web Vault Console* (`public/index.html`) dan ekspor kapsul konteks lintas-ruang kerja (`/v1/bootstrap-packet`).
2. **Pre-Flight Keamanan & Pengiriman Berkas:**
   - Setiap permintaan membawa header `X-Nexus-Timestamp` (epoch ms, ditolak HTTP 401 bila selisih >300 detik) dan `X-Nexus-Signature = hex(HMAC-SHA256(DEVICE_HMAC_SECRET, timestamp + "." + rawBody))`.
   - Berkas besar (>4 MB) tidak melewati tubuh fungsi komputasi (batas RAM 128 MB), melainkan diunggah langsung ke R2 melalui `/v1/presign-upload` (Dual-Mode: S3 Presigned URL jika kunci S3 tersedia, atau endpoint streaming bertanda tangan HMAC `/v1/r2-object` langsung ke binding `VAULT_R2`).
3. **Fase 1 — Fast Pulse (<1,5 Detik):**
   - Pages Function membaca `CORE_DNA` dan status kesiapan harian `BIOLAB_STATE` dari **Cloudflare KV** (<10 ms).
   - Input eksternal dibungkus tag `<untrusted_data>` untuk mencegah *indirect prompt injection*.
   - Model *Gatekeeper/Scout* memetakan kategori, proyek terkait, dan kebutuhan *Asymmetric Synthesis*, lalu langsung mengalirkan baris pertama NDJSON (`phase: "FAST_ACK"`).
4. **Fase 2 — Unified Context, Evidence Critique & Synthesis:**
   - Hitung vektor 1024-dimensi di Workers AI (`@cf/baai/bge-m3`), lalu panggil RPC tunggal `fetch_unified_context` di Supabase.
   - Untuk tugas kompleks/riset/arsitektur, jalankan sidang paralel lintas-vendor (**Ketua**, **Kritikus**, **Taktisi/Sensor**) dengan aturan **Evidence-Anchored Critique** (bukan *majority voting* 2 lawan 1).
   - Rakit berkas fisik (`.pdf`, `.png`, `.svg`, `.zip`) di R2 jika diminta, simpan memori aktif ke `vault_items` (menutup fakta lama yang direvisi via `superseded_by`), lalu pancarkan baris kedua NDJSON (`phase: "FINAL_CARD"`).

---

## 3. ORKESTRASI KOGNITIF, AUTO-TIER & RUMUS MERITOKRASI

### 3.1 Deteksi Tier Pasif via HTTP Headers
Sistem membaca header batas kuota setiap panggilan vendor (`x-ratelimit-limit-tokens`, `anthropic-ratelimit-tokens-limit`, dll.):
- `TPM < 80.000` -> `FREE`
- `80.000 <= TPM < 400.000` -> `HYBRID_CREDITS`
- `TPM >= 400.000` -> `PRO_SCALE`
- `HTTP 429 / 402 / 503` -> setel `cooldown_until` dan alihkan otomatis ke vendor sehat berikutnya atau ke model fallback gratis Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) sehingga sistem 100% tahan gagal meskipun kunci eksternal kosong atau habis kuota.

### 3.2 Rumus Skor Efektif Pemilihan Peran ($S_{\text{eff}}$)
$$S_{\text{eff}}(m) = 0.50 \cdot G_{\text{reason}}(m) + 0.30 \cdot \left(\frac{\text{ELO}(m) - 1000}{10}\right) + 0.20 \cdot Q_{\text{headroom}}(m)$$

- **Lead Chairman (Sang Ketua):** Model sehat dengan $S_{\text{eff}}$ tertinggi.
- **Adversarial Critic (Sang Kritikus):** Model sehat tertinggi kedua yang **wajib berbeda `provider`** dari Sang Ketua.
- **Wide-Context Scout (Sang Sensor):** Model tercepat berkapasitas multimodal untuk *triage* Fase 1.

### 3.3 Kalibrasi Personal ELO Eksplisit ($K = 16$)
Hanya menggunakan sinyal tindakan nyata yang bebas *noise*:
- $R = 1.0$: Klik tombol `[Salin]` pada `COPY_DECK`, klik `[Setuju]` pada `ACTION_PILL_GUARD`, atau unduh artefak sintesis.
- $R = 0.0$: Koreksi kategori arsip atau sanggahan eksplisit pengguna.

$$\text{ELO}_{\text{baru}} = \text{ELO}_{\text{lama}} + 16 \cdot \left(R - \frac{1}{1 + 10^{(1500 - \text{ELO}_{\text{lama}})/400}}\right)$$

---

## 4. MEMORI 3-LAPIS, DISAMBIGUASI PROYEK & BIO-COGNITIVE GOVERNOR

1. **3-Tier Memory:**
   - **L1 (Working Stream):** Konteks giliran aktif & token aksi Zona Kuning.
   - **L2 (Sovereign Vault):** `vault_items` (nominal Rupiah tersimpan di `structured_data` JSONB untuk hitungan SQL akurat) + `entity_file_chunks` (potongan simbol kode aktif).
   - **L3 (Core Identity DNA):** `core_dna_capsule` (<800 token) yang disalin ke `NEXUS_KV`.
2. **Disambiguasi Multi-Proyek Otomatis:**
   Mencocokkan *hard signatures* (`applicationId`, nama binding, skema tabel) dan kemiripan vektor `context_entities`. Bila dua entitas berselisih skor di bawah `0.15`, munculkan konfirmasi kapsul 1-sentuh.
3. **Isomorphic Logic Cortex (Karantina 3-Bukti):**
   Pola solusi teknis hanya dipromosikan menjadi aksioma lintas-domain (`promoted_global = true`) setelah `validation_count >= 3`.
4. **Bio-Cognitive Governor (`/v1/biolab-sync`):**
   Menerima metrik harian (`hrv_overnight_ms`, `hrv_status`, `rhr_bpm`, `recovery_sleep_score`, `training_load_acwr`, `readiness_index`). Rumus skor interupsi notifikasi proaktif:
   $$I_{\text{score}} = (0.40 \times \text{Urgensi}) + (0.35 \times \text{Dampak}) + (0.25 \times \text{Relevansi}) - \text{Penalti Fokus} - \text{Penalti Kelelahan BioLab}$$
   Saat `readiness_index < 55`, ambang interupsi dinaikkan ke 92 dan keputusan berisiko tinggi diberi pengingat tunda eksekusi.

---

## 5. KONTRAK SERVER-DRIVEN UI: 6+1 BLOK ATOMIK (NDJSON)

Setiap panggilan `POST /v1/nexus-stream` mengembalikan `Content-Type: application/x-ndjson` berisi 2 baris JSON berurutan:

```json
{"phase":"FAST_ACK","trace_id":"nxs_9a81f20c","orb_hue":"#10B981","headline":"Memetakan skema 200 video Tier Pro & mencetak PDF + Storyboard...","artifact_queued":"COMBO_PDF_IMAGE"}
{"phase":"FINAL_CARD","trace_id":"nxs_9a81f20c","lead_model":"gemini-2.5-pro","critic_model":"claude-sonnet-4-20250514","surface":{"type":"EXEC_PULSE","tag":"CONTENT_PIPELINE","headline":"Target 200 video Tier Pro tercapai utuh dengan menggeser 60% gerak transisi ke 2.5D Colab.","bullets":["Kualitas tekstur makro 12fps & audio EBU R128 terjaga 100%.","Beban kredit klip I2V turun 82% (fokus pada Hook 3 detik & klimaks).","Dokumen rencana PDF dan visual storyboard siap diunduh."]},"artifacts":[{"kind":"IMAGE_VISUAL","fileName":"storyboard_pro.png","mimeType":"image/png","downloadUrl":"https://.../v1/r2-object?key=...","sizeKb":380},{"kind":"PDF_DOC","fileName":"plan_pro_200.pdf","mimeType":"application/pdf","downloadUrl":"https://.../v1/r2-object?key=...","sizeKb":145}],"deep_layers":[{"type":"METRIC_BENTO","items":[{"label":"Klip I2V","value":"400 (-82%)","tone":"ok"},{"label":"Skor Kualitas","value":"97/100","tone":"ok"}]},{"type":"DIFF_MATRIX","headers":["Komponen","Ultra 450","Pro 200"],"rows":[["Gerak Transisi","Full I2V","2.5D Parallax Colab"],["Audio & 12fps","Utuh","Tetap 100% Utuh"]]},{"type":"COPY_DECK","label":"Config Pro 200 (JSON)","content":"{\"target_videos\":200,\"hero_i2v_ratio\":0.4}"},{"type":"DEEP_ACCORDION","title":"Analisis & Kritik Silang 3 Otak","markdown":"Rincian teknis lengkap..."}],"pending_action":{"type":"ACTION_PILL_GUARD","label":"Simpan aturan batch baru ke profil proyek","action_token":"signed_payload"}}
```

---

## 6. SKEMA SQL LENGKAP SUPABASE (`001_nexus_complete_schema.sql`)

```sql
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
  ('gemini-2.5-flash', 'gemini', true, 'FREE', 90.00, 96.00),
  ('gemini-2.5-pro', 'gemini', true, 'FREE', 95.00, 84.00),
  ('claude-sonnet-4-20250514', 'claude', true, 'HYBRID_CREDITS', 96.00, 88.00),
  ('gpt-4.1-mini', 'openai', true, 'HYBRID_CREDITS', 91.00, 94.00)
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
```

---

## 7. SPESIFIKASI CLOUDFLARE PAGES, FUNCTIONS & COMPANION CRON WORKER

### 7.1 Struktur Direktori Backend (`tricore-nexus`)
```text
tricore-nexus/
├── package.json                 # Dependencies: pdf-lib, fflate, aws4fetch
├── wrangler.toml                # Konfigurasi Pages bindings: AI, NEXUS_KV, VAULT_R2
├── public/
│   └── index.html               # Obsidian Web Vault & Audit Console (#07090D, HMAC-unlocked)
├── functions/
│   └── v1/
│       ├── _middleware.ts       # CORS Preflight + Verifikasi HMAC-SHA256 / Biolab Token
│       ├── nexus-stream.ts      # POST: Two-Phase NDJSON + Tri-Core Council + Asymmetric Synthesis
│       ├── presign-upload.ts    # POST: Dual-Mode Upload URL (S3 Presigned atau Signed Proxy)
│       ├── r2-object.ts         # GET/PUT: Streaming Proxy R2 bertanda tangan waktu (fallback S3)
│       ├── execute-action.ts    # POST: Eksekutor Zona Kuning + Update Personal ELO
│       ├── biolab-sync.ts       # POST: Ingest harian metrik fisiologis BioLab + Update KV
│       ├── bootstrap-packet.ts  # GET: Ekspor kapsul konteks lintas-workspace (.md / JSON)
│       └── vault-admin.ts       # GET/POST: Enkripsi AES-GCM API Key, Audit Ledger, & Habits
└── cron-worker/
    ├── wrangler.toml            # Companion Worker: crons = ["0 20 */3 * *"]
    └── index.ts                 # Anti-Pause Supabase + Auto-Encrypt plain_key_input + Sync KV + DLQ Retry
```

### 7.2 Spesifikasi Mesin Asymmetric Synthesis di Pages Functions
1. **`PDF_DOC` (`pdf-lib`):** Membangun dokumen A4 multi-halaman bersih dengan pembungkusan baris otomatis tanpa *headless browser* (pemakaian RAM di bawah 8 MB), disimpan ke `VAULT_R2` (`artifacts/*.pdf`).
2. **`IMAGE_VISUAL` (`PNG`):** Menjalankan `@cf/black-forest-labs/flux-1-schnell` di Workers AI (atau model gambar Gemini bila dikonfigurasi) dari prompt visual yang dirancang oleh otak Nexus, disimpan ke `VAULT_R2` (`artifacts/*.png`).
3. **`SVG_DIAGRAM` (`SVG`):** Memvalidasi keutuhan tag `<svg ...>...</svg>` untuk bagan arsitektur/alur tajam, disimpan ke `VAULT_R2` (`artifacts/*.svg`).
4. **`CODE_ZIP` (`fflate`):** Menjalankan *pre-flight syntax check* (`JSON.parse` untuk berkas `.json` serta pemeriksaan kelengkapan blok) sebelum mengemas multi-berkas ke arsip `.zip` level 6 di `VAULT_R2` (`artifacts/*.zip`).

---

## 8. SPESIFIKASI KLIEN ANDROID NATIVE (UNTUK GOOGLE AI STUDIO)

Aplikasi Android dibangun terpisah menggunakan **Google AI Studio / Android Studio** (`Kotlin` + `Jetpack Compose`, `minSdk = 29`, `targetSdk = 35`) dengan modul terkunci:
- **`HardwareSigner.kt`:** Menyimpan `BASE_URL` (`https://*.pages.dev`) dan `DEVICE_HMAC_SECRET` di `EncryptedSharedPreferences` (Android Keystore) serta menandatangani setiap request dengan `X-Nexus-Timestamp` & `X-Nexus-Signature`.
- **`VoidScreen.kt` & `NexusOrbShader.kt`:** Kanvas hitam `#07090D` dengan 3 cincin energi fluida (Biru `#3B82F6`, Amber `#F59E0B`, Zamrud `#10B981`), tangkapan suara 1-sentuh, *pinch-out* paksa mode sidang 3-otak, dan *Invisible 5-Tap Biometric Trigger* pembuka `BiometricLedgerSheet`.
- **`AtomicBlockRenderer.kt` & `ArtifactDownloader.kt`:** Merender arus 2-baris NDJSON, menampilkan pratinjau gambar langsung (`AsyncImage`), serta mengunduh dan membuka berkas PDF/Gambar/ZIP secara otomatis via `DownloadManager` + `ACTION_DOWNLOAD_COMPLETE`.
- **`ShareIntakeActivity.kt` & `ExpeditedIntakeWorker.kt`:** Menangkap `Intent.ACTION_SEND` secara transparan dalam 0,2 detik di atas aplikasi lain, menjalankan kompresi gambar adaptif 2-mode (WebP 80% untuk rasio normal, kualitas 95% untuk *scrollshot* kode/kalibrasi warna), serta menyimpan 200 kartu terakhir di `Room` SQLite untuk mode pesawat.

---

## 9. GERBANG VERIFIKASI AKHIR (LIVE E2E PRODUCTION PROBE)

Sistem hanya dinyatakan **LIVE / PASS** setelah skrip verifikasi terhadap URL publik `https://*.pages.dev` membuktikan 5 poin berikut:
1. Request ke `/v1/nexus-stream` tanpa tanda tangan HMAC yang sah ditolak tegas dengan kode `HTTP 401`.
2. Request bertanda tangan HMAC sah ke `/v1/nexus-stream` mengalirkan 2 baris NDJSON berurutan (`FAST_ACK` lalu `FINAL_CARD`) dengan JSON utuh.
3. Pengujian *Asymmetric Synthesis* berhasil mencetak keempat jenis berkas fisik (`PDF_DOC`, `IMAGE_VISUAL`, `SVG_DIAGRAM`, dan `CODE_ZIP`) ke bucket R2, dan keempat URL unduhannya mengembalikan `HTTP 200` dengan ukuran *byte* lebih besar dari nol.
4. Pengiriman sampel data ke `/v1/biolab-sync` tercatat di tabel `biolab_daily_metrics` Supabase dan memperbarui status kesiapan di KV.
5. Halaman utama `https://*.pages.dev` memuat *Obsidian Web Vault Console* dengan bersih dan berhasil membaca `system_audit_ledger` saat diberi `DEVICE_HMAC_SECRET` yang benar.