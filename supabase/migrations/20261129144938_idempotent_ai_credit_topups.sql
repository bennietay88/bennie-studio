-- Make legacy Stripe AI-credit top-ups atomic with their ledger entry. New
-- identity columns are nullable so the existing ledger remains untouched.
ALTER TABLE public.ai_credit_ledger
  ADD COLUMN IF NOT EXISTS stripe_event_id text,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text;

CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_stripe_event_uidx
  ON public.ai_credit_ledger (stripe_event_id)
  WHERE stripe_event_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_checkout_session_uidx
  ON public.ai_credit_ledger (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.grant_ai_credit_topup(
  p_business_id uuid,
  p_credits integer,
  p_stripe_event_id text,
  p_checkout_session_id text,
  p_payment_intent_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ledger_id uuid;
  v_existing_business_id uuid;
  v_existing_credits integer;
  v_existing_session_id text;
  v_balance integer;
BEGIN
  IF p_business_id IS NULL
     OR p_stripe_event_id IS NULL OR btrim(p_stripe_event_id) = ''
     OR p_checkout_session_id IS NULL OR btrim(p_checkout_session_id) = ''
     OR p_credits IS NULL OR p_credits < 1 OR p_credits > 1000000 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_TOPUP' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.ai_credit_ledger (
    business_id, event_type, credits, source, stripe_payment_intent_id,
    stripe_event_id, stripe_checkout_session_id, metadata
  ) VALUES (
    p_business_id, 'top_up', p_credits, 'stripe_checkout', p_payment_intent_id,
    p_stripe_event_id, p_checkout_session_id, coalesce(p_metadata, '{}'::jsonb)
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_ledger_id;

  IF v_ledger_id IS NULL THEN
    SELECT business_id, credits, stripe_checkout_session_id
      INTO v_existing_business_id, v_existing_credits, v_existing_session_id
      FROM public.ai_credit_ledger
      WHERE stripe_checkout_session_id = p_checkout_session_id;

    IF FOUND THEN
      IF v_existing_business_id IS DISTINCT FROM p_business_id
         OR v_existing_credits IS DISTINCT FROM p_credits THEN
        RAISE EXCEPTION 'CREDIT_TOPUP_IDEMPOTENCY_SCOPE_MISMATCH' USING ERRCODE = '23505';
      END IF;
      IF EXISTS (
        SELECT 1 FROM public.ai_credit_ledger
        WHERE stripe_event_id = p_stripe_event_id
          AND stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
      ) THEN
        RAISE EXCEPTION 'CREDIT_TOPUP_IDEMPOTENCY_SCOPE_MISMATCH' USING ERRCODE = '23505';
      END IF;
    ELSE
      SELECT business_id, credits, stripe_checkout_session_id
        INTO v_existing_business_id, v_existing_credits, v_existing_session_id
        FROM public.ai_credit_ledger
        WHERE stripe_event_id = p_stripe_event_id;

      IF NOT FOUND
         OR v_existing_business_id IS DISTINCT FROM p_business_id
         OR v_existing_credits IS DISTINCT FROM p_credits
         OR v_existing_session_id IS DISTINCT FROM p_checkout_session_id THEN
        RAISE EXCEPTION 'CREDIT_TOPUP_IDEMPOTENCY_SCOPE_MISMATCH' USING ERRCODE = '23505';
      END IF;
    END IF;

    IF v_existing_session_id IS DISTINCT FROM p_checkout_session_id THEN
      RAISE EXCEPTION 'CREDIT_TOPUP_IDEMPOTENCY_SCOPE_MISMATCH' USING ERRCODE = '23505';
    END IF;

    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'credits_added', 0
    );
  END IF;

  UPDATE public.businesses
     SET ai_credits = coalesce(ai_credits, 0) + p_credits
   WHERE id = p_business_id
   RETURNING ai_credits INTO v_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BUSINESS_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'credits_added', p_credits,
    'credits_balance', v_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.grant_ai_credit_topup(uuid, integer, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_ai_credit_topup(uuid, integer, text, text, text, jsonb)
  TO service_role;

COMMENT ON FUNCTION public.grant_ai_credit_topup(uuid, integer, text, text, text, jsonb) IS
  'Atomically grants a paid Stripe credit top-up once per event and checkout session.';

-- Rollback after the dependent application version is removed:
-- REVOKE ALL ON FUNCTION public.grant_ai_credit_topup(uuid, integer, text, text, text, jsonb) FROM service_role;
-- DROP FUNCTION public.grant_ai_credit_topup(uuid, integer, text, text, text, jsonb);
-- Keep the nullable ledger identifiers and unique indexes: they are audit data
-- and dropping them would erase idempotency evidence for already granted packs.
