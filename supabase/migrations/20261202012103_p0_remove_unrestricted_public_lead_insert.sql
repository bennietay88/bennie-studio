-- Applied to production 2026-12-02 as migration 20261202012103.
-- Public website enquiries, interactions, CRM and webhook intake use server-owned endpoints.
-- Preserve existing RLS-scoped authenticated CRM permissions for backward compatibility.
SET LOCAL lock_timeout = '5s';
DROP POLICY IF EXISTS "Public can insert leads" ON public.leads;
REVOKE INSERT ON TABLE public.leads FROM anon;
DO $verify$
BEGIN
  IF has_table_privilege('anon','public.leads','INSERT') THEN RAISE EXCEPTION 'Anonymous lead INSERT remains granted'; END IF;
  IF NOT has_table_privilege('service_role','public.leads','INSERT') THEN RAISE EXCEPTION 'Server lead INSERT privilege missing'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='Public can insert leads') THEN RAISE EXCEPTION 'Legacy policy remains'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='leads' AND policyname='Business members can manage own leads') THEN RAISE EXCEPTION 'Tenant CRM policy missing'; END IF;
END $verify$;
