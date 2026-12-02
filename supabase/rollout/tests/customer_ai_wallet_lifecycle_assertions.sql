DO $test$
DECLARE u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d jsonb; j jsonb; rid uuid:=gen_random_uuid(); lease uuid:=gen_random_uuid(); r jsonb; h text:=repeat('a',64);
BEGIN
 INSERT INTO public.businesses(id,owner_id,plan,status,subscription_status) VALUES(b,u,'starter','active','active');
 INSERT INTO public.profiles(id,business_id,role,status) VALUES(u,b,'business_admin','active');
 INSERT INTO public.user_subscriptions SELECT u,id,'active',now()+interval '1 month' FROM public.plans WHERE slug='starter';
 INSERT INTO public.ai_credit_balances(user_id,monthly_credit_limit,credits_used,credits_remaining,reset_date) VALUES(u,100,98,2,now()+interval '15 days');
 r:=public.grant_ai_credit_topup(b,25,'evt_wallet_test_1','cs_wallet_test_1','pi_wallet_test_1',jsonb_build_object('ownerId',u));
 IF r->>'success'<>'true' OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>25 THEN RAISE EXCEPTION 'purchase grant'; END IF;
 r:=public.grant_ai_credit_topup(b,25,'evt_wallet_test_2','cs_wallet_test_1','pi_wallet_test_1',jsonb_build_object('ownerId',u));
 IF r->>'duplicate'<>'true' OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>25 THEN RAISE EXCEPTION 'duplicate grant'; END IF;
 d:=public.validate_and_deduct_credits(u,'copy',true,gen_random_uuid());
 IF d->>'success'<>'true' OR (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>0 OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>22 THEN RAISE EXCEPTION 'split debit %',d; END IF;
 PERFORM public.refund_ai_credits(u,'copy',true,(d->>'debit_id')::uuid);
 PERFORM public.refund_ai_credits(u,'copy',true,(d->>'debit_id')::uuid);
 IF (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>2 OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>25 THEN RAISE EXCEPTION 'split refund'; END IF;
 d:=public.validate_and_deduct_credits(u,'copy',true,gen_random_uuid());
 UPDATE public.ai_credit_balances SET reset_date=now()-interval '1 second' WHERE user_id=u;
 r:=public.validate_and_deduct_credits(u,'copy',true,gen_random_uuid());
 IF r->>'success'<>'true' OR (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>95 OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>22 THEN RAISE EXCEPTION 'reset consumed purchased credits'; END IF;
 PERFORM public.refund_ai_credits(u,'copy',true,(d->>'debit_id')::uuid);
 IF (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>95 OR (SELECT purchased_credits_remaining FROM public.ai_credit_balances WHERE user_id=u)<>25 THEN RAISE EXCEPTION 'prior-period refund'; END IF;
 j:=public.enqueue_customer_ai_request(u,rid,b,'copy','{}',h);
 IF j->>'success'<>'true' THEN RAISE EXCEPTION 'admission failed'; END IF;
 PERFORM public.claim_customer_ai_request((j->>'id')::uuid,lease);
 IF public.prepare_customer_ai_account_deletion(u)->>'error'<>'AI_REQUEST_SETTLEMENT_PENDING' THEN RAISE EXCEPTION 'processing deletion guard'; END IF;
 BEGIN
  DELETE FROM public.profiles WHERE id=u;
  RAISE EXCEPTION 'profile delete should fail';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'AI_REQUEST_SETTLEMENT_PENDING' THEN RAISE; END IF;
 END;
 r:=public.settle_customer_ai_request((j->>'id')::uuid,lease,false,NULL,'test');
 IF r->>'status'<>'failed' THEN RAISE EXCEPTION 'settlement before deletion failed: %',r; END IF;
 r:=public.prepare_customer_ai_account_deletion(u);
 IF r->>'success'<>'true' THEN RAISE EXCEPTION 'deletion preparation failed: %',r; END IF;
 IF EXISTS(SELECT 1 FROM public.customer_ai_requests WHERE user_id=u) THEN RAISE EXCEPTION 'request cleanup left rows'; END IF;
 IF public.enqueue_customer_ai_request(u,gen_random_uuid(),b,'copy','{}',h)->>'error'<>'AI_ACCOUNT_CLOSING' THEN RAISE EXCEPTION 'post-closure admission'; END IF;
 DELETE FROM public.profiles WHERE id=u;
 IF EXISTS(SELECT 1 FROM public.customer_ai_account_closures WHERE user_id=u) THEN RAISE EXCEPTION 'closure marker leaked'; END IF;
 IF has_function_privilege('authenticated','public.prepare_customer_ai_account_deletion(uuid)','execute') THEN RAISE EXCEPTION 'closure RPC exposed'; END IF;
END $test$;
SELECT 'purchased credit and AI account lifecycle assertions passed' AS result;
