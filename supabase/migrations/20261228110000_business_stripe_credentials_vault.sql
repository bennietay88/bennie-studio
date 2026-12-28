-- Move per-business Stripe credentials out of the customer-readable businesses row.
-- Keep legacy columns temporarily (constrained to NULL) so old application instances
-- can finish draining safely. A later migration drops those columns after deployment.
CREATE TABLE IF NOT EXISTS public.business_integration_secret_registry (
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key IN ('STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET')),
  vault_id uuid NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, key)
);

ALTER TABLE public.business_integration_secret_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_integration_secret_registry FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_integration_secret_registry TO service_role;

-- Preserve any legacy values in encrypted Vault storage before clearing the old columns.
DO $migration$
DECLARE
  business_row record;
  secret_id uuid;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bennie_business_stripe_credentials_v1'));

  FOR business_row IN
    SELECT id, stripe_secret_key, stripe_webhook_secret
    FROM public.businesses
    WHERE nullif(trim(stripe_secret_key), '') IS NOT NULL
       OR nullif(trim(stripe_webhook_secret), '') IS NOT NULL
  LOOP
    IF nullif(trim(business_row.stripe_secret_key), '') IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.business_integration_secret_registry
         WHERE business_id = business_row.id AND key = 'STRIPE_SECRET_KEY'
       ) THEN
      secret_id := vault.create_secret(
        trim(business_row.stripe_secret_key),
        'bennie_business_' || replace(business_row.id::text, '-', '') || '_stripe_secret_key',
        'Bennie Studio per-business Stripe secret key'
      );
      INSERT INTO public.business_integration_secret_registry(business_id, key, vault_id, enabled)
      VALUES (business_row.id, 'STRIPE_SECRET_KEY', secret_id, true);
    END IF;

    IF nullif(trim(business_row.stripe_webhook_secret), '') IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.business_integration_secret_registry
         WHERE business_id = business_row.id AND key = 'STRIPE_WEBHOOK_SECRET'
       ) THEN
      secret_id := vault.create_secret(
        trim(business_row.stripe_webhook_secret),
        'bennie_business_' || replace(business_row.id::text, '-', '') || '_stripe_webhook_secret',
        'Bennie Studio per-business Stripe webhook signing secret'
      );
      INSERT INTO public.business_integration_secret_registry(business_id, key, vault_id, enabled)
      VALUES (business_row.id, 'STRIPE_WEBHOOK_SECRET', secret_id, true);
    END IF;
  END LOOP;
END;
$migration$;

UPDATE public.businesses
SET stripe_secret_key = NULL,
    stripe_webhook_secret = NULL
WHERE stripe_secret_key IS NOT NULL OR stripe_webhook_secret IS NOT NULL;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.businesses'::regclass
      AND conname = 'businesses_legacy_stripe_secret_must_be_null'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_legacy_stripe_secret_must_be_null
      CHECK (stripe_secret_key IS NULL);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.businesses'::regclass
      AND conname = 'businesses_legacy_stripe_webhook_secret_must_be_null'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_legacy_stripe_webhook_secret_must_be_null
      CHECK (stripe_webhook_secret IS NULL);
  END IF;
END;
$constraints$;

CREATE OR REPLACE FUNCTION public.get_business_integration_secret(p_business_id uuid, p_key text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT v.decrypted_secret
  FROM public.business_integration_secret_registry r
  JOIN vault.decrypted_secrets v ON v.id = r.vault_id
  WHERE r.business_id = p_business_id
    AND r.key = p_key
    AND r.enabled = true;
$function$;

CREATE OR REPLACE FUNCTION public.set_business_integration_secret(
  p_business_id uuid,
  p_key text,
  p_secret text,
  p_actor uuid,
  p_enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF p_business_id IS NULL
    OR p_key IS NULL
    OR p_key NOT IN ('STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET')
    OR p_actor IS NULL
    OR p_enabled IS NULL
  THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.businesses b ON b.id = p_business_id
    WHERE p.id = p_actor
      AND lower(p.status::text) = 'active'
      AND (
        p.role = 'super_admin'
        OR (
          p.role = 'business_admin'
          AND (b.owner_id = p_actor OR p.business_id = p_business_id)
        )
      )
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('bennie_business_stripe:' || p_business_id::text || ':' || p_key)
  );

  SELECT vault_id INTO v_id
  FROM public.business_integration_secret_registry
  WHERE business_id = p_business_id AND key = p_key;

  IF p_enabled THEN
    IF p_secret IS NULL
      OR char_length(p_secret) < 10
      OR char_length(p_secret) > 4096
      OR p_secret ~ '[[:space:]]'
    THEN
      RAISE EXCEPTION 'Invalid credential';
    END IF;

    IF p_key = 'STRIPE_SECRET_KEY' AND p_secret !~ '^(sk|rk)_(live|test)_' THEN
      RAISE EXCEPTION 'Invalid Stripe secret key';
    END IF;
    IF p_key = 'STRIPE_WEBHOOK_SECRET' AND p_secret !~ '^whsec_' THEN
      RAISE EXCEPTION 'Invalid Stripe webhook signing secret';
    END IF;

    IF v_id IS NULL THEN
      v_id := vault.create_secret(
        p_secret,
        'bennie_business_' || replace(p_business_id::text, '-', '') || '_' || lower(p_key),
        'Bennie Studio per-business Stripe credential'
      );
      INSERT INTO public.business_integration_secret_registry(business_id, key, vault_id, enabled)
      VALUES (p_business_id, p_key, v_id, true);
    ELSE
      PERFORM vault.update_secret(v_id, p_secret);
      UPDATE public.business_integration_secret_registry
      SET enabled = true, updated_at = now()
      WHERE business_id = p_business_id AND key = p_key;
    END IF;
  ELSE
    IF p_secret IS NOT NULL THEN
      RAISE EXCEPTION 'Invalid reset';
    END IF;
    IF v_id IS NOT NULL THEN
      DELETE FROM vault.secrets WHERE id = v_id;
      DELETE FROM public.business_integration_secret_registry
      WHERE business_id = p_business_id AND key = p_key;
    END IF;
  END IF;

  INSERT INTO public.app_runtime_config_audit(application, environment, key, action, actor)
  VALUES (
    'bennie-studio',
    'production',
    'business:' || p_business_id::text || ':' || p_key,
    CASE WHEN p_enabled THEN 'set' ELSE 'reset' END,
    p_actor
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_business_integration_secret(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_business_integration_secret(uuid, text, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_business_integration_secret(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_business_integration_secret(uuid, text, text, uuid, boolean) TO service_role;


-- A business deletion cascades to the registry; remove the corresponding
-- encrypted Vault object as well so tenant offboarding cannot orphan credentials.
CREATE OR REPLACE FUNCTION public.purge_business_integration_secret_vault_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  DELETE FROM vault.secrets WHERE id = OLD.vault_id;
  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.purge_business_integration_secret_vault_row() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS purge_business_integration_secret_vault_row ON public.business_integration_secret_registry;
CREATE TRIGGER purge_business_integration_secret_vault_row
AFTER DELETE ON public.business_integration_secret_registry
FOR EACH ROW EXECUTE FUNCTION public.purge_business_integration_secret_vault_row();
