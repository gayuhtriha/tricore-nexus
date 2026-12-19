# CHECKPOINT_TB2 — Perbaikan Audit Eksternal Tri-Core Nexus (v2)

- **Cabang Kerja:** `fix/audit-tb2` (berangkat dari tag `pra-perbaikan`; `main` & produksi belum disentuh)
- **Gelombang Aktif:** `E` (Fase 4 — Integritas Memori Bi-Temporal, `curate_fact`, `retention_sweep`, Probe A–D)
- **Status Gate:** `WAITING_HUMAN_GATE_2`
- **Base SHA Handoff (dari Gelombang D.1):**
  - `tricore-nexus`: `451c731`
  - `biolab-sovereign-android`: `003e365` (4/4 uji fisik & CI hijau)
  - `nexus-synapse`: `a351de8`
  - `gayuh_personal_biolab`: `a60811a`

## Commit Gelombang E (`tricore-nexus`, `451c731..HEAD`)
- `7a2c4eb` — **WO-4.1:** `supabase/audits/wo_4_1_memory_audit_readonly.sql` (audit read-only murni `SELECT` agregat, 0 konten pribadi).
- `8e507d3` — **WO-4.2–4.4:** `supabase/migrations/004_memory_integrity.sql` (idempoten, NOL `DELETE`, kolom bi-temporal, backfill aman, partial unique active index pada `vault_items` & `user_habits`, RPC atomik `curate_fact` dengan `pg_advisory_xact_lock`, RPC `retention_sweep` tanpa `DELETE`, `SECURITY DEFINER` + `SET search_path = ''` + `REVOKE ALL` / `GRANT EXECUTE` hanya `service_role`) + `supabase/migrations/004_rollback_reference.sql`.
- `f04c3fc` — **WO-4.5–4.8:** Wiring `CURATOR_V2` (`!== "0"` default aktif) + `curate_fact` + propagasi jujur `saved: false` + pemisahan `canonicalizeTopicKey150` Probe D + penghapusan parsing `[PINNED]` mentah & isolasi lampiran Probe C/C2 di `memory-curator.ts` & `core-types-crypto.ts`; konsistensi `invalid_at`/`superseded_by` di `vault-admin-ops.ts`; wiring `runRetentionSweepV2` (`retention_sweep`) di `cron-worker/index.ts`.
- `fe9d885` — **WO-4.9:** Seluruh 5 `test.todo` (**Probe A, B, C, C2, D**) di `tests/audit_probes_tb2.test.mjs` diaktifkan, suite baru `tests/gelombang_e_memory_integrity.test.mjs`, serta skrip staging WSL2 `scripts/verify-gelombang-e-staging.sh`.

## Hasil Verifikasi Akhir
- `npm run typecheck` (`tsc --noEmit`): **PASS (0 error)**
- `npm test`: **57 tes: 57 pass, 0 fail, 0 skipped, 0 todo**
- `gitleaks protect --staged`: **0 leak**
- Call-site runtime aktif: `curate_fact`, `retention_sweep`, `CURATOR_V2` terhubung penuh ke jalur produksi.

## Ditunda ke Fase Lanjutan Pasca-TB2 (Non-Blocker)
- Audit label UI Sidang di aplikasi mobile vs model aktual `gpt-6-luna` / `claude-haiku-5-5`.
- `console.warn` kegagalan OpenAI di `functions/lib/cognitive.ts:594-597`.
- Typo `tricore-nexupages.dev` di `gayuh_personal_biolab/entry.tsx:136`.
