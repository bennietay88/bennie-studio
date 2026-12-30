-- Disposable PostgreSQL fixture for the anonymous website projection migration.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END
$roles$;

CREATE TABLE public.websites (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL,
  theme jsonb NOT NULL DEFAULT '{}'::jsonb,
  pages jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_primary boolean NOT NULL DEFAULT true,
  is_internal_pilot boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  domain_challenge text,
  internal_approved_by uuid,
  customer_approved_by uuid,
  custom_domain_error text,
  generator_config jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.websites ENABLE ROW LEVEL SECURITY;

CREATE POLICY multi_site_public_primary_only
ON public.websites
FOR SELECT
TO anon
USING (
  is_primary IS TRUE
  AND status='published'
  AND is_internal_pilot IS FALSE
  AND archived_at IS NULL
);

GRANT SELECT ON public.websites TO anon, authenticated, service_role;

INSERT INTO public.websites (id,business_id,status,is_primary,is_internal_pilot,archived_at,theme,pages,seo)
VALUES
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','published',true,false,null,'{"theme":"public"}','[{"title":"Home"}]','{"title":"Example"}'),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','draft',true,false,null,'{"theme":"draft"}','[]','{}'),
  ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','published',false,false,null,'{"theme":"secondary"}','[]','{}'),
  ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','published',true,true,null,'{"theme":"pilot"}','[]','{}'),
  ('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','published',true,false,now(),'{"theme":"archived"}','[]','{}');
