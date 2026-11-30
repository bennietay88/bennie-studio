-- Keep dashboard analytics aggregation in PostgreSQL so request payloads do not
-- grow with the number of tracked page views or events. Each source table is
-- scanned once for the requested month and reduced in the database.
create or replace function public.get_dashboard_analytics_summary(
  p_business_id uuid,
  p_month_start timestamptz,
  p_recent_start timestamptz,
  p_to timestamptz
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, public
as $$
  with page_view_rollups as (
    select day_date, page_path, is_recent, count(*)::bigint as row_count,
           grouping(day_date) as day_rollup,
           grouping(page_path) as path_rollup,
           grouping(is_recent) as recent_rollup
    from (
      select (created_at at time zone 'UTC')::date as day_date,
             page_path, created_at >= p_recent_start as is_recent
      from public.page_views
      where business_id = p_business_id
        and created_at >= p_month_start
        and created_at < p_to
    ) scoped_views
    group by grouping sets ((day_date, is_recent), (page_path), ())
  ), tracking_rollups as (
    select source_page, event_type, count(*)::bigint as row_count,
           grouping(source_page) as source_rollup
    from (
      select source_page, event_type
      from public.tracking_events
      where business_id = p_business_id
        and created_at >= p_month_start
        and created_at < p_to
        and event_type in (
          'whatsapp_click', 'call_click', 'email_click', 'lead_form_submit',
          'booking_click', 'appointment_requested', 'appointment_booked',
          'quote_button_click', 'pricing_cta_click', 'checkout_click'
        )
    ) scoped_events
    group by grouping sets ((event_type), (source_page, event_type))
  ), lead_days as (
    select to_char((created_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day_key,
           count(*)::bigint as lead_count
    from public.leads
    where business_id = p_business_id
      and created_at >= p_recent_start
      and created_at < p_to
    group by 1
  ), intent_events as (
    select source_page, sum(row_count)::bigint as event_count
    from tracking_rollups
    where source_rollup = 0
      and event_type in (
        'whatsapp_click', 'call_click', 'email_click', 'lead_form_submit',
        'booking_click', 'appointment_requested', 'appointment_booked',
        'quote_button_click'
      )
    group by source_page
  )
  select jsonb_build_object(
    'dailyViews', coalesce((
      select jsonb_object_agg(to_char(day_date, 'YYYY-MM-DD'), row_count)
      from page_view_rollups
      where day_rollup = 0
        and path_rollup = 1
        and recent_rollup = 0
        and is_recent
    ), '{}'::jsonb),
    'dailyLeads', coalesce((
      select jsonb_object_agg(day_key, lead_count) from lead_days
    ), '{}'::jsonb),
    'eventCounts', coalesce((
      select jsonb_object_agg(event_type, row_count)
      from tracking_rollups
      where source_rollup = 1
    ), '{}'::jsonb),
    'monthlyPageViews', coalesce((
      select row_count from page_view_rollups
      where day_rollup = 1 and path_rollup = 1 and recent_rollup = 1
    ), 0),
    'topEnquiryPage', (
      select coalesce(nullif(source_page, ''), '/') from intent_events
      order by event_count desc, source_page asc nulls last limit 1
    ),
    'opportunityPage', (
      select jsonb_build_object('page_path', coalesce(nullif(vp.page_path, ''), '/'), 'count', vp.row_count)
      from page_view_rollups vp
      where vp.day_rollup = 1
        and vp.path_rollup = 0
        and vp.recent_rollup = 1
        and vp.row_count >= 10
        and not exists (
          select 1 from intent_events ie
          where coalesce(nullif(ie.source_page, ''), '/') = coalesce(nullif(vp.page_path, ''), '/')
        )
      order by vp.row_count desc, vp.page_path asc nulls last limit 1
    )
  );
$$;

revoke all on function public.get_dashboard_analytics_summary(uuid, timestamptz, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_dashboard_analytics_summary(uuid, timestamptz, timestamptz, timestamptz)
  to service_role;
