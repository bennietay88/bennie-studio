DO $test$
DECLARE
 u uuid:='00000000-0000-4000-8000-000000000011';
 j uuid; j2 uuid; j3 uuid; l uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid(); l3 uuid:=gen_random_uuid(); d jsonb; s jsonb;
BEGIN
 IF has_table_privilege('anon','public.customer_ai_requests','SELECT') OR has_table_privilege('authenticated','public.customer_ai_requests','SELECT') THEN RAISE EXCEPTION 'queue exposed'; END IF;
 IF has_function_privilege('authenticated','public.claim_customer_ai_request(uuid,uuid)','execute') OR has_function_privilege('anon','public.debit_customer_ai_request(uuid,uuid)','execute') OR NOT has_function_privilege('service_role','public.settle_customer_ai_request(uuid,uuid,boolean,jsonb,text)','execute') THEN RAISE EXCEPTION 'queue RPC permissions'; END IF;
 INSERT INTO public.customer_ai_requests(user_id,request_id,feature_key,payload,payload_hash) VALUES(u,gen_random_uuid(),'copy','{}','hash') RETURNING id INTO j;
 IF public.claim_customer_ai_request(j,l) IS NULL OR public.claim_customer_ai_request(j,l2) IS NOT NULL THEN RAISE EXCEPTION 'duplicate claim'; END IF;
 d:=public.debit_customer_ai_request(j,l2);
 IF (d->>'success')::boolean THEN RAISE EXCEPTION 'wrong lease charged'; END IF;
 d:=public.debit_customer_ai_request(j,l);
 IF NOT (d->>'success')::boolean THEN RAISE EXCEPTION 'debit failed %',d; END IF;
 IF (public.debit_customer_ai_request(j,l)->>'success')::boolean THEN RAISE EXCEPTION 'double debit'; END IF;
 s:=public.settle_customer_ai_request(j,l,true,'{"success":true,"output":"saved"}',NULL);
 IF s->>'status'<>'completed' OR (SELECT result->>'output' FROM public.customer_ai_requests WHERE id=j)<>'saved' OR (SELECT payload IS NOT NULL FROM public.customer_ai_requests WHERE id=j) THEN RAISE EXCEPTION 'result persistence failed'; END IF;
 IF (public.settle_customer_ai_request(j,l,false,NULL,'late')->>'status')<>'completed' THEN RAISE EXCEPTION 'late failure overwrote result'; END IF;
 IF (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>95 THEN RAISE EXCEPTION 'completed debit not retained'; END IF;
 INSERT INTO public.customer_ai_requests(user_id,request_id,feature_key,payload,payload_hash) VALUES(u,gen_random_uuid(),'copy','{}','hash') RETURNING id INTO j2;
 PERFORM public.claim_customer_ai_request(j2,l2);
 d:=public.debit_customer_ai_request(j2,l2);IF NOT (d->>'success')::boolean THEN RAISE EXCEPTION 'second debit failed'; END IF;
 UPDATE public.customer_ai_requests SET locked_at=now()-interval '6 minutes' WHERE id=j2;
 PERFORM public.recover_customer_ai_requests(8);
 PERFORM public.recover_customer_ai_requests(8);
 IF (SELECT status FROM public.customer_ai_requests WHERE id=j2)<>'failed' OR (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>95 THEN RAISE EXCEPTION 'recovery refund mismatch'; END IF;
 IF (SELECT count(*) FROM public.ai_credit_ledger WHERE related_ledger_id=(d->>'debit_id')::uuid AND event_type='refund')<>1 THEN RAISE EXCEPTION 'refund not exactly once'; END IF;
 IF (public.debit_customer_ai_request(j2,l2)->>'success')::boolean THEN RAISE EXCEPTION 'expired worker debit'; END IF;
 INSERT INTO public.customer_ai_requests(user_id,request_id,feature_key,payload,payload_hash) VALUES(u,gen_random_uuid(),'copy','{}','hash') RETURNING id INTO j3;
 UPDATE public.customer_ai_requests SET status='cancelled',payload=NULL WHERE id=j3 AND status='queued';
 IF public.claim_customer_ai_request(j3,l3) IS NOT NULL THEN RAISE EXCEPTION 'cancelled claim'; END IF;
END $test$;
SELECT 'customer AI queue transactional assertions passed' AS result;
