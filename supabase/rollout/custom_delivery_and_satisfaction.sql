-- Service-only storage: never expose customer feedback, recovery snapshots or credentials to browser SQL.
CREATE TABLE IF NOT EXISTS public.customer_satisfaction_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_kind text NOT NULL CHECK (source_kind IN ('support_ticket','custom_project')),
  source_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback text NOT NULL DEFAULT '' CHECK (char_length(feedback)<=1000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  UNIQUE(source_kind,source_id),
  CHECK ((reviewed_at IS NULL)=(reviewed_by IS NULL))
);
ALTER TABLE public.customer_satisfaction_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_satisfaction_responses FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.customer_satisfaction_responses TO service_role;

CREATE TABLE IF NOT EXISTS public.native_wordpress_deployments (
  proposal_id uuid PRIMARY KEY REFERENCES public.proposals(id) ON DELETE RESTRICT,
  hostname text NOT NULL UNIQUE,
  site_url text NOT NULL,
  theme_slug text NOT NULL,
  artifact_sha256 text NOT NULL CHECK (artifact_sha256 ~ '^[a-f0-9]{64}$'),
  review_at text NOT NULL,
  status text NOT NULL CHECK (status IN ('running','verified','review_required')),
  recovery_encrypted text,
  recovery_sha256 text CHECK (recovery_sha256 IS NULL OR recovery_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.native_wordpress_deployments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.native_wordpress_deployments FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.native_wordpress_deployments TO service_role;

CREATE OR REPLACE FUNCTION public.record_support_satisfaction(p_ticket uuid,p_user uuid,p_rating smallint,p_feedback text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
  PERFORM 1 FROM public.support_tickets WHERE id=p_ticket AND user_id=p_user AND status IN ('resolved','closed') FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.customer_satisfaction_responses(source_kind,source_id,rating,feedback)
  VALUES('support_ticket',p_ticket,p_rating,p_feedback) ON CONFLICT(source_kind,source_id) DO NOTHING;
  RETURN FOUND;
END
$$;
REVOKE ALL ON FUNCTION public.record_support_satisfaction(uuid,uuid,smallint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_support_satisfaction(uuid,uuid,smallint,text) TO service_role;

CREATE OR REPLACE FUNCTION public.customer_satisfaction_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
  WITH kinds(kind) AS (VALUES('support_ticket'),('custom_project')),
  metrics AS (
    SELECT k.kind,
      count(r.id)::int AS responses,
      count(r.id) FILTER(WHERE r.rating>=4)::int AS satisfied,
      round(avg(r.rating)::numeric,2) AS average,
      count(r.id) FILTER(WHERE r.rating<=3 AND r.reviewed_at IS NULL)::int AS needs_review,
      CASE WHEN count(r.id)=0 THEN NULL ELSE round(100.0*count(r.id) FILTER(WHERE r.rating>=4)/count(r.id),1) END AS csat_percent
    FROM kinds k LEFT JOIN public.customer_satisfaction_responses r ON r.source_kind=k.kind GROUP BY k.kind
  )
  SELECT coalesce(jsonb_agg(to_jsonb(metrics) ORDER BY kind),'[]'::jsonb) FROM metrics
$$;
REVOKE ALL ON FUNCTION public.customer_satisfaction_summary() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_satisfaction_summary() TO service_role;
