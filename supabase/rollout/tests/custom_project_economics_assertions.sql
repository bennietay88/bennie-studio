SET ROLE service_role;
INSERT INTO public.custom_project_economics(proposal_id,revision,planned_minutes,actual_minutes,hourly_cost_minor,planned_direct_minor,actual_direct_minor,actual_costs_complete,evidence,recorded_by)
VALUES ('00000000-0000-4000-8000-000000000001',1,1200,600,8000,40000,20000,true,'Disposable evidence record','00000000-0000-4000-8000-000000000099');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.custom_project_economics)<>1 THEN RAISE EXCEPTION 'missing economics fixture'; END IF;
 BEGIN UPDATE public.custom_project_economics SET evidence='overwritten fixture'; RAISE EXCEPTION 'revision mutable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.custom_project_economics; RAISE EXCEPTION 'revision deletable'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.custom_project_economics SELECT * FROM public.custom_project_economics; RAISE EXCEPTION 'duplicate revision'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO public.custom_project_economics(proposal_id,revision,actual_costs_complete,evidence,recorded_by) SELECT proposal_id,2,true,'Incomplete cost record',recorded_by FROM public.custom_project_economics; RAISE EXCEPTION 'unknown complete costs'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_project_economics; RAISE EXCEPTION 'private costs exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM * FROM public.custom_project_economics; RAISE EXCEPTION 'private costs exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
