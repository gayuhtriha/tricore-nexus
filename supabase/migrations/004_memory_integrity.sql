-- ============================================================================
-- MIGRATION 004: Integritas Memori Bi-Temporal (Gelombang E / Fase 4)
-- Work Orders: WO-4.2, WO-4.3, WO-4.4
-- Sifat: Idempoten penuh, NOL DELETE data historis.
-- ============================================================================

-- 1. Tambah kolom bi-temporal pada public.vault_items
ALTER TABLE public.vault_items
  ADD COLUMN IF NOT EXISTS valid_from timestamptz,
  ADD COLUMN IF NOT EXISTS invalid_at timestamptz,
  ADD COLUMN IF NOT EXISTS topic_key text,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'aktif',
  ADD COLUMN IF NOT EXISTS source_origin text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vault_items_review_status_check'
      AND conrelid = 'public.vault_items'::regclass
  ) THEN
    ALTER TABLE public.vault_items
      ADD CONSTRAINT vault_items_review_status_check
      CHECK (review_status IN ('aktif', 'menunggu_tinjauan', 'arsip'));
  END IF;
END $$;

-- 2. Tambah kolom bi-temporal pada public.user_habits
ALTER TABLE public.user_habits
  ADD COLUMN IF NOT EXISTS valid_from timestamptz,
  ADD COLUMN IF NOT EXISTS invalid_at timestamptz,
  ADD COLUMN IF NOT EXISTS superseded_by uuid REFERENCES public.user_habits(id),
  ADD COLUMN IF NOT EXISTS topic_key text,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'aktif',
  ADD COLUMN IF NOT EXISTS source_origin text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_habits_review_status_check'
      AND conrelid = 'public.user_habits'::regclass
  ) THEN
    ALTER TABLE public.user_habits
      ADD CONSTRAINT user_habits_review_status_check
      CHECK (review_status IN ('aktif', 'menunggu_tinjauan', 'arsip'));
  END IF;
END $$;

-- 3. Backfill aman & idempoten pada public.user_habits (NOL DELETE)
UPDATE public.user_habits
SET valid_from = COALESCE(valid_from, updated_at, now())
WHERE valid_from IS NULL;

UPDATE public.user_habits
SET invalid_at = COALESCE(invalid_at, updated_at, now())
WHERE active = false AND invalid_at IS NULL;

UPDATE public.user_habits
SET topic_key = lower(trim((regexp_match(rule_statement, '\[topik:([^\]]+)\]'))[1]))
WHERE topic_key IS NULL
  AND rule_statement ~ '\[topik:[^\]]+\]';

UPDATE public.user_habits
SET is_pinned = true
WHERE is_pinned = false
  AND rule_statement LIKE '%[PINNED]%';

UPDATE public.user_habits
SET version = GREATEST(1, ((regexp_match(rule_statement, '\[v([0-9]+)\]'))[1])::integer)
WHERE version = 1
  AND rule_statement ~ '\[v[0-9]+\]';

-- Pensiunkan duplikat aktif lama user_habits (NOL DELETE) agar partial unique index aman
WITH ranked_habits AS (
  SELECT
    id,
    topic_key,
    first_value(id) OVER (
      PARTITION BY topic_key
      ORDER BY is_pinned DESC, updated_at DESC, id DESC
    ) AS winner_id,
    row_number() OVER (
      PARTITION BY topic_key
      ORDER BY is_pinned DESC, updated_at DESC, id DESC
    ) AS rn
  FROM public.user_habits
  WHERE invalid_at IS NULL
    AND active = true
    AND review_status = 'aktif'
    AND topic_key IS NOT NULL
)
UPDATE public.user_habits uh
SET
  active = false,
  invalid_at = now(),
  superseded_by = rh.winner_id,
  updated_at = now()
FROM ranked_habits rh
WHERE uh.id = rh.id
  AND rh.rn > 1;

-- 4. Backfill aman & idempoten pada public.vault_items (NOL DELETE)
UPDATE public.vault_items
SET valid_from = COALESCE(valid_from, created_at, now())
WHERE valid_from IS NULL;

UPDATE public.vault_items
SET invalid_at = COALESCE(
  invalid_at,
  CASE
    WHEN NULLIF(structured_data->>'invalid_at', '') IS NOT NULL
      THEN (structured_data->>'invalid_at')::timestamptz
    ELSE COALESCE(created_at, now())
  END
)
WHERE is_active = false AND invalid_at IS NULL;

UPDATE public.vault_items
SET topic_key = lower(trim(structured_data->>'topic_key'))
WHERE topic_key IS NULL
  AND category <> 'BIOLAB_REPORT'
  AND NULLIF(structured_data->>'topic_key', '') IS NOT NULL;

UPDATE public.vault_items
SET is_pinned = true
WHERE is_pinned = false
  AND (
    COALESCE((structured_data->>'is_pinned')::boolean, false) = true
    OR distilled_summary LIKE '%[PINNED]%'
  );

UPDATE public.vault_items
SET version = GREATEST(1, (structured_data->>'version')::integer)
WHERE version = 1
  AND COALESCE(structured_data->>'version', '') ~ '^[0-9]+$';

-- Pensiunkan duplikat aktif lama vault_items (NOL DELETE) agar partial unique index aman
WITH ranked_vault AS (
  SELECT
    id,
    topic_key,
    first_value(id) OVER (
      PARTITION BY topic_key
      ORDER BY is_pinned DESC, created_at DESC, id DESC
    ) AS winner_id,
    row_number() OVER (
      PARTITION BY topic_key
      ORDER BY is_pinned DESC, created_at DESC, id DESC
    ) AS rn
  FROM public.vault_items
  WHERE invalid_at IS NULL
    AND is_active = true
    AND review_status = 'aktif'
    AND category <> 'BIOLAB_REPORT'
    AND topic_key IS NOT NULL
)
UPDATE public.vault_items vi
SET
  is_active = false,
  invalid_at = now(),
  superseded_by = COALESCE(vi.superseded_by, rv.winner_id)
FROM ranked_vault rv
WHERE vi.id = rv.id
  AND rv.rn > 1;

-- 5. Partial Unique Active Indexes (mencegah duplikat aktif paralel pada level DB)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_habits_active_topic_unique
  ON public.user_habits (topic_key)
  WHERE invalid_at IS NULL AND active = true AND review_status = 'aktif' AND topic_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_items_active_topic_unique
  ON public.vault_items (topic_key)
  WHERE invalid_at IS NULL AND is_active = true AND review_status = 'aktif' AND topic_key IS NOT NULL AND category <> 'BIOLAB_REPORT';

CREATE INDEX IF NOT EXISTS idx_vault_items_retention_candidates
  ON public.vault_items (invalid_at)
  WHERE is_active = false AND invalid_at IS NOT NULL AND embedding IS NOT NULL;

-- 6. RPC Atomik: public.curate_fact(...)
-- - Menggunakan pg_advisory_xact_lock per topic_key (anti race condition Probe A)
-- - Melindungi baris is_pinned jika explicit_commit = false
-- - Mengisolasi fakta dari lampiran (source_origin = 'attachment' / requires_review = true) ke status 'menunggu_tinjauan'
-- - Transaksi tunggal: jika insert gagal, baris lama TIDAK ikut nonaktif (Probe B)
-- - SECURITY DEFINER + SET search_path = ''
CREATE OR REPLACE FUNCTION public.curate_fact(
  p_topic_key text,
  p_domain_scope text,
  p_rule_statement text,
  p_title text,
  p_distilled_summary text,
  p_source_type text DEFAULT 'text',
  p_source_origin text DEFAULT 'user',
  p_trace_id text DEFAULT NULL,
  p_content_hash text DEFAULT NULL,
  p_embedding vector(1024) DEFAULT NULL,
  p_confidence numeric DEFAULT 0.95,
  p_explicit_commit boolean DEFAULT false,
  p_is_pinned boolean DEFAULT false,
  p_requires_review boolean DEFAULT false,
  p_structured_data jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_topic_key text := lower(trim(COALESCE(p_topic_key, '')));
  v_scope text := COALESCE(NULLIF(trim(p_domain_scope), ''), 'GLOBAL');
  v_source_origin text := COALESCE(NULLIF(trim(p_source_origin), ''), 'user');
  v_source_type text := COALESCE(NULLIF(trim(p_source_type), ''), 'text');
  v_old_habit public.user_habits%ROWTYPE;
  v_old_vault public.vault_items%ROWTYPE;
  v_has_old_habit boolean := false;
  v_has_old_vault boolean := false;
  v_next_version integer := 1;
  v_final_pin boolean := false;
  v_final_conf numeric(3,2);
  v_new_habit_id uuid := gen_random_uuid();
  v_new_vault_id uuid := NULL;
  v_trace_id text := COALESCE(NULLIF(trim(p_trace_id), ''), 'curate_' || replace(gen_random_uuid()::text, '-', ''));
  v_content_hash text;
  v_rule_stmt text;
  v_clean_summary text;
BEGIN
  IF v_topic_key = '' THEN
    RETURN jsonb_build_object('saved', false, 'action', 'REJECTED', 'reason', 'EMPTY_TOPIC_KEY');
  END IF;

  IF v_scope NOT IN ('GLOBAL', 'SYSTEM_ARCH', 'FINANCE', 'CONTENT', 'BIOLAB', 'VISUAL_CALIBRATION') THEN
    v_scope := 'GLOBAL';
  END IF;

  IF v_source_type NOT IN ('screenshot', 'text', 'voice', 'file', 'webhook') THEN
    v_source_type := 'text';
  END IF;

  -- Advisory transaction lock per topic_key untuk serialisasi konkurensi
  PERFORM pg_advisory_xact_lock(hashtext('curate_fact:' || v_topic_key));

  -- Karantina otomatis fakta yang berasal dari lampiran / teks tak tepercaya (Probe C / C2)
  IF p_requires_review OR v_source_origin = 'attachment' THEN
    v_new_vault_id := gen_random_uuid();
    v_content_hash := COALESCE(
      NULLIF(trim(p_content_hash), ''),
      encode(sha256(convert_to('REVIEW:' || v_topic_key || ':' || v_trace_id || ':' || COALESCE(p_distilled_summary, ''), 'UTF8')), 'hex')
    );

    INSERT INTO public.vault_items (
      id, trace_id, entity_id, source_type, category, title, distilled_summary,
      structured_data, deliverable_manifest, r2_source_key, content_hash,
      is_active, valid_from, invalid_at, superseded_by, topic_key, version,
      review_status, source_origin, is_pinned, embedding_version, embedding
    ) VALUES (
      v_new_vault_id,
      v_trace_id,
      NULL,
      v_source_type,
      'PERSONAL_NOTE',
      LEFT(COALESCE(NULLIF(trim(p_title), ''), 'Tinjauan Memori: ' || v_topic_key), 140),
      COALESCE(p_distilled_summary, ''),
      COALESCE(p_structured_data, '{}'::jsonb) || jsonb_build_object(
        'topic_key', v_topic_key,
        'review_status', 'menunggu_tinjauan',
        'source_origin', v_source_origin,
        'quarantined_at', v_now
      ),
      '[]'::jsonb,
      NULL,
      v_content_hash,
      false,
      v_now,
      v_now,
      NULL,
      v_topic_key,
      1,
      'menunggu_tinjauan',
      v_source_origin,
      false,
      'bge-m3-v1',
      p_embedding
    )
    ON CONFLICT (content_hash) DO UPDATE SET
      structured_data = public.vault_items.structured_data || jsonb_build_object('last_seen_at', v_now)
    RETURNING id INTO v_new_vault_id;

    RETURN jsonb_build_object(
      'saved', false,
      'action', 'QUARANTINED_FOR_REVIEW',
      'reason', 'ATTACHMENT_ISOLATED',
      'review_status', 'menunggu_tinjauan',
      'topic_key', v_topic_key,
      'vault_id', v_new_vault_id
    );
  END IF;

  -- Bersihkan penanda [PINNED] mentah dari input teks biasa (hanya caller tepercaya/admin atau baris lama yang boleh pin)
  v_clean_summary := trim(regexp_replace(COALESCE(p_distilled_summary, ''), '\[PINNED\]\s*', '', 'gi'));
  v_rule_stmt := trim(regexp_replace(COALESCE(p_rule_statement, ''), '\[PINNED\]\s*', '', 'gi'));

  IF length(v_clean_summary) < 8 AND length(v_rule_stmt) < 8 THEN
    RETURN jsonb_build_object('saved', false, 'action', 'REJECTED', 'reason', 'FACT_TOO_SHORT');
  END IF;

  -- Cek baris aktif lama di user_habits
  SELECT * INTO v_old_habit
  FROM public.user_habits
  WHERE topic_key = v_topic_key
    AND invalid_at IS NULL
    AND active = true
    AND review_status = 'aktif'
  LIMIT 1
  FOR UPDATE;
  v_has_old_habit := FOUND;

  -- Proteksi baris PINNED (hanya bisa diubah dengan explicit_commit = true)
  IF v_has_old_habit AND v_old_habit.is_pinned AND NOT p_explicit_commit THEN
    RETURN jsonb_build_object(
      'saved', false,
      'action', 'SKIPPED',
      'reason', 'PINNED_PROTECTED',
      'topic_key', v_topic_key,
      'habit_id', v_old_habit.id
    );
  END IF;

  -- Cek baris aktif lama di vault_items
  SELECT * INTO v_old_vault
  FROM public.vault_items
  WHERE topic_key = v_topic_key
    AND invalid_at IS NULL
    AND is_active = true
    AND review_status = 'aktif'
    AND category <> 'BIOLAB_REPORT'
  LIMIT 1
  FOR UPDATE;
  v_has_old_vault := FOUND;

  IF v_has_old_vault AND v_old_vault.is_pinned AND NOT p_explicit_commit THEN
    RETURN jsonb_build_object(
      'saved', false,
      'action', 'SKIPPED',
      'reason', 'PINNED_PROTECTED',
      'topic_key', v_topic_key,
      'vault_id', v_old_vault.id
    );
  END IF;

  IF v_has_old_habit THEN
    v_next_version := GREATEST(v_old_habit.version, 1) + 1;
    v_final_pin := v_old_habit.is_pinned OR (p_is_pinned AND v_source_origin = 'user_admin');
    v_final_conf := CASE
      WHEN v_final_pin THEN 1.00
      ELSE LEAST(0.99, GREATEST(COALESCE(p_confidence, 0.95), v_old_habit.confidence) + 0.02)::numeric(3,2)
    END;
  ELSE
    v_next_version := 1;
    v_final_pin := (p_is_pinned AND v_source_origin = 'user_admin');
    v_final_conf := CASE
      WHEN v_final_pin THEN 1.00
      ELSE LEAST(0.99, GREATEST(0.10, COALESCE(p_confidence, 0.95)))::numeric(3,2)
    END;
  END IF;

  -- Format rule_statement kanonis dengan versi & tag topik
  v_rule_stmt := trim(regexp_replace(v_rule_stmt, '^\[topik:[^\]]+\]\s*(\[v[0-9]+\]\s*)?', '', 'i'));
  IF v_rule_stmt = '' THEN
    v_rule_stmt := v_clean_summary;
  END IF;
  v_rule_stmt := (CASE WHEN v_final_pin THEN '[PINNED] ' ELSE '' END)
    || '[topik:' || v_topic_key || '] [v' || v_next_version::text || '] ' || v_rule_stmt;

  -- 1) Pensiunkan baris lama user_habits terlebih dahulu agar partial unique index tidak bentrok
  --    Karena berada dalam 1 transaksi Postgres, jika INSERT baru gagal, UPDATE ini otomatis rollback.
  IF v_has_old_habit THEN
    UPDATE public.user_habits
    SET active = false,
        invalid_at = v_now,
        updated_at = v_now
    WHERE id = v_old_habit.id;
  END IF;

  -- 2) Sisipkan baris baru user_habits, lalu tautkan superseded_by setelah target FK ada
  INSERT INTO public.user_habits (
    id, domain_scope, rule_statement, confidence, active, updated_at,
    valid_from, invalid_at, superseded_by, topic_key, version,
    review_status, source_origin, is_pinned
  ) VALUES (
    v_new_habit_id, v_scope, v_rule_stmt, v_final_conf, true, v_now,
    v_now, NULL, NULL, v_topic_key, v_next_version,
    'aktif', v_source_origin, v_final_pin
  );

  IF v_has_old_habit THEN
    UPDATE public.user_habits
    SET superseded_by = v_new_habit_id
    WHERE id = v_old_habit.id;
  END IF;

  -- 3) Bila embedding tersedia, pensiunkan vault_items lama & sisipkan yang baru secara atomik
  IF p_embedding IS NOT NULL THEN
    v_new_vault_id := gen_random_uuid();
    v_content_hash := COALESCE(
      NULLIF(trim(p_content_hash), ''),
      encode(sha256(convert_to('SOV200:' || v_topic_key || ':v' || v_next_version::text || ':' || v_clean_summary, 'UTF8')), 'hex')
    );

    IF v_has_old_vault THEN
      UPDATE public.vault_items
      SET is_active = false,
          invalid_at = v_now
      WHERE id = v_old_vault.id;
    END IF;

    INSERT INTO public.vault_items (
      id, trace_id, entity_id, source_type, category, title, distilled_summary,
      structured_data, deliverable_manifest, r2_source_key, content_hash,
      is_active, valid_from, invalid_at, superseded_by, topic_key, version,
      review_status, source_origin, is_pinned, embedding_version, embedding
    ) VALUES (
      v_new_vault_id,
      v_trace_id,
      NULL,
      v_source_type,
      'PERSONAL_NOTE',
      LEFT(COALESCE(NULLIF(trim(p_title), ''), 'Memori Global: ' || v_topic_key), 140),
      v_clean_summary,
      COALESCE(p_structured_data, '{}'::jsonb) || jsonb_build_object(
        'topic_key', v_topic_key,
        'domain_scope', v_scope,
        'version', v_next_version,
        'confidence', v_final_conf,
        'global_sovereign_memory', true,
        'valid_at', v_now,
        'invalid_at', NULL,
        'superseded_by', NULL,
        'source_origin', v_source_origin
      ),
      '[]'::jsonb,
      NULL,
      v_content_hash,
      true,
      v_now,
      NULL,
      NULL,
      v_topic_key,
      v_next_version,
      'aktif',
      v_source_origin,
      v_final_pin,
      'bge-m3-v1',
      p_embedding
    );

    IF v_has_old_vault THEN
      UPDATE public.vault_items
      SET superseded_by = v_new_vault_id,
          structured_data = COALESCE(structured_data, '{}'::jsonb) || jsonb_build_object(
            'invalid_at', v_now,
            'superseded_by', v_new_vault_id
          )
      WHERE id = v_old_vault.id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'saved', true,
    'action', CASE WHEN v_has_old_habit OR v_has_old_vault THEN 'SUPERSEDED' ELSE 'INSERTED' END,
    'reason', 'OK',
    'topic_key', v_topic_key,
    'version', v_next_version,
    'is_pinned', v_final_pin,
    'habit_id', v_new_habit_id,
    'vault_id', v_new_vault_id,
    'superseded_habit_id', CASE WHEN v_has_old_habit THEN v_old_habit.id ELSE NULL END,
    'superseded_vault_id', CASE WHEN v_has_old_vault THEN v_old_vault.id ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.curate_fact(
  text, text, text, text, text, text, text, text, text, vector, numeric, boolean, boolean, boolean, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.curate_fact(
  text, text, text, text, text, text, text, text, text, vector, numeric, boolean, boolean, boolean, jsonb
) TO service_role;

-- 7. RPC Retensi Permanen (A6): public.retention_sweep(p_inactive_days)
-- Hanya mengosongkan embedding = NULL pada baris nonaktif melewati masa retensi.
-- NOL DELETE!
CREATE OR REPLACE FUNCTION public.retention_sweep(
  p_inactive_days integer DEFAULT 90
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_days integer := GREATEST(7, COALESCE(p_inactive_days, 90));
  v_cutoff timestamptz := now() - make_interval(days => v_days);
  v_swept integer := 0;
BEGIN
  UPDATE public.vault_items
  SET embedding = NULL,
      structured_data = COALESCE(structured_data, '{}'::jsonb) || jsonb_build_object(
        'embedding_swept_at', now(),
        'retention_days', v_days
      )
  WHERE is_active = false
    AND invalid_at IS NOT NULL
    AND invalid_at < v_cutoff
    AND embedding IS NOT NULL;

  GET DIAGNOSTICS v_swept = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'swept_embeddings', v_swept,
    'inactive_days', v_days,
    'cutoff', v_cutoff
  );
END;
$$;

REVOKE ALL ON FUNCTION public.retention_sweep(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.retention_sweep(integer) TO service_role;
