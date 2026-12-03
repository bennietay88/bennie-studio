DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA auth, private TO anon, authenticated, service_role;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE public.page_views (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, business_id uuid NOT NULL, created_at timestamptz NOT NULL, page_path text);
CREATE TABLE public.tracking_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, business_id uuid NOT NULL, created_at timestamptz NOT NULL, event_type text NOT NULL, source_page text);
CREATE TABLE public.leads (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, business_id uuid NOT NULL, created_at timestamptz NOT NULL, name text NOT NULL DEFAULT 'Fixture', email text NOT NULL DEFAULT 'fixture@example.invalid', phone text, message text, source text, source_platform text, status text DEFAULT 'new' CHECK (status IN ('new','contacted','closed')), raw_fields jsonb);
CREATE TABLE public.websites (id uuid PRIMARY KEY, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.appointments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can insert appointments" ON public.appointments FOR INSERT TO anon WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.appointments TO anon, authenticated, service_role;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, role text NOT NULL, status text NOT NULL);
CREATE TABLE public.businesses (
  id uuid PRIMARY KEY,
  account_id uuid,
  owner_id uuid,
  plan text,
  status text,
  subscription_status text,
  trial_ends_at timestamptz,
  subscription_grace_until timestamptz,
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_connected_account_id text,
  commercial_product_slug text,
  commercial_market text,
  commercial_currency text,
  commercial_term_months integer,
  complimentary_access_granted_at timestamptz,
  complimentary_access_granted_by uuid,
  complimentary_access_note text,
  complimentary_access_until timestamptz,
  ai_credits integer DEFAULT 0,
  ai_credits_used integer DEFAULT 0,
  ai_generation_seconds integer DEFAULT 0,
  managed_service_cancellation_requested_at timestamptz,
  custom_domain text,
  custom_domain_status text,
  custom_domain_verified_at timestamptz,
  custom_domain_last_checked_at timestamptz,
  custom_domain_error text,
  custom_domain_permission_confirmed boolean DEFAULT false,
  ssl_status text,
  ssl_checked_at timestamptz,
  domain_dns_records jsonb DEFAULT '[]'::jsonb
);
CREATE FUNCTION private.is_super_admin() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth
AS $$ BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'super_admin');
END $$;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.businesses, public.profiles TO anon, authenticated, service_role;

CREATE TABLE public.ai_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid,
  user_id uuid,
  event_type text NOT NULL,
  credits integer NOT NULL,
  source text NOT NULL,
  stripe_payment_intent_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE public.ai_credit_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE,
  credits_remaining integer NOT NULL, monthly_credit_limit integer NOT NULL,
  credits_used integer NOT NULL DEFAULT 0, reset_date timestamptz, updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.ai_daily_usage (
  user_id uuid NOT NULL, usage_date date NOT NULL, request_count integer NOT NULL DEFAULT 0,
  credits_used integer NOT NULL DEFAULT 0, chatgpt_action_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);
CREATE TABLE public.user_subscriptions (
  user_id uuid NOT NULL, plan_id uuid NOT NULL, status text NOT NULL, current_period_end timestamptz
);
CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL, daily_request_limit integer,
  chatgpt_enabled boolean, monthly_chatgpt_action_limit integer
);
CREATE TABLE public.ai_feature_costs (feature_key text PRIMARY KEY, credit_cost integer NOT NULL, is_active boolean NOT NULL);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_credit_ledger, public.ai_credit_balances,
  public.ai_daily_usage, public.user_subscriptions, public.plans, public.ai_feature_costs TO service_role;

CREATE TABLE public.entitlement_smoke_results (name text PRIMARY KEY, passed boolean NOT NULL);
