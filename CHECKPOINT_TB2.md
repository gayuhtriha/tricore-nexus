# CHECKPOINT TB2 — TRI-CORE NEXUS
Updated: 2026-12-18 07:47 UTC
Gelombang Aktif: C
Status Gate: WAITING_HUMAN_GATE_1

## Posisi Commit Terakhir (branch: fix/audit-tb2, tag awal: pra-perbaikan)
- `tricore-nexus`: HEAD (Gelombang A + B + WO-2.1/2.2 `edc1e6c` + WO-2.3/2.4/2.4a `63e4935` + WO-2.7/2.8/2.9 `6dea94b`)
- `gayuh_personal_biolab`: `478edad` (WO-0.3 `2a10e67` + WO-1.6 `050d90d` + WO-8.6 `478edad`)
- `nexus-synapse`: `9b52bab` (WO-7.1 HMAC v2 + ws-ticket + B9 fail-closed + `HmacV2VectorTest.kt`)
- `biolab-sovereign-android`: `9c811ee` (bersih di `pra-perbaikan`)

## Migrasi SQL & State Produksi/Staging
- `002_audit_tb2_gelombang_a.sql`: SUDAH diterapkan live & terverifikasi di Supabase Produksi (2026-12-18).
- `003_auth_expand.sql`: File siap di repo; penerapan via HTTPS API dari sandbox terkena `POLICY_DECISION_DENY` sehingga wajib dijalankan manual di Supabase SQL Editor (lihat `APPLY_INSTRUCTIONS.txt` lengkap dengan probe SQL live `claim_nonce` & `consume_ws_ticket`).
- WO-0.6 (Log Cloudflare): BERSIH (nonaktif sejak awal).
- WO-0.7 (Rotasi Rahasia): Ditangani paralel oleh pemilik di luar sandbox.

## Daftar Sub-Langkah Gelombang C
- [x] WO-8.6 (`gayuh_personal_biolab`): Enkripsi penuh `age` di `pipeline/github_backup.py`, guard wajib `AGE_PUBLIC_KEY`, blokir plaintext `.db`/`.vault_key`/`seedData.ts`/log/zip, uji roundtrip enkripsi-dekripsi `age` lokal PASS.
- [x] WO-2.1 & WO-2.2 (`tricore-nexus`): Kontrak `functions/lib/auth-v2.ts` (`!Number.isFinite`), vektor JSON bersama identik TS & Kotlin (`hmac_v2_vectors.json`), migrasi aditif `supabase/migrations/003_auth_expand.sql`.
- [x] WO-2.3, WO-2.4, WO-2.4a (`tricore-nexus`): Mode EXPAND di `_middleware.ts` (HMAC v2 + `claim_nonce`, `device_tokens` + `scopeAllows`, `POST /v1/ws-ticket` + `consume_ws_ticket` atomik, legacy auth tetap diterima sementara dengan log `legacy_auth_used`).
- [x] WO-2.7, WO-2.8, WO-2.9 (`tricore-nexus`): `presign-upload.ts` (25 MiB, allowlist MIME, TTL <=900s), `execute-action.ts` (token aksi sekali pakai via `claim_nonce`, teks penuh `SAVE_HABIT`, allowlist URL webhook anti-SSRF), `vault-aes.ts` AES-256-GCM terpadu (`v2:<kid>:<iv>:<ct>` + AAD + baca legacy `iv:ct`).
- [x] WO-7.1 & B9 Fail-Closed (`nexus-synapse`): `SynapseVoiceAndCloud.kt` (HMAC v2 cocok payload OkHttp, hapus fallback raw bearer, WebSocket via `POST /v1/ws-ticket`), `MainActivity.kt` & `SynapseProactiveCoachWorker.kt` (tolak fallback `SharedPreferences` plaintext), `HmacV2VectorTest.kt`.

## NEXT_STEP (Instruksi Persis untuk Sesi Lanjutan)
Tunggu pemilik apply patch, jalankan migrasi `003_auth_expand.sql` + probe live di Supabase SQL Editor, deploy Expand, bangun & uji APK `nexus-synapse` di HP fisik (3 fitur utama), lalu balas **`LANJUT`** untuk masuk **Gelombang D** (Mode CONTRACT / hapus auth v1).
