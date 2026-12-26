-- Keep the registry constraint aligned with the function's allowlist.
ALTER TABLE public.app_integration_secret_registry
  DROP CONSTRAINT IF EXISTS app_integration_secret_registry_key_check;

ALTER TABLE public.app_integration_secret_registry
  ADD CONSTRAINT app_integration_secret_registry_key_check
  CHECK (
    key = ANY (ARRAY[
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'RESEND_WEBHOOK_SECRET',
      'HOSTINGER_MAIL_WEBHOOK_SECRET',
      'HOSTINGER_MAIL_API_TOKEN',
      'RESEND_RECEIVING_API_KEY'
    ]::text[])
  );

-- Add Hostinger Mail API credentials to the existing integration Vault allowlist.
-- No existing credentials or provider assignments are changed.
CREATE OR REPLACE FUNCTION public.set_app_integration_secret(
  p_key text,
  p_secret text,
  p_actor uuid,
  p_enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF p_key IS NULL
    OR p_key NOT IN (
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'RESEND_WEBHOOK_SECRET',
      'HOSTINGER_MAIL_WEBHOOK_SECRET',
      'HOSTINGER_MAIL_API_TOKEN',
      'RESEND_RECEIVING_API_KEY'
    )
    OR p_actor IS NULL
    OR p_enabled IS NULL
  THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_actor
      AND role = 'super_admin'
      AND lower(status::text) = 'active'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('bennie_studio_integration:' || p_key)
  );
  SELECT vault_id INTO v_id
  FROM public.app_integration_secret_registry
  WHERE key = p_key;

  IF p_enabled THEN
    IF p_secret IS NULL
      OR char_length(p_secret) < 10
      OR char_length(p_secret) > 4096
      OR p_secret ~ '[[:space:]]'
    THEN
      RAISE EXCEPTION 'Invalid credential';
    END IF;

    IF p_key = 'STRIPE_SECRET_KEY' AND p_secret !~ '^(sk|rk)_live_' THEN
      RAISE EXCEPTION 'Live Stripe credential required';
    END IF;

    IF p_key IN ('STRIPE_WEBHOOK_SECRET', 'RESEND_WEBHOOK_SECRET')
      AND p_secret !~ '^whsec_'
    THEN
      RAISE EXCEPTION 'Invalid signing credential';
    END IF;

    IF p_key = 'RESEND_RECEIVING_API_KEY' AND p_secret !~ '^re_' THEN
      RAISE EXCEPTION 'Invalid receiving credential';
    END IF;

    IF v_id IS NULL THEN
      v_id := vault.create_secret(
        p_secret,
        'bennie_studio_integration_production_' || p_key,
        'Bennie Studio production integration credential'
      );
      INSERT INTO public.app_integration_secret_registry(key, vault_id, enabled)
      VALUES (p_key, v_id, true);
    ELSE
      PERFORM vault.update_secret(v_id, p_secret);
      UPDATE public.app_integration_secret_registry
      SET enabled = true, updated_at = now()
      WHERE key = p_key;
    END IF;
  ELSE
    IF p_secret IS NOT NULL THEN
      RAISE EXCEPTION 'Invalid reset';
    END IF;
    UPDATE public.app_integration_secret_registry
    SET enabled = false, updated_at = now()
    WHERE key = p_key;
  END IF;

  INSERT INTO public.app_runtime_config_audit(application, environment, key, action, actor)
  VALUES (
    'bennie-studio',
    'production',
    p_key,
    CASE WHEN p_enabled THEN 'set' ELSE 'reset' END,
    p_actor
  );
END;
$function$;
