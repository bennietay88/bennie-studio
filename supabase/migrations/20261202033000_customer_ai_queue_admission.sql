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
