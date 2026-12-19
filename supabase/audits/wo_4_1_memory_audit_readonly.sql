-- WO-4.1: Audit Read-Only Integritas Memori (vault_items & user_habits)
-- Hanya menampilkan angka agregat. NOL konten teks pribadi, NOL mutasi data.
-- Aman dijalankan langsung di produksi Supabase atau staging PostgreSQL.

SELECT
  'user_habits_summary' AS metric_group,
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE active = true) AS active_rows,
  COUNT(*) FILTER (WHERE active = false) AS inactive_rows,
  COUNT(*) FILTER (WHERE rule_statement LIKE '%[PINNED]%') AS pinned_marker_rows,
  COUNT(*) FILTER (WHERE rule_statement ~ '\[topik:[^\]]+\]') AS has_topic_marker_rows,
  COUNT(*) FILTER (WHERE rule_statement ~ '\[v[0-9]+\]') AS has_version_marker_rows
FROM public.user_habits;

WITH extracted_habit_topics AS (
  SELECT
    id,
    active,
    lower((regexp_match(rule_statement, '\[topik:([^\]]+)\]'))[1]) AS topic_key
  FROM public.user_habits
  WHERE active = true
)
SELECT
  'user_habits_active_topic_duplicates' AS metric_group,
  COUNT(*) AS duplicate_topic_groups,
  COALESCE(SUM(cnt - 1), 0) AS excess_active_rows
FROM (
  SELECT topic_key, COUNT(*) AS cnt
  FROM extracted_habit_topics
  WHERE topic_key IS NOT NULL
  GROUP BY topic_key
  HAVING COUNT(*) > 1
) d;

SELECT
  'vault_items_summary' AS metric_group,
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE is_active = true) AS active_rows,
  COUNT(*) FILTER (WHERE is_active = false) AS inactive_rows,
  COUNT(*) FILTER (WHERE category = 'BIOLAB_REPORT') AS biolab_report_rows,
  COUNT(*) FILTER (WHERE embedding IS NOT NULL) AS rows_with_embedding,
  COUNT(*) FILTER (WHERE embedding IS NULL) AS rows_without_embedding,
  COUNT(*) FILTER (WHERE is_active = false AND embedding IS NOT NULL) AS inactive_with_embedding,
  COUNT(*) FILTER (WHERE superseded_by IS NOT NULL) AS has_superseded_by_rows,
  COUNT(*) FILTER (WHERE structured_data ? 'topic_key' AND NULLIF(structured_data->>'topic_key', '') IS NOT NULL) AS has_topic_key_json_rows,
  COUNT(*) FILTER (WHERE structured_data ? 'invalid_at' AND NULLIF(structured_data->>'invalid_at', '') IS NOT NULL) AS has_invalid_at_json_rows
FROM public.vault_items;

SELECT
  'vault_items_active_topic_duplicates' AS metric_group,
  COUNT(*) AS duplicate_topic_groups,
  COALESCE(SUM(cnt - 1), 0) AS excess_active_rows
FROM (
  SELECT lower(NULLIF(structured_data->>'topic_key', '')) AS topic_key, COUNT(*) AS cnt
  FROM public.vault_items
  WHERE is_active = true
    AND category <> 'BIOLAB_REPORT'
    AND NULLIF(structured_data->>'topic_key', '') IS NOT NULL
  GROUP BY 1
  HAVING COUNT(*) > 1
) d;

SELECT
  'vault_items_by_category' AS metric_group,
  category,
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE is_active = true) AS active_rows,
  COUNT(*) FILTER (WHERE is_active = false) AS inactive_rows
FROM public.vault_items
GROUP BY category
ORDER BY category;
