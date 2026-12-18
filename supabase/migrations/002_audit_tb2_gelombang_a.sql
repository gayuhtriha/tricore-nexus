-- ============================================================================
-- Migration 002: Audit TB2 Gelombang A (WO-0.4 / B4 + E7)
-- - REVOKE EXECUTE on SECURITY DEFINER RPCs from PUBLIC, anon, authenticated
-- - GRANT EXECUTE only to service_role
-- - SET search_path = '' with fully-qualified public.* and OPERATOR(public.<=>)
--   (pgvector v0.8.2 is installed in schema `public` in production)
-- - Remove `encrypted_key` from fetch_unified_context JSONB output
-- - Idempotently ensure claude-haiku-5-5 maps to actual provider_vault FK 'claude'
-- ============================================================================

create or replace function public.fetch_unified_context(
  q_embedding public.vector,
  target_domain text default 'GLOBAL'::text,
  match_limit integer default 5
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  return pg_catalog.jsonb_build_object(
    'bio', (
      select pg_catalog.row_to_json(b)
      from (
        select *
        from public.biolab_daily_metrics
        order by metric_date desc
        limit 1
      ) b
    ),
    'models', coalesce((
      select pg_catalog.jsonb_agg(fm)
      from (
        select
          f.model_id,
          f.provider,
          f.supports_vision,
          f.global_reasoning_score,
          f.global_speed_score,
          f.personal_elo,
          p.detected_tier
        from public.frontier_models f
        join public.provider_vault p on p.provider = f.provider
        where f.is_active = true
          and p.active = true
          and (p.cooldown_until is null or p.cooldown_until < pg_catalog.now())
      ) fm
    ), '[]'::jsonb),
    'entities', coalesce((
      select pg_catalog.jsonb_agg(e)
      from (
        select
          id,
          entity_slug,
          entity_type,
          architecture_map,
          pg_catalog.round((1 - (entity_embedding OPERATOR(public.<=>) q_embedding))::numeric, 3) as score
        from public.context_entities
        where entity_embedding is not null
        order by entity_embedding OPERATOR(public.<=>) q_embedding
        limit 2
      ) e
    ), '[]'::jsonb),
    'memories', coalesce((
      select pg_catalog.jsonb_agg(m)
      from (
        select
          id,
          category,
          title,
          distilled_summary,
          structured_data,
          deliverable_manifest,
          pg_catalog.round((1 - (embedding OPERATOR(public.<=>) q_embedding))::numeric, 3) as similarity
        from public.vault_items
        where is_active = true
          and embedding is not null
          and 1 - (embedding OPERATOR(public.<=>) q_embedding) > 0.70
        order by embedding OPERATOR(public.<=>) q_embedding
        limit match_limit
      ) m
    ), '[]'::jsonb),
    'axioms', coalesce((
      select pg_catalog.jsonb_agg(ax)
      from (
        select
          abstract_pattern_name,
          domain_agnostic_rule,
          boundary_conditions
        from public.universal_logic_axioms
        where promoted_global = true
          and axiom_embedding is not null
          and 1 - (axiom_embedding OPERATOR(public.<=>) q_embedding) > 0.76
        order by axiom_embedding OPERATOR(public.<=>) q_embedding
        limit 2
      ) ax
    ), '[]'::jsonb),
    'habits', coalesce((
      select pg_catalog.jsonb_agg(h)
      from (
        select domain_scope, rule_statement
        from public.user_habits
        where active = true
          and domain_scope in ('GLOBAL', target_domain)
        order by confidence desc
        limit 7
      ) h
    ), '[]'::jsonb)
  );
end;
$function$;

create or replace function public.record_explicit_feedback(
  target_model_id text,
  explicit_outcome numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  curr_elo numeric;
  expected numeric;
begin
  select personal_elo into curr_elo
  from public.frontier_models
  where model_id = target_model_id;

  if curr_elo is null then
    return;
  end if;

  expected := 1.0 / (1.0 + pg_catalog.power(10.0, (1500.0 - curr_elo) / 400.0));

  update public.frontier_models
  set personal_elo = pg_catalog.round(curr_elo + 16.0 * (explicit_outcome - expected), 2),
      updated_at = pg_catalog.now()
  where model_id = target_model_id;
end;
$function$;

-- Lock down EXECUTE privileges (WO-0.4 / B4)
revoke execute on function public.fetch_unified_context(public.vector, text, integer) from public, anon, authenticated;
grant execute on function public.fetch_unified_context(public.vector, text, integer) to service_role;

revoke execute on function public.record_explicit_feedback(text, numeric) from public, anon, authenticated;
grant execute on function public.record_explicit_feedback(text, numeric) to service_role;

-- E7: Idempotently ensure claude-haiku-5-5 points to actual provider_vault FK 'claude'
update public.frontier_models
set provider = 'claude',
    updated_at = pg_catalog.now()
where model_id = 'claude-haiku-5-5'
  and provider <> 'claude';
