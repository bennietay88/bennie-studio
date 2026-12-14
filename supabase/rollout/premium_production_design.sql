-- Content-free design recipes from verified completed projects.
CREATE TABLE IF NOT EXISTS public.custom_production_design_library (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 proposal_id uuid NOT NULL,
 build_revision integer NOT NULL,
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 100),
 preset jsonb NOT NULL CHECK (jsonb_typeof(preset)='object' AND octet_length(preset::text)<=16000),
 recorded_by uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(proposal_id,build_revision) REFERENCES public.custom_project_builds(proposal_id,revision) ON DELETE RESTRICT,
 UNIQUE(proposal_id,build_revision)
);
ALTER TABLE public.custom_production_design_library ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_production_design_library FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.custom_production_design_library TO service_role;
-- No source contact, copy, customer assets or identity returned by similarity RPC.
CREATE OR REPLACE FUNCTION public.custom_production_design_history(p_exclude uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH latest AS (
   SELECT DISTINCT ON (proposal_id) proposal_id,qa,recorded_at FROM public.custom_project_builds
   WHERE proposal_id<>p_exclude ORDER BY proposal_id,revision DESC
 ), recent AS (
   SELECT qa->'premium'->>'fingerprint' fingerprint FROM latest
   WHERE jsonb_typeof(qa->'premium'->'fingerprint')='string' AND char_length(qa->'premium'->>'fingerprint') BETWEEN 1 AND 2000
   ORDER BY recorded_at DESC LIMIT 1000
 )
 SELECT coalesce(jsonb_agg(to_jsonb(recent)),'[]'::jsonb) FROM recent
$$;
REVOKE ALL ON FUNCTION public.custom_production_design_history(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.custom_production_design_history(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.custom_production_design_metrics()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH latest AS (
   SELECT DISTINCT ON(proposal_id) proposal_id,qa,plan FROM public.custom_project_builds ORDER BY proposal_id,revision DESC
 ), premium AS (
   SELECT proposal_id,plan->'art'->>'packId' pack,
   CASE WHEN jsonb_typeof(qa->'premium'->'score')='number' THEN (qa->'premium'->>'score')::numeric END score,
   qa->'premium'->>'fingerprint' fingerprint
   FROM latest WHERE jsonb_typeof(qa->'premium')='object'
 ), timings AS (
   SELECT DISTINCT ON(proposal_id) proposal_id,stage_minutes FROM public.custom_project_time_snapshots ORDER BY proposal_id,revision DESC
 ), counts AS (SELECT pack,count(*) projects FROM premium GROUP BY pack)
 SELECT jsonb_build_object(
  'premiumProjects',(SELECT count(*) FROM premium),
  'uniqueCompositions',(SELECT count(DISTINCT fingerprint) FROM premium),
  'scoredProjects',(SELECT count(score) FROM premium WHERE score BETWEEN 0 AND 100),
  'averageStructuralQa',(SELECT round(avg(score),1) FROM premium WHERE score BETWEEN 0 AND 100),
  'approvedRecipes',(SELECT count(*) FROM public.custom_production_design_library),
  'designTimeSamples',(SELECT count(*) FROM premium p JOIN timings t USING(proposal_id) WHERE jsonb_typeof(t.stage_minutes->'design')='number'),
  'averageDesignMinutes',(SELECT round(avg((t.stage_minutes->>'design')::numeric),1) FROM premium p JOIN timings t USING(proposal_id) WHERE jsonb_typeof(t.stage_minutes->'design')='number'),
  'packBreakdown',coalesce((SELECT jsonb_agg(to_jsonb(counts) ORDER BY pack) FROM counts),'[]'::jsonb)
 )
$$;
REVOKE ALL ON FUNCTION public.custom_production_design_metrics() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.custom_production_design_metrics() TO service_role;
