-- Disposable PostgreSQL only; reproduce the relevant real ledger columns.
CREATE TABLE public.stripe_webhook_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 stripe_event_id text NOT NULL UNIQUE, event_type text NOT NULL,
 status text NOT NULL, started_at timestamptz, processing_started_at timestamptz,
 last_attempt_at timestamptz, attempt_count integer NOT NULL DEFAULT 0,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb, error_message text, failed_at timestamptz
);
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.stripe_webhook_events TO service_role;
