-- Test the production RPC on real PostgreSQL, with no live Stripe calls.
SET ROLE service_role;
DO $test$
DECLARE r record;
BEGIN
 SELECT * INTO r FROM public.claim_stripe_webhook_event('evt_fixture_first','invoice.paid',600);
 IF r.claimed IS DISTINCT FROM true OR r.attempt_count <> 1 THEN RAISE EXCEPTION 'first delivery not claimed'; END IF;
 SELECT * INTO r FROM public.claim_stripe_webhook_event('evt_fixture_first','invoice.paid',600);
 IF r.claimed IS DISTINCT FROM false OR r.reason <> 'active_processing' THEN RAISE EXCEPTION 'duplicate delivery accepted'; END IF;
 UPDATE public.stripe_webhook_events SET status='failed',failed_at=now(),error_message='fixture timeout' WHERE stripe_event_id='evt_fixture_first';
 SELECT * INTO r FROM public.claim_stripe_webhook_event('evt_fixture_first','invoice.paid',600);
 IF r.claimed IS DISTINCT FROM true OR r.attempt_count <> 2 THEN RAISE EXCEPTION 'failed event not reclaimed'; END IF;
 UPDATE public.stripe_webhook_events SET processing_started_at=now()-interval '20 minutes' WHERE stripe_event_id='evt_fixture_first';
 SELECT * INTO r FROM public.claim_stripe_webhook_event('evt_fixture_first','invoice.paid',600);
 IF r.claimed IS DISTINCT FROM true OR r.attempt_count <> 3 THEN RAISE EXCEPTION 'stale event not reclaimed'; END IF;
 UPDATE public.stripe_webhook_events SET status='completed' WHERE stripe_event_id='evt_fixture_first';
 SELECT * INTO r FROM public.claim_stripe_webhook_event('evt_fixture_first','invoice.paid',600);
 IF r.claimed IS DISTINCT FROM false OR r.reason <> 'completed' THEN RAISE EXCEPTION 'completed event reopened'; END IF;
END $test$;
RESET ROLE;
SET ROLE authenticated;
DO $test$
BEGIN
 BEGIN
  PERFORM public.claim_stripe_webhook_event('evt_fixture_forbidden','invoice.paid',600);
  RAISE EXCEPTION 'client could claim event';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM 1 FROM public.stripe_webhook_events;
  RAISE EXCEPTION 'client could read ledger';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
