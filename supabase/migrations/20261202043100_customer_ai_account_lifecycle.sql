CREATE TABLE IF NOT EXISTS public.customer_ai_account_closures (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.customer_ai_account_closures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_ai_account_closures FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.customer_ai_account_closures TO service_role;

CREATE OR REPLACE FUNCTION public.prepare_customer_ai_account_deletion(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-ai-user:'||p_user_id::text,0));
 -- Lock queued rows before checking processing state; a worker cannot claim
 -- a queued job after this transaction deletes it.
 PERFORM 1 FROM public.customer_ai_requests WHERE user_id=p_user_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.customer_ai_requests WHERE user_id=p_user_id AND status IN ('processing','refund_pending')) THEN
  RETURN jsonb_build_object('success',false,'error','AI_REQUEST_SETTLEMENT_PENDING');
 END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=p_user_id) THEN
  INSERT INTO public.customer_ai_account_closures(user_id) VALUES(p_user_id) ON CONFLICT DO NOTHING;
 END IF;
 DELETE FROM public.customer_ai_requests WHERE user_id=p_user_id;
 RETURN jsonb_build_object('success',true);
END $$;
REVOKE ALL ON FUNCTION public.prepare_customer_ai_account_deletion(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_customer_ai_account_deletion(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.guard_customer_ai_profile_deletion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (public.prepare_customer_ai_account_deletion(OLD.id)->>'success') IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'AI_REQUEST_SETTLEMENT_PENDING';
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.guard_customer_ai_profile_deletion() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS guard_customer_ai_profile_deletion ON public.profiles;
CREATE TRIGGER guard_customer_ai_profile_deletion BEFORE DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_customer_ai_profile_deletion();
-- Serialized admission across one user and one project; no paid action here.
-- The service must verify actor/project scope before invoking this RPC.
CREATE OR REPLACE FUNCTION public.enqueue_customer_ai_request(
 p_user_id uuid,p_request_id uuid,p_project_id uuid,p_feature_key text,p_payload jsonb,p_payload_hash text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE existing public.customer_ai_requests%ROWTYPE; job_id uuid;
BEGIN
 IF p_user_id IS NULL OR p_request_id IS NULL OR p_payload IS NULL OR octet_length(p_payload::text)>160000
 OR p_payload_hash IS NULL OR length(p_payload_hash)<>64 THEN
 RETURN jsonb_build_object('success',false,'error','AI_REQUEST_INVALID');
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-ai-user:'||p_user_id::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_user_id AND status='active') OR EXISTS(SELECT 1 FROM public.customer_ai_account_closures WHERE user_id=p_user_id) THEN
  RETURN jsonb_build_object('success',false,'error','AI_ACCOUNT_CLOSING');
 END IF;
 IF p_project_id IS NOT NULL THEN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-ai-project:'||p_project_id::text,0));
 END IF;
 SELECT * INTO existing FROM public.customer_ai_requests WHERE user_id=p_user_id AND request_id=p_request_id;
 IF FOUND THEN
  IF existing.payload_hash IS DISTINCT FROM p_payload_hash OR existing.project_id IS DISTINCT FROM p_project_id
   OR existing.feature_key IS DISTINCT FROM p_feature_key THEN RETURN jsonb_build_object('success',false,'error','AI_REQUEST_IDENTITY_MISMATCH'); END IF;
  RETURN jsonb_build_object('success',true,'id',existing.id,'duplicate',true);
 END IF;
 IF (SELECT count(*) FROM public.customer_ai_requests WHERE user_id=p_user_id AND (status IN ('processing','refund_pending') OR (status='queued' AND expires_at>now())))>=1
 OR (p_project_id IS NOT NULL AND (SELECT count(*) FROM public.customer_ai_requests WHERE project_id=p_project_id AND (status IN ('processing','refund_pending') OR (status='queued' AND expires_at>now())))>=3) THEN
 RETURN jsonb_build_object('success',false,'error','AI_QUEUE_CAPACITY');
 END IF;
 INSERT INTO public.customer_ai_requests(user_id,request_id,project_id,feature_key,payload,payload_hash)
 VALUES(p_user_id,p_request_id,p_project_id,p_feature_key,p_payload,p_payload_hash) RETURNING id INTO job_id;
 RETURN jsonb_build_object('success',true,'id',job_id,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION public.enqueue_customer_ai_request(uuid,uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_customer_ai_request(uuid,uuid,uuid,text,jsonb,text) TO service_role;
CREATE INDEX IF NOT EXISTS customer_ai_requests_user_active_idx ON public.customer_ai_requests(user_id) WHERE status IN ('queued','processing','refund_pending');
CREATE INDEX IF NOT EXISTS customer_ai_requests_project_active_idx ON public.customer_ai_requests(project_id) WHERE status IN ('queued','processing','refund_pending');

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
 -- Keep the debit ledger; remove terminal request metadata after 30 days.
 WITH old AS (SELECT id FROM public.customer_ai_requests WHERE status IN ('completed','failed','cancelled','expired') AND completed_at<now()-interval '30 days' ORDER BY completed_at LIMIT 100 FOR UPDATE SKIP LOCKED)
 DELETE FROM public.customer_ai_requests q USING old WHERE q.id=old.id;
 RETURN jsonb_build_object('recovered',n,'refundPending',pending,'expired',expired);
END $$;


REVOKE ALL ON FUNCTION public.recover_customer_ai_requests(int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recover_customer_ai_requests(int) TO service_role;
NOTIFY pgrst, 'reload schema';
