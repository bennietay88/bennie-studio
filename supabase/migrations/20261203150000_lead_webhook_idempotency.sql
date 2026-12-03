-- Optional idempotency for legacy-compatible lead webhook deliveries.
-- Apply before enabling callers that supply Idempotency-Key.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS integration_request_digest text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS integration_payload_digest text;
CREATE UNIQUE INDEX IF NOT EXISTS leads_integration_request_unique
  ON public.leads (business_id, integration_request_digest)
  WHERE integration_request_digest IS NOT NULL;

-- Authenticated CRM clients can still insert/update ordinary lead fields, but
-- cannot claim or alter the server-owned idempotency marker.
CREATE OR REPLACE FUNCTION public.guard_lead_integration_digests()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.integration_request_digest IS NOT NULL OR NEW.integration_payload_digest IS NOT NULL THEN
        RAISE EXCEPTION 'Integration idempotency fields are server-owned' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.integration_request_digest IS DISTINCT FROM OLD.integration_request_digest
       OR NEW.integration_payload_digest IS DISTINCT FROM OLD.integration_payload_digest
       OR (OLD.integration_request_digest IS NOT NULL AND NEW.business_id IS DISTINCT FROM OLD.business_id) THEN
      RAISE EXCEPTION 'Integration idempotency fields are server-owned' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_lead_integration_digests ON public.leads;
CREATE TRIGGER guard_lead_integration_digests BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.guard_lead_integration_digests();

COMMIT;
