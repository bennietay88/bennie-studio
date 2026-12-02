DO $test$
DECLARE u uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); h text:=repeat('a',64); a jsonb; b jsonb;
BEGIN
 IF has_function_privilege('authenticated','public.enqueue_customer_ai_request(uuid,uuid,uuid,text,jsonb,text)','execute') OR NOT has_function_privilege('service_role','public.enqueue_customer_ai_request(uuid,uuid,uuid,text,jsonb,text)','execute') THEN RAISE EXCEPTION 'admission ACL'; END IF;
 a:=public.enqueue_customer_ai_request(u,r,p,'copy','{}',h);
 IF a->>'success'<>'true' THEN RAISE EXCEPTION 'initial admission failed'; END IF;
 b:=public.enqueue_customer_ai_request(u,r,p,'copy','{}',h);
 IF b->>'duplicate'<>'true' OR b->>'id'<>a->>'id' THEN RAISE EXCEPTION 'duplicate admission'; END IF;
 IF public.enqueue_customer_ai_request(u,r,p,'copy','{}',repeat('b',64))->>'error'<>'AI_REQUEST_IDENTITY_MISMATCH' THEN RAISE EXCEPTION 'changed payload accepted'; END IF;
 IF public.enqueue_customer_ai_request(u,gen_random_uuid(),p,'copy','{}',h)->>'error'<>'AI_QUEUE_CAPACITY' THEN RAISE EXCEPTION 'user limit'; END IF;
 FOR i IN 1..2 LOOP
  IF public.enqueue_customer_ai_request(gen_random_uuid(),gen_random_uuid(),p,'copy','{}',h)->>'success'<>'true' THEN RAISE EXCEPTION 'valid tenant admission denied'; END IF;
 END LOOP;
 IF public.enqueue_customer_ai_request(gen_random_uuid(),gen_random_uuid(),p,'copy','{}',h)->>'error'<>'AI_QUEUE_CAPACITY' THEN RAISE EXCEPTION 'tenant limit'; END IF;
 UPDATE public.customer_ai_requests SET status='cancelled',payload=NULL WHERE id=(a->>'id')::uuid;
 IF public.enqueue_customer_ai_request(u,gen_random_uuid(),p,'copy','{}',h)->>'success'<>'true' THEN RAISE EXCEPTION 'cancel did not release capacity'; END IF;
END $test$;
SELECT 'customer AI queue admission assertions passed' AS result;
