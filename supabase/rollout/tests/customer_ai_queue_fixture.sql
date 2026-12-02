-- Disposable SQL harness, executed after multi-site fixture in CI.
-- Exercise actual production debit/refund functions, not live billing.
CREATE TABLE public.user_subscriptions(user_id uuid, plan_id uuid,status text,current_period_end timestamptz);
CREATE TABLE public.ai_feature_costs(feature_key text primary key,credit_cost int,is_active boolean);
CREATE TABLE public.ai_credit_balances(id uuid primary key default gen_random_uuid(),user_id uuid unique,monthly_credit_limit int,credits_used int,credits_remaining int,reset_date timestamptz,updated_at timestamptz);
CREATE TABLE public.ai_daily_usage(user_id uuid,usage_date date,request_count int,credits_used int,chatgpt_action_count int,PRIMARY KEY(user_id,usage_date));
CREATE TABLE public.ai_credit_ledger(id uuid primary key default gen_random_uuid(),user_id uuid,business_id uuid,event_type text,credits int,source text,stripe_payment_intent_id text,metadata jsonb,created_at timestamptz default now());
UPDATE public.plans SET daily_request_limit=20,chatgpt_enabled=true,monthly_chatgpt_action_limit=20 WHERE slug='starter';
INSERT INTO public.user_subscriptions SELECT '00000000-0000-4000-8000-000000000011',id,'active',now()+interval '1 month' FROM public.plans WHERE slug='starter';
INSERT INTO public.ai_feature_costs VALUES ('copy',5,true);
INSERT INTO public.ai_credit_balances(user_id,monthly_credit_limit,credits_used,credits_remaining,reset_date) VALUES ('00000000-0000-4000-8000-000000000011',100,0,100,now()+interval '1 month');
GRANT SELECT,INSERT,UPDATE,DELETE ON public.user_subscriptions,public.ai_feature_costs,public.ai_credit_balances,public.ai_daily_usage,public.ai_credit_ledger TO service_role;
