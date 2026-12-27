-- Global Growth OS releases A-C foundation.
-- Additive only. Secrets are deliberately excluded from this schema.
SET search_path = pg_catalog, public;

-- Business portfolio is market-aware. Reporting currencies are never silently converted.
ALTER TABLE businessos.businesses
  ADD COLUMN IF NOT EXISTS market_code text NOT NULL DEFAULT 'GLOBAL',
  ADD COLUMN IF NOT EXISTS time_zone text NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS language_code text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'OTHER';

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
SET market_code = CASE currency WHEN 'MYR' THEN 'MY' WHEN 'SGD' THEN 'SG' WHEN 'GBP' THEN 'GB' ELSE 'GLOBAL' END,
    country_code = CASE currency WHEN 'MYR' THEN 'MY' WHEN 'SGD' THEN 'SG' WHEN 'GBP' THEN 'GB' ELSE 'OTHER' END,
    time_zone = CASE currency WHEN 'MYR' THEN 'Asia/Kuala_Lumpur' WHEN 'SGD' THEN 'Asia/Singapore' WHEN 'GBP' THEN 'Europe/London' ELSE 'UTC' END,
    locale = CASE currency WHEN 'MYR' THEN 'en-MY' WHEN 'SGD' THEN 'en-SG' WHEN 'GBP' THEN 'en-GB' ELSE 'en' END,
    language_code = 'en';

ALTER TABLE businessos.money_records DROP CONSTRAINT IF EXISTS money_records_currency_check;
ALTER TABLE businessos.money_records ADD CONSTRAINT money_records_currency_check
  CHECK (currency IN ('MYR','SGD','GBP','USD','EUR'));
ALTER TABLE businessos.performance_observations DROP CONSTRAINT IF EXISTS performance_observations_unit_check;
ALTER TABLE businessos.performance_observations ADD CONSTRAINT performance_observations_unit_check
  CHECK (unit IN ('count','MYR','SGD','GBP','USD','EUR'));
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


ALTER TABLE businessos.execution_items ADD COLUMN IF NOT EXISTS automation_key text;
CREATE UNIQUE INDEX IF NOT EXISTS bos_execution_automation_key_unique
 ON businessos.execution_items(business_id,automation_key) WHERE automation_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.studio_businessos_intelligence(p_owner uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $
DECLARE v_businesses jsonb; v_markets jsonb; v_integrations jsonb; v_watchlists jsonb; v_leaks jsonb; v_rules jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.name),'[]'::jsonb) INTO v_businesses
 FROM (SELECT id,name,kind,objective,currency,market_code,country_code,time_zone,locale,language_code,monthly_target
       FROM businessos.businesses WHERE enabled) b;
 SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.market_code),'[]'::jsonb) INTO v_markets
 FROM businessos.market_profiles m WHERE enabled;
 SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.provider,i.business_id),'[]'::jsonb) INTO v_integrations
 FROM (SELECT id,business_id,provider,status,external_account_id,external_location_id,display_name,scopes,last_synced_at,last_error_code,updated_at
       FROM businessos.channel_integrations) i;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.business_id,r.rule_key),'[]'::jsonb) INTO v_rules\n FROM (SELECT id,business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode,last_run_at FROM businessos.automation_rules) r;\n SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY w.market_code,w.competitor_name),'[]'::jsonb) INTO v_watchlists
 FROM (SELECT w.*,b.name AS business_name,
       (SELECT count(*)::int FROM businessos.competitor_observations o WHERE o.watchlist_id=w.id) AS observation_count
       FROM businessos.competitor_watchlists w JOIN businessos.businesses b ON b.id=w.business_id
       WHERE b.enabled AND w.status<>'archived') w;
 WITH obs AS (
  SELECT business_id,
   coalesce(sum(value) FILTER(WHERE metric='visits'),0) AS visits,
   coalesce(sum(value) FILTER(WHERE metric='leads'),0) AS leads,
   coalesce(sum(value) FILTER(WHERE metric='orders'),0) AS orders
  FROM businessos.performance_observations
  WHERE report_on >= (now() at time zone 'UTC')::date-30
  GROUP BY business_id
 ), leaks AS (
  SELECT b.id AS business_id,b.name AS business_name,'traffic_no_leads'::text AS signal_type,'high'::text AS severity,
   'Recorded traffic has not produced recorded leads'::text AS title,
   jsonb_build_object('visits',o.visits,'leads',o.leads,'window_days',30) AS evidence,
   'Review landing-page offer, mobile experience, contact path and lead-event tracking.'::text AS recommended_action
  FROM obs o JOIN businessos.businesses b ON b.id=o.business_id WHERE o.visits>0 AND o.leads=0
  UNION ALL
  SELECT b.id,b.name,'leads_no_orders','medium','Recorded leads have not produced recorded orders',
   jsonb_build_object('leads',o.leads,'orders',o.orders,'window_days',30),
   'Review response time, qualification, proposal follow-up and checkout friction.'
  FROM obs o JOIN businessos.businesses b ON b.id=o.business_id WHERE o.leads>0 AND o.orders=0
  UNION ALL
  SELECT b.id,b.name,'overdue_delivery','medium','Execution items are overdue',
   jsonb_build_object('overdue_items',count(*)::int,'oldest_due_on',min(e.due_on)),
   'Review blocked work, confirm dependencies and reschedule or complete the next action.'
  FROM businessos.execution_items e JOIN businessos.businesses b ON b.id=e.business_id
  WHERE e.due_on < (now() at time zone 'UTC')::date AND e.stage NOT IN ('done','archived')
  GROUP BY b.id,b.name
  UNION ALL
  SELECT b.id,b.name,'unattributed_conversion','low','Recorded conversions have no linked acquisition touchpoint',
   jsonb_build_object('unattributed_conversions',count(*)::int),
   'Capture first-touch and last-touch source evidence at the enquiry or order event.'
  FROM businessos.conversion_events c JOIN businessos.businesses b ON b.id=c.business_id
  WHERE c.touchpoint_id IS NULL AND c.occurred_at>=now()-interval '30 days'
  GROUP BY b.id,b.name
 )
 SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY CASE l.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,l.business_name,l.signal_type),'[]'::jsonb)
 INTO v_leaks FROM leaks l;
 RETURN jsonb_build_object(
  'generatedAt',now(),'windowDays',30,'businesses',v_businesses,'markets',v_markets,
  'integrations',v_integrations,'competitors',v_watchlists,'automationRules',v_rules,'revenueLeaks',v_leaks,
  'notes',jsonb_build_array('Missing connector data is unknown, not zero.','Amounts are never added across currencies.','Recorded visits, leads and orders are operational counts, not verified unique people or revenue.','Recommendations are drafts; external messages, publishing and spend require owner approval.')
 );
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_intelligence_action(p_owner uuid,p_action jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_action->>'action'; bid uuid; v_id uuid; v_count integer:=0; v_market text; v_currency text; v_tz text; v_locale text; v_lang text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.'));
 END IF;
 bid:=nullif(p_action->>'businessId','')::uuid;
 IF bid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM businessos.businesses WHERE id=bid AND enabled) THEN
  RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business unavailable.'));
 END IF;
 IF a='update_market' THEN
  v_market:=p_action->>'marketCode';
  IF v_market NOT IN ('MY','SG','GB') OR bid IS NULL THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Choose a supported market and business.')); END IF;
  SELECT currency,time_zone,locale,language_codes[1] INTO v_currency,v_tz,v_locale,v_lang
  FROM businessos.market_profiles WHERE market_code=v_market AND enabled;
  UPDATE businessos.businesses SET market_code=v_market,country_code=v_market,currency=v_currency,time_zone=v_tz,locale=v_locale,language_code=v_lang
  WHERE id=bid;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'currencyChanged',true,'note','Existing financial records were not converted or changed.'));
 ELSIF a='queue_recommendation' THEN
  IF bid IS NULL OR length(btrim(coalesce(p_action->>'title','')))=0 OR length(coalesce(p_action->>'brief',''))>4000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A business, title and bounded brief are required.'));
  END IF;
  INSERT INTO businessos.execution_items(business_id,kind,title,channel,brief,stage,created_by,automation_key)
  VALUES(bid,'sales',left(btrim(p_action->>'title'),200),'internal',p_action->>'brief','review',p_owner,
   left(coalesce(p_action->>'automationKey','recommendation:'||md5(p_action->>'title')),180))
  ON CONFLICT (business_id,automation_key) WHERE automation_key IS NOT NULL DO NOTHING
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'created',v_id IS NOT NULL,'id',v_id));
 ELSIF a='configure_whatsapp' THEN
  IF bid IS NULL OR coalesce(p_action->>'phoneNumberId','') !~ '^[0-9]{5,40}
  IF bid IS NULL OR p_action->>'provider' NOT IN ('whatsapp_business','google_business_profile') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported integration.'));
  END IF;
  INSERT INTO businessos.channel_integrations(business_id,provider,status)
  VALUES(bid,p_action->>'provider','pending_setup')
  ON CONFLICT (business_id,provider) DO UPDATE SET status=CASE WHEN businessos.channel_integrations.status='connected' THEN 'connected' ELSE 'pending_setup' END,updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id,'status','pending_setup','note','Connection is not verified until provider authentication and webhook checks pass.'));
 ELSIF a='set_automation_rule' THEN
  IF bid IS NULL OR p_action->>'ruleKey' NOT IN ('lead.created','traffic.no_leads','spend.no_conversion','task.overdue','competitor.change') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported automation rule.'));
  END IF;
  UPDATE businessos.automation_rules SET enabled=coalesce((p_action->>'enabled')::boolean,false),updated_at=now()
  WHERE business_id=bid AND rule_key=p_action->>'ruleKey' RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='process_events' THEN
  RETURN jsonb_build_object('status',200,'body',public.studio_businessos_process_events(p_owner,50));
 ELSIF a='add_competitor' THEN
  IF bid IS NULL OR p_action->>'marketCode' NOT IN ('MY','SG','GB') OR length(btrim(coalesce(p_action->>'name','')))=0 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A competitor name, business and supported market are required.'));
  END IF;
  IF coalesce(p_action->>'websiteUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)? OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 service_window_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status='denied' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
  IF c.consent_status<>'granted' AND NOT EXISTS(SELECT 1 FROM businessos.messaging_conversations cv WHERE cv.id=NEW.conversation_id AND cv.business_id=NEW.business_id AND cv.service_window_expires_at>now()) THEN
   RAISE EXCEPTION 'WHATSAPP_SERVICE_WINDOW_OR_OPT_IN_REQUIRED';
  END IF;
  IF NEW.template_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM businessos.messaging_templates mt WHERE mt.id=NEW.template_id AND mt.business_id=NEW.business_id AND mt.provider_status='approved' AND (mt.category<>'marketing' OR c.consent_status='granted')) THEN
   RAISE EXCEPTION 'APPROVED_TEMPLATE_AND_MARKETING_CONSENT_REQUIRED';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status IN ('connected','pending_setup') LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;\n   UPDATE businessos.channel_integrations SET status='connected',last_synced_at=now(),last_error_code=NULL,updated_at=now() WHERE provider='whatsapp_business' AND business_id=v_business AND external_location_id=p_phone_number_id;\n   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),service_window_expires_at=now()+interval '24 hours',updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;
 OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;


CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_inbox(p_owner uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 RETURN jsonb_build_object('conversations',coalesce((
  SELECT jsonb_agg(jsonb_build_object(
   'id',cv.id,'business_id',cv.business_id,'business_name',b.name,'contact_id',ct.id,
   'contact_address',ct.contact_address,'display_name',ct.display_name,'consent_status',ct.consent_status,
   'opted_out_at',ct.opted_out_at,'service_window_expires_at',cv.service_window_expires_at,
   'last_message_at',cv.last_message_at,'status',cv.status,
   'messages',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC)
    FROM (SELECT id,direction,message_type,body_text,status,approval_status,created_at,provider_message_id
          FROM businessos.messaging_messages WHERE conversation_id=cv.id ORDER BY created_at DESC LIMIT 12) m),'[]'::jsonb)
  ) ORDER BY cv.last_message_at DESC NULLS LAST)
  FROM businessos.messaging_conversations cv
  JOIN businessos.businesses b ON b.id=cv.business_id
  JOIN businessos.messaging_contacts ct ON ct.id=cv.contact_id
  WHERE b.enabled
  AND cv.last_message_at>=now()-interval '90 days'
 ),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_inbox(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_inbox(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_action(p_owner uuid,p_action jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_action->>'action'; bid uuid:=nullif(p_action->>'businessId','')::uuid;
 v_contact uuid:=nullif(p_action->>'contactId','')::uuid; v_conversation uuid:=nullif(p_action->>'conversationId','')::uuid;
 v_id uuid; v_source text; v_at timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.'));
 END IF;
 IF bid IS NULL OR NOT EXISTS(SELECT 1 FROM businessos.businesses WHERE id=bid AND enabled) THEN
  RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business unavailable.'));
 END IF;
 IF a='record_consent' THEN
  v_source:=btrim(coalesce(p_action->>'consentSource',''));
  BEGIN v_at:=(p_action->>'consentAt')::timestamptz; EXCEPTION WHEN OTHERS THEN v_at:=NULL; END;
  IF v_contact IS NULL OR length(v_source)<8 OR v_at IS NULL OR v_at>now() THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Record the original opt-in timestamp and evidence source.'));
  END IF;
  UPDATE businessos.messaging_contacts SET consent_status='granted',consent_recorded_at=v_at,consent_source=left(v_source,500),opted_out_at=NULL,updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='opt_out' THEN
  UPDATE businessos.messaging_contacts SET consent_status='denied',opted_out_at=now(),updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='draft_reply' THEN
  IF v_contact IS NULL OR v_conversation IS NULL OR length(btrim(coalesce(p_action->>'body','')))=0 OR length(p_action->>'body')>4000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A conversation and bounded reply draft are required.'));
  END IF;
  INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,status,approval_status,idempotency_key)
  SELECT bid,v_conversation,v_contact,'outbound','text',p_action->>'body','draft','pending','draft:'||gen_random_uuid()::text
  WHERE EXISTS(SELECT 1 FROM businessos.messaging_conversations WHERE id=v_conversation AND business_id=bid AND contact_id=v_contact)
    AND EXISTS(SELECT 1 FROM businessos.messaging_contacts WHERE id=v_contact AND business_id=bid)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL,'id',v_id,'note','Draft only. Sending is not enabled in this release.'));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported messaging action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) TO service_role;

    OR coalesce(p_action->>'whatsappBusinessAccountId','') !~ '^[0-9]{5,40}
  IF bid IS NULL OR p_action->>'provider' NOT IN ('whatsapp_business','google_business_profile') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported integration.'));
  END IF;
  INSERT INTO businessos.channel_integrations(business_id,provider,status)
  VALUES(bid,p_action->>'provider','pending_setup')
  ON CONFLICT (business_id,provider) DO UPDATE SET status=CASE WHEN businessos.channel_integrations.status='connected' THEN 'connected' ELSE 'pending_setup' END,updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id,'status','pending_setup','note','Connection is not verified until provider authentication and webhook checks pass.'));
 ELSIF a='set_automation_rule' THEN
  IF bid IS NULL OR p_action->>'ruleKey' NOT IN ('lead.created','traffic.no_leads','spend.no_conversion','task.overdue','competitor.change') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported automation rule.'));
  END IF;
  UPDATE businessos.automation_rules SET enabled=coalesce((p_action->>'enabled')::boolean,false),updated_at=now()
  WHERE business_id=bid AND rule_key=p_action->>'ruleKey' RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='process_events' THEN
  RETURN jsonb_build_object('status',200,'body',public.studio_businessos_process_events(p_owner,50));
 ELSIF a='add_competitor' THEN
  IF bid IS NULL OR p_action->>'marketCode' NOT IN ('MY','SG','GB') OR length(btrim(coalesce(p_action->>'name','')))=0 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A competitor name, business and supported market are required.'));
  END IF;
  IF coalesce(p_action->>'websiteUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)? OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 service_window_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status='denied' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
  IF c.consent_status<>'granted' AND NOT EXISTS(SELECT 1 FROM businessos.messaging_conversations cv WHERE cv.id=NEW.conversation_id AND cv.business_id=NEW.business_id AND cv.service_window_expires_at>now()) THEN
   RAISE EXCEPTION 'WHATSAPP_SERVICE_WINDOW_OR_OPT_IN_REQUIRED';
  END IF;
  IF NEW.template_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM businessos.messaging_templates mt WHERE mt.id=NEW.template_id AND mt.business_id=NEW.business_id AND mt.provider_status='approved' AND (mt.category<>'marketing' OR c.consent_status='granted')) THEN
   RAISE EXCEPTION 'APPROVED_TEMPLATE_AND_MARKETING_CONSENT_REQUIRED';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status IN ('connected','pending_setup') LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;\n   UPDATE businessos.channel_integrations SET status='connected',last_synced_at=now(),last_error_code=NULL,updated_at=now() WHERE provider='whatsapp_business' AND business_id=v_business AND external_location_id=p_phone_number_id;\n   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),service_window_expires_at=now()+interval '24 hours',updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;
 OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;


CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_inbox(p_owner uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 RETURN jsonb_build_object('conversations',coalesce((
  SELECT jsonb_agg(jsonb_build_object(
   'id',cv.id,'business_id',cv.business_id,'business_name',b.name,'contact_id',ct.id,
   'contact_address',ct.contact_address,'display_name',ct.display_name,'consent_status',ct.consent_status,
   'opted_out_at',ct.opted_out_at,'service_window_expires_at',cv.service_window_expires_at,
   'last_message_at',cv.last_message_at,'status',cv.status,
   'messages',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC)
    FROM (SELECT id,direction,message_type,body_text,status,approval_status,created_at,provider_message_id
          FROM businessos.messaging_messages WHERE conversation_id=cv.id ORDER BY created_at DESC LIMIT 12) m),'[]'::jsonb)
  ) ORDER BY cv.last_message_at DESC NULLS LAST)
  FROM businessos.messaging_conversations cv
  JOIN businessos.businesses b ON b.id=cv.business_id
  JOIN businessos.messaging_contacts ct ON ct.id=cv.contact_id
  WHERE b.enabled
  AND cv.last_message_at>=now()-interval '90 days'
 ),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_inbox(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_inbox(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_action(p_owner uuid,p_action jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_action->>'action'; bid uuid:=nullif(p_action->>'businessId','')::uuid;
 v_contact uuid:=nullif(p_action->>'contactId','')::uuid; v_conversation uuid:=nullif(p_action->>'conversationId','')::uuid;
 v_id uuid; v_source text; v_at timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.'));
 END IF;
 IF bid IS NULL OR NOT EXISTS(SELECT 1 FROM businessos.businesses WHERE id=bid AND enabled) THEN
  RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business unavailable.'));
 END IF;
 IF a='record_consent' THEN
  v_source:=btrim(coalesce(p_action->>'consentSource',''));
  BEGIN v_at:=(p_action->>'consentAt')::timestamptz; EXCEPTION WHEN OTHERS THEN v_at:=NULL; END;
  IF v_contact IS NULL OR length(v_source)<8 OR v_at IS NULL OR v_at>now() THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Record the original opt-in timestamp and evidence source.'));
  END IF;
  UPDATE businessos.messaging_contacts SET consent_status='granted',consent_recorded_at=v_at,consent_source=left(v_source,500),opted_out_at=NULL,updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='opt_out' THEN
  UPDATE businessos.messaging_contacts SET consent_status='denied',opted_out_at=now(),updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='draft_reply' THEN
  IF v_contact IS NULL OR v_conversation IS NULL OR length(btrim(coalesce(p_action->>'body','')))=0 OR length(p_action->>'body')>4000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A conversation and bounded reply draft are required.'));
  END IF;
  INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,status,approval_status,idempotency_key)
  SELECT bid,v_conversation,v_contact,'outbound','text',p_action->>'body','draft','pending','draft:'||gen_random_uuid()::text
  WHERE EXISTS(SELECT 1 FROM businessos.messaging_conversations WHERE id=v_conversation AND business_id=bid AND contact_id=v_contact)
    AND EXISTS(SELECT 1 FROM businessos.messaging_contacts WHERE id=v_contact AND business_id=bid)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL,'id',v_id,'note','Draft only. Sending is not enabled in this release.'));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported messaging action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) TO service_role;
 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Valid WhatsApp phone-number and business-account IDs are required.'));
  END IF;
  INSERT INTO businessos.channel_integrations(business_id,provider,status,external_account_id,external_location_id,display_name)
  VALUES(bid,'whatsapp_business','pending_setup',p_action->>'whatsappBusinessAccountId',p_action->>'phoneNumberId',left(coalesce(p_action->>'displayName',''),200))
  ON CONFLICT(business_id,provider) DO UPDATE SET
   status='pending_setup',external_account_id=excluded.external_account_id,external_location_id=excluded.external_location_id,
   display_name=excluded.display_name,updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'status','pending_setup','note','The signed Meta webhook must deliver an event for this phone number before the integration is marked connected.'));
 ELSIF a='start_integration_setup' THEN
  IF bid IS NULL OR p_action->>'provider' NOT IN ('whatsapp_business','google_business_profile') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported integration.'));
  END IF;
  INSERT INTO businessos.channel_integrations(business_id,provider,status)
  VALUES(bid,p_action->>'provider','pending_setup')
  ON CONFLICT (business_id,provider) DO UPDATE SET status=CASE WHEN businessos.channel_integrations.status='connected' THEN 'connected' ELSE 'pending_setup' END,updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id,'status','pending_setup','note','Connection is not verified until provider authentication and webhook checks pass.'));
 ELSIF a='set_automation_rule' THEN
  IF bid IS NULL OR p_action->>'ruleKey' NOT IN ('lead.created','traffic.no_leads','spend.no_conversion','task.overdue','competitor.change') THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported automation rule.'));
  END IF;
  UPDATE businessos.automation_rules SET enabled=coalesce((p_action->>'enabled')::boolean,false),updated_at=now()
  WHERE business_id=bid AND rule_key=p_action->>'ruleKey' RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='process_events' THEN
  RETURN jsonb_build_object('status',200,'body',public.studio_businessos_process_events(p_owner,50));
 ELSIF a='add_competitor' THEN
  IF bid IS NULL OR p_action->>'marketCode' NOT IN ('MY','SG','GB') OR length(btrim(coalesce(p_action->>'name','')))=0 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A competitor name, business and supported market are required.'));
  END IF;
  IF coalesce(p_action->>'websiteUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)? OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 service_window_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status='denied' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
  IF c.consent_status<>'granted' AND NOT EXISTS(SELECT 1 FROM businessos.messaging_conversations cv WHERE cv.id=NEW.conversation_id AND cv.business_id=NEW.business_id AND cv.service_window_expires_at>now()) THEN
   RAISE EXCEPTION 'WHATSAPP_SERVICE_WINDOW_OR_OPT_IN_REQUIRED';
  END IF;
  IF NEW.template_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM businessos.messaging_templates mt WHERE mt.id=NEW.template_id AND mt.business_id=NEW.business_id AND mt.provider_status='approved' AND (mt.category<>'marketing' OR c.consent_status='granted')) THEN
   RAISE EXCEPTION 'APPROVED_TEMPLATE_AND_MARKETING_CONSENT_REQUIRED';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status IN ('connected','pending_setup') LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;\n   UPDATE businessos.channel_integrations SET status='connected',last_synced_at=now(),last_error_code=NULL,updated_at=now() WHERE provider='whatsapp_business' AND business_id=v_business AND external_location_id=p_phone_number_id;\n   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),service_window_expires_at=now()+interval '24 hours',updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;
 OR length(p_action->>'websiteUrl')>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTP(S) website URL.'));
  END IF;
  INSERT INTO businessos.competitor_watchlists(business_id,competitor_name,website_url,market_code)
  VALUES(bid,left(btrim(p_action->>'name'),200),p_action->>'websiteUrl',p_action->>'marketCode')
  ON CONFLICT (business_id,market_code,website_url) DO UPDATE SET competitor_name=excluded.competitor_name,status='active',updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'id',v_id));
 ELSIF a='record_competitor_observation' THEN
  IF length(btrim(coalesce(p_action->>'summary','')))=0 OR length(coalesce(p_action->>'summary',''))>3000
    OR coalesce(p_action->>'sourceUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A source-linked observation is required.'));
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,confidence,recommended_opportunity)
  SELECT w.id,coalesce(nullif(p_action->>'observationType',''),'other'),p_action->>'summary',p_action->>'sourceUrl',
    coalesce(nullif(p_action->>'confidence',''),'medium'),nullif(p_action->>'recommendedOpportunity','')
  FROM businessos.competitor_watchlists w WHERE w.id=(p_action->>'watchlistId')::uuid AND w.business_id=bid;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('status',CASE WHEN v_count=0 THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_count=1));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_intelligence_action(uuid,jsonb) TO service_role;


-- Durable domain-event queue. Triggers capture business changes; the worker
-- converts matching enabled rules into idempotent proposed runs.
CREATE TABLE IF NOT EXISTS businessos.domain_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 event_type text NOT NULL,
 entity_type text NOT NULL,
 entity_id uuid NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processed','failed')),
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bos_domain_events_queue_idx
 ON businessos.domain_events(status,created_at) WHERE status='queued';
REVOKE ALL ON TABLE businessos.domain_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.domain_events TO service_role;

CREATE OR REPLACE FUNCTION businessos.capture_growth_event()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_event text; v_business uuid; v_entity uuid; v_payload jsonb; v_stamp text;
BEGIN
 v_business:=NEW.business_id;
 v_entity:=NEW.id;
 v_payload:=to_jsonb(NEW);
 v_stamp:=coalesce(v_payload->>'updated_at',v_payload->>'created_at',clock_timestamp()::text);
 IF TG_TABLE_NAME='conversion_events' THEN
  v_event:=CASE NEW.event_type WHEN 'lead' THEN 'lead_created' WHEN 'proposal' THEN 'conversion_recorded' ELSE 'conversion_recorded' END;
 ELSIF TG_TABLE_NAME='execution_items' THEN
  IF NEW.due_on IS NULL OR NEW.due_on >= (now() at time zone 'UTC')::date OR NEW.stage IN ('done','archived') THEN RETURN NEW; END IF;
  v_event:='task_overdue';
 ELSIF TG_TABLE_NAME='performance_observations' THEN
  IF NEW.metric NOT IN ('visits','leads','orders','spend') THEN RETURN NEW; END IF;
  v_event:=CASE WHEN NEW.metric='spend' THEN 'spend_without_conversion' ELSE 'traffic_without_leads' END;
 ELSIF TG_TABLE_NAME='competitor_observations' THEN
  v_event:='competitor_change';
 ELSE
  RETURN NEW;
 END IF;
 INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
 VALUES(v_business,v_event,TG_TABLE_NAME,v_entity,TG_TABLE_NAME||':'||v_entity::text||':'||TG_OP||':'||v_stamp,
        jsonb_strip_nulls(v_payload-'created_by'))
 ON CONFLICT(idempotency_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.capture_growth_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_growth_conversion_event ON businessos.conversion_events;
CREATE TRIGGER bos_growth_conversion_event AFTER INSERT ON businessos.conversion_events FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_execution_event ON businessos.execution_items;
CREATE TRIGGER bos_growth_execution_event AFTER INSERT OR UPDATE ON businessos.execution_items FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_metric_event ON businessos.performance_observations;
CREATE TRIGGER bos_growth_metric_event AFTER INSERT ON businessos.performance_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();
DROP TRIGGER IF EXISTS bos_growth_competitor_event ON businessos.competitor_observations;
CREATE TRIGGER bos_growth_competitor_event AFTER INSERT ON businessos.competitor_observations FOR EACH ROW EXECUTE FUNCTION businessos.capture_growth_event();

CREATE OR REPLACE FUNCTION public.studio_businessos_process_events(p_owner uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE ev record; rule record; v_processed integer:=0; v_proposed integer:=0; v_run uuid; v_valid boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 FOR ev IN SELECT * FROM businessos.domain_events WHERE status='queued'
  ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(coalesce(p_limit,50),1),100)
 LOOP
  FOR rule IN SELECT * FROM businessos.automation_rules
    WHERE business_id=ev.business_id AND enabled AND trigger_type=ev.event_type
  LOOP
   v_valid:=true;
   IF ev.event_type='traffic_without_leads' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='visits' AND report_on >= (now() at time zone 'UTC')::date-30)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='leads' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='spend_without_conversion' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='spend' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0)
      AND NOT EXISTS(SELECT 1 FROM businessos.performance_observations
      WHERE business_id=ev.business_id AND metric='orders' AND report_on >= (now() at time zone 'UTC')::date-30 AND value>0);
   ELSIF ev.event_type='task_overdue' THEN
    v_valid:=EXISTS(SELECT 1 FROM businessos.execution_items WHERE id=ev.entity_id AND stage NOT IN ('done','archived') AND due_on < (now() at time zone 'UTC')::date);
   END IF;
   IF v_valid THEN
    INSERT INTO businessos.automation_runs(business_id,rule_id,idempotency_key,trigger_type,status,proposed_action)
    VALUES(ev.business_id,rule.id,'event:'||ev.id::text||':rule:'||rule.id::text,ev.event_type,
      CASE WHEN rule.approval_mode='owner_approval' THEN 'awaiting_approval' ELSE 'proposed' END,
      jsonb_build_object('actionType',rule.action_type,'ruleName',rule.name,'eventId',ev.id,'entityType',ev.entity_type,'entityId',ev.entity_id,'evidence',ev.payload,'settings',rule.settings))
    ON CONFLICT(business_id,idempotency_key) DO NOTHING RETURNING id INTO v_run;
    IF v_run IS NOT NULL THEN
     INSERT INTO businessos.automation_events(run_id,event_type,status,message,metadata)
     VALUES(v_run,'rule_matched','proposed','A matching rule created a reviewable proposal.',jsonb_build_object('ruleKey',rule.rule_key,'eventId',ev.id));
     v_proposed:=v_proposed+1;
    END IF;
    v_run:=NULL;
   END IF;
  END LOOP;
  UPDATE businessos.domain_events SET status='processed',processed_at=now() WHERE id=ev.id;
  v_processed:=v_processed+1;
 END LOOP;
 RETURN jsonb_build_object('processedEvents',v_processed,'proposedRuns',v_proposed,'externalActionsExecuted',0);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_process_events(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_process_events(uuid,integer) TO service_role;


CREATE OR REPLACE FUNCTION businessos.seed_default_growth_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
 VALUES
  (NEW.id,'lead.created','New lead response task','lead_created','create_internal_task',false,'owner_approval'),
  (NEW.id,'traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task',false,'owner_approval'),
  (NEW.id,'spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task',false,'owner_approval'),
  (NEW.id,'task.overdue','Overdue execution follow-up','task_overdue','create_internal_task',false,'owner_approval'),
  (NEW.id,'competitor.change','Competitor change review','competitor_change','draft_content',false,'owner_approval')
 ON CONFLICT(business_id,rule_key) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.seed_default_growth_rules() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_seed_default_growth_rules ON businessos.businesses;
CREATE TRIGGER bos_seed_default_growth_rules AFTER INSERT ON businessos.businesses FOR EACH ROW EXECUTE FUNCTION businessos.seed_default_growth_rules();
INSERT INTO businessos.automation_rules(business_id,rule_key,name,trigger_type,action_type,enabled,approval_mode)
SELECT b.id,r.rule_key,r.name,r.trigger_type,r.action_type,false,'owner_approval'
FROM businessos.businesses b
CROSS JOIN (VALUES
 ('lead.created','New lead response task','lead_created','create_internal_task'),
 ('traffic.no_leads','Traffic without leads','traffic_without_leads','create_internal_task'),
 ('spend.no_conversion','Spend without orders','spend_without_conversion','create_internal_task'),
 ('task.overdue','Overdue execution follow-up','task_overdue','create_internal_task'),
 ('competitor.change','Competitor change review','competitor_change','draft_content')
) AS r(rule_key,name,trigger_type,action_type)
ON CONFLICT(business_id,rule_key) DO NOTHING;


-- Consent-aware omnichannel inbox foundation for WhatsApp and future providers.
-- Provider credentials remain in a separate encrypted secret store, never here.
CREATE TABLE IF NOT EXISTS businessos.messaging_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
 contact_address text NOT NULL,
 country_code text NOT NULL DEFAULT 'OTHER' CHECK (country_code IN ('MY','SG','GB','US','OTHER')),
 display_name text,
 consent_status text NOT NULL DEFAULT 'unknown' CHECK (consent_status IN ('unknown','granted','denied')),
 consent_recorded_at timestamptz,
 consent_source text,
 opted_out_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,channel,contact_address),
 CHECK (consent_status<>'granted' OR (consent_recorded_at IS NOT NULL AND length(btrim(coalesce(consent_source,'')))>=8)),
 CHECK (channel<>'whatsapp' OR left(contact_address,1)='+' AND substring(contact_address from 2) ~ '^[1-9][0-9]{7,14})
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;
)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','manual')),
 external_conversation_id text,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
 assigned_to uuid,
 last_message_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_conversation_id)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('whatsapp_business','email')),
 template_name text NOT NULL,
 language_code text NOT NULL,
 category text NOT NULL CHECK (category IN ('utility','marketing','authentication','transactional')),
 body_template text NOT NULL,
 provider_status text NOT NULL DEFAULT 'draft' CHECK (provider_status IN ('draft','pending','approved','rejected','paused')),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,template_name,language_code)
);
CREATE TABLE IF NOT EXISTS businessos.messaging_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 conversation_id uuid NOT NULL REFERENCES businessos.messaging_conversations(id) ON DELETE CASCADE,
 contact_id uuid NOT NULL REFERENCES businessos.messaging_contacts(id) ON DELETE CASCADE,
 direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
 message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','template','image','document','audio','video','interactive','system')),
 body_text text NOT NULL DEFAULT '',
 template_id uuid REFERENCES businessos.messaging_templates(id) ON DELETE SET NULL,
 provider_message_id text,
 status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','awaiting_approval','approved','queued','sent','delivered','read','received','failed','blocked')),
 approval_status text NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required','pending','approved','rejected')),
 idempotency_key text NOT NULL UNIQUE,
 error_code text,
 sent_at timestamptz,
 delivered_at timestamptz,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (direction<>'outbound' OR status NOT IN ('queued','sent','delivered','read') OR approval_status='approved')
);
CREATE UNIQUE INDEX IF NOT EXISTS bos_message_provider_id_unique
 ON businessos.messaging_messages(business_id,provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS bos_messaging_conversation_time_idx
 ON businessos.messaging_messages(conversation_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bos_messaging_inbox_idx
 ON businessos.messaging_conversations(business_id,status,last_message_at DESC);

CREATE OR REPLACE FUNCTION businessos.guard_outbound_message()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c businessos.messaging_contacts%ROWTYPE;
BEGIN
 IF NEW.direction='outbound' AND NEW.status IN ('queued','sent','delivered','read') THEN
  SELECT * INTO c FROM businessos.messaging_contacts WHERE id=NEW.contact_id AND business_id=NEW.business_id;
  IF c.id IS NULL OR c.consent_status<>'granted' OR c.opted_out_at IS NOT NULL THEN
   RAISE EXCEPTION 'RECIPIENT_CONSENT_REQUIRED';
  END IF;
  IF NEW.approval_status<>'approved' THEN RAISE EXCEPTION 'MESSAGE_APPROVAL_REQUIRED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION businessos.guard_outbound_message() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS bos_guard_outbound_message ON businessos.messaging_messages;
CREATE TRIGGER bos_guard_outbound_message BEFORE INSERT OR UPDATE ON businessos.messaging_messages
 FOR EACH ROW EXECUTE FUNCTION businessos.guard_outbound_message();

-- Local-search profile and review data is kept separate from the marketing inbox.
CREATE TABLE IF NOT EXISTS businessos.local_search_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 provider text NOT NULL DEFAULT 'google_business_profile' CHECK (provider IN ('google_business_profile','manual')),
 external_location_id text,
 display_name text,
 maps_url text,
 verification_status text NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('unknown','verified','unverified','suspended')),
 profile_url text,
 metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
 last_synced_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (business_id,provider,external_location_id)
);
CREATE TABLE IF NOT EXISTS businessos.local_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES businessos.businesses(id) ON DELETE CASCADE,
 profile_id uuid NOT NULL REFERENCES businessos.local_search_profiles(id) ON DELETE CASCADE,
 provider_review_id text NOT NULL,
 rating integer CHECK (rating BETWEEN 1 AND 5),
 reviewer_name text,
 review_text text,
 reviewed_at timestamptz,
 reply_text text,
 reply_status text NOT NULL DEFAULT 'not_replied' CHECK (reply_status IN ('not_replied','draft','pending_approval','published','failed')),
 provider_updated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (profile_id,provider_review_id)
);
CREATE INDEX IF NOT EXISTS bos_local_reviews_recent_idx
 ON businessos.local_reviews(business_id,reviewed_at DESC);

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['messaging_contacts','messaging_conversations','messaging_templates','messaging_messages','local_search_profiles','local_reviews']
 LOOP
  EXECUTE format('REVOKE ALL ON TABLE businessos.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE businessos.%I TO service_role',t);
 END LOOP;
END $$;


-- Inbound WhatsApp Cloud API ingestion. The public webhook verifies Meta's
-- signature in the application server; this RPC only accepts service-role calls.
CREATE OR REPLACE FUNCTION public.studio_businessos_ingest_whatsapp(p_phone_number_id text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE entry_row record; change_row record; msg record; stat record;
 v_value jsonb; v_business uuid; v_contact_id uuid; v_conversation_id uuid;
 v_from text; v_name text; v_message_id text; v_body text; v_type text;
 v_country text; v_status text; v_received integer:=0; v_updated integer:=0;
BEGIN
 IF p_phone_number_id IS NULL OR length(p_phone_number_id)>100 OR jsonb_typeof(p_payload)<>'object' THEN
  RETURN jsonb_build_object('error','Invalid webhook payload.');
 END IF;
 FOR entry_row IN SELECT value FROM jsonb_array_elements(coalesce(p_payload->'entry','[]'::jsonb)) AS x(value)
 LOOP
  FOR change_row IN SELECT value FROM jsonb_array_elements(coalesce(entry_row.value->'changes','[]'::jsonb)) AS x(value)
  LOOP
   v_value:=change_row.value->'value';
   IF v_value->'metadata'->>'phone_number_id' IS DISTINCT FROM p_phone_number_id THEN CONTINUE; END IF;
   SELECT business_id INTO v_business FROM businessos.channel_integrations
    WHERE provider='whatsapp_business' AND external_location_id=p_phone_number_id AND status='connected' LIMIT 1;
   IF v_business IS NULL THEN CONTINUE; END IF;
   FOR msg IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'messages','[]'::jsonb)) AS x(value)
   LOOP
    v_from:=msg.value->>'from'; v_message_id:=msg.value->>'id';
    IF v_from IS NULL OR v_message_id IS NULL OR v_from !~ '^[1-9][0-9]{7,14}$' THEN CONTINUE; END IF;
    SELECT coalesce(c.value->>'profile_name','') INTO v_name
     FROM jsonb_array_elements(coalesce(v_value->'contacts','[]'::jsonb)) AS c(value)
     WHERE c.value->>'wa_id'=v_from LIMIT 1;
    v_country:=CASE WHEN v_from LIKE '60%' THEN 'MY' WHEN v_from LIKE '65%' THEN 'SG' WHEN v_from LIKE '44%' THEN 'GB' ELSE 'OTHER' END;
    INSERT INTO businessos.messaging_contacts(business_id,channel,contact_address,country_code,display_name,consent_status)
    VALUES(v_business,'whatsapp','+'||v_from,v_country,nullif(v_name,''),'unknown')
    ON CONFLICT(business_id,channel,contact_address) DO UPDATE SET
      display_name=coalesce(businessos.messaging_contacts.display_name,excluded.display_name),updated_at=now()
    RETURNING id INTO v_contact_id;
    INSERT INTO businessos.messaging_conversations(business_id,contact_id,provider,external_conversation_id,status,last_message_at)
    VALUES(v_business,v_contact_id,'whatsapp_business','wa:'||v_from,'open',now())
    ON CONFLICT(business_id,provider,external_conversation_id) DO UPDATE SET
      status='open',last_message_at=now(),updated_at=now()
    RETURNING id INTO v_conversation_id;
    v_type:=CASE msg.value->>'type' WHEN 'image' THEN 'image' WHEN 'document' THEN 'document'
      WHEN 'audio' THEN 'audio' WHEN 'video' THEN 'video' WHEN 'interactive' THEN 'interactive' ELSE 'text' END;
    v_body:=coalesce(msg.value->'text'->>'body',msg.value->'button'->>'text',
      msg.value->'interactive'->'button_reply'->>'title',msg.value->'interactive'->'list_reply'->>'title',
      '[Non-text WhatsApp message]');
    INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,provider_message_id,status,idempotency_key)
    VALUES(v_business,v_conversation_id,v_contact_id,'inbound',v_type,left(v_body,10000),v_message_id,'received','whatsapp:'||v_message_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    IF FOUND THEN
     INSERT INTO businessos.domain_events(business_id,event_type,entity_type,entity_id,idempotency_key,payload)
     VALUES(v_business,'inbound_message','messaging_messages',
       (SELECT id FROM businessos.messaging_messages WHERE idempotency_key='whatsapp:'||v_message_id),
       'whatsapp-event:'||v_message_id,jsonb_build_object('phoneNumberId',p_phone_number_id,'messageType',v_type))
     ON CONFLICT(idempotency_key) DO NOTHING;
     v_received:=v_received+1;
    END IF;
   END LOOP;
   FOR stat IN SELECT value FROM jsonb_array_elements(coalesce(v_value->'statuses','[]'::jsonb)) AS x(value)
   LOOP
    v_status:=CASE stat.value->>'status' WHEN 'sent' THEN 'sent' WHEN 'delivered' THEN 'delivered' WHEN 'read' THEN 'read' WHEN 'failed' THEN 'failed' ELSE NULL END;
    IF v_status IS NOT NULL THEN
     UPDATE businessos.messaging_messages SET status=v_status,
       sent_at=CASE WHEN v_status='sent' THEN coalesce(sent_at,now()) ELSE sent_at END,
       delivered_at=CASE WHEN v_status='delivered' THEN coalesce(delivered_at,now()) ELSE delivered_at END,
       read_at=CASE WHEN v_status='read' THEN coalesce(read_at,now()) ELSE read_at END,
       error_code=CASE WHEN v_status='failed' THEN left(coalesce(stat.value->'errors'->0->>'code','PROVIDER_FAILED'),100) ELSE error_code END
     WHERE provider_message_id=stat.value->>'id' AND business_id=v_business;
     IF FOUND THEN v_updated:=v_updated+1; END IF;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('receivedMessages',v_received,'updatedStatuses',v_updated);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_ingest_whatsapp(text,jsonb) TO service_role;


ALTER TABLE businessos.competitor_watchlists
 ADD COLUMN IF NOT EXISTS last_content_hash text,
 ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_scan_status text NOT NULL DEFAULT 'never'
 CHECK (last_scan_status IN ('never','ok','changed','blocked','failed'));

CREATE OR REPLACE FUNCTION public.studio_businessos_competitor_watchlists()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'business_id',w.business_id,'competitor_name',w.competitor_name,
   'website_url',w.website_url,'market_code',w.market_code,'last_content_hash',w.last_content_hash,
   'last_checked_at',w.last_checked_at,'last_scan_status',w.last_scan_status)
   ORDER BY w.last_checked_at NULLS FIRST,w.created_at),'[]'::jsonb)
 FROM businessos.competitor_watchlists w
 JOIN businessos.businesses b ON b.id=w.business_id
 WHERE b.enabled AND w.status='active'
 AND (w.last_checked_at IS NULL OR w.last_checked_at<now()-interval '20 hours')
 LIMIT 30;
$$;
REVOKE ALL ON FUNCTION public.studio_businessos_competitor_watchlists() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_competitor_watchlists() TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_record_competitor_scan(p_watchlist_id uuid,p_hash text,p_summary text,p_source_url text,p_status text DEFAULT 'ok')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w businessos.competitor_watchlists%ROWTYPE; v_changed boolean:=false; v_id uuid;
BEGIN
 IF p_hash !~ '^[a-f0-9]{64}$' OR p_status NOT IN ('ok','blocked','failed') THEN
  RETURN jsonb_build_object('error','Invalid scan result.');
 END IF;
 SELECT * INTO w FROM businessos.competitor_watchlists WHERE id=p_watchlist_id AND status='active' FOR UPDATE;
 IF w.id IS NULL THEN RETURN jsonb_build_object('error','Watchlist unavailable.'); END IF;
 IF p_status='ok' AND w.last_content_hash IS NOT NULL AND w.last_content_hash<>p_hash THEN
  IF length(btrim(coalesce(p_summary,'')))=0 OR p_source_url !~* '^https://[^/@[:space:]]+([/:?#].*)?$' THEN
   RETURN jsonb_build_object('error','Evidence summary and HTTPS source are required.');
  END IF;
  INSERT INTO businessos.competitor_observations(watchlist_id,observation_type,summary,source_url,evidence_hash,confidence,recommended_opportunity)
  VALUES(w.id,'content_change',left(p_summary,3000),p_source_url,p_hash,'medium',
    'Review the verified change and decide whether it reveals a customer need or positioning opportunity.')
  RETURNING id INTO v_id;
  v_changed:=true;
 END IF;
 UPDATE businessos.competitor_watchlists SET last_content_hash=CASE WHEN p_status='ok' THEN p_hash ELSE last_content_hash END,
  last_checked_at=now(),last_scan_status=CASE WHEN v_changed THEN 'changed' ELSE p_status END,updated_at=now()
 WHERE id=w.id;
 RETURN jsonb_build_object('ok',true,'changed',v_changed,'observationId',v_id);
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_record_competitor_scan(uuid,text,text,text,text) TO service_role;


CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_inbox(p_owner uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('error','Owner access required.');
 END IF;
 RETURN jsonb_build_object('conversations',coalesce((
  SELECT jsonb_agg(jsonb_build_object(
   'id',cv.id,'business_id',cv.business_id,'business_name',b.name,'contact_id',ct.id,
   'contact_address',ct.contact_address,'display_name',ct.display_name,'consent_status',ct.consent_status,
   'opted_out_at',ct.opted_out_at,'service_window_expires_at',cv.service_window_expires_at,
   'last_message_at',cv.last_message_at,'status',cv.status,
   'messages',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC)
    FROM (SELECT id,direction,message_type,body_text,status,approval_status,created_at,provider_message_id
          FROM businessos.messaging_messages WHERE conversation_id=cv.id ORDER BY created_at DESC LIMIT 12) m),'[]'::jsonb)
  ) ORDER BY cv.last_message_at DESC NULLS LAST)
  FROM businessos.messaging_conversations cv
  JOIN businessos.businesses b ON b.id=cv.business_id
  JOIN businessos.messaging_contacts ct ON ct.id=cv.contact_id
  WHERE b.enabled
  AND cv.last_message_at>=now()-interval '90 days'
 ),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_inbox(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_inbox(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.studio_businessos_messaging_action(p_owner uuid,p_action jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a text:=p_action->>'action'; bid uuid:=nullif(p_action->>'businessId','')::uuid;
 v_contact uuid:=nullif(p_action->>'contactId','')::uuid; v_conversation uuid:=nullif(p_action->>'conversationId','')::uuid;
 v_id uuid; v_source text; v_at timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN
  RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.'));
 END IF;
 IF bid IS NULL OR NOT EXISTS(SELECT 1 FROM businessos.businesses WHERE id=bid AND enabled) THEN
  RETURN jsonb_build_object('status',404,'body',jsonb_build_object('error','Business unavailable.'));
 END IF;
 IF a='record_consent' THEN
  v_source:=btrim(coalesce(p_action->>'consentSource',''));
  BEGIN v_at:=(p_action->>'consentAt')::timestamptz; EXCEPTION WHEN OTHERS THEN v_at:=NULL; END;
  IF v_contact IS NULL OR length(v_source)<8 OR v_at IS NULL OR v_at>now() THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Record the original opt-in timestamp and evidence source.'));
  END IF;
  UPDATE businessos.messaging_contacts SET consent_status='granted',consent_recorded_at=v_at,consent_source=left(v_source,500),opted_out_at=NULL,updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='opt_out' THEN
  UPDATE businessos.messaging_contacts SET consent_status='denied',opted_out_at=now(),updated_at=now()
  WHERE id=v_contact AND business_id=bid RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL));
 ELSIF a='draft_reply' THEN
  IF v_contact IS NULL OR v_conversation IS NULL OR length(btrim(coalesce(p_action->>'body','')))=0 OR length(p_action->>'body')>4000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','A conversation and bounded reply draft are required.'));
  END IF;
  INSERT INTO businessos.messaging_messages(business_id,conversation_id,contact_id,direction,message_type,body_text,status,approval_status,idempotency_key)
  SELECT bid,v_conversation,v_contact,'outbound','text',p_action->>'body','draft','pending','draft:'||gen_random_uuid()::text
  WHERE EXISTS(SELECT 1 FROM businessos.messaging_conversations WHERE id=v_conversation AND business_id=bid AND contact_id=v_contact)
    AND EXISTS(SELECT 1 FROM businessos.messaging_contacts WHERE id=v_contact AND business_id=bid)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('status',CASE WHEN v_id IS NULL THEN 404 ELSE 200 END,'body',jsonb_build_object('ok',v_id IS NOT NULL,'id',v_id,'note','Draft only. Sending is not enabled in this release.'));
 ELSE
  RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unsupported messaging action.'));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_businessos_messaging_action(uuid,jsonb) TO service_role;
