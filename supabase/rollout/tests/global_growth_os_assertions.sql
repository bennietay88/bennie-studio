-- Runtime integration assertions for Global Growth OS Releases A-C.
-- The caller is a disposable PostgreSQL database loaded with the real Business OS
-- foundation migration and the exact migration under test.
INSERT INTO public.profiles(id,role,status)
VALUES ('7e8e9802-39a0-4a01-bc18-8fa350d45801','super_admin','active')
ON CONFLICT (id) DO UPDATE SET role=excluded.role,status=excluded.status;

SET ROLE service_role;

DO $$
DECLARE
  v_owner uuid := '7e8e9802-39a0-4a01-bc18-8fa350d45801';
  v_business uuid;
  v_result jsonb;
  v_watchlist uuid;
  v_contact uuid;
  v_conversation uuid;
  v_template uuid;
  v_expiry timestamptz;
  v_after_expiry timestamptz;
  v_payload jsonb;
  v_error text;
BEGIN
  SELECT id INTO v_business
  FROM businessos.businesses
  WHERE slug='bennie-studio'
  LIMIT 1;

  IF v_business IS NULL THEN
    RAISE EXCEPTION 'Global Growth fixture business not found';
  END IF;

  IF (SELECT count(*) FROM businessos.market_profiles WHERE market_code IN ('MY','SG','GB') AND enabled) <> 3 THEN
    RAISE EXCEPTION 'MY, SG and GB market profiles were not seeded';
  END IF;

  IF has_table_privilege('anon','businessos.messaging_contacts','SELECT')
     OR NOT has_table_privilege('service_role','businessos.messaging_contacts','SELECT') THEN
    RAISE EXCEPTION 'Messaging table grants are not service-role-only';
  END IF;

  IF has_function_privilege('anon','public.studio_businessos_ingest_whatsapp(text,jsonb)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.studio_businessos_ingest_whatsapp(text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'WhatsApp ingestion RPC grants are not service-role-only';
  END IF;

  IF EXISTS (SELECT 1 FROM businessos.automation_rules WHERE business_id=v_business AND enabled) THEN
    RAISE EXCEPTION 'Automation rules must be disabled by default';
  END IF;

  v_result := public.studio_businessos_intelligence(v_owner);
  IF jsonb_array_length(coalesce(v_result->'markets','[]'::jsonb)) <> 3 THEN
    RAISE EXCEPTION 'Global Growth intelligence RPC failed to return all markets: %',v_result;
  END IF;

  INSERT INTO businessos.money_records
    (business_id,kind,amount,currency,occurred_on,source,external_ref,created_by)
  VALUES
    (v_business,'revenue',100,'MYR',current_date,'global-growth-ci','currency-stays-original',v_owner);

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object('action','update_market','businessId',v_business,'marketCode','SG')
  );
  IF v_result->>'status' <> '200'
     OR (SELECT currency FROM businessos.businesses WHERE id=v_business) <> 'SGD'
     OR (SELECT currency FROM businessos.money_records WHERE business_id=v_business AND external_ref='currency-stays-original') <> 'MYR' THEN
    RAISE EXCEPTION 'Singapore market update must not rewrite historical money: %',v_result;
  END IF;

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object('action','update_market','businessId',v_business,'marketCode','GB')
  );
  IF v_result->>'status' <> '200'
     OR (SELECT currency FROM businessos.businesses WHERE id=v_business) <> 'GBP' THEN
    RAISE EXCEPTION 'United Kingdom market update failed: %',v_result;
  END IF;

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object('action','update_market','businessId',v_business,'marketCode','MY')
  );
  IF v_result->>'status' <> '200'
     OR (SELECT currency FROM businessos.businesses WHERE id=v_business) <> 'MYR' THEN
    RAISE EXCEPTION 'Malaysia market update failed: %',v_result;
  END IF;

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object('action','update_market','businessId',v_business,'marketCode','GLOBAL')
  );
  IF v_result->>'status' <> '200'
     OR (SELECT currency FROM businessos.businesses WHERE id=v_business) <> 'USD'
     OR (SELECT country_code FROM businessos.businesses WHERE id=v_business) <> 'OTHER'
     OR (SELECT time_zone FROM businessos.businesses WHERE id=v_business) <> 'UTC'
     OR (SELECT locale FROM businessos.businesses WHERE id=v_business) <> 'en'
     OR (SELECT language_code FROM businessos.businesses WHERE id=v_business) <> 'en'
     OR (SELECT currency FROM businessos.money_records WHERE business_id=v_business AND external_ref='currency-stays-original') <> 'MYR' THEN
    RAISE EXCEPTION 'Global / other must use USD defaults without converting recorded transactions: %',v_result;
  END IF;

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object(
      'action','add_competitor','businessId',v_business,'marketCode','SG',
      'name','CI competitor','websiteUrl','http://127.0.0.1'
    )
  );
  IF v_result->>'status' <> '400' THEN
    RAISE EXCEPTION 'Competitor add must reject non-HTTPS targets: %',v_result;
  END IF;

  v_result := public.studio_businessos_intelligence_action(
    v_owner,jsonb_build_object(
      'action','add_competitor','businessId',v_business,'marketCode','SG',
      'name','CI competitor','websiteUrl','https://example.com'
    )
  );
  IF v_result->>'status' <> '200' THEN
    RAISE EXCEPTION 'Valid HTTPS competitor could not be added: %',v_result;
  END IF;

  SELECT id INTO v_watchlist
  FROM businessos.competitor_watchlists
  WHERE business_id=v_business AND competitor_name='CI competitor'
    AND website_url='https://example.com';

  PERFORM public.studio_businessos_record_competitor_scan(
    v_watchlist,repeat('a',64),'','https://example.com','ok'
  );
  v_result := public.studio_businessos_record_competitor_scan(
    v_watchlist,repeat('b',64),'Verified content change','https://example.com/pricing','ok'
  );
  IF v_result->>'changed' <> 'true'
     OR NOT EXISTS (
       SELECT 1 FROM businessos.competitor_observations
       WHERE watchlist_id=v_watchlist AND evidence_hash=repeat('b',64)
     )
     OR NOT EXISTS (
       SELECT 1 FROM businessos.domain_events
       WHERE business_id=v_business AND event_type='competitor_change'
     ) THEN
    RAISE EXCEPTION 'Competitor scan did not record a business-scoped event: %',v_result;
  END IF;

  UPDATE businessos.automation_rules
  SET enabled=true
  WHERE business_id=v_business AND rule_key='traffic.no_leads';

  INSERT INTO businessos.performance_observations
    (business_id,channel,report_on,metric,value,unit,source_ref,created_by)
  VALUES
    (v_business,'global-growth-ci',current_date,'visits',12,'count','global-growth-fixture',v_owner);

  v_result := public.studio_businessos_process_events(v_owner,20);
  IF v_result->>'externalActionsExecuted' <> '0'
     OR NOT EXISTS (
       SELECT 1 FROM businessos.automation_runs
       WHERE business_id=v_business AND trigger_type='traffic_without_leads'
         AND status='awaiting_approval'
     ) THEN
    RAISE EXCEPTION 'Event processing must only queue owner-approved proposals: %',v_result;
  END IF;

  INSERT INTO businessos.channel_integrations(business_id,provider,status,external_location_id)
  VALUES(v_business,'whatsapp_business','connected','wa-fixture-phone')
  ON CONFLICT (business_id,provider) DO UPDATE
    SET status='connected',external_location_id='wa-fixture-phone',updated_at=now();

  v_payload := jsonb_build_object(
    'entry',jsonb_build_array(
      jsonb_build_object(
        'changes',jsonb_build_array(
          jsonb_build_object(
            'value',jsonb_build_object(
              'metadata',jsonb_build_object('phone_number_id','wa-fixture-phone'),
              'messages',jsonb_build_array(
                jsonb_build_object(
                  'from','6598765432','id','wamid.global-growth-fixture-1','type','text',
                  'text',jsonb_build_object('body','Hello from the CI fixture')
                )
              ),
              'contacts',jsonb_build_array(
                jsonb_build_object('wa_id','6598765432','profile_name','CI contact')
              )
            )
          )
        )
      )
    )
  );

  v_result := public.studio_businessos_ingest_whatsapp('wa-fixture-phone',v_payload);
  IF v_result->>'receivedMessages' <> '1' THEN
    RAISE EXCEPTION 'Initial inbound WhatsApp message was not ingested: %',v_result;
  END IF;

  SELECT id INTO v_contact
  FROM businessos.messaging_contacts
  WHERE business_id=v_business AND contact_address='+6598765432';

  SELECT id,service_window_expires_at INTO v_conversation,v_expiry
  FROM businessos.messaging_conversations
  WHERE business_id=v_business AND contact_id=v_contact
    AND external_conversation_id='wa:6598765432';

  IF v_contact IS NULL OR v_conversation IS NULL OR v_expiry IS NULL OR v_expiry<=now()
     OR (SELECT consent_status FROM businessos.messaging_contacts WHERE id=v_contact) <> 'unknown' THEN
    RAISE EXCEPTION 'Inbound WhatsApp must open a service window but must not imply marketing opt-in';
  END IF;

  -- now() is transaction-stable; set a shorter expiry to prove a duplicate does not extend it.
  UPDATE businessos.messaging_conversations
  SET service_window_expires_at=now()+interval '23 hours'
  WHERE id=v_conversation;
  SELECT service_window_expires_at INTO v_expiry
  FROM businessos.messaging_conversations WHERE id=v_conversation;

  v_result := public.studio_businessos_ingest_whatsapp('wa-fixture-phone',v_payload);
  SELECT service_window_expires_at INTO v_after_expiry
  FROM businessos.messaging_conversations WHERE id=v_conversation;

  IF v_result->>'receivedMessages' <> '0'
     OR v_after_expiry IS DISTINCT FROM v_expiry
     OR (SELECT count(*) FROM businessos.messaging_messages
         WHERE provider_message_id='wamid.global-growth-fixture-1') <> 1 THEN
    RAISE EXCEPTION 'Duplicate webhook delivery must not duplicate a message or extend its service window';
  END IF;

  v_result := public.studio_businessos_messaging_action(
    v_owner,jsonb_build_object(
      'action','draft_reply','businessId',v_business,'contactId',v_contact,
      'conversationId',v_conversation,'body','Thank you for contacting us.'
    )
  );
  IF v_result->>'status' <> '200' OR v_result #>> '{body,note}' NOT LIKE 'Draft only.%' THEN
    RAISE EXCEPTION 'WhatsApp reply action must create a draft only: %',v_result;
  END IF;

  INSERT INTO businessos.messaging_messages
    (business_id,conversation_id,contact_id,direction,message_type,body_text,status,approval_status,idempotency_key)
  VALUES
    (v_business,v_conversation,v_contact,'outbound','text','Approved service-window reply','queued','approved','global-growth-approved-reply');

  INSERT INTO businessos.messaging_templates
    (business_id,provider,template_name,language_code,category,body_template,provider_status)
  VALUES
    (v_business,'whatsapp_business','ci-marketing-template','en','marketing','Hello {{1}}','approved')
  RETURNING id INTO v_template;

  BEGIN
    INSERT INTO businessos.messaging_messages
      (business_id,conversation_id,contact_id,direction,message_type,body_text,template_id,status,approval_status,idempotency_key)
    VALUES
      (v_business,v_conversation,v_contact,'outbound','template','Marketing template',v_template,'queued','approved','global-growth-marketing-template');
    RAISE EXCEPTION 'CI_EXPECTED_MARKETING_CONSENT_BLOCK';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
    IF v_error <> 'APPROVED_TEMPLATE_AND_MARKETING_CONSENT_REQUIRED' THEN
      RAISE EXCEPTION 'Marketing template guard returned an unexpected result: %',v_error;
    END IF;
  END;

  INSERT INTO businessos.messaging_contacts
    (business_id,channel,contact_address,country_code,consent_status)
  VALUES
    (v_business,'whatsapp','+6599999999','SG','unknown');
  SELECT id INTO v_contact
  FROM businessos.messaging_contacts
  WHERE business_id=v_business AND contact_address='+6599999999';

  INSERT INTO businessos.messaging_conversations
    (business_id,contact_id,provider,external_conversation_id,status)
  VALUES
    (v_business,v_contact,'whatsapp_business','wa:no-window','open')
  RETURNING id INTO v_conversation;

  BEGIN
    INSERT INTO businessos.messaging_messages
      (business_id,conversation_id,contact_id,direction,message_type,body_text,status,approval_status,idempotency_key)
    VALUES
      (v_business,v_conversation,v_contact,'outbound','text','No-window send attempt','queued','approved','global-growth-no-window');
    RAISE EXCEPTION 'CI_EXPECTED_SERVICE_WINDOW_BLOCK';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
    IF v_error <> 'WHATSAPP_SERVICE_WINDOW_OR_OPT_IN_REQUIRED' THEN
      RAISE EXCEPTION 'Service-window guard returned an unexpected result: %',v_error;
    END IF;
  END;
END
$$;

RESET ROLE;
