-- Provision one recoverable, server-only WordPress snapshot key without returning
-- secret material to the migration runner. Do not rotate or overwrite a key.
DO $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bennie_studio_native_wordpress_recovery_v1'));
  IF NOT EXISTS(SELECT 1 FROM vault.secrets WHERE name='bennie_studio_native_wordpress_recovery_v1') THEN
    IF EXISTS(SELECT 1 FROM public.native_wordpress_deployments WHERE recovery_encrypted IS NOT NULL) THEN
      RAISE EXCEPTION 'Existing encrypted recovery snapshots require the original key';
    END IF;
    PERFORM vault.create_secret(pg_catalog.encode(extensions.gen_random_bytes(32),'base64'),'bennie_studio_native_wordpress_recovery_v1','Bennie Studio native WordPress snapshot recovery key v1; preserve on migration');
  END IF;
END
$$;
CREATE OR REPLACE FUNCTION public.get_native_wordpress_recovery_key()
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets
  WHERE name='bennie_studio_native_wordpress_recovery_v1'
$$;
CREATE OR REPLACE FUNCTION public.native_wordpress_recovery_key_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(public.get_native_wordpress_recovery_key() ~ '^[A-Za-z0-9+/]{43}=$',false)
$$;
REVOKE ALL ON FUNCTION public.get_native_wordpress_recovery_key(),public.native_wordpress_recovery_key_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_native_wordpress_recovery_key(),public.native_wordpress_recovery_key_ready() TO service_role;
