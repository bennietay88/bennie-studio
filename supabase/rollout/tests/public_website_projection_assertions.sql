DO $verify$
DECLARE
  allowed_columns text[] := ARRAY[
    'id','business_id','theme','pages','seo','status','updated_at',
    'is_primary','is_internal_pilot','archived_at'
  ];
  unexpected_columns text[];
BEGIN
  IF has_table_privilege('anon','public.websites','SELECT') THEN
    RAISE EXCEPTION 'Anonymous table-wide SELECT remains';
  END IF;

  IF NOT has_table_privilege('authenticated','public.websites','SELECT') THEN
    RAISE EXCEPTION 'Authenticated table-wide SELECT was removed';
  END IF;

  IF NOT has_table_privilege('service_role','public.websites','SELECT') THEN
    RAISE EXCEPTION 'Service role SELECT was removed';
  END IF;

  SELECT array_agg(a.attname ORDER BY a.attnum)
  INTO unexpected_columns
  FROM pg_attribute a
  WHERE a.attrelid='public.websites'::regclass
    AND a.attnum>0 AND NOT a.attisdropped
    AND NOT (a.attname=ANY(allowed_columns))
    AND has_column_privilege('anon',a.attrelid,a.attname,'SELECT');

  IF coalesce(array_length(unexpected_columns,1),0)>0 THEN
    RAISE EXCEPTION 'Anonymous access includes private columns: %',unexpected_columns;
  END IF;

  IF NOT has_column_privilege('anon','public.websites','theme','SELECT')
     OR NOT has_column_privilege('anon','public.websites','updated_at','SELECT')
     OR NOT has_column_privilege('anon','public.websites','pages','SELECT')
     OR NOT has_column_privilege('anon','public.websites','seo','SELECT')
     OR NOT has_column_privilege('anon','public.websites','archived_at','SELECT') THEN
    RAISE EXCEPTION 'Required public rendering/filter fields are missing';
  END IF;

  IF has_column_privilege('anon','public.websites','domain_challenge','SELECT')
     OR has_column_privilege('anon','public.websites','internal_approved_by','SELECT')
     OR has_column_privilege('anon','public.websites','customer_approved_by','SELECT')
     OR has_column_privilege('anon','public.websites','generator_config','SELECT') THEN
    RAISE EXCEPTION 'Sensitive website metadata is still readable';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='websites'
      AND policyname='multi_site_public_primary_only'
      AND roles::text LIKE '%anon%'
      AND qual ILIKE '%is_primary%'
      AND qual ILIKE '%archived_at%'
  ) THEN
    RAISE EXCEPTION 'Anonymous primary-published website RLS policy is missing';
  END IF;
END
$verify$;

-- Exercise the real role boundary. Expected public ID is checked by CI.
SET ROLE anon;
SELECT id FROM public.websites ORDER BY id;
RESET ROLE;
