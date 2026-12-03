-- Run as the isolated database owner; verify unique delivery keys without touching live data.
DO $test$
DECLARE
  tenant uuid := '00000000-0000-4000-8000-000000000099';
BEGIN
  INSERT INTO public.leads(business_id, created_at, integration_request_digest, integration_payload_digest)
  VALUES (tenant, now(), repeat('a',64), repeat('b',64));
  BEGIN
    INSERT INTO public.leads(business_id, created_at, integration_request_digest, integration_payload_digest)
    VALUES (tenant, now(), repeat('a',64), repeat('b',64));
    RAISE EXCEPTION 'Duplicate lead webhook digest accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  INSERT INTO public.leads(business_id, created_at) VALUES (tenant, now()), (tenant, now());
END $test$;
