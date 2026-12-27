-- Security hardening release: keep privileged prospect maintenance RPCs
-- behind unexposed implementation functions and bound public asset uploads.
--
-- The six RPCs retain their existing signatures/defaults and authorization
-- checks. Public wrappers are SECURITY INVOKER; privileged implementations
-- are moved to a non-exposed schema, following the established app_rpc_impl
-- pattern used by the monthly-update RPC hardening migration.

SET LOCAL search_path = public, pg_catalog;

CREATE SCHEMA IF NOT EXISTS app_rpc_impl AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA app_rpc_impl FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA app_rpc_impl TO authenticated, service_role;

DO $migration$
DECLARE
  f record;
  arg_pass text;
  v_count integer := 0;
BEGIN
  FOR f IN
    SELECT
      p.oid,
      p.proname,
      pg_get_function_arguments(p.oid) AS signature_args,
      pg_get_function_identity_arguments(p.oid) AS identity_args,
      pg_get_function_result(p.oid) AS result_type,
      p.provolatile,
      p.pronargs
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname = ANY (ARRAY[
        'archive_prospect',
        'list_archived_prospects',
        'permanently_delete_prospect',
        'restore_prospect',
        'soft_delete_prospect',
        'soft_delete_prospects'
      ])
    ORDER BY p.proname
  LOOP
    v_count := v_count + 1;

    IF pg_get_functiondef(f.oid) NOT LIKE 'CREATE OR REPLACE FUNCTION public.%' THEN
      RAISE EXCEPTION 'Unexpected privileged RPC definition for %', f.proname;
    END IF;

    EXECUTE replace(
      pg_get_functiondef(f.oid),
      'CREATE OR REPLACE FUNCTION public.',
      'CREATE OR REPLACE FUNCTION app_rpc_impl.'
    );

    EXECUTE format(
      'REVOKE ALL ON FUNCTION app_rpc_impl.%I(%s) FROM PUBLIC, anon, authenticated',
      f.proname,
      f.identity_args
    );
    EXECUTE format(
      'GRANT EXECUTE ON FUNCTION app_rpc_impl.%I(%s) TO authenticated, service_role',
      f.proname,
      f.identity_args
    );

    SELECT string_agg('$' || i::text, ',' ORDER BY i)
      INTO arg_pass
    FROM generate_series(1, f.pronargs) AS i;

    EXECUTE format(
      'CREATE OR REPLACE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql %s SECURITY INVOKER SET search_path = '''' AS $wrapped$ SELECT * FROM app_rpc_impl.%I(%s) $wrapped$',
      f.proname,
      f.signature_args,
      f.result_type,
      CASE f.provolatile
        WHEN 's' THEN 'STABLE'
        WHEN 'i' THEN 'IMMUTABLE'
        ELSE 'VOLATILE'
      END,
      f.proname,
      coalesce(arg_pass, '')
    );

    EXECUTE format(
      'REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
      f.proname,
      f.identity_args
    );
    EXECUTE format(
      'GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated, service_role',
      f.proname,
      f.identity_args
    );
  END LOOP;

  IF v_count <> 6 THEN
    RAISE EXCEPTION 'Expected exactly six prospect RPCs, found %', v_count;
  END IF;
END
$migration$;

-- Website media backup code accepts immutable JPEG/PNG/WebP assets up to 5 MiB.
-- The live bucket previously had no upload size or MIME restrictions. Existing
-- stored assets were checked before setting these limits (WebP and PNG only).
DO $bucket$
DECLARE
  v_count integer;
BEGIN
  UPDATE storage.buckets
  SET file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
  WHERE id = 'website-assets';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected website-assets bucket to exist exactly once; updated % rows', v_count;
  END IF;
END
$bucket$;
