SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.customer_satisfaction_responses; RAISE EXCEPTION 'feedback exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.native_wordpress_deployments; RAISE EXCEPTION 'recovery exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.customer_satisfaction_summary(); RAISE EXCEPTION 'summary exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE service_role;
DO $$ DECLARE s jsonb; BEGIN
 SELECT public.customer_satisfaction_summary() INTO s;
 IF (s->0->>'responses')::int<>0 OR s->0->>'csat_percent' IS NOT NULL THEN RAISE EXCEPTION 'empty state fabricated'; END IF;
 IF public.record_support_satisfaction('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000098',5::smallint,'wrong owner') THEN RAISE EXCEPTION 'wrong owner'; END IF;
 IF public.record_support_satisfaction('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000099',5::smallint,'open ticket') THEN RAISE EXCEPTION 'open ticket'; END IF;
 IF NOT public.record_support_satisfaction('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000099',2::smallint,'fixture') THEN RAISE EXCEPTION 'valid feedback failed'; END IF;
 IF public.record_support_satisfaction('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000099',5::smallint,'duplicate') THEN RAISE EXCEPTION 'duplicate feedback'; END IF;
 SELECT public.customer_satisfaction_summary() INTO s;
 IF (s->1->>'responses')::int<>1 OR (s->1->>'needs_review')::int<>1 OR (s->1->>'average')::numeric<>2 OR (s->1->>'csat_percent')::numeric<>0 THEN RAISE EXCEPTION 'feedback aggregation mismatch'; END IF;
 INSERT INTO public.customer_satisfaction_responses(source_kind,source_id,rating) VALUES('custom_project','00000000-0000-4000-8000-000000000001',5);
 SELECT public.customer_satisfaction_summary() INTO s;
 IF (s->0->>'csat_percent')::numeric<>100 THEN RAISE EXCEPTION 'project CSAT mismatch'; END IF;
 INSERT INTO public.native_wordpress_deployments(proposal_id,hostname,site_url,theme_slug,artifact_sha256,review_at,status) VALUES('00000000-0000-4000-8000-000000000001','fixture.example.com','https://fixture.example.com','sitefoundry-fixture',repeat('a',64),'review','running');
 BEGIN
 INSERT INTO public.native_wordpress_deployments(proposal_id,hostname,site_url,theme_slug,artifact_sha256,review_at,status) VALUES('00000000-0000-4000-8000-000000000002','fixture.example.com','https://fixture.example.com','sitefoundry-other',repeat('b',64),'review','running');
 RAISE EXCEPTION 'duplicate host accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
RESET ROLE;
