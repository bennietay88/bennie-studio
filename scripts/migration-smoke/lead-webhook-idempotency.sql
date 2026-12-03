-- Isolated fixture only; exercise the real service role and tenant role.
GRANT SELECT, INSERT, UPDATE ON public.leads TO service_role, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.leads_id_seq TO service_role, authenticated;
SET ROLE service_role;
DO $test$
DECLARE
  tenant uuid := '00000000-0000-4000-8000-000000000099';
BEGIN
  INSERT INTO public.leads(business_id, created_at, name, email, phone, message, source, source_platform, status, raw_fields, integration_request_digest, integration_payload_digest)
  VALUES (tenant, now(), 'Fixture', 'fixture@example.invalid', '123', 'Test enquiry', 'external_webhook', 'integration', 'new', '{"integration_metadata":{}}', repeat('a',64), repeat('b',64));
  BEGIN
    INSERT INTO public.leads(business_id, created_at, integration_request_digest, integration_payload_digest)
    VALUES (tenant, now(), repeat('a',64), repeat('b',64));
    RAISE EXCEPTION 'Duplicate lead webhook digest accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  INSERT INTO public.leads(business_id, created_at) VALUES (tenant, now()), (tenant, now());
END $test$;

RESET ROLE;
SET ROLE authenticated;
DO $test$
BEGIN
  INSERT INTO public.leads(business_id, created_at) VALUES ('00000000-0000-4000-8000-000000000099', now());
  BEGIN
    INSERT INTO public.leads(business_id, created_at, integration_request_digest, integration_payload_digest)
    VALUES ('00000000-0000-4000-8000-000000000099', now(), repeat('c',64), repeat('d',64));
    RAISE EXCEPTION 'Authenticated role could claim server-owned digest';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.leads SET integration_request_digest = repeat('c',64) WHERE integration_request_digest = repeat('a',64);
    RAISE EXCEPTION 'Authenticated role could modify server-owned digest';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $test$;
RESET ROLE;
