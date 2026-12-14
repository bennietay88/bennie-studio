SET ROLE service_role;
INSERT INTO public.custom_project_builds(proposal_id,revision,brief,plan,stage_minutes,theme_slug,artifact_sha256,zip_base64,previews,qa,recorded_by)
VALUES('00000000-0000-4000-8000-000000000001',1,'{}','{}','{"brief":null,"strategy":null,"design":null,"build":null,"qa":null,"revision":null,"handover":null}','sitefoundry-00000000000040008000000000000001',repeat('a',64),repeat('A',28),'[]','{}','00000000-0000-4000-8000-000000000099');
INSERT INTO public.custom_project_review_feedback(proposal_id,build_revision,review_at,feedback)
VALUES('00000000-0000-4000-8000-000000000001',1,'fixture-review','Change the heading');
INSERT INTO public.custom_project_time_snapshots(proposal_id,revision,stage_minutes,evidence,recorded_by)
VALUES('00000000-0000-4000-8000-000000000001',1,'{"brief":10,"strategy":null,"design":null,"build":20,"qa":null,"revision":null,"handover":null}','Fixture minutes','00000000-0000-4000-8000-000000000099');
DO $$ DECLARE m jsonb; BEGIN
 SELECT public.custom_production_metrics() INTO m;
 IF (m->>'projectsWithTime')::int<>1 OR (m->>'completeTimeSamples')::int<>0 OR m->>'averageCompleteHours' IS NOT NULL THEN RAISE EXCEPTION 'partial time counted as complete'; END IF;
 IF public.valid_custom_production_minutes('{"brief":-1}'::jsonb) THEN RAISE EXCEPTION 'invalid timing accepted'; END IF;
 BEGIN UPDATE public.custom_project_builds SET plan='{}'; RAISE EXCEPTION 'build mutable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.custom_project_time_snapshots; RAISE EXCEPTION 'time revision deletable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.custom_project_review_feedback(proposal_id,build_revision,review_at,feedback) VALUES('00000000-0000-4000-8000-000000000001',1,'fixture-review','Duplicate review'); RAISE EXCEPTION 'duplicate feedback allowed'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO public.custom_project_review_feedback(proposal_id,build_revision,review_at,feedback) VALUES('00000000-0000-4000-8000-000000000002',1,'fixture-review','Unrelated review'); RAISE EXCEPTION 'unrelated feedback allowed'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_project_builds; RAISE EXCEPTION 'archive exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.custom_project_review_feedback; RAISE EXCEPTION 'feedback exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.custom_project_time_snapshots; RAISE EXCEPTION 'staff time exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.custom_production_metrics(); RAISE EXCEPTION 'metrics exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_project_builds; RAISE EXCEPTION 'archive exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
