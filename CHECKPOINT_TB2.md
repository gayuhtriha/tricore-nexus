# CHECKPOINT_TB2 — Perbaikan Audit Eksternal Tri-Core Nexus (v2)

- **Cabang Kerja:** `fix/audit-tb2` (berangkat dari tag `pra-perbaikan`)
- **Gelombang Aktif:** `D` (Mode CONTRACT Auth + Gerbang Privasi Tunggal + Klasifikasi Kesehatan + Push Privacy WO-3.7)
- **Status Gate:** `WAITING_DEPLOY_D`
- **Base SHA Handoff (dari Human Gate 1):**
  - `tricore-nexus`: `a535683`
  - `nexus-synapse`: `a351de8` (audit `NexusSynapseAppRoot.kt`: BERSIH)
  - `gayuh_personal_biolab`: `a60811a` (audit `X-Biolab-Token`: bersih; typo `tricore-nexupages.dev` dibekukan)
  - `biolab-sovereign-android`: `9c811ee` (tidak diubah langsung; patch modular B9/C3 di `patches/biolab-sovereign-android/`)

## Commit Gelombang D (`tricore-nexus`, `a535683..HEAD`)
- `5cdab21` — **WO-2.6 (B1, B2):** Mode CONTRACT di `functions/v1/_middleware.ts` (hapus HMAC v1, `?token=`, `?ts=&sig=`, fallback raw bearer; batasi `X-Biolab-Token` hanya pada `/v1/biolab-sync` & `/v1/biolab-chat`, lainnya `403`).
- `f4868db` — **WO-3.1..3.6 (C1, C2, F4):** `functions/lib/privacy-policy.ts`, `functions/lib/provider-gate.ts` (toggle `PRIVACY_GATE_MODE`: `enforce` default / `log-only`), klasifikasi kesehatan server-side tanpa syarat kata "saya", wiring penuh ke `provider-calls.ts`, `chat-run.ts`, `chat-stream-engine.ts`, `cognitive.ts`, `nexus-stream.ts`, serta `safeWorkersAiRun`.
- `6bff380` — **WO-3.7 (C4):** `functions/lib/push-privacy.ts`, pengerasan `push-notify.ts`, `cron-worker/index.ts`, dan `biolab-sync.ts` (hapus angka biometrik mentah, enkripsi token bot Telegram AES-256-GCM fail-closed, anti-SSRF webhook HTTPS, `GET /v1/push-notify` ter-masking).
- `27f00ec` — Aktifkan **6/6 Probe E**, **Probe G CONTRACT**, serta suite `tests/gelombang_d_privacy_push.test.mjs` (anti-bypass scan statis, policy/gate, `PRIVACY_GATE_MODE`, WO-3.7).

## Hasil Verifikasi Akhir
- `tsc --noEmit`: **PASS (0 error)**
- `npm test`: **47 tes: 42 pass, 0 fail, 5 todo** (tersisa hanya item Fase 4: Probe A, B, C, C2, D)
- `gitleaks protect --staged`: **0 leak**
- Anti-bypass grep URL AI di `functions/` & `cron-worker/`: **0 di luar `functions/lib/provider-gate.ts`**

## Patch Modular Terpisah (`biolab-sovereign-android`, basis `9c811ee`)
- `patches/biolab-sovereign-android/0001-b9-hardware-keystore-fail-closed.patch`
- `patches/biolab-sovereign-android/0002-c3-block-direct-gemini-health-data.patch`
- `patches/biolab-sovereign-android/README.md`
