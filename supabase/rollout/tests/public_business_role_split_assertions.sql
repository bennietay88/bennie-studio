DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='businesses'
      AND policyname='policy_compact_select_6861f8d068'
  ) THEN
    RAISE EXCEPTION 'Legacy combined business SELECT policy remains';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='businesses'
      AND policyname='Anonymous visitors can view businesses with public websites'
      AND cmd='SELECT'
      AND roles='{anon}'
      AND qual ILIKE '%is_primary%'
      AND qual ILIKE '%archived_at%'
  ) THEN
    RAISE EXCEPTION 'Role-specific anonymous public-business policy is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='businesses'
      AND policyname='Authenticated members and staff can view businesses'
      AND cmd='SELECT'
      AND roles='{authenticated}'
      AND qual ILIKE '%is_business_owner%'
      AND qual ILIKE '%has_platform_permission%'
  ) THEN
    RAISE EXCEPTION 'Authenticated owner/staff business policy is missing';
  END IF;

  IF has_function_privilege('anon','private.is_business_owner(uuid)','EXECUTE')
     OR has_function_privilege('anon','private.business_id_matches(uuid)','EXECUTE')
     OR has_function_privilege('anon','public.has_platform_permission(text)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous role has an authenticated-only helper EXECUTE grant';
  END IF;

  IF NOT has_function_privilege('authenticated','private.is_business_owner(uuid)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.has_platform_permission(text)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated helper function EXECUTE grants were removed';
  END IF;

  IF has_column_privilege('anon','public.businesses','stripe_secret_key','SELECT')
     OR has_column_privilege('anon','public.businesses','stripe_webhook_secret','SELECT') THEN
    RAISE EXCEPTION 'Anonymous role can read Stripe secret columns';
  END IF;

  IF NOT has_column_privilege('anon','public.businesses','name','SELECT')
     OR NOT has_column_privilege('anon','public.businesses','created_at','SELECT') THEN
    RAISE EXCEPTION 'Required public business projection columns are not readable';
  END IF;

  IF NOT has_table_privilege('authenticated','public.businesses','SELECT')
     OR NOT has_table_privilege('service_role','public.businesses','SELECT') THEN
    RAISE EXCEPTION 'Authenticated or service-role business SELECT access changed';
  END IF;
END
$verify$;

SET ROLE anon;
SELECT count(*) AS public_business_rows
FROM public.public_businesses;
SELECT id,name,industry,location
FROM public.public_businesses
ORDER BY id;
RESET ROLE;

SET ROLE authenticated;
SELECT count(*) AS authenticated_owned_business_rows
FROM public.businesses
WHERE id='20000000-0000-4000-8000-000000000002'::uuid;
RESET ROLE;
