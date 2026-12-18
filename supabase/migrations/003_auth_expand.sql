-- =========================================================================
-- MIGRATION 003: AUTH EXPAND (WO-2.2 | B1, B2, B3)
-- Mode: Aditif murni (aman untuk produksi; tidak menghapus objek lama).
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_label text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['read']::text[],
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NULL,
  last_used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_active_hash
  ON public.device_tokens (token_hash)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.used_nonces (
  nonce text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_used_nonces_expires_at
  ON public.used_nonces (expires_at);

CREATE TABLE IF NOT EXISTS public.ws_tickets (
  ticket_hash text PRIMARY KEY,
  subject text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['read']::text[],
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ws_tickets_expires_at
  ON public.ws_tickets (expires_at);

-- Lock down RLS (service_role bypasses RLS; anon/authenticated denied)
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.used_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ws_tickets ENABLE ROW LEVEL SECURITY;

-- Atomic nonce replay claim: returns TRUE on first claim, FALSE on replay
CREATE OR REPLACE FUNCTION public.claim_nonce(
  p_nonce text,
  p_ttl_seconds integer DEFAULT 600
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nonce text := btrim(coalesce(p_nonce, ''));
  v_ttl integer := GREATEST(60, LEAST(86400, coalesce(p_ttl_seconds, 600)));
  v_inserted integer := 0;
BEGIN
  IF char_length(v_nonce) < 8 OR char_length(v_nonce) > 128 THEN
    RETURN false;
  END IF;

  DELETE FROM public.used_nonces WHERE expires_at <= now();

  INSERT INTO public.used_nonces (nonce, expires_at)
  VALUES (v_nonce, now() + make_interval(secs => v_ttl))
  ON CONFLICT (nonce) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted = 1;
END;
$$;

-- Atomic single-use WebSocket ticket consumption (no KV.get+KV.delete race)
CREATE OR REPLACE FUNCTION public.consume_ws_ticket(
  p_ticket_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hash text := lower(btrim(coalesce(p_ticket_hash, '')));
  v_row record;
BEGIN
  IF char_length(v_hash) < 32 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'INVALID_TICKET_HASH');
  END IF;

  DELETE FROM public.ws_tickets WHERE expires_at <= now() AND consumed_at IS NOT NULL;

  UPDATE public.ws_tickets
     SET consumed_at = now()
   WHERE ticket_hash = v_hash
     AND consumed_at IS NULL
     AND expires_at > now()
  RETURNING subject, scopes, expires_at
  INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'TICKET_INVALID_OR_CONSUMED');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'subject', v_row.subject,
    'scopes', to_jsonb(v_row.scopes),
    'expires_at', v_row.expires_at
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_nonce(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_nonce(text, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.consume_ws_ticket(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ws_ticket(text) TO service_role;
