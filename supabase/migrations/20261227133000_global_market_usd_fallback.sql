-- Global / other markets use USD as the business reporting default.
-- Existing transaction rows retain their source currency and original amount.
ALTER TABLE businessos.businesses
  ALTER COLUMN currency SET DEFAULT 'USD';

UPDATE businessos.businesses
SET currency='USD'
WHERE market_code NOT IN ('MY','SG','GB')
  AND currency IS DISTINCT FROM 'USD';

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
  IF v_market NOT IN ('MY','SG','GB','GLOBAL') OR bid IS NULL THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Choose a supported market and business.'));
  END IF;
  IF v_market='GLOBAL' THEN
   v_currency:='USD'; v_tz:='UTC'; v_locale:='en'; v_lang:='en';
   UPDATE businessos.businesses
   SET market_code='GLOBAL',country_code='OTHER',currency=v_currency,time_zone=v_tz,locale=v_locale,language_code=v_lang
   WHERE id=bid;
  ELSE
   SELECT currency,time_zone,locale,language_codes[1] INTO v_currency,v_tz,v_locale,v_lang
   FROM businessos.market_profiles WHERE market_code=v_market AND enabled;
   IF v_currency IS NULL THEN
    RETURN jsonb_build_object('status',503,'body',jsonb_build_object('error','Market configuration unavailable.'));
   END IF;
   UPDATE businessos.businesses
   SET market_code=v_market,country_code=v_market,currency=v_currency,time_zone=v_tz,locale=v_locale,language_code=v_lang
   WHERE id=bid;
  END IF;
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('ok',true,'currencyChanged',true,'note','Reporting defaults updated. Existing financial records were not converted or changed.'));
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
  IF coalesce(p_action->>'websiteUrl','') !~* '^https://[^/@[:space:]]+([/:?#].*)?$' OR length(coalesce(p_action->>'websiteUrl',''))>1000 THEN
   RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Enter a valid public HTTPS website URL.'));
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
