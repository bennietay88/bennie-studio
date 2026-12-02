GRANT SELECT ON public.page_views, public.tracking_events, public.leads TO service_role;
TRUNCATE public.page_views, public.tracking_events, public.leads, public.websites, public.appointments,
  public.profiles, public.businesses, public.ai_credit_ledger, public.ai_credit_balances,
  public.ai_daily_usage, public.user_subscriptions, public.plans, public.ai_feature_costs;

INSERT INTO public.page_views (business_id, created_at, page_path)
SELECT '00000000-0000-0000-0000-000000000101', now() - interval '1 hour', '/opportunity'
FROM generate_series(1, 15);
INSERT INTO public.page_views (business_id, created_at, page_path)
VALUES ('00000000-0000-0000-0000-000000000101', now() - interval '2 hours', '/contact');
INSERT INTO public.tracking_events (business_id, created_at, event_type, source_page)
VALUES ('00000000-0000-0000-0000-000000000101', now() - interval '1 hour', 'whatsapp_click', '/contact');
INSERT INTO public.leads (business_id, created_at)
VALUES ('00000000-0000-0000-0000-000000000101', now() - interval '1 hour');
DO $$
DECLARE summary jsonb;
BEGIN
  summary := public.get_dashboard_analytics_summary(
    '00000000-0000-0000-0000-000000000101', date_trunc('month', now()), now() - interval '7 days', now() + interval '1 minute'
  );
  IF (summary ->> 'monthlyPageViews')::integer <> 16 THEN RAISE EXCEPTION 'dashboard page view aggregate mismatch: %', summary; END IF;
  IF summary #>> '{opportunityPage,page_path}' <> '/opportunity' OR (summary #>> '{opportunityPage,count}')::integer <> 15 THEN RAISE EXCEPTION 'opportunity page mismatch: %', summary; END IF;
  IF summary ->> 'topEnquiryPage' <> '/contact' OR (summary #>> '{eventCounts,whatsapp_click}')::integer <> 1 THEN RAISE EXCEPTION 'enquiry aggregation mismatch: %', summary; END IF;
  IF NOT has_function_privilege('service_role', 'public.get_dashboard_analytics_summary(uuid,timestamptz,timestamptz,timestamptz)', 'EXECUTE') THEN RAISE EXCEPTION 'service_role lacks dashboard RPC'; END IF;
  IF has_function_privilege('authenticated', 'public.get_dashboard_analytics_summary(uuid,timestamptz,timestamptz,timestamptz)', 'EXECUTE') THEN RAISE EXCEPTION 'authenticated can execute dashboard RPC'; END IF;
END $$;

INSERT INTO public.websites (id, updated_at) VALUES ('00000000-0000-0000-0000-000000000201', now() - interval '1 day');
UPDATE public.websites SET updated_at = updated_at WHERE id = '00000000-0000-0000-0000-000000000201';
DO $$
BEGIN
  IF (SELECT updated_at <= now() - interval '1 minute' FROM public.websites WHERE id = '00000000-0000-0000-0000-000000000201') THEN RAISE EXCEPTION 'website version timestamp did not advance'; END IF;
END $$;

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.appointments', 'INSERT') THEN RAISE EXCEPTION 'anon retains appointment INSERT'; END IF;
  IF has_table_privilege('authenticated', 'public.appointments', 'INSERT') THEN RAISE EXCEPTION 'authenticated retains appointment INSERT'; END IF;
  IF NOT has_table_privilege('service_role', 'public.appointments', 'INSERT') THEN RAISE EXCEPTION 'service_role lost appointment INSERT'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'appointments' AND policyname = 'Public can insert appointments') THEN RAISE EXCEPTION 'public appointment policy remains'; END IF;
END $$;

SET ROLE service_role;
INSERT INTO public.businesses (id, ai_credits) VALUES ('00000000-0000-0000-0000-000000000301', 10);
DO $$
DECLARE result jsonb;
BEGIN
  result := public.grant_ai_credit_topup('00000000-0000-0000-0000-000000000301', 500, 'evt-1', 'cs-1', 'pi-1', '{}'::jsonb);
  IF result ->> 'duplicate' <> 'false' OR (result ->> 'credits_balance')::integer <> 510 THEN RAISE EXCEPTION 'first top-up result invalid: %', result; END IF;
  result := public.grant_ai_credit_topup('00000000-0000-0000-0000-000000000301', 500, 'evt-1', 'cs-1', 'pi-1', '{}'::jsonb);
  IF result ->> 'duplicate' <> 'true' OR (result ->> 'credits_added')::integer <> 0 THEN RAISE EXCEPTION 'duplicate top-up result invalid: %', result; END IF;
  IF (SELECT ai_credits FROM public.businesses WHERE id = '00000000-0000-0000-0000-000000000301') <> 510 THEN RAISE EXCEPTION 'duplicate top-up changed business balance'; END IF;
  IF (SELECT count(*) FROM public.ai_credit_ledger WHERE stripe_checkout_session_id = 'cs-1') <> 1 THEN RAISE EXCEPTION 'duplicate top-up ledger row'; END IF;
END $$;

INSERT INTO public.plans (id, slug, daily_request_limit, chatgpt_enabled, monthly_chatgpt_action_limit)
VALUES ('00000000-0000-0000-0000-000000000401', 'test', 20, true, 5);
INSERT INTO public.user_subscriptions (user_id, plan_id, status, current_period_end)
VALUES ('00000000-0000-0000-0000-000000000402', '00000000-0000-0000-0000-000000000401', 'active', now() + interval '1 day');
INSERT INTO public.ai_credit_balances (user_id, credits_remaining, monthly_credit_limit, credits_used)
VALUES ('00000000-0000-0000-0000-000000000402', 50, 100, 0);
INSERT INTO public.ai_feature_costs (feature_key, credit_cost, is_active) VALUES ('writer', 10, true);
DO $$
DECLARE charge jsonb; refund jsonb; debit uuid;
BEGIN
  charge := public.validate_and_deduct_credits('00000000-0000-0000-0000-000000000402', 'writer', false, '00000000-0000-0000-0000-000000000403');
  IF charge ->> 'success' <> 'true' OR (charge ->> 'credits_remaining')::integer <> 40 THEN RAISE EXCEPTION 'debit failed: %', charge; END IF;
  debit := (charge ->> 'debit_id')::uuid;
  refund := public.refund_ai_credits('00000000-0000-0000-0000-000000000402', 'writer', false, debit);
  IF refund ->> 'duplicate' <> 'false' OR (refund ->> 'credits_refunded')::integer <> 10 THEN RAISE EXCEPTION 'refund failed: %', refund; END IF;
  refund := public.refund_ai_credits('00000000-0000-0000-0000-000000000402', 'writer', false, debit);
  IF refund ->> 'duplicate' <> 'true' OR (refund ->> 'credits_refunded')::integer <> 0 THEN RAISE EXCEPTION 'duplicate refund was not a no-op: %', refund; END IF;
  IF (SELECT credits_remaining FROM public.ai_credit_balances WHERE user_id = '00000000-0000-0000-0000-000000000402') <> 50 THEN RAISE EXCEPTION 'refund balance mismatch'; END IF;
  IF (SELECT request_count FROM public.ai_daily_usage WHERE user_id = '00000000-0000-0000-0000-000000000402' AND usage_date = current_date) <> 0 THEN RAISE EXCEPTION 'refund usage count mismatch'; END IF;
  IF (SELECT count(*) FROM public.ai_credit_ledger WHERE related_ledger_id = debit AND event_type = 'refund') <> 1 THEN RAISE EXCEPTION 'duplicate refund ledger event'; END IF;
END $$;
RESET ROLE;

INSERT INTO public.profiles (id, role, status) VALUES
  ('00000000-0000-0000-0000-000000000501', 'business_admin', 'active'),
  ('00000000-0000-0000-0000-000000000502', 'super_admin', 'active'),
  ('00000000-0000-0000-0000-000000000503', 'super_admin', 'suspended');
SET request.jwt.claims = '{"role":"authenticated"}';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000501';
SET ROLE authenticated;
INSERT INTO public.businesses (id, account_id, plan, subscription_status, trial_ends_at, stripe_customer_id, ai_credits, custom_domain, custom_domain_status)
VALUES ('00000000-0000-0000-0000-000000000504', '00000000-0000-0000-0000-000000000505', 'paid', 'active', now() + interval '10 days', 'cus-untrusted', 999, 'old.example', 'verified');
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.businesses WHERE id = '00000000-0000-0000-0000-000000000504' AND (account_id IS NOT NULL OR subscription_status <> 'incomplete' OR trial_ends_at IS NOT NULL OR stripe_customer_id IS NOT NULL OR ai_credits <> 0 OR custom_domain_status <> 'not_connected')) THEN
    RAISE EXCEPTION 'customer insert did not sanitize protected values';
  END IF;
  BEGIN
    UPDATE public.businesses SET plan = 'malicious-plan-change' WHERE id = '00000000-0000-0000-0000-000000000504';
    RAISE EXCEPTION 'protected plan update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.businesses SET custom_domain = 'new.example', custom_domain_status = 'verified', custom_domain_verified_at = now(), ssl_status = 'connected'
    WHERE id = '00000000-0000-0000-0000-000000000504';
  IF EXISTS (SELECT 1 FROM public.businesses WHERE id = '00000000-0000-0000-0000-000000000504' AND (custom_domain_status <> 'not_connected' OR custom_domain_verified_at IS NOT NULL OR ssl_status <> 'not_connected')) THEN
    RAISE EXCEPTION 'custom-domain change did not clear verification';
  END IF;
END $$;
RESET ROLE;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000502';
SET ROLE authenticated;
UPDATE public.businesses SET plan = 'admin-managed' WHERE id = '00000000-0000-0000-0000-000000000504';
RESET ROLE;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000503';
SET ROLE authenticated;
DO $$
BEGIN
  BEGIN
    UPDATE public.businesses SET plan = 'suspended-admin-managed' WHERE id = '00000000-0000-0000-0000-000000000504';
    RAISE EXCEPTION 'suspended super-admin update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET ROLE service_role;
UPDATE public.businesses SET plan = 'service-managed' WHERE id = '00000000-0000-0000-0000-000000000504';
RESET ROLE;
DO $$
BEGIN
  IF (SELECT plan FROM public.businesses WHERE id = '00000000-0000-0000-0000-000000000504') <> 'service-managed' THEN RAISE EXCEPTION 'service role update failed'; END IF;
END $$;

SELECT 'all six migration smoke checks passed on PostgreSQL 17' AS result;
