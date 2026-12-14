CREATE OR REPLACE FUNCTION public.valid_custom_production_minutes(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN pg_catalog.jsonb_typeof(p)='object' THEN (
  SELECT count(*)=7 AND coalesce(bool_and(key=ANY(ARRAY['brief','strategy','design','build','qa','revision','handover']) AND CASE
    WHEN value='null'::jsonb THEN true
    WHEN pg_catalog.jsonb_typeof(value)='number' THEN (value::text)::numeric BETWEEN 0 AND 100000 AND pg_catalog.trunc((value::text)::numeric)=(value::text)::numeric
    ELSE false END),false) FROM pg_catalog.jsonb_each(p)
 ) ELSE false END
$$;
REVOKE ALL ON FUNCTION public.valid_custom_production_minutes(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.valid_custom_production_minutes(jsonb) TO service_role;
-- Private production workspaces. Append-only revisions retain the actual
-- ZIP and preview that were reviewed; never regenerate an approved archive.
CREATE TABLE IF NOT EXISTS public.custom_project_builds (
 proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK (revision BETWEEN 1 AND 1000000),
 brief jsonb NOT NULL CHECK (jsonb_typeof(brief)='object'),
 plan jsonb NOT NULL CHECK (jsonb_typeof(plan)='object'),
 stage_minutes jsonb NOT NULL CHECK (public.valid_custom_production_minutes(stage_minutes)),
 theme_slug text NOT NULL CHECK (theme_slug ~ '^sitefoundry-[a-f0-9]{32}$'),
 artifact_sha256 text NOT NULL CHECK (artifact_sha256 ~ '^[a-f0-9]{64}$'),
 zip_base64 text NOT NULL CHECK (char_length(zip_base64) BETWEEN 28 AND 2796204),
 previews jsonb NOT NULL CHECK (jsonb_typeof(previews)='array'),
 qa jsonb NOT NULL CHECK (jsonb_typeof(qa)='object'),
 revision_note text NOT NULL DEFAULT '' CHECK (char_length(revision_note)<=2000),
 recorded_by uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(proposal_id,revision),
 UNIQUE(proposal_id,artifact_sha256)
);
ALTER TABLE public.custom_project_builds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_project_builds FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.custom_project_builds TO service_role;
CREATE TABLE IF NOT EXISTS public.custom_project_review_feedback (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 proposal_id uuid NOT NULL,
 build_revision integer NOT NULL,
 review_at text NOT NULL,
 feedback text NOT NULL CHECK (char_length(btrim(feedback)) BETWEEN 5 AND 2000),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(proposal_id,build_revision) REFERENCES public.custom_project_builds(proposal_id,revision) ON DELETE RESTRICT,
 UNIQUE(proposal_id,review_at)
);
ALTER TABLE public.custom_project_review_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_project_review_feedback FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.custom_project_review_feedback TO service_role;

-- Actual cumulative staff time is independent of build revisions, so later QA,
-- deployment and handover time can be recorded without changing the approved ZIP.
CREATE TABLE IF NOT EXISTS public.custom_project_time_snapshots (
 proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK (revision BETWEEN 1 AND 1000000),
 stage_minutes jsonb NOT NULL CHECK (public.valid_custom_production_minutes(stage_minutes)),
 evidence text NOT NULL CHECK (char_length(btrim(evidence)) BETWEEN 5 AND 1000),
 recorded_by uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(proposal_id,revision)
);
ALTER TABLE public.custom_project_time_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_project_time_snapshots FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.custom_project_time_snapshots TO service_role;

CREATE OR REPLACE FUNCTION public.custom_production_metrics()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH latest AS (
   SELECT DISTINCT ON(proposal_id) proposal_id,stage_minutes FROM public.custom_project_time_snapshots ORDER BY proposal_id,revision DESC
 ), entries AS (
   SELECT proposal_id,key AS stage,CASE WHEN value='null'::jsonb THEN NULL ELSE (value::text)::numeric END AS minutes FROM latest CROSS JOIN LATERAL pg_catalog.jsonb_each(stage_minutes)
 ), complete AS (
   SELECT proposal_id,sum(minutes) total_minutes FROM entries GROUP BY proposal_id HAVING count(minutes)=7
 ), per_stage AS (
   SELECT stage,count(minutes) samples,round(avg(minutes),1) average_minutes FROM entries GROUP BY stage
 )
 SELECT jsonb_build_object('savedBuilds',(SELECT count(*) FROM public.custom_project_builds),'projectsWithBuilds',(SELECT count(DISTINCT proposal_id) FROM public.custom_project_builds),'revisionFeedback',(SELECT count(*) FROM public.custom_project_review_feedback),'projectsWithTime',(SELECT count(*) FROM latest),'completeTimeSamples',(SELECT count(*) FROM complete),'averageCompleteHours',(SELECT round(avg(total_minutes)/60,2) FROM complete),'stageBreakdown',coalesce((SELECT jsonb_agg(to_jsonb(per_stage) ORDER BY stage) FROM per_stage),'[]'::jsonb))
$$;
REVOKE ALL ON FUNCTION public.custom_production_metrics() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.custom_production_metrics() TO service_role;
