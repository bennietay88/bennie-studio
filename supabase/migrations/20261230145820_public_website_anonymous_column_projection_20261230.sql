-- Restrict anonymous direct reads to the fields required by the public renderer.
-- Authenticated preview/editor access is intentionally unchanged.

REVOKE SELECT ON TABLE public.websites FROM PUBLIC, anon;

GRANT SELECT (
  id,
  business_id,
  theme,
  pages,
  seo,
  status,
  updated_at,
  is_primary,
  is_internal_pilot,
  archived_at
) ON TABLE public.websites TO anon;

DO $verify$
DECLARE
  allowed_columns text[] := ARRAY[
    'id',
    'business_id',
    'theme',
    'pages',
    'seo',
    'status',
    'updated_at',
    'is_primary',
    'is_internal_pilot',
    'archived_at'
  ];
  unexpected_columns text[];
BEGIN
  IF has_table_privilege('anon', 'public.websites', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous table-wide SELECT remains on public.websites';
  END IF;

  IF NOT has_column_privilege('anon', 'public.websites', 'id', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'business_id', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'theme', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'pages', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'seo', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'status', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'updated_at', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'is_primary', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'is_internal_pilot', 'SELECT')
     OR NOT has_column_privilege('anon', 'public.websites', 'archived_at', 'SELECT') THEN
    RAISE EXCEPTION 'Required public website projection fields are not readable by anon';
  END IF;

  SELECT array_agg(a.attname ORDER BY a.attnum)
    INTO unexpected_columns
  FROM pg_attribute a
  WHERE a.attrelid = 'public.websites'::regclass
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND NOT (a.attname = ANY(allowed_columns))
    AND has_column_privilege('anon', a.attrelid, a.attname, 'SELECT');

  IF coalesce(array_length(unexpected_columns, 1), 0) > 0 THEN
    RAISE EXCEPTION 'Unexpected anonymous website columns remain readable: %', unexpected_columns;
  END IF;

  IF has_column_privilege('anon', 'public.websites', 'domain_challenge', 'SELECT')
     OR has_column_privilege('anon', 'public.websites', 'internal_approved_by', 'SELECT')
     OR has_column_privilege('anon', 'public.websites', 'customer_approved_by', 'SELECT')
     OR has_column_privilege('anon', 'public.websites', 'generator_config', 'SELECT') THEN
    RAISE EXCEPTION 'Sensitive website metadata is still readable by anon';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.websites', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated website preview access was changed';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.websites', 'SELECT') THEN
    RAISE EXCEPTION 'Service-role website access was changed';
  END IF;
END
$verify$;
