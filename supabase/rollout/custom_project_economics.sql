-- Private owner cost estimates and actual cumulative observations. Not a finance ledger.
CREATE TABLE IF NOT EXISTS public.custom_project_economics (
  proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE RESTRICT,
  revision integer NOT NULL CHECK (revision BETWEEN 1 AND 1000000),
  planned_minutes integer CHECK (planned_minutes BETWEEN 0 AND 600000),
  actual_minutes integer CHECK (actual_minutes BETWEEN 0 AND 600000),
  hourly_cost_minor integer CHECK (hourly_cost_minor BETWEEN 0 AND 1000000),
  planned_direct_minor bigint CHECK (planned_direct_minor BETWEEN 0 AND 100000000),
  actual_direct_minor bigint CHECK (actual_direct_minor BETWEEN 0 AND 100000000),
  actual_costs_complete boolean NOT NULL DEFAULT false,
  evidence text NOT NULL CHECK (char_length(btrim(evidence)) BETWEEN 10 AND 2000),
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(proposal_id,revision),
  CHECK (NOT actual_costs_complete OR (actual_minutes IS NOT NULL AND hourly_cost_minor IS NOT NULL AND actual_direct_minor IS NOT NULL))
);
ALTER TABLE public.custom_project_economics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_project_economics FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON public.custom_project_economics TO service_role;
