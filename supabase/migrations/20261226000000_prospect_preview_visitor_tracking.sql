-- Aggregate prospect-preview visitor sessions and meaningful conversion actions.
-- No IP address, browser fingerprint, full user-agent, or email is captured in this activity stream.
create table if not exists public.prospect_preview_visitors (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  prospect_id uuid not null references public.prospects(id) on delete cascade,
  preview_id text not null,
  session_hash text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  view_count integer not null default 0 check (view_count >= 0),
  pricing_click_count integer not null default 0 check (pricing_click_count >= 0),
  demo_click_count integer not null default 0 check (demo_click_count >= 0),
  website_open_count integer not null default 0 check (website_open_count >= 0),
  other_click_count integer not null default 0 check (other_click_count >= 0),
  last_event_type text not null default 'preview_view',
  last_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, session_hash)
);
create index if not exists prospect_preview_visitors_prospect_last_seen_idx
  on public.prospect_preview_visitors(prospect_id, last_seen_at desc);
create index if not exists prospect_preview_visitors_last_seen_idx
  on public.prospect_preview_visitors(last_seen_at desc);

-- Retain the earliest due open task; close any pre-existing duplicates before
-- enforcing one active preview-engagement task per prospect.
with ranked as (
  select id,row_number() over(
    partition by prospect_id order by due_at asc nulls last,created_at desc,id
  ) as position
  from public.sales_tasks
  where task_type='preview_engagement' and status='open' and prospect_id is not null
)
update public.sales_tasks task set
  status='dismissed',
  updated_at=now(),
  metadata=coalesce(task.metadata,'{}'::jsonb)||jsonb_build_object(
    'dedupedByMigration','20261226000000_prospect_preview_visitor_tracking',
    'dedupeNote','Duplicate open preview follow-up task; original record retained as dismissed.'
  )
from ranked where task.id=ranked.id and ranked.position>1;
create unique index if not exists sales_tasks_one_open_preview_engagement_per_prospect
  on public.sales_tasks(prospect_id)
  where task_type='preview_engagement' and status='open' and prospect_id is not null;

create table if not exists public.prospect_preview_events (
  event_id uuid primary key,
  visitor_id uuid not null references public.prospect_preview_visitors(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  prospect_id uuid not null references public.prospects(id) on delete cascade,
  preview_id text not null,
  event_type text not null check (event_type in ('preview_view','pricing_clicked','demo_clicked','website_opened','original_site_clicked')),
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 2048),
  created_at timestamptz not null default now()
);
create index if not exists prospect_preview_events_prospect_time_idx
  on public.prospect_preview_events(prospect_id, occurred_at desc);
create index if not exists prospect_preview_events_visitor_time_idx
  on public.prospect_preview_events(visitor_id, occurred_at desc);

alter table public.prospect_preview_visitors enable row level security;
alter table public.prospect_preview_events enable row level security;
revoke all on public.prospect_preview_visitors, public.prospect_preview_events from public, anon, authenticated;
grant select, insert, update on public.prospect_preview_visitors to service_role;
grant select, insert on public.prospect_preview_events to service_role;

create or replace function public.record_prospect_preview_event(
  p_event_id uuid,
  p_lead_id uuid,
  p_prospect_id uuid,
  p_preview_id text,
  p_session_hash text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_metadata jsonb default '{}'::jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  visitor public.prospect_preview_visitors%rowtype;
  inserted_event uuid;
  event_time timestamptz := coalesce(p_occurred_at, now());
  event_path text := left(coalesce(p_metadata->>'pagePath',''),200);
begin
  if p_event_type not in ('preview_view','pricing_clicked','demo_clicked','website_opened','original_site_clicked')
    or p_session_hash !~ '^[a-f0-9]{64}$'
    or p_preview_id is null or length(p_preview_id)>160
    or pg_column_size(coalesce(p_metadata,'{}'::jsonb))>2048 then
    raise exception 'INVALID_PREVIEW_EVENT';
  end if;

  insert into public.prospect_preview_visitors(
    lead_id,prospect_id,preview_id,session_hash,first_seen_at,last_seen_at,last_path
  ) values (p_lead_id,p_prospect_id,p_preview_id,p_session_hash,event_time,event_time,nullif(event_path,''))
  on conflict (lead_id,session_hash) do nothing;

  select * into strict visitor from public.prospect_preview_visitors
    where lead_id=p_lead_id and session_hash=p_session_hash for update;
  if visitor.prospect_id<>p_prospect_id or visitor.preview_id<>p_preview_id then
    raise exception 'PREVIEW_SESSION_CONFLICT';
  end if;

  insert into public.prospect_preview_events(event_id,visitor_id,lead_id,prospect_id,preview_id,event_type,occurred_at,metadata)
  values(p_event_id,visitor.id,p_lead_id,p_prospect_id,p_preview_id,p_event_type,event_time,coalesce(p_metadata,'{}'::jsonb))
  on conflict (event_id) do nothing returning event_id into inserted_event;

  if inserted_event is null then
    return jsonb_build_object('success',true,'duplicate',true,'visitorId',visitor.id);
  end if;

  update public.prospect_preview_visitors set
    first_seen_at=least(first_seen_at,event_time),
    last_seen_at=greatest(last_seen_at,event_time),
    view_count=view_count+case when p_event_type='preview_view' then 1 else 0 end,
    pricing_click_count=pricing_click_count+case when p_event_type='pricing_clicked' then 1 else 0 end,
    demo_click_count=demo_click_count+case when p_event_type='demo_clicked' then 1 else 0 end,
    website_open_count=website_open_count+case when p_event_type='website_opened' then 1 else 0 end,
    other_click_count=other_click_count+case when p_event_type='original_site_clicked' then 1 else 0 end,
    last_event_type=p_event_type,
    last_path=coalesce(nullif(event_path,''),last_path),
    updated_at=now()
  where id=visitor.id;
  return jsonb_build_object('success',true,'duplicate',false,'visitorId',visitor.id);
end $$;

create or replace view public.studio_prospect_preview_visitors with (security_invoker=true) as
select
  p.id as prospect_id,
  p.name,
  p.industry,
  p.location,
  p.contact_email,
  p.outreach_status,
  p.next_follow_up_at,
  p.design_preview_url,
  totals.unique_visitors,
  totals.total_visits,
  totals.pricing_clicks,
  totals.demo_clicks,
  totals.website_opens,
  totals.first_seen_at,
  totals.last_seen_at,
  latest.event_type as last_event_type,
  latest.occurred_at as last_event_at,
  latest.metadata->>'pagePath' as last_path,
  task.id as follow_up_task_id,
  task.due_at as follow_up_task_due_at
from public.prospects p
join lateral (
  select count(*)::integer unique_visitors,
    coalesce(sum(view_count),0)::integer total_visits,
    coalesce(sum(pricing_click_count),0)::integer pricing_clicks,
    coalesce(sum(demo_click_count),0)::integer demo_clicks,
    coalesce(sum(website_open_count),0)::integer website_opens,
    min(first_seen_at) first_seen_at,
    max(last_seen_at) last_seen_at
  from public.prospect_preview_visitors v where v.prospect_id=p.id
) totals on totals.unique_visitors>0
left join lateral (
  select event_type,occurred_at,metadata from public.prospect_preview_events e
  where e.prospect_id=p.id order by occurred_at desc,event_id desc limit 1
) latest on true
left join lateral (
  select id,due_at from public.sales_tasks t
  where t.prospect_id=p.id and t.task_type in ('preview_engagement','preview_renewal') and t.status='open'
  order by due_at asc nulls last,created_at desc limit 1
) task on true
where p.deleted_at is null;
revoke all on public.studio_prospect_preview_visitors from public,anon,authenticated;
grant select on public.studio_prospect_preview_visitors to service_role;

create or replace function public.create_preview_visitor_followup(p_prospect_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prospect public.prospects%rowtype;
  task public.sales_tasks%rowtype;
  now_at timestamptz := now();
begin
  select * into strict prospect from public.prospects where id=p_prospect_id for update;
  if prospect.deleted_at is not null or prospect.converted_business_id is not null
    or prospect.outreach_exhausted_at is not null or prospect.outreach_status in ('won','lost')
    or prospect.status in ('converted','lost') then
    raise exception 'PREVIEW_FOLLOWUP_BLOCKED';
  end if;
  select * into task from public.sales_tasks
    where prospect_id=p_prospect_id and task_type='preview_engagement' and status='open'
    order by due_at asc nulls last limit 1 for update;
  if task.id is not null then
    update public.sales_tasks set
      due_at=least(coalesce(due_at,now_at),now_at),
      priority='high',
      notes=concat_ws(E'\n',nullif(notes,''),'Preview visitor activity reviewed by operator on '||now_at::text),
      metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('source','preview_visitor','lastOperatorReviewAt',now_at),
      updated_at=now_at
    where id=task.id returning * into task;
  else
    insert into public.sales_tasks(
      id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at
    ) values (
      gen_random_uuid(),p_prospect_id,'Follow up after website preview visit',
      'preview_engagement','open','high',now_at,
      'The prospect visited their private website preview. Review the timeline and choose a personal next step. This task does not send an email.',
      jsonb_build_object('source','preview_visitor'),now_at,now_at
    )
    on conflict (prospect_id)
      where task_type='preview_engagement' and status='open' and prospect_id is not null
    do update set
      due_at=least(coalesce(public.sales_tasks.due_at,now_at),now_at),
      priority='high',
      metadata=coalesce(public.sales_tasks.metadata,'{}'::jsonb)||jsonb_build_object('source','preview_visitor','lastOperatorReviewAt',now_at),
      updated_at=now_at
    returning * into task;
  end if;
  update public.prospects set
    next_follow_up_at=case when next_follow_up_at is null or next_follow_up_at>now_at then now_at else next_follow_up_at end,
    updated_at=now_at
  where id=p_prospect_id;
  return jsonb_build_object('success',true,'task',to_jsonb(task));
end $$;

revoke all on function public.record_prospect_preview_event(uuid,uuid,uuid,text,text,text,timestamptz,jsonb),
  public.create_preview_visitor_followup(uuid) from public,anon,authenticated;
grant execute on function public.record_prospect_preview_event(uuid,uuid,uuid,text,text,text,timestamptz,jsonb),
  public.create_preview_visitor_followup(uuid) to service_role;
