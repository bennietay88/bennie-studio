-- Customer A sees only their ticket and messages; customers cannot spoof support senders.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE affected integer;
BEGIN
  IF (SELECT count(*) FROM public.support_tickets) <> 1 THEN
    RAISE EXCEPTION 'customer can read tickets outside their account';
  END IF;
  IF (SELECT count(*) FROM public.support_messages) <> 1 THEN
    RAISE EXCEPTION 'customer can read messages outside their ticket';
  END IF;
  INSERT INTO public.support_messages(ticket_id,sender_id,content)
    VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Customer A reply');
  BEGIN
    INSERT INTO public.support_messages(ticket_id,sender_id,content)
      VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','Spoofed sender');
    RAISE EXCEPTION 'customer was able to spoof a message sender';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.support_messages(ticket_id,sender_id,content)
      VALUES ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Cross-customer message');
    RAISE EXCEPTION 'customer was able to post to another customer ticket';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.support_messages SET content='Edited' WHERE id='30000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'customer was able to edit immutable support history'; END IF;
  DELETE FROM public.support_messages WHERE id='30000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'customer was able to delete support history'; END IF;
  DELETE FROM public.support_tickets WHERE id='20000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'customer was able to delete a support ticket'; END IF;
END
$$;

-- Authorized support staff can read both sides of a conversation, reply, and update ticket status.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
DO $$
DECLARE affected integer;
BEGIN
  IF (SELECT count(*) FROM public.support_tickets) <> 2 THEN
    RAISE EXCEPTION 'support staff could not read all tickets';
  END IF;
  IF (SELECT count(*) FROM public.support_messages) <> 3 THEN
    RAISE EXCEPTION 'support staff could not read all messages';
  END IF;
  INSERT INTO public.support_messages(ticket_id,sender_id,content)
    VALUES ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','Support reply');
  UPDATE public.support_tickets SET status='in_progress',updated_at=now()
    WHERE id='20000000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'support staff could not update ticket state'; END IF;
  UPDATE public.support_messages SET content='Edited' WHERE id='30000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'support staff was able to alter existing message history'; END IF;
  DELETE FROM public.support_messages WHERE id='30000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'support staff was able to delete message history'; END IF;
END
$$;

-- An unrelated platform staff member must not see or manage support conversations.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
DO $$
DECLARE affected integer;
BEGIN
  IF (SELECT count(*) FROM public.support_tickets) <> 0 THEN
    RAISE EXCEPTION 'staff without support permission could read tickets';
  END IF;
  IF (SELECT count(*) FROM public.support_messages) <> 0 THEN
    RAISE EXCEPTION 'staff without support permission could read messages';
  END IF;
  UPDATE public.support_tickets SET status='closed' WHERE id='20000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'staff without support permission updated a ticket'; END IF;
  BEGIN
    INSERT INTO public.support_messages(ticket_id,sender_id,content)
      VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','Unauthorized reply');
    RAISE EXCEPTION 'staff without support permission inserted a message';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;

-- Customer-health staff can review conversations but cannot post support replies.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',false);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.support_tickets) <> 2 THEN
    RAISE EXCEPTION 'customer-health staff could not read all tickets';
  END IF;
  IF (SELECT count(*) FROM public.support_messages) <> 4 THEN
    RAISE EXCEPTION 'customer-health staff could not read ticket conversations';
  END IF;
  BEGIN
    INSERT INTO public.support_messages(ticket_id,sender_id,content)
      VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','Unauthorized customer-health reply');
    RAISE EXCEPTION 'customer-health staff was able to send a support reply';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;

-- Super admins retain full support operations access.
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.support_tickets) <> 2 THEN
    RAISE EXCEPTION 'super admin lost support ticket access';
  END IF;
  IF (SELECT count(*) FROM public.support_messages) <> 4 THEN
    RAISE EXCEPTION 'super admin lost support message access';
  END IF;
  UPDATE public.support_messages SET content='Edited by super admin' WHERE id='30000000-0000-4000-8000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'super admin was able to alter immutable support history'; END IF;
  DELETE FROM public.support_messages WHERE id='30000000-0000-4000-8000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'super admin was able to delete immutable support history'; END IF;
  INSERT INTO public.support_messages(ticket_id,sender_id,content)
    VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005','Super admin support reply');
  DELETE FROM public.support_tickets WHERE id='20000000-0000-4000-8000-000000000001';
  IF FOUND THEN RAISE EXCEPTION 'super admin was able to delete an immutable support ticket'; END IF;
END
$$;
RESET ROLE;
