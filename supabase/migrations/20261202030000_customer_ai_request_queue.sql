-- Durable, service-owned customer AI requests. Never retry an ambiguous paid generation.
-- Apply after idempotent_ai_credit_refunds. The application feature defaults off.
CREATE TABLE IF NOT EXISTS public.customer_ai_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 request_id uuid NOT NULL,
 project_id uuid,
 feature_key text NOT NULL,
 payload jsonb,
 payload_hash text NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','completed','failed','cancelled','refund_pending','expired')),
 lease_token uuid,
 locked_at timestamptz,
 debit_id uuid REFERENCES public.ai_credit_ledger(id),
 result jsonb,
 last_error text,
 dispatch_after timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 UNIQUE(user_id, request_id)
);
ALTER TABLE public.customer_ai_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_ai_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.customer_ai_requests TO service_role;
CREATE INDEX IF NOT EXISTS customer_ai_requests_dispatch_idx ON public.customer_ai_requests(dispatch_after) WHERE status='queued';
CREATE INDEX IF NOT EXISTS customer_ai_requests_recovery_idx ON public.customer_ai_requests(locked_at) WHERE status IN ('processing','refund_pending');

CREATE OR REPLACE FUNCTION public.claim_customer_ai_request(p_id uuid,p_lease uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.customer_ai_requests%ROWTYPE;
BEGIN
 UPDATE public.customer_ai_requests SET status='processing',lease_token=p_lease,locked_at=clock_timestamp()
 WHERE id=p_id AND status='queued' AND expires_at>now() AND payload IS NOT NULL RETURNING * INTO j;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN to_jsonb(j);
END $$;

-- Lock the worker lease and record the original debit in the same transaction.
-- A synchronous or earlier job's debit is never adopted by this job.
CREATE OR REPLACE FUNCTION public.debit_customer_ai_request(p_id uuid,p_lease uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.customer_ai_requests%ROWTYPE; d jsonb;
BEGIN
 SELECT * INTO j FROM public.customer_ai_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR j.status<>'processing' OR j.lease_token IS DISTINCT FROM p_lease
    OR j.locked_at<now()-interval '5 minutes' OR j.debit_id IS NOT NULL THEN
  RETURN jsonb_build_object('success',false,'error','AI_REQUEST_ALREADY_PROCESSED');
 END IF;
 d:=public.validate_and_deduct_credits(j.user_id,j.feature_key,true,j.request_id);
 IF coalesce((d->>'success')::boolean,false) THEN
  IF nullif(d->>'debit_id','') IS NULL OR coalesce((d->>'credits_charged')::int,0)<=0 THEN
   RAISE EXCEPTION 'AI_QUEUE_INVALID_DEBIT';
  END IF;
  UPDATE public.customer_ai_requests SET debit_id=(d->>'debit_id')::uuid WHERE id=j.id;
 END IF;
 RETURN d;
END $$;

-- Commit result before responding. On failure reverse only this request's
-- actual debit. Refund retries are safe; provider retries are not.
CREATE OR REPLACE FUNCTION public.settle_customer_ai_request(p_id uuid,p_lease uuid,p_success boolean,p_result jsonb,p_error text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j public.customer_ai_requests%ROWTYPE; refund jsonb;
BEGIN
 SELECT * INTO j FROM public.customer_ai_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR j.lease_token IS DISTINCT FROM p_lease THEN
  RETURN jsonb_build_object('status','lease_lost');
 END IF;
 IF j.status NOT IN ('processing','refund_pending') THEN RETURN jsonb_build_object('status',j.status); END IF;
 IF p_success AND j.status='processing' AND j.debit_id IS NOT NULL
    AND j.locked_at>=now()-interval '5 minutes'
    AND p_result->>'success'='true' AND jsonb_typeof(p_result->'output')='string'
    AND length(trim(p_result->>'output'))>0
    AND NOT EXISTS(SELECT 1 FROM public.ai_credit_ledger WHERE related_ledger_id=j.debit_id AND event_type='refund') THEN
  UPDATE public.customer_ai_requests SET status='completed',result=p_result,payload=NULL,last_error=NULL,completed_at=now()
  WHERE id=j.id;
  RETURN jsonb_build_object('status','completed');
 END IF;
 IF j.debit_id IS NOT NULL THEN
  BEGIN
   refund:=public.refund_ai_credits(j.user_id,j.feature_key,true,j.debit_id);
  EXCEPTION WHEN OTHERS THEN refund:=NULL;
  END;
  IF NOT coalesce((refund->>'success')::boolean,false) THEN
   UPDATE public.customer_ai_requests SET status='refund_pending',payload=NULL,result=NULL,last_error='AI_REFUND_PENDING'
    WHERE id=j.id;
   RETURN jsonb_build_object('status','refund_pending');
  END IF;
 END IF;
 UPDATE public.customer_ai_requests SET status='failed',payload=NULL,result=NULL,last_error=left(coalesce(p_error,'AI_GENERATION_FAILED'),80),completed_at=now()
 WHERE id=j.id;
 RETURN jsonb_build_object('status','failed');
END $$;

CREATE OR REPLACE FUNCTION public.recover_customer_ai_requests(p_limit int DEFAULT 8)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE j record; settled jsonb; n int:=0; pending int:=0; expired int:=0;
BEGIN
 FOR j IN SELECT id,lease_token FROM public.customer_ai_requests
  WHERE (status='processing' AND locked_at<now()-interval '5 minutes') OR status='refund_pending'
  ORDER BY locked_at NULLS FIRST LIMIT least(32,greatest(1,p_limit)) FOR UPDATE SKIP LOCKED
 LOOP
  settled:=public.settle_customer_ai_request(j.id,j.lease_token,false,NULL,'AI_WORKER_INTERRUPTED');
  IF settled->>'status'='refund_pending' THEN pending:=pending+1; ELSE n:=n+1; END IF;
 END LOOP;
 WITH due AS (SELECT id FROM public.customer_ai_requests WHERE status='queued' AND expires_at<=now()
   ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)
 UPDATE public.customer_ai_requests q SET status='expired',payload=NULL,completed_at=now(),last_error='AI_REQUEST_EXPIRED'
 FROM due WHERE q.id=due.id;
 GET DIAGNOSTICS expired=ROW_COUNT;
 WITH due AS (SELECT id FROM public.customer_ai_requests WHERE result IS NOT NULL AND completed_at<now()-interval '24 hours'
   ORDER BY completed_at LIMIT 100 FOR UPDATE SKIP LOCKED)
 UPDATE public.customer_ai_requests q SET status='expired',result=NULL,last_error='AI_RESULT_EXPIRED'
 FROM due WHERE q.id=due.id;
 RETURN jsonb_build_object('recovered',n,'refundPending',pending,'expired',expired);
END $$;

REVOKE ALL ON FUNCTION public.claim_customer_ai_request(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.debit_customer_ai_request(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.settle_customer_ai_request(uuid,uuid,boolean,jsonb,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.recover_customer_ai_requests(int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_customer_ai_request(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.debit_customer_ai_request(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_customer_ai_request(uuid,uuid,boolean,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.recover_customer_ai_requests(int) TO service_role;
-- Keep the table and recovery function during rollback until all debits are reconciled.
