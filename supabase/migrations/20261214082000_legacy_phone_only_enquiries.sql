ALTER TABLE public.leads ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.leads ADD CONSTRAINT leads_email_or_legacy_phone_check CHECK (
 email IS NOT NULL OR (business_id IS NULL AND raw_fields->>'sourceBrand'='sitefoundry' AND raw_fields->>'legacyLeadId' IS NOT NULL AND nullif(trim(phone),'') IS NOT NULL AND marketing_consent IS NOT TRUE AND contact_lawful_basis='unknown')
);
CREATE OR REPLACE FUNCTION public.notify_new_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth' AS $$
DECLARE v_owner_id uuid;
BEGIN
 SELECT owner_id INTO v_owner_id FROM public.businesses WHERE id=NEW.business_id;
 INSERT INTO public.notifications(user_id,business_id,title,message,type,metadata)
 VALUES(v_owner_id,NEW.business_id,'New Lead Received','You have a new lead: '||NEW.name||' ('||coalesce(nullif(NEW.email,''),nullif(NEW.phone,''),'No contact address')||')','lead',jsonb_build_object('lead_id',NEW.id));
 RETURN NEW;
END; $$;