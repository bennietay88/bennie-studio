-- P1: return compact platform reporting inputs instead of transferring raw traffic records.
-- Service role only; the HTTP route continues to require an active super administrator.
create or replace function public.get_platform_traffic_report(p_since timestamptz,p_until timestamptz,p_days integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
with views as materialized (
 select id, visitor_id, coalesce(nullif(page_path,''),'/') as page_path, referrer, created_at
 from public.page_views where created_at between p_since and p_until
 and position(':' in coalesce(page_path,''))=0
), events as materialized (
 select id,event_type,source_page,metadata,created_at,
 coalesce(event_type,'') ~* '(click|cta|whatsapp|call|email|booking|quote|checkout|form_submit|appointment)' as is_click
 from public.tracking_events where created_at between p_since and p_until
), registrations as materialized (
 select id,created_at from public.profiles where created_at between p_since and p_until
), lead_rows as materialized (
 select id,visitor_id,status from public.leads where created_at between p_since and p_until
), visitor_rows as (
 select distinct visitor_id::text as id from views where visitor_id is not null
), counts as (
 select (select count(*) from views) as views,
 (select count(*) from visitor_rows) as visitors,
 (select count(*) from events where is_click) as clicks,
 (select count(*) from registrations) as registrations,
 (select count(*) from public.businesses where created_at between p_since and p_until) as businesses,
 (select count(*) from lead_rows) as leads,
 (select count(*) from lead_rows where status in ('qualified','meeting','proposal','won')) as qualified,
 (select count(distinct l.visitor_id) from lead_rows l join visitor_rows v on v.id=l.visitor_id) as attributed,
 (select count(*) from events) as events
), days as (
 select ((p_until at time zone 'UTC')::date - n) as day
 from generate_series(0,least(90,greatest(1,p_days))-1) n
), daily_views as (
 select (created_at at time zone 'UTC')::date as day,count(*) as views,count(distinct visitor_id) as uniques from views group by 1
), daily_clicks as (
 select (created_at at time zone 'UTC')::date as day,count(*) as clicks from events where is_click group by 1
), daily_registrations as (
 select (created_at at time zone 'UTC')::date as day,count(*) as registrations from registrations group by 1
), pages as (
 select page_path as path,count(*) as count,max(created_at) as latest from views group by 1
), referrers as (
 select referrer,count(*) as count,max(created_at) as latest from views group by 1
), recent as (
 select event_type,source_page,metadata,created_at,id from events order by created_at desc,id desc limit 12
)
select jsonb_build_object(
 'success',true,
 'aggregate',jsonb_build_object(
 'totalViews',c.views,'uniqueVisitors',c.visitors,'avgViewsPerVisitor',coalesce(c.views::numeric/nullif(c.visitors,0),0),
 'totalClicks',c.clicks,'registrations',c.registrations,'businessAccounts',c.businesses,'totalLeads',c.leads,
 'qualifiedLeads',c.qualified,'totalEvents',c.events,'attributedLeadVisitors',c.attributed,
 'conversionRate',coalesce(c.attributed::numeric*100/nullif(c.visitors,0),0)),
 'topPages',coalesce((select jsonb_agg(jsonb_build_object('path',path,'count',count) order by count desc,latest desc,path) from pages),'[]'::jsonb),
 'trend',coalesce((select jsonb_agg(jsonb_build_object('date',d.day,'views',coalesce(v.views,0),'uniques',coalesce(v.uniques,0),'clicks',coalesce(e.clicks,0),'registrations',coalesce(r.registrations,0)) order by d.day)
 from days d left join daily_views v using(day) left join daily_clicks e using(day) left join daily_registrations r using(day)),'[]'::jsonb),
 'referrers',coalesce((select jsonb_agg(jsonb_build_object('referrer',referrer,'count',count) order by latest desc,referrer) from referrers),'[]'::jsonb),
 'recentEvents',coalesce((select jsonb_agg(jsonb_build_object(
 'eventType',coalesce(nullif(event_type,''),'event'),
 'sourcePage',coalesce(nullif(source_page,''),nullif(metadata->>'pagePath',''),'/'),
 'label',coalesce(nullif(metadata->>'label',''),nullif(metadata->>'buttonLabel',''),nullif(event_type,''),'Event'),
 'createdAt',created_at) order by created_at desc,id desc) from recent),'[]'::jsonb)
) from counts c;
$$;
revoke all on function public.get_platform_traffic_report(timestamptz,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.get_platform_traffic_report(timestamptz,timestamptz,integer) to service_role;
-- Rollback: drop function public.get_platform_traffic_report(timestamptz,timestamptz,integer);
