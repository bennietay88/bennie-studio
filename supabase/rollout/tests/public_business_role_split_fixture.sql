-- Disposable PostgreSQL fixture for role-separated public business lookup.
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

CREATE SCHEMA private;

CREATE TABLE public.businesses (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  plan text,
  status text,
  industry text,
  business_nature text,
  location text,
  subdomain text,
  custom_domain text,
  business_type text,
  ga_measurement_id text,
  meta_pixel_id text,
  chatbot_enabled boolean,
  chatbot_welcome_message text,
  chatbot_model text,
  owner_id uuid,
  stripe_secret_key text,
  stripe_webhook_secret text,
  private_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.websites (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id),
  status text NOT NULL,
  is_primary boolean NOT NULL DEFAULT true,
  is_internal_pilot boolean NOT NULL DEFAULT false,
  archived_at timestamptz
);

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.websites ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION private.is_super_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT false $$;

CREATE FUNCTION private.is_business_owner(target_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT target_business_id = '20000000-0000-4000-8000-000000000002'::uuid $$;

CREATE FUNCTION private.business_id_matches(target_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT false $$;

CREATE FUNCTION public.has_platform_permission(p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT false $$;

REVOKE ALL ON FUNCTION private.is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_business_owner(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION private.business_id_matches(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.has_platform_permission(text) FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA private TO anon,authenticated;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO anon,authenticated;
GRANT EXECUTE ON FUNCTION private.is_business_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.business_id_matches(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_platform_permission(text) TO authenticated;

CREATE POLICY multi_site_public_primary_only
ON public.websites FOR SELECT TO anon
USING (is_primary IS TRUE AND status='published' AND is_internal_pilot IS FALSE AND archived_at IS NULL);

-- The combined pre-fix policy is intentionally installed in the fixture.
-- The migration under test must replace it with role-separated policies.
CREATE POLICY "policy_compact_select_6861f8d068"
ON public.businesses FOR SELECT TO public
USING (
  (
    pg_has_role(CURRENT_USER, 'anon'::name, 'member'::text)
    AND EXISTS (
      SELECT 1 FROM public.websites
      WHERE websites.business_id=businesses.id
        AND websites.status='published'
    )
  )
  OR private.is_super_admin()
  OR (
    pg_has_role(CURRENT_USER, 'authenticated'::name, 'member'::text)
    AND (
      private.is_business_owner(id)
      OR private.business_id_matches(id)
      OR public.has_platform_permission('prospects')
    )
  )
);

CREATE VIEW public.public_businesses
WITH (security_invoker=true)
AS
SELECT id,name,plan,status,industry,business_nature,location,subdomain,custom_domain,
       business_type,ga_measurement_id,meta_pixel_id,chatbot_enabled,
       chatbot_welcome_message,chatbot_model,created_at
FROM public.businesses
WHERE EXISTS (
  SELECT 1 FROM public.websites w
  WHERE w.business_id=businesses.id
    AND w.status='published'
);

GRANT SELECT (
  id,name,plan,status,industry,business_nature,location,subdomain,custom_domain,
  business_type,ga_measurement_id,meta_pixel_id,chatbot_enabled,
  chatbot_welcome_message,chatbot_model,created_at
) ON public.businesses TO anon;
GRANT SELECT ON public.businesses TO authenticated,service_role;
GRANT SELECT (id,business_id,status,is_primary,is_internal_pilot,archived_at)
ON public.websites TO anon;
GRANT SELECT ON public.websites TO authenticated,service_role;
GRANT SELECT ON public.public_businesses TO anon,authenticated;

INSERT INTO public.businesses (id,name,industry,location,stripe_secret_key,stripe_webhook_secret,private_notes)
VALUES
 ('20000000-0000-4000-8000-000000000001','Public Customer','Dental Clinic','KL','sk_live_private','whsec_private','not public'),
 ('20000000-0000-4000-8000-000000000002','Tenant Customer','Accounting','Penang','sk_live_private_2','whsec_private_2','not public');

INSERT INTO public.websites (id,business_id,status,is_primary,is_internal_pilot,archived_at)
VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','published',true,false,null),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','draft',true,false,null),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','published',false,false,null);
