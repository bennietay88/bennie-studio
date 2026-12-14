SET ROLE authenticated;
INSERT INTO public.proposals VALUES (1,'Draft','{"customProjectAgreement":{}}'),(2,'Draft','{}');
UPDATE public.proposals SET status='Sent' WHERE id=1;
DO $$ BEGIN
 BEGIN UPDATE public.proposals SET status='Accepted' WHERE id=1; RAISE EXCEPTION 'acceptance bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.proposals SET config='{"nativeProject":{"state":{}}}' WHERE id=1; RAISE EXCEPTION 'state injection bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.native_project_guard_ready(); RAISE EXCEPTION 'readiness permission bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
UPDATE public.proposals SET status='Accepted' WHERE id=2;
RESET ROLE;
SET ROLE service_role;
DO $$ BEGIN IF NOT public.native_project_guard_ready() THEN RAISE EXCEPTION 'guard not ready'; END IF; END $$;
UPDATE public.proposals SET status='Accepted',config='{"customProjectAgreement":{},"nativeProject":{"state":{"version":1}}}' WHERE id=1;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN UPDATE public.proposals SET config='{"customProjectAgreement":{}}' WHERE id=1; RAISE EXCEPTION 'state rollback bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.proposals WHERE id=1; RAISE EXCEPTION 'delete bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.proposals VALUES (3,'Accepted','{"customProjectAgreement":{}}'); RAISE EXCEPTION 'insert bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE service_role;
UPDATE public.proposals SET config='{"customProjectAgreement":{},"nativeProject":{"state":{"version":2}}}' WHERE id=1;
RESET ROLE;
DO $$ BEGIN IF (SELECT config#>>'{nativeProject,state,version}' FROM public.proposals WHERE id=1)<>'2' THEN RAISE EXCEPTION 'service role update failed'; END IF; END $$;
