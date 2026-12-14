-- Staged rollout. Apply through the reviewed migration workflow only after disposable SQL and application CI.
CREATE OR REPLACE FUNCTION public.protect_native_custom_project_proposal()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user IN ('service_role','postgres') THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF coalesce(OLD.config ? 'nativeProject',false) OR
       (coalesce(OLD.config ? 'customProjectAgreement',false) AND OLD.status = 'Accepted') THEN
      RAISE EXCEPTION 'Native project state is server managed' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF coalesce(OLD.config ? 'nativeProject',false) OR
       (coalesce(OLD.config ? 'customProjectAgreement',false) AND OLD.status = 'Accepted') THEN
      RAISE EXCEPTION 'Accepted native project state is server managed' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF coalesce(NEW.config ? 'nativeProject',false) OR
     (coalesce(NEW.config ? 'customProjectAgreement',false) AND NEW.status = 'Accepted') THEN
    RAISE EXCEPTION 'Native project acceptance and payment state are server managed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_native_custom_project_proposal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS protect_native_custom_project_proposal ON public.proposals;
CREATE TRIGGER protect_native_custom_project_proposal
BEFORE INSERT OR UPDATE OR DELETE ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.protect_native_custom_project_proposal();

CREATE OR REPLACE FUNCTION public.native_project_guard_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger t
    WHERE t.tgrelid = to_regclass('public.proposals')
      AND t.tgname = 'protect_native_custom_project_proposal'
      AND t.tgenabled IN ('O','A')
      AND t.tgfoid = to_regprocedure('public.protect_native_custom_project_proposal()')
      AND t.tgtype = 31
      AND NOT t.tgisinternal
  )
$$;
REVOKE ALL ON FUNCTION public.native_project_guard_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.native_project_guard_ready() TO service_role;
