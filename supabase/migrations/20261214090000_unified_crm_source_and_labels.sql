CREATE OR REPLACE FUNCTION studio_crm.records() RETURNS TABLE(record_kind text,id uuid,name text,email text,phone text,company text,package_key text,service_key text,source_brand text,source_detail text,stage text,industry text,market text,follow_up_at timestamptz,created_at timestamptz,marketing_consent boolean,suppressed boolean,labels text[],proposal_count bigint,related_count bigint) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH base AS (
 SELECT 'lead'::text AS kind,l.id,l.name,l.email,l.phone,coalesce(l.raw_fields->>'businessName',l.raw_fields->>'companyName','') AS company,
 coalesce(r.package_key,studio_crm.package_key(l.raw_fields->>'selectedProduct',coalesce(l.raw_fields->>'customPackage',CASE l.form_name WHEN 'Landing Page interest' THEN 'landing' WHEN 'Business Website interest' THEN 'corporate' WHEN 'WooCommerce Store interest' THEN 'ecommerce' END))) AS pkg,
 CASE WHEN l.raw_fields->>'sourceBrand'='sitefoundry' THEN 'sitefoundry' WHEN l.source_platform='portfolio' OR l.source='portfolio' OR l.raw_fields->>'acquisitionSource'='portfolio' OR coalesce(l.source_page,'') ~ '^/portfolio(/|$)' OR coalesce(l.raw_fields->>'landingPage','') ~ '^/portfolio(/|$)' THEN 'portfolio' ELSE 'bennie-studio' END AS brand,
 coalesce(l.raw_fields->>'legacySource',l.form_name,l.source_platform,'Inbound enquiry') AS detail,
 coalesce(l.status,'new') AS stage,coalesce(l.raw_fields->>'industry','') AS industry,coalesce(l.market,l.raw_fields->>'market','') AS market,l.next_follow_up_at AS follow_up,l.created_at,coalesce(l.marketing_consent,false) AS consent,coalesce(r.tags,'{}'::text[]) AS labels,
 (SELECT count(*) FROM public.proposals p WHERE p.lead_id=l.id) AS deals
 FROM public.leads l LEFT JOIN studio_crm.record_labels r ON r.record_kind='lead' AND r.record_id=l.id
 WHERE l.business_id IS NULL OR l.source_platform IN ('bennie_studio','bennie_studio_public','bennie_studio_admin')
 UNION ALL
 SELECT 'prospect'::text,p.id,p.name,p.contact_email,p.contact_phone,p.name,
 coalesce(r.package_key,'unassigned'),'bennie-studio',coalesce(p.source,'Prospecting'),coalesce(p.outreach_status,p.status,'new'),coalesce(p.industry,''),coalesce(p.location,''),p.next_follow_up_at,p.created_at,coalesce(p.marketing_consent,false),
 ARRAY(SELECT DISTINCT t FROM unnest(coalesce(p.tags,'{}'::text[])||coalesce(r.tags,'{}'::text[])) t ORDER BY t),0::bigint
 FROM public.prospects p LEFT JOIN studio_crm.record_labels r ON r.record_kind='prospect' AND r.record_id=p.id
 WHERE p.deleted_at IS NULL AND p.archived_at IS NULL
 ), related AS (SELECT lower(trim(email)) AS normalized_email,count(*) AS cnt FROM base WHERE nullif(trim(email),'') IS NOT NULL GROUP BY lower(trim(email)))
 SELECT b.kind,b.id,b.name,b.email,b.phone,b.company,b.pkg,studio_crm.service_key(b.pkg),b.brand,b.detail,b.stage,b.industry,b.market,b.follow_up,b.created_at,b.consent,
 EXISTS(SELECT 1 FROM public.sales_suppressions s WHERE (nullif(trim(b.email),'') IS NOT NULL AND lower(trim(s.email))=lower(trim(b.email))) OR (nullif(trim(b.phone),'') IS NOT NULL AND s.phone=b.phone)),
 b.labels,b.deals,coalesce(r.cnt,1)
 FROM base b LEFT JOIN related r ON r.normalized_email=lower(trim(b.email));
$$;
CREATE OR REPLACE FUNCTION public.studio_crm_list(p_owner uuid,p_filters jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_search text:=lower(left(trim(coalesce(p_filters->>'search','')),200)); v_limit int:=least(100,greatest(1,coalesce((p_filters->>'limit')::int,50))); v_offset int:=greatest(0,coalesce((p_filters->>'offset')::int,0)); v_result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.')); END IF;
 WITH all_rows AS MATERIALIZED (SELECT * FROM studio_crm.records()),
 filtered AS (SELECT * FROM all_rows r WHERE
 (coalesce(p_filters->>'kind','all')='all' OR record_kind=p_filters->>'kind') AND
 (coalesce(p_filters->>'service','all')='all' OR service_key=p_filters->>'service') AND
 (coalesce(p_filters->>'package','all')='all' OR package_key=p_filters->>'package') AND
 (coalesce(p_filters->>'source','all')='all' OR source_brand=p_filters->>'source') AND
 (coalesce(p_filters->>'stage','all')='all' OR stage=p_filters->>'stage') AND
 (coalesce(p_filters->>'due','false')<>'true' OR (follow_up_at<=now() AND stage NOT IN ('won','lost','closed','converted'))) AND
 (v_search='' OR strpos(lower(concat_ws(' ',name,email,phone,company,industry,market,source_detail,array_to_string(labels,' '))),v_search)>0)),
 page_rows AS (SELECT * FROM filtered ORDER BY (follow_up_at<=now() AND stage NOT IN ('won','lost','closed','converted')) DESC NULLS LAST,created_at DESC,id LIMIT v_limit OFFSET v_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'allTotal',(SELECT count(*) FROM all_rows),'leadCount',(SELECT count(*) FROM all_rows WHERE record_kind='lead'),'prospectCount',(SELECT count(*) FROM all_rows WHERE record_kind='prospect'),'rows',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('editable_labels',coalesce((SELECT r.tags FROM studio_crm.record_labels r WHERE r.record_kind=p.record_kind AND r.record_id=p.id),'{}'::text[]),'inherited_labels',CASE WHEN p.record_kind='prospect' THEN coalesce((SELECT tags FROM public.prospects pr WHERE pr.id=p.id),'{}'::text[]) ELSE '{}'::text[] END)) FROM page_rows p),'[]'::jsonb),'offset',v_offset,'limit',v_limit) INTO v_result;
 RETURN jsonb_build_object('status',200,'body',v_result);
END; $$;
