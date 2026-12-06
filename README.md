# Tri-Core Nexus v1.0 — Sovereign Exocortex Backend

Production zero-server cognitive orchestrator unifying **Google Gemini + Anthropic Claude + OpenAI ChatGPT + Cloudflare Workers AI** with 3-tier sovereign memory (`Supabase PostgreSQL + pgvector(1024)` + `Cloudflare KV` + `Cloudflare R2`) and physical **Asymmetric Synthesis** (`PDF`, `PNG`, `SVG`, `ZIP`).

## Architecture Highlights
- **Two-Phase Open NDJSON Stream (`POST /v1/nexus-stream`)**: Emits `FAST_ACK` from `NEXUS_KV` (`CORE_DNA` + `BIOLAB_STATE`) followed by `FINAL_CARD` (`<60` words Clean Surface UI + 6+1 Atomic Deep Layers) with zero `ctx.waitUntil` 30-second timeout traps.
- **Vendor-Neutral 1024-d Memory**: All embeddings use `@cf/baai/bge-m3` (`vector(1024)`) indexed via HNSW in Supabase and retrieved via single-call RPC `fetch_unified_context`.
- **Meritocratic Cross-Provider Council**: Selects Lead Chairman and a strictly different-provider Adversarial Critic via $S_{\text{eff}}(m)$, calibrated by explicit Personal ELO ($K = 16$).
- **Asymmetric Synthesis Engine**: Generates physical `.pdf` (`pdf-lib`), `.png` (Workers AI Flux + lossless RFC-2083 PNG encoder), `.svg` (validated vector topology), and `.zip` (`fflate` + JSON/block syntax pre-flight) directly into private `VAULT_R2`.
- **Layered Cryptography**: `HMAC-SHA256` request signing (`±300s` anti-replay), `AES-256-GCM` encrypted `provider_vault`, strict RLS on all 10 Supabase tables, and Dual-Mode R2 upload (`S3 Presigned` via `aws4fetch` + `HMAC_R2_PROXY` `/v1/r2-object`).
- **Companion Cron Micro-Worker (`tricore-nexus-cron`)**: Runs `0 20 */3 * *` for Supabase anti-pause heartbeat, `plain_key_input` auto-encryption, KV state sync, and `QUEUED_DLQ` recovery.

## Repository Layout
```text
tricore-nexus/
├── NEXUS_MASTER_BLUEPRINT_V1.md
├── supabase/migrations/001_nexus_complete_schema.sql
├── public/index.html                # Obsidian Web Vault & Audit Console (#07090D)
├── functions/
│   ├── lib/                         # Crypto, Supabase RPC, Cognitive Router, Synthesis
│   └── v1/                          # _middleware + 7 Sovereign API endpoints
├── cron-worker/                     # Scheduled 3-day maintenance micro-worker
└── scripts/verify-e2e.mjs           # Live 5-Gate Production E2E verifier
```

## Live Verification
```bash
export NEXUS_BASE_URL="https://tricore-nexus.pages.dev"
export DEVICE_HMAC_SECRET="<32-byte-hex>"
export BIOLAB_SYNC_TOKEN="<32-byte-hex>"
npm run verify:live
```
