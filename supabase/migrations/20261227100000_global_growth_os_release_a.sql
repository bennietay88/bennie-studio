-- Global Growth OS releases A-C foundation.
-- Additive only. Secrets are deliberately excluded from this schema.
SET search_path = pg_catalog, public;

-- Business portfolio is market-aware. Reporting currencies are never silently converted.
ALTER TABLE businessos.businesses
  ADD COLUMN IF NOT EXISTS market_code text NOT NULL DEFAULT 'MY',
  ADD COLUMN IF NOT EXISTS time_zone text NOT NULL DEFAULT 'Asia/Kuala_Lumpur',
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en-MY',
  ADD COLUMN IF NOT EXISTS language_code text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'MY';

ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_currency_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_currency_check
  CHECK (currency IN ('MYR','SGD','GBP','USD','EUR'));
ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_market_code_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_market_code_check
  CHECK (market_code IN ('MY','SG','GB','GLOBAL'));
ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_country_code_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_country_code_check
  CHECK (country_code IN ('MY','SG','GB','US','OTHER'));
ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_time_zone_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_time_zone_check
  CHECK (length(time_zone) BETWEEN 3 AND 80);
ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_locale_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_locale_check
  CHECK (length(locale) BETWEEN 2 AND 20);
ALTER TABLE businessos.businesses DROP CONSTRAINT IF EXISTS businesses_language_code_check;
ALTER TABLE businessos.businesses ADD CONSTRAINT businesses_language_code_check
  CHECK (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$');

UPDATE businessos.businesses
SET country_code = CASE WHEN market_code IN ('MY','SG','GB') THEN market_code ELSE 'OTHER' END,
    time_zone = CASE WHEN market_code='MY' THEN 'Asia/Kuala_Lumpur'
                     WHEN market_code='SG' THEN 'Asia/Singapore'
                     WHEN market_code='GB' THEN 'Europe/London' ELSE time_zone END,
    locale = CASE WHEN market_code='MY' THEN 'en-MY'
                  WHEN market_code='SG' THEN 'en-SG'
                  WHEN market_code='GB' THEN 'en-GB' ELSE locale END,
    currency = CASE WHEN market_code='MY' THEN 'MYR'
                    WHEN market_code='SG' THEN 'SGD'
                    WHEN market_code='GB' THEN 'GBP' ELSE currency END;

ALTER TABLE businessos.money_records DROP CONSTRAINT IF EXISTS money_records_currency_check;
ALTER TABLE businessos.money_records ADD CONSTRAINT money_records_currency_check
  CHECK (currency IN ('MYR','SGD','GBP','USD','EUR'));
ALTER TABLE businessos.performance_observations DROP CONSTRAINT IF EXISTS performance_observations_check;
ALTER TABLE businessos.performance_observations ADD CONSTRAINT performance_observations_check
  CHECK (((metric IN ('earnings','spend')) AND (unit IN ('MYR','SGD','GBP','USD','EUR')))
      OR ((metric NOT IN ('earnings','spend')) AND unit='count' AND value=trunc(value)));

CREATE TABLE IF NOT EXISTS businessos.market_profiles (
  market_code text PRIMARY KEY CHECK (market_code IN ('MY','SG','GB')),
  country_code text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('MYR','SGD','GBP')),
  time_zone text NOT NULL,
  locale text NOT NULL,
  language_codes text[] NOT NULL,
  phone_country_code text NOT NULL,
  consent_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  messaging_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO businessos.market_profiles
(market_code,country_code,currency,time_zone,locale,language_codes,phone_country_code,consent_profile,search_profile,messaging_profile)
VALUES
('MY','MY','MYR','Asia/Kuala_Lumpur','en-MY',ARRAY['en','ms','zh'],'+60',
 '{"marketing_email":"consent_or_applicable_local_basis","analytics":"consent_when_required","privacy_framework":"Malaysia PDPA"}',
 '{"primary":"Google Search and Maps","local_listing":"Google Business Profile"}',
 '{"primary":"WhatsApp Business Platform","phone_format":"E.164"}'),
('SG','SG','SGD','Asia/Singapore','en-SG',ARRAY['en','zh','ms','ta'],'+65',
 '{"marketing_email":"consent_or_applicable_local_basis","analytics":"consent_when_required","privacy_framework":"Singapore PDPA and applicable DNC rules"}',
 '{"primary":"Google Search and Maps","local_listing":"Google Business Profile"}',
 '{"primary":"WhatsApp Business Platform","phone_format":"E.164"}'),
('GB','GB','GBP','Europe/London','en-GB',ARRAY['en'],'+44',
 '{"marketing_email":"UK GDPR and PECR lawful basis and consent rules","analytics":"UK PECR consent where required","privacy_framework":"UK GDPR and Data Protection Act 2018"}',
 '{"primary":"Google Search and Maps","local_listing":"Google Business Profile"}',
 '{"primary":"WhatsApp Business Platform","phone_format":"E.164"}')
ON CONFLICT (market_code) DO UPDATE SET
 country_code=excluded.country_code,currency=excluded.currency,time_zone=excluded.time_zone,
 locale=excluded.locale,language_codes=excluded.language_codes,phone_country_code=excluded.phone_country_code,
 consent_profile=excluded.consent_profile,search_profile=excluded.search_profile,
 messaging_profile=excluded.messaging_profile,updated_at=now();

CREATE TABLE IF NOT EXISTS businessos.attribution_touchpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  session_key text,
  contact_key text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL,
  medium text,
  campaign text,
  content text,
  term text,
  landing_path text,
  referrer_host text,
  provider text NOT NULL DEFAULT 'manual',
  evidence_ref text,
  consent_state text NOT NULL DEFAULT 'unknown' CHECK (consent_state IN ('granted','denied','not_required','unknown')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(source) BETWEEN 1 AND 120),
  CHECK (evidence_ref IS NULL OR length(evidence_ref)<=500)
);
CREATE INDEX IF NOT EXISTS bos_attribution_business_time_idx
 ON businessos.attribution_touchpoints(business_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS bos_attribution_session_idx
 ON businessos.attribution_touchpoints(business_id,session_key,occurred_at);

CREATE TABLE IF NOT EXISTS businessos.conversion_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  touchpoint_id uuid REFERENCES businessos.attribution_touchpoints(id) ON DELETE SET NULL,
  event_key text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('lead','qualified_lead','proposal','booking','order','payment','repeat_purchase','refund')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  amount numeric(14,2),
  currency text CHECK (currency IS NULL OR currency IN ('MYR','SGD','GBP','USD','EUR')),
  source_ref text,
  evidence_status text NOT NULL DEFAULT 'recorded' CHECK (evidence_status IN ('recorded','verified','reversed','disputed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,event_key),
  CHECK ((amount IS NULL AND currency IS NULL) OR (amount IS NOT NULL AND amount>=0 AND currency IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS bos_conversion_business_time_idx
 ON businessos.conversion_events(business_id,occurred_at DESC);

CREATE TABLE IF NOT EXISTS businessos.automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  rule_key text NOT NULL,
  name text NOT NULL,
  trigger_type text NOT NULL CHECK (trigger_type IN ('lead_created','lead_unanswered','proposal_stale','task_overdue','traffic_without_leads','spend_without_conversion','customer_inactive','competitor_change')),
  action_type text NOT NULL CHECK (action_type IN ('create_internal_task','draft_email','draft_whatsapp','draft_content','notify_owner','refresh_report')),
  enabled boolean NOT NULL DEFAULT false,
  approval_mode text NOT NULL DEFAULT 'owner_approval' CHECK (approval_mode IN ('owner_approval','internal_only')),
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_run_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,rule_key)
);
CREATE TABLE IF NOT EXISTS businessos.automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES businessos.automation_rules(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL,
  trigger_type text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','awaiting_approval','approved','running','completed','blocked','failed','cancelled')),
  proposed_action jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_code text,
  approved_by uuid,
  approved_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key)
);
CREATE TABLE IF NOT EXISTS businessos.automation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES businessos.automation_runs(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  status text NOT NULL,
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_automation_rules_enabled_idx ON businessos.automation_rules(business_id,enabled,trigger_type);
CREATE INDEX IF NOT EXISTS bos_automation_runs_queue_idx ON businessos.automation_runs(status,created_at) WHERE status IN ('proposed','awaiting_approval','approved');
CREATE INDEX IF NOT EXISTS bos_automation_events_run_idx ON businessos.automation_events(run_id,created_at);

CREATE TABLE IF NOT EXISTS businessos.revenue_leak_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  signal_key text NOT NULL,
  signal_type text NOT NULL CHECK (signal_type IN ('unanswered_enquiry','stale_follow_up','stale_proposal','traffic_no_leads','leads_no_orders','spend_no_conversion','overdue_delivery','unattributed_conversion')),
  severity text NOT NULL CHECK (severity IN ('low','medium','high')),
  title text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  recommended_action text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved','dismissed')),
  detected_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (business_id,signal_key)
);
CREATE INDEX IF NOT EXISTS bos_revenue_leaks_open_idx
 ON businessos.revenue_leak_signals(business_id,status,severity,detected_at DESC);

CREATE TABLE IF NOT EXISTS businessos.channel_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('whatsapp_business','google_business_profile')),
  status text NOT NULL DEFAULT 'not_connected' CHECK (status IN ('not_connected','pending_setup','connected','needs_attention','paused')),
  external_account_id text,
  external_location_id text,
  display_name text,
  scopes text[] NOT NULL DEFAULT '{}',
  credential_ref text,
  last_synced_at timestamptz,
  last_error_code text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,provider)
);
CREATE INDEX IF NOT EXISTS bos_channel_integrations_status_idx
 ON businessos.channel_integrations(provider,status,updated_at DESC);

CREATE TABLE IF NOT EXISTS businessos.competitor_watchlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
  competitor_name text NOT NULL,
  website_url text NOT NULL,
  market_code text NOT NULL CHECK (market_code IN ('MY','SG','GB')),
  watch_topics text[] NOT NULL DEFAULT ARRAY['offers','services','content','local_search'],
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,market_code,website_url)
);
CREATE TABLE IF NOT EXISTS businessos.competitor_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  watchlist_id uuid NOT NULL REFERENCES businessos.competitor_watchlists(id) ON DELETE CASCADE,
  observed_at timestamptz NOT NULL DEFAULT now(),
  observation_type text NOT NULL CHECK (observation_type IN ('offer_change','service_change','content_change','pricing_change','local_visibility','review_signal','other')),
  summary text NOT NULL,
  source_url text NOT NULL,
  evidence_hash text,
  confidence text NOT NULL DEFAULT 'medium' CHECK (confidence IN ('low','medium','high')),
  recommended_opportunity text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_url ~ '^https?://'),
  CHECK (length(summary) BETWEEN 1 AND 3000)
);
CREATE INDEX IF NOT EXISTS bos_competitor_observations_watch_idx
 ON businessos.competitor_observations(watchlist_id,observed_at DESC);

-- Internal tables: only the trusted server-side service role receives access.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['market_profiles','attribution_touchpoints','conversion_events','automation_rules','automation_runs','automation_events','revenue_leak_signals','channel_integrations','competitor_watchlists','competitor_observations']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC, anon, authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA businessos FROM PUBLIC,anon,authenticated;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA businessos TO service_role;

COMMENT ON TABLE businessos.market_profiles IS 'Country-specific defaults for Malaysia, Singapore and the United Kingdom. Compliance profiles are configuration aids, not legal advice.';
COMMENT ON TABLE businessos.attribution_touchpoints IS 'Evidence-backed acquisition touches. Unknown or denied consent must not be upgraded to granted.';
COMMENT ON TABLE businessos.conversion_events IS 'Deduplicated conversion evidence; recorded is not the same as verified revenue.';
COMMENT ON TABLE businessos.automation_rules IS 'Business-scoped automation definitions. Disabled by default; external actions require owner approval.';
COMMENT ON TABLE businessos.channel_integrations IS 'Provider connection metadata only. Never store access tokens or secrets in this table.';
COMMENT ON TABLE businessos.competitor_observations IS 'Source-linked competitor observations; owner review required before action.';
