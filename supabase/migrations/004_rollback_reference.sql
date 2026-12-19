-- ============================================================================
-- REFERENSI ROLLBACK DARURAT UNTUK 004_memory_integrity.sql
-- JANGAN dijalankan otomatis. Hanya gunakan bila perlu membatalkan Fase 4.
-- Tidak menghapus data historis baris vault_items maupun user_habits.
-- ============================================================================

DROP FUNCTION IF EXISTS public.retention_sweep(integer);
DROP FUNCTION IF EXISTS public.curate_fact(
  text, text, text, text, text, text, text, text, text, vector, numeric, boolean, boolean, boolean, jsonb
);

DROP INDEX IF EXISTS public.idx_vault_items_retention_candidates;
DROP INDEX IF EXISTS public.idx_vault_items_active_topic_unique;
DROP INDEX IF EXISTS public.idx_user_habits_active_topic_unique;

-- Opsional bila kolom ingin dikembalikan (hati-hati: menghapus metadata bi-temporal):
-- ALTER TABLE public.user_habits DROP COLUMN IF EXISTS valid_from, DROP COLUMN IF EXISTS invalid_at, DROP COLUMN IF EXISTS superseded_by, DROP COLUMN IF EXISTS topic_key, DROP COLUMN IF EXISTS version, DROP COLUMN IF EXISTS review_status, DROP COLUMN IF EXISTS source_origin, DROP COLUMN IF EXISTS is_pinned;
-- ALTER TABLE public.vault_items DROP COLUMN IF EXISTS valid_from, DROP COLUMN IF EXISTS invalid_at, DROP COLUMN IF EXISTS topic_key, DROP COLUMN IF EXISTS version, DROP COLUMN IF EXISTS review_status, DROP COLUMN IF EXISTS source_origin, DROP COLUMN IF EXISTS is_pinned;
