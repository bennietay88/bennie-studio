SET ROLE service_role;
INSERT INTO public.custom_production_design_library(proposal_id,build_revision,name,preset,recorded_by)
VALUES('00000000-0000-4000-8000-000000000001',1,'Disposable layout recipe','{"version":1,"packId":"editorial_authority","packVersion":"1.1.0","sections":[{"kind":"hero","layout":"editorial_split"}]}','00000000-0000-4000-8000-000000000099');
DO $$ DECLARE m jsonb; BEGIN
 SELECT public.custom_production_design_metrics() INTO m;
 IF (m->>'approvedRecipes')::int<>1 OR (m->>'premiumProjects')::int<>0 OR m->>'averageStructuralQa' IS NOT NULL THEN RAISE EXCEPTION 'empty premium sample falsely scored'; END IF;
 IF public.custom_production_design_history('00000000-0000-4000-8000-000000000001')<>'[]'::jsonb THEN RAISE EXCEPTION 'history unexpectedly includes excluded project'; END IF;
 BEGIN UPDATE public.custom_production_design_library SET name='mutable'; RAISE EXCEPTION 'recipe mutable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.custom_production_design_library(proposal_id,build_revision,name,preset,recorded_by) SELECT proposal_id,build_revision,name,preset,recorded_by FROM public.custom_production_design_library; RAISE EXCEPTION 'duplicate recipe'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_production_design_library; RAISE EXCEPTION 'private recipe exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.custom_production_design_history('00000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'history exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.custom_production_design_metrics(); RAISE EXCEPTION 'metrics exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_production_design_library; RAISE EXCEPTION 'private recipe exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
