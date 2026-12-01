-- Keep the website content version monotonic for the versioned public content cache.
-- This is additive and leaves every existing website row and publication status intact.
CREATE OR REPLACE FUNCTION public.bs_touch_website_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bs_touch_website_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bs_websites_updated_at ON public.websites;
CREATE TRIGGER bs_websites_updated_at
  BEFORE UPDATE ON public.websites
  FOR EACH ROW
  EXECUTE FUNCTION public.bs_touch_website_updated_at();

COMMENT ON FUNCTION public.bs_touch_website_updated_at() IS
  'Advances website content version timestamps used by the versioned published website cache.';

-- Rollback: DROP TRIGGER IF EXISTS bs_websites_updated_at ON public.websites;
-- DROP FUNCTION IF EXISTS public.bs_touch_website_updated_at();
