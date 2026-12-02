-- Candidate purchased-credit policy: monthly allowance first; purchased credits carry forward.
-- Do not enable paid sales until refund/chargeback policy, catalogue and Stripe sandbox are approved.
ALTER TABLE public.ai_credit_balances ADD COLUMN IF NOT EXISTS purchased_credits_remaining integer NOT NULL DEFAULT 0 CHECK(purchased_credits_remaining>=0);
-- Legacy grants cannot be inferred from aggregate business counters. The production
-- ledger was empty at review; any unexpected historical grant must be reconciled.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.ai_credit_ledger WHERE event_type='top_up' AND user_id IS NULL) THEN
  RAISE EXCEPTION 'LEGACY_TOPUP_RECONCILIATION_REQUIRED';
 END IF;
END $$;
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
  v_owner_id uuid;
  v_expected_owner uuid;
BEGIN
  IF p_business_id IS NULL
     OR p_stripe_event_id IS NULL OR btrim(p_stripe_event_id) = ''
     OR p_checkout_session_id IS NULL OR btrim(p_checkout_session_id) = ''
     OR p_credits IS NULL OR p_credits < 1 OR p_credits > 1000000 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_TOPUP' USING ERRCODE = '22023';
  END IF;

  -- Capture the owner at checkout; do not redirect a historical purchase to a new owner.
  v_expected_owner := nullif(p_metadata->>'ownerId','')::uuid;
  SELECT owner_id INTO v_owner_id FROM public.businesses WHERE id=p_business_id FOR SHARE;
  IF v_owner_id IS NULL OR v_owner_id IS DISTINCT FROM v_expected_owner
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=v_owner_id AND business_id=p_business_id AND status='active')
     OR NOT EXISTS (SELECT 1 FROM public.ai_credit_balances WHERE user_id=v_owner_id) THEN
    RAISE EXCEPTION 'CREDIT_TOPUP_OWNER_RECONCILIATION_REQUIRED';
  END IF;
  INSERT INTO public.ai_credit_ledger (
    user_id, business_id, event_type, credits, source, stripe_payment_intent_id,
    stripe_event_id, stripe_checkout_session_id, metadata
  ) VALUES (
    v_owner_id, p_business_id, 'top_up', p_credits, 'stripe_checkout', p_payment_intent_id,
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

  UPDATE public.ai_credit_balances
     SET purchased_credits_remaining = purchased_credits_remaining + p_credits,
         updated_at=now()
   WHERE user_id = v_owner_id
   RETURNING purchased_credits_remaining INTO v_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BALANCE_NOT_FOUND' USING ERRCODE = 'P0002';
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


CREATE OR REPLACE FUNCTION public.validate_and_deduct_credits(
  p_user_id uuid,
  p_feature_key text,
  p_is_chatgpt boolean,
  p_request_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_plan_slug text;
  v_daily_limit integer;
  v_chatgpt_enabled boolean;
  v_chatgpt_limit integer;
  v_credit_cost integer;
  v_balance_id uuid;
  v_credits_remaining integer;
  v_reset_date timestamptz;
  v_purchased integer;
  v_monthly_debit integer;
  v_purchased_debit integer;
  v_daily_requests integer := 0;
  v_chatgpt_actions integer := 0;
  v_usage_date date := current_date;
  v_debit_id uuid;
  v_existing_debit_id uuid;
BEGIN
  IF p_request_id IS NOT NULL THEN
    SELECT id INTO v_existing_debit_id
    FROM public.ai_credit_ledger
    WHERE user_id = p_user_id AND request_id = p_request_id AND event_type = 'debit';
    IF FOUND THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'AI_REQUEST_ALREADY_PROCESSED',
        'debit_id', v_existing_debit_id
      );
    END IF;
  END IF;

  SELECT p.slug, p.daily_request_limit, p.chatgpt_enabled, p.monthly_chatgpt_action_limit
    INTO v_plan_slug, v_daily_limit, v_chatgpt_enabled, v_chatgpt_limit
  FROM public.user_subscriptions us
  JOIN public.plans p ON us.plan_id = p.id
  WHERE us.user_id = p_user_id
    AND us.status IN ('active','trialing')
    AND (us.current_period_end IS NULL OR us.current_period_end >= now())
  ORDER BY us.current_period_end DESC NULLS LAST
  LIMIT 1;

  IF v_plan_slug IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'AI_ENTITLEMENT_REQUIRED');
  END IF;

  SELECT credit_cost INTO v_credit_cost
  FROM public.ai_feature_costs
  WHERE feature_key = p_feature_key AND is_active = true;
  IF v_credit_cost IS NULL OR v_credit_cost <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'FEATURE_NOT_FOUND');
  END IF;

  SELECT id, credits_remaining, reset_date, purchased_credits_remaining
    INTO v_balance_id, v_credits_remaining, v_reset_date, v_purchased
  FROM public.ai_credit_balances
  WHERE user_id = p_user_id
  FOR UPDATE;
  IF v_balance_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'AI_ENTITLEMENT_REQUIRED');
  END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT id INTO v_existing_debit_id
    FROM public.ai_credit_ledger
    WHERE user_id = p_user_id AND request_id = p_request_id AND event_type = 'debit'
    FOR UPDATE;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'AI_REQUEST_ALREADY_PROCESSED',
        'debit_id', v_existing_debit_id
      );
    END IF;
  END IF;

  IF v_reset_date IS NOT NULL AND v_reset_date <= now() THEN
    UPDATE public.ai_credit_balances
    SET credits_remaining = monthly_credit_limit,
        credits_used = 0,
        reset_date = now() + interval '1 month',
        updated_at = now()
    WHERE id = v_balance_id
    RETURNING credits_remaining, reset_date INTO v_credits_remaining, v_reset_date;
  END IF;

  IF v_credits_remaining::bigint + v_purchased::bigint < v_credit_cost THEN
    RETURN jsonb_build_object('success', false, 'error', 'INSUFFICIENT_CREDITS');
  END IF;

  SELECT coalesce(request_count, 0), coalesce(chatgpt_action_count, 0)
    INTO v_daily_requests, v_chatgpt_actions
  FROM public.ai_daily_usage
  WHERE user_id = p_user_id AND usage_date = v_usage_date;

  IF coalesce(v_daily_requests, 0) >= coalesce(v_daily_limit, 20) THEN
    RETURN jsonb_build_object('success', false, 'error', 'DAILY_LIMIT_EXCEEDED');
  END IF;
  IF p_is_chatgpt AND NOT coalesce(v_chatgpt_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'CHATGPT_NOT_ALLOWED');
  END IF;
  IF p_is_chatgpt AND coalesce(v_chatgpt_actions, 0) >= coalesce(v_chatgpt_limit, 0) THEN
    RETURN jsonb_build_object('success', false, 'error', 'CHATGPT_DAILY_LIMIT_EXCEEDED');
  END IF;

  v_monthly_debit := least(v_credits_remaining, v_credit_cost);
  v_purchased_debit := v_credit_cost - v_monthly_debit;

  INSERT INTO public.ai_credit_ledger (
    user_id, event_type, credits, source, request_id, metadata, usage_date, is_chatgpt
  ) VALUES (
    p_user_id,
    'debit',
    v_credit_cost,
    'ai_generation',
    p_request_id,
    jsonb_build_object('feature_key', p_feature_key, 'monthly_debit', v_monthly_debit, 'purchased_debit', v_purchased_debit, 'balance_reset_date', v_reset_date),
    v_usage_date,
    coalesce(p_is_chatgpt, false)
  ) RETURNING id INTO v_debit_id;

  UPDATE public.ai_credit_balances
  SET credits_remaining = credits_remaining - v_monthly_debit,
      credits_used = credits_used + v_monthly_debit,
      purchased_credits_remaining = purchased_credits_remaining - v_purchased_debit,
      updated_at = now()
  WHERE id = v_balance_id;

  INSERT INTO public.ai_daily_usage (user_id, usage_date, request_count, credits_used, chatgpt_action_count)
  VALUES (p_user_id, v_usage_date, 1, v_credit_cost, CASE WHEN p_is_chatgpt THEN 1 ELSE 0 END)
  ON CONFLICT (user_id, usage_date) DO UPDATE SET
    request_count = public.ai_daily_usage.request_count + 1,
    credits_used = public.ai_daily_usage.credits_used + v_credit_cost,
    chatgpt_action_count = public.ai_daily_usage.chatgpt_action_count + CASE WHEN p_is_chatgpt THEN 1 ELSE 0 END;

  RETURN jsonb_build_object(
    'success', true,
    'credits_charged', v_credit_cost,
    'credits_remaining', v_credits_remaining - v_monthly_debit,
    'purchased_credits_remaining', v_purchased - v_purchased_debit,
    'available_credits', v_credits_remaining::bigint + v_purchased::bigint - v_credit_cost,
    'debit_id', v_debit_id,
    'request_id', p_request_id,
    'usage_date', v_usage_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_and_deduct_credits(uuid, text, boolean, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_and_deduct_credits(uuid, text, boolean, uuid)
  TO service_role;


CREATE OR REPLACE FUNCTION public.refund_ai_credits(
  p_user_id uuid,
  p_feature_key text,
  p_is_chatgpt boolean,
  p_debit_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_credit_cost integer;
  v_usage_date date;
  v_debit_is_chatgpt boolean;
  v_debit_feature_key text;
  v_refund_id uuid;
  v_credits_remaining integer;
  v_purchased integer;
  v_monthly_debit integer;
  v_purchased_debit integer;
  v_debit_reset timestamptz;
  v_current_reset timestamptz;
  v_meta jsonb;
BEGIN
  SELECT credits, usage_date, coalesce(is_chatgpt, false), metadata ->> 'feature_key', metadata
    INTO v_credit_cost, v_usage_date, v_debit_is_chatgpt, v_debit_feature_key, v_meta
  FROM public.ai_credit_ledger
  WHERE id = p_debit_id
    AND user_id = p_user_id
    AND event_type = 'debit'
  FOR UPDATE;

  IF NOT FOUND OR v_credit_cost IS NULL OR v_credit_cost <= 0 OR v_usage_date IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'AI_DEBIT_NOT_FOUND');
  END IF;
  IF v_debit_feature_key IS DISTINCT FROM p_feature_key
     OR v_debit_is_chatgpt IS DISTINCT FROM coalesce(p_is_chatgpt, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'AI_DEBIT_SCOPE_MISMATCH');
  END IF;

  v_monthly_debit := coalesce((v_meta->>'monthly_debit')::int,v_credit_cost);
  v_purchased_debit := coalesce((v_meta->>'purchased_debit')::int,0);
  v_debit_reset := (v_meta->>'balance_reset_date')::timestamptz;
  IF v_monthly_debit<0 OR v_purchased_debit<0 OR v_monthly_debit+v_purchased_debit<>v_credit_cost THEN RAISE EXCEPTION 'AI_DEBIT_SPLIT_INVALID'; END IF;
  SELECT credits_remaining,purchased_credits_remaining,reset_date INTO v_credits_remaining,v_purchased,v_current_reset
  FROM public.ai_credit_balances
  WHERE user_id = p_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'BALANCE_NOT_FOUND');
  END IF;

  INSERT INTO public.ai_credit_ledger (
    user_id, event_type, credits, source, related_ledger_id, usage_date, is_chatgpt, metadata
  ) VALUES (
    p_user_id,
    'refund',
    v_credit_cost,
    'ai_generation_failure',
    p_debit_id,
    v_usage_date,
    v_debit_is_chatgpt,
    jsonb_build_object('feature_key', v_debit_feature_key)
  )
  ON CONFLICT (related_ledger_id)
    WHERE event_type = 'refund' AND related_ledger_id IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_refund_id;

  IF v_refund_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'credits_refunded', 0,
      'credits_remaining', v_credits_remaining,
      'purchased_credits_remaining', v_purchased
    );
  END IF;

  UPDATE public.ai_credit_balances
  SET credits_remaining = CASE WHEN (NOT (v_meta ? 'balance_reset_date') OR v_debit_reset IS NOT DISTINCT FROM v_current_reset) THEN least(monthly_credit_limit, credits_remaining + v_monthly_debit) ELSE credits_remaining END,
      credits_used = CASE WHEN (NOT (v_meta ? 'balance_reset_date') OR v_debit_reset IS NOT DISTINCT FROM v_current_reset) THEN greatest(0, credits_used - v_monthly_debit) ELSE credits_used END,
      purchased_credits_remaining = purchased_credits_remaining + v_purchased_debit,
      updated_at = now()
  WHERE user_id = p_user_id
  RETURNING credits_remaining,purchased_credits_remaining INTO v_credits_remaining,v_purchased;

  UPDATE public.ai_daily_usage
  SET request_count = greatest(0, request_count - 1),
      credits_used = greatest(0, credits_used - v_credit_cost),
      chatgpt_action_count = greatest(0, chatgpt_action_count - CASE WHEN v_debit_is_chatgpt THEN 1 ELSE 0 END)
  WHERE user_id = p_user_id AND usage_date = v_usage_date;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'credits_refunded', v_credit_cost,
    'credits_remaining', v_credits_remaining,
    'purchased_credits_remaining', v_purchased,
    'refund_id', v_refund_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.refund_ai_credits(uuid, text, boolean, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_ai_credits(uuid, text, boolean, uuid)
  TO service_role;

COMMENT ON FUNCTION public.refund_ai_credits(uuid, text, boolean, uuid) IS
  'Refunds a specific AI debit once, restoring its charged amount and original usage date.';


NOTIFY pgrst, 'reload schema';
