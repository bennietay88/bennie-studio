-- Persist each AI charge so provider-failure refunds reverse the original debit
-- exactly once, even when feature costs or calendar dates change mid-request.
ALTER TABLE public.ai_credit_ledger
  ADD COLUMN IF NOT EXISTS related_ledger_id uuid REFERENCES public.ai_credit_ledger(id),
  ADD COLUMN IF NOT EXISTS request_id uuid,
  ADD COLUMN IF NOT EXISTS usage_date date,
  ADD COLUMN IF NOT EXISTS is_chatgpt boolean;

CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_one_refund_per_debit_uidx
  ON public.ai_credit_ledger (related_ledger_id)
  WHERE event_type = 'refund' AND related_ledger_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ai_credit_ledger_one_debit_per_request_uidx
  ON public.ai_credit_ledger (user_id, request_id)
  WHERE event_type = 'debit' AND request_id IS NOT NULL;

COMMENT ON COLUMN public.ai_credit_ledger.related_ledger_id IS
  'Debit/refund relationship used to make AI provider-failure refunds idempotent.';
COMMENT ON COLUMN public.ai_credit_ledger.request_id IS
  'Client-generated AI request identity used to prevent retry double-charges.';
COMMENT ON COLUMN public.ai_credit_ledger.usage_date IS
  'Original ai_daily_usage date for reversible AI generation debits.';
COMMENT ON COLUMN public.ai_credit_ledger.is_chatgpt IS
  'Original ChatGPT entitlement flag for reversible AI generation debits.';

DROP FUNCTION IF EXISTS public.validate_and_deduct_credits(uuid, text, boolean);

CREATE FUNCTION public.validate_and_deduct_credits(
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

  SELECT id, credits_remaining, reset_date
    INTO v_balance_id, v_credits_remaining, v_reset_date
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

  IF v_credits_remaining < v_credit_cost THEN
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

  INSERT INTO public.ai_credit_ledger (
    user_id, event_type, credits, source, request_id, metadata, usage_date, is_chatgpt
  ) VALUES (
    p_user_id,
    'debit',
    v_credit_cost,
    'ai_generation',
    p_request_id,
    jsonb_build_object('feature_key', p_feature_key),
    v_usage_date,
    coalesce(p_is_chatgpt, false)
  ) RETURNING id INTO v_debit_id;

  UPDATE public.ai_credit_balances
  SET credits_remaining = credits_remaining - v_credit_cost,
      credits_used = credits_used + v_credit_cost,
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
    'credits_remaining', v_credits_remaining - v_credit_cost,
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

-- Remove the unsafe legacy signature; new callers must pass the exact debit ID.
DROP FUNCTION IF EXISTS public.refund_ai_credits(uuid, text, boolean);

CREATE FUNCTION public.refund_ai_credits(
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
BEGIN
  SELECT credits, usage_date, coalesce(is_chatgpt, false), metadata ->> 'feature_key'
    INTO v_credit_cost, v_usage_date, v_debit_is_chatgpt, v_debit_feature_key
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

  SELECT credits_remaining INTO v_credits_remaining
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
      'credits_remaining', v_credits_remaining
    );
  END IF;

  UPDATE public.ai_credit_balances
  SET credits_remaining = least(monthly_credit_limit, credits_remaining + v_credit_cost),
      credits_used = greatest(0, credits_used - v_credit_cost),
      updated_at = now()
  WHERE user_id = p_user_id
  RETURNING credits_remaining INTO v_credits_remaining;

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

-- Rollback is forward-only: do not recreate the old mutable-cost refund RPC.
-- Roll back compatible application code only after a replacement refund path is live.
