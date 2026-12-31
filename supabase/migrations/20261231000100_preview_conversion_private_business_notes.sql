-- Keep the website preview conversion workflow compatible with the private
-- business-notes migration. The businesses table intentionally no longer has
-- an admin_notes column; preview conversion writes its server-generated note
-- to app_rpc_impl.business_admin_notes under the service-role caller.

CREATE OR REPLACE FUNCTION public.studio_preview_action(
  act text,
  target uuid,
  revision text,
  payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  l leads;
  p prospects;
  w websites;
  b businesses;
  r jsonb;
  renewed text;
  token text;
  expired timestamptz;
  dest uuid := gen_random_uuid();
  internal_note text;
BEGIN
  SELECT * INTO STRICT l
  FROM public.leads
  WHERE id = target AND source = 'sales_preview'
  FOR UPDATE;

  r := l.raw_fields;

  SELECT * INTO STRICT p
  FROM public.prospects
  WHERE id = (r->>'prospectId')::uuid
  FOR UPDATE;

  SELECT * INTO STRICT w
  FROM public.websites
  WHERE id = (r->>'previewWebsiteId')::uuid
    AND business_id = (r->>'previewBusinessId')::uuid
    AND status = 'draft'
    AND archived_at IS NULL
    AND service_id IS NULL
    AND custom_domain IS NULL
    AND theme->>'previewPurpose' = 'sales_preview'
  FOR UPDATE;

  PERFORM 1
  FROM public.businesses
  WHERE id = w.business_id
    AND owner_id IS NULL
    AND status = 'pending'
    AND subscription_status = 'incomplete'
  FOR UPDATE;

  IF NOT FOUND
    OR (r->>'internalSalesPreview') IS DISTINCT FROM 'true'
    OR revision IS NULL
    OR revision IS DISTINCT FROM md5(w.pages::text || w.theme::text || coalesce(w.seo::text, '') || r::text)
  THEN
    RAISE EXCEPTION 'Preview changed';
  END IF;

  IF act = 'inspect' THEN
    RETURN jsonb_build_object(
      'site', jsonb_build_object('id', w.id, 'businessId', w.business_id, 'pages', w.pages, 'theme', w.theme, 'seo', w.seo, 'status', w.status),
      'contact', jsonb_build_object('id', p.id, 'name', p.name, 'contact_email', p.contact_email, 'contact_phone', p.contact_phone, 'contact_whatsapp', p.contact_whatsapp)
    );
  END IF;

  IF p.converted_business_id IS NOT NULL OR r ? 'customerBusinessId' THEN
    RAISE EXCEPTION 'Protected';
  END IF;

  expired := (r->>'previewShareExpiresAt')::timestamptz;

  IF act = 'convert' THEN
    b := jsonb_populate_record(NULL::public.businesses, payload);

    IF p.id::text IS DISTINCT FROM (payload#>>'{onboarding_steps,sourceProspect,id}')
      OR p.deleted_at IS NOT NULL
      OR w.preview_status IS DISTINCT FROM 'ready'
      OR NOT coalesce(jsonb_array_length(w.pages) > 0, false)
      OR EXISTS (
        SELECT 1 FROM public.leads
        WHERE source = 'sales_preview'
          AND raw_fields->>'prospectId' = p.id::text
          AND raw_fields ? 'customerBusinessId'
      )
    THEN
      RAISE EXCEPTION 'Invalid conversion';
    END IF;

    INSERT INTO public.businesses (
      id, name, owner_id, plan, status, subscription_status, industry, location,
      business_nature, lifecycle_stage, lifecycle_stage_changed_at, onboarding_started_at,
      commercial_product_slug, commercial_market, commercial_currency,
      commercial_term_months, onboarding_steps
    )
    VALUES (
      b.id, b.name, b.owner_id, b.plan, 'pending', 'incomplete', b.industry, b.location,
      b.business_nature, b.lifecycle_stage, b.lifecycle_stage_changed_at, b.onboarding_started_at,
      b.commercial_product_slug, b.commercial_market, b.commercial_currency,
      b.commercial_term_months, b.onboarding_steps
    );

    internal_note := left(coalesce(payload->>'internalNote', ''), 10000);
    IF internal_note <> '' THEN
      INSERT INTO app_rpc_impl.business_admin_notes (business_id, note, updated_by, updated_at)
      VALUES (b.id, internal_note, NULL, now())
      ON CONFLICT (business_id) DO UPDATE
        SET note = EXCLUDED.note,
            updated_by = EXCLUDED.updated_by,
            updated_at = EXCLUDED.updated_at;
    END IF;

    INSERT INTO public.websites (
      id, business_id, name, is_primary, status, theme, pages, seo, design_profile,
      renderer_version, template_version, content_schema_version, generator_config
    )
    VALUES (
      dest, b.id, b.name, true, 'draft',
      (w.theme - 'previewPurpose') || '{"fromSalesPreview":true}'::jsonb,
      w.pages, w.seo, w.design_profile, w.renderer_version, w.template_version,
      w.content_schema_version, jsonb_build_object('sourcePreview', target)
    );

    r := r || jsonb_build_object('customerBusinessId', b.id, 'customerWebsiteId', dest);
  ELSIF act = 'renew' THEN
    token := 's_' || left(replace(gen_random_uuid()::text, '-', ''), 20);
    renewed := 'https://app.bennietay.com/p/' || token;

    IF p.design_preview_url IS NOT NULL
      AND p.design_preview_url IS DISTINCT FROM (r->>'shareablePreviewUrl')
    THEN
      RAISE EXCEPTION 'Newer link exists';
    END IF;

    r := (r - 'previewShareRevokedAt' - 'previewShareViewedAt') ||
      jsonb_build_object(
        'previousView', coalesce(r->>'previewShareViewedAt', r->>'previousView'),
        'previewShareToken', token,
        'shareablePreviewUrl', renewed,
        'previewShareIssuedAt', now(),
        'previewShareExpiresAt', now() + interval '72 hours'
      );

    UPDATE public.prospects SET design_preview_url = renewed WHERE id = p.id;
  ELSIF act IN ('revoke', 'delete', 'cleanup') THEN
    IF act <> 'revoke' THEN
      IF r->>'previewShareViewedAt' IS NOT NULL
        OR r->>'previousView' IS NOT NULL
        OR expired IS NULL
        OR (expired > now() AND r->>'previewShareRevokedAt' IS NULL)
        OR (act = 'cleanup' AND expired > now() - interval '14 days')
        OR w.slug IS NULL
        OR w.slug NOT LIKE 'prospect-%'
        OR l.preview_id IS DISTINCT FROM 'sales-auto-' || substr(w.slug, 10)
        OR EXISTS (
          SELECT 1 FROM public.leads
          WHERE id <> target AND raw_fields->>'previewWebsiteId' = w.id::text
        )
      THEN
        RAISE EXCEPTION 'Protected draft';
      END IF;

      DELETE FROM public.websites WHERE id = w.id;
      r := r || jsonb_build_object('removedAt', now());
    END IF;

    UPDATE public.prospects
    SET design_preview_url = NULL
    WHERE id = p.id AND design_preview_url = r->>'shareablePreviewUrl';

    r := r || jsonb_build_object('previewShareRevokedAt', now());
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;

  UPDATE public.leads SET raw_fields = r WHERE id = target;
  RETURN '{"ok":true}';
END;
$function$;

REVOKE ALL ON FUNCTION public.studio_preview_action(text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.studio_preview_action(text, uuid, text, jsonb) TO service_role;
