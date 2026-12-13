CREATE FUNCTION businessos.studio_crm_counts() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM (
  SELECT l.status AS stage,count(*)::int AS total,count(*) FILTER(WHERE l.next_follow_up_at<=now() AND l.status NOT IN ('won','lost','closed') AND NOT EXISTS(SELECT 1 FROM public.sales_suppressions x WHERE lower(x.email)=lower(l.email) AND x.channel IN ('email','all')))::int AS due,
  count(*) FILTER(WHERE EXISTS(SELECT 1 FROM public.sales_suppressions x WHERE lower(x.email)=lower(l.email) AND x.channel IN ('email','all')))::int AS suppressed
  FROM public.leads l WHERE l.business_id IS NULL AND l.source_platform='bennie_studio' GROUP BY l.status ORDER BY l.status) r;
$$;
CREATE FUNCTION businessos.studio_traffic(p_days integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH pv AS (
  SELECT session_id,created_at,id,split_part(split_part(coalesce(page_path,'/'),'?',1),'#',1) AS page_path,coalesce(nullif(referrer,''),'direct') AS referrer
  FROM public.page_views WHERE business_id IS NULL AND session_id IS NOT NULL AND session_id<>'' AND created_at>=now()-p_days*interval '1 day'
   AND coalesce(page_path,'') !~ '^/(admin|businessos|dashboard|portal|login|signup|forgot-password|reset-password|checkout|proposal|manage-call|preview|design-lab|w|p|affiliate|api|portfolio/demo)(/|$)'
 ), first_page AS (SELECT DISTINCT ON(session_id) session_id,split_part(page_path,'?',1) AS landing_page,CASE WHEN referrer='direct' THEN 'direct' ELSE coalesce(nullif(substring(referrer from '^https?://([^/?#]+)'),''),'other') END AS source FROM pv ORDER BY session_id,created_at,id),
 ev AS (SELECT metadata->>'sessionId' AS session_id,bool_or(event_type='platform_lead_submitted') AS lead,bool_or(event_type='checkout_started') AS checkout FROM public.tracking_events WHERE business_id IS NULL AND created_at>=now()-p_days*interval '1 day' AND nullif(metadata->>'sessionId','') IS NOT NULL GROUP BY metadata->>'sessionId'),
 session_data AS (SELECT f.*,coalesce(e.lead,false) AS lead,coalesce(e.checkout,false) AS checkout FROM first_page f LEFT JOIN ev e USING(session_id))
 SELECT jsonb_build_object('business','Bennie Studio','source','Recorded public page views and matching consent-aware sessions; paid sessions unavailable','days',p_days,'asOf',now(),
  'totals',jsonb_build_object('sessions',(SELECT count(*) FROM session_data),'pageviews',(SELECT count(*) FROM pv),'lead_sessions',(SELECT count(*) FROM session_data WHERE lead),'checkout_sessions',(SELECT count(*) FROM session_data WHERE checkout),'paid_sessions',NULL),
  'sources',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT source,count(*)::int AS sessions,count(*) FILTER(WHERE lead)::int AS lead_sessions FROM session_data GROUP BY source ORDER BY sessions DESC,source LIMIT 20) r),'[]'::jsonb),
  'landingPages',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT landing_page,count(*)::int AS sessions,count(*) FILTER(WHERE lead)::int AS lead_sessions FROM session_data GROUP BY landing_page ORDER BY sessions DESC,landing_page LIMIT 20) r),'[]'::jsonb));
$$;
CREATE FUNCTION public.studio_businessos_read(p_owner uuid,p_view text,p_options jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_month date; v_days integer; v_body jsonb; v_traffic jsonb; v_asof date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner AND role='super_admin' AND lower(status::text)='active') THEN RETURN jsonb_build_object('status',403,'body',jsonb_build_object('error','Owner access required.')); END IF;
 IF p_view='analytics' THEN
  v_days:=coalesce((p_options->>'days')::int,30); IF v_days NOT IN (7,30,90) THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Choose 7, 30 or 90 days.')); END IF;
  v_body:=businessos.studio_traffic(v_days);
 ELSIF p_view='growth' THEN
  v_body:=jsonb_build_object('businesses',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (SELECT id,name FROM businessos.businesses WHERE enabled ORDER BY name) b),'[]'::jsonb),'items',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT g.*,b.name AS business_name FROM businessos.growth_items g JOIN businessos.businesses b ON b.id=g.business_id WHERE b.enabled ORDER BY CASE g.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,g.updated_at DESC LIMIT 500) r),'[]'::jsonb),'outreach',businessos.studio_crm_counts(),'limit',500);
 ELSIF p_view='daily' THEN
  v_body:=jsonb_build_object('briefings',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT d.briefing_on::text,d.snapshot,d.task_id,d.created_at,t.status AS task_status FROM businessos.daily_briefings d LEFT JOIN businessos.tasks t ON t.id=d.task_id ORDER BY d.briefing_on DESC LIMIT 14) r),'[]'::jsonb));
 ELSIF p_view='operations' THEN
  IF p_options->>'month' IS NOT NULL AND p_options->>'month' !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' THEN RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Invalid month.')); END IF;
  v_month:=coalesce((p_options->>'month'||'-01')::date,date_trunc('month',v_asof)::date);
  v_body:=jsonb_build_object('month',to_char(v_month,'YYYY-MM'),'limit',500,
   'businesses',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (SELECT id,name,currency FROM businessos.businesses WHERE enabled ORDER BY name) b),'[]'::jsonb),
   'campaigns',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT c.*,b.name AS business_name FROM businessos.campaigns c JOIN businessos.businesses b ON b.id=c.business_id WHERE b.enabled ORDER BY c.updated_at DESC LIMIT 500) r),'[]'::jsonb),
   'items',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT e.*,b.name AS business_name,c.name AS campaign_name,t.status AS task_status FROM businessos.execution_items e JOIN businessos.businesses b ON b.id=e.business_id LEFT JOIN businessos.campaigns c ON c.id=e.campaign_id LEFT JOIN businessos.tasks t ON t.id=e.task_id WHERE b.enabled ORDER BY e.due_on NULLS LAST,e.updated_at DESC LIMIT 500) r),'[]'::jsonb),
   'money',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT m.*,b.name AS business_name,c.name AS campaign_name FROM businessos.money_records m JOIN businessos.businesses b ON b.id=m.business_id LEFT JOIN businessos.campaigns c ON c.id=m.campaign_id WHERE m.occurred_on>=v_month AND m.occurred_on<v_month+interval '1 month' ORDER BY m.occurred_on DESC,m.created_at DESC LIMIT 500) r),'[]'::jsonb),
   'totals',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT currency,sum(CASE WHEN kind='revenue' THEN amount ELSE 0 END)::text AS revenue,sum(CASE WHEN kind='refund' THEN amount ELSE 0 END)::text AS refunds,sum(CASE WHEN kind='expense' THEN amount ELSE 0 END)::text AS expenses,sum(CASE WHEN kind='revenue' THEN amount ELSE -amount END)::text AS net,count(*)::int AS records FROM businessos.money_records WHERE voided_at IS NULL AND occurred_on>=v_month AND occurred_on<v_month+interval '1 month' GROUP BY currency ORDER BY currency) r),'[]'::jsonb),
   'attribution',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT m.business_id,b.name AS business_name,m.campaign_id,c.name AS campaign_name,m.currency,sum(CASE WHEN m.kind='revenue' THEN m.amount ELSE 0 END)::text AS revenue,sum(CASE WHEN m.kind='refund' THEN m.amount ELSE 0 END)::text AS refunds,sum(CASE WHEN m.kind='expense' THEN m.amount ELSE 0 END)::text AS expenses,sum(CASE WHEN m.kind='revenue' THEN m.amount ELSE -m.amount END)::text AS net,count(*)::int AS records FROM businessos.money_records m JOIN businessos.businesses b ON b.id=m.business_id LEFT JOIN businessos.campaigns c ON c.id=m.campaign_id WHERE m.voided_at IS NULL AND m.occurred_on>=v_month AND m.occurred_on<v_month+interval '1 month' GROUP BY m.business_id,b.name,m.campaign_id,c.name,m.currency ORDER BY b.name,c.name,m.currency) r),'[]'::jsonb));
 ELSIF p_view='execution' THEN
  v_traffic:=businessos.studio_traffic(30)->'totals';
  v_body:=jsonb_build_object('asOf',now(),'businesses',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM (SELECT id,name,slug,currency,objective,monthly_target::text FROM businessos.businesses WHERE enabled ORDER BY name) b),'[]'::jsonb),
   'ledger',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT b.id AS business_id,b.name,m.currency,sum(CASE WHEN m.kind='revenue' THEN m.amount ELSE 0 END)::text AS revenue,sum(CASE WHEN m.kind='refund' THEN m.amount ELSE 0 END)::text AS refunds,sum(CASE WHEN m.kind='expense' THEN m.amount ELSE 0 END)::text AS expenses,count(*)::int AS records FROM businessos.money_records m JOIN businessos.businesses b ON b.id=m.business_id WHERE m.voided_at IS NULL AND m.occurred_on BETWEEN date_trunc('month',v_asof)::date AND v_asof GROUP BY b.id,b.name,m.currency ORDER BY b.name,m.currency) r),'[]'::jsonb),
   'reports',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT p.business_id,b.name,p.channel,p.metric,p.unit,sum(p.value)::text AS value,count(*)::int AS reported_days,min(p.report_on)::text AS first_day,max(p.report_on)::text AS last_day FROM businessos.performance_observations p JOIN businessos.businesses b ON b.id=p.business_id WHERE p.report_on BETWEEN v_asof-29 AND v_asof GROUP BY p.business_id,b.name,p.channel,p.metric,p.unit ORDER BY b.name,p.channel,p.metric,p.unit) r),'[]'::jsonb),
   'tasks',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT id,business_id,left(instruction,160) AS title,left(result,12000) AS result FROM businessos.tasks WHERE status='completed' AND result IS NOT NULL ORDER BY completed_at DESC LIMIT 30) r),'[]'::jsonb),
   'reviews',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT a.*,b.name AS business_name FROM businessos.action_reviews a JOIN businessos.businesses b ON b.id=a.business_id ORDER BY a.created_at DESC LIMIT 100) r),'[]'::jsonb),
   'traffic',jsonb_build_object('sessions',v_traffic->'sessions','lead_sessions',v_traffic->'lead_sessions','payment_sessions',NULL),'crm',businessos.studio_crm_counts());
 ELSE RETURN jsonb_build_object('status',400,'body',jsonb_build_object('error','Unknown workspace.'));
 END IF;
 RETURN jsonb_build_object('status',200,'body',v_body);
END; $$;
REVOKE ALL ON FUNCTION businessos.studio_crm_counts() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION businessos.studio_traffic(integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.studio_businessos_read(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION businessos.studio_crm_counts(), businessos.studio_traffic(integer), public.studio_businessos_read(uuid,text,jsonb) TO service_role;
