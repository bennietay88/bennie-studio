-- Keep anonymous public business lookup isolated from authenticated tenant/staff helpers.
-- Authenticated access continues to use the existing owner, membership and staff capabilities.

DROP POLICY IF EXISTS "policy_compact_select_6861f8d068" ON public.businesses;

DROP POLICY IF EXISTS "Anonymous visitors can view businesses with public websites" ON public.businesses;
CREATE POLICY "Anonymous visitors can view businesses with public websites"
ON public.businesses
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.websites
    WHERE websites.business_id = businesses.id
      AND websites.status = 'published'
      AND websites.is_primary IS TRUE
      AND websites.is_internal_pilot IS FALSE
      AND websites.archived_at IS NULL
  )
);

DROP POLICY IF EXISTS "Authenticated members and staff can view businesses" ON public.businesses;
CREATE POLICY "Authenticated members and staff can view businesses"
ON public.businesses
FOR SELECT
TO authenticated
USING (
  private.is_super_admin()
  OR private.is_business_owner(id)
  OR private.business_id_matches(id)
  OR has_platform_permission('prospects'::text)
  OR has_platform_permission('sales'::text)
  OR has_platform_permission('delivery'::text)
  OR has_platform_permission('approvals'::text)
  OR has_platform_permission('support'::text)
  OR has_platform_permission('customer_health'::text)
  OR has_platform_permission('billing'::text)
);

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
  ) THEN
    RAISE EXCEPTION 'Anonymous business lookup policy is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='businesses'
      AND policyname='Authenticated members and staff can view businesses'
      AND cmd='SELECT'
      AND roles='{authenticated}'
  ) THEN
    RAISE EXCEPTION 'Authenticated business lookup policy is missing';
  END IF;
END
$verify$;
