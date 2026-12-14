-- Keep service-role, explicit direct-send, recipient binding and suppression safeguards.
-- Align manual template IDs with the reviewed preview-led and segmented templates.
CREATE OR REPLACE FUNCTION private.guard_sales_message_eligibility()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_email text;
  v_consent boolean;
  v_consent_at timestamptz;
  v_external_at timestamptz;
  v_external boolean := false;
  v_manual boolean := false;
BEGIN
  IF new.status IN ('queued','scheduled','sending') AND new.prospect_id IS NOT NULL THEN
    SELECT p.contact_email, coalesce(p.marketing_consent,false), p.consent_timestamp
      INTO v_email,v_consent,v_consent_at
    FROM public.prospects p
    WHERE p.id=new.prospect_id AND p.deleted_at IS NULL AND p.archived_at IS NULL;
    IF v_email IS NULL THEN RAISE EXCEPTION 'prospect is not eligible for outreach'; END IF;
    IF EXISTS (SELECT 1 FROM public.sales_suppressions s
      WHERE s.channel IN ('email','all') AND lower(s.email)=lower(trim(v_email))) THEN
      RAISE EXCEPTION 'recipient is suppressed';
    END IF;
    IF NOT v_consent AND current_user = 'service_role'
      AND new.direction = 'outbound' AND new.channel = 'email' AND new.status = 'sending'
      AND new.provider_payload->'directSend' = 'true'::jsonb
      AND new.provider_payload->'recipientPermissionVerified' = 'true'::jsonb
      AND new.provider_payload->>'permissionSource' = 'external_record'
      AND lower(trim(new.recipient)) = lower(trim(v_email))
      AND lower(trim(new.provider_payload->>'permissionRecipient')) = lower(trim(v_email))
      AND new.provider_payload->>'permissionEvidenceHash' ~ '^[a-f0-9]{64}$'
      AND coalesce(new.provider_payload->>'actorId','') <> '' THEN
      BEGIN
        v_external_at := (new.provider_payload->>'permissionConsentTimestamp')::timestamptz;
        v_external := v_external_at IS NOT NULL AND v_external_at <= now()
          AND (v_consent_at IS NULL OR v_external_at > v_consent_at);
      EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
        v_external := false;
      END;
    END IF;
    -- The server has already checked the authenticated operator, template,
    -- confirmed history, stage timing and duplicate protection. A missing CRM
    -- consent flag is not a recorded withdrawal. Do not extend this exemption
    -- to queued/scheduled campaigns, untrusted writers, or explicit opt-outs.
    v_manual := coalesce(
      current_user = 'service_role'
      AND v_consent_at IS NULL
      AND new.direction = 'outbound' AND new.channel = 'email' AND new.status = 'sending'
      AND new.provider_payload->'directSend' = 'true'::jsonb
      AND new.provider_payload->'manualProspectEmail' = 'true'::jsonb
      AND coalesce(new.provider_payload->>'actorId','') <> ''
      AND lower(trim(new.recipient)) = lower(trim(v_email))
      AND new.provider_payload->>'templateId' IN (
        'bulk-introduction','introduction','general-introduction',
        'day3_design','day3_audit','day3_portfolio_existing','day3_portfolio_no_site','day3_neutral',
        'day8_existing','day8_no_site','day8_neutral','day15_existing','day15_no_site','day15_neutral',
        'preview_existing_intro','preview_no_site_intro','verified_no_site_intro','verified_existing_site_intro','social_first_intro','recent_launch_intro','booking_friction_intro','preview_review_first_report','preview_review_first_design','preview_review_first_offer','preview_existing_design','preview_no_site_design','preview_existing_close','preview_no_site_close'
      ),false);
    IF NOT v_consent AND NOT v_external AND NOT v_manual THEN
      RAISE EXCEPTION 'prospect is not eligible for outreach';
    END IF;
  END IF;
  RETURN new;
END;
$function$
;
