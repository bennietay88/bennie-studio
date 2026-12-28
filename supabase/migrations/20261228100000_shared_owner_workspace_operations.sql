-- Shared owner control plane for Bennie Studio and Bennie Resources.
-- Supabase is the shared source of truth; the Mac is an optional execution agent.
create table if not exists public.owner_workspace_records (
  id uuid primary key default gen_random_uuid(),
  workspace text not null check (workspace in ('studio','resources')),
  record_type text not null check (record_type in ('cms_document','catalogue_item','price_draft','affiliate_partner','campaign','editorial','operation_note')),
  record_key text not null check (length(record_key) between 1 and 160),
  title text not null check (length(title) between 1 and 240),
  status text not null default 'draft' check (status in ('draft','review','approved','published','active','paused','archived')),
  data jsonb not null default '{}'::jsonb,
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace,record_type,record_key)
);
create index if not exists owner_workspace_records_lookup
  on public.owner_workspace_records(workspace,record_type,updated_at desc);

create table if not exists public.owner_workspace_agents (
  agent_id text primary key check (length(agent_id) between 8 and 160),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  host_label text not null default 'Owner device' check (length(host_label) <= 120),
  capabilities jsonb not null default '[]'::jsonb,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists owner_workspace_agents_owner_seen
  on public.owner_workspace_agents(owner_user_id,last_seen_at desc);

create table if not exists public.owner_workspace_schedules (
  id uuid primary key default gen_random_uuid(),
  workspace text not null check (workspace in ('studio','resources')),
  name text not null check (length(name) between 2 and 160),
  task_type text not null check (task_type in ('workspace_snapshot','catalogue_integrity_check','content_integrity_check')),
  payload jsonb not null default '{}'::jsonb,
  interval_minutes integer not null check (interval_minutes between 15 and 43200),
  timezone text not null default 'Asia/Kuala_Lumpur' check (length(timezone) between 1 and 80),
  execution_mode text not null default 'local_preferred' check (execution_mode in ('local_preferred','cloud_only')),
  enabled boolean not null default true,
  next_run_at timestamptz not null default now(),
  last_enqueued_at timestamptz,
  last_status text,
  last_error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists owner_workspace_schedules_due
  on public.owner_workspace_schedules(enabled,next_run_at) where enabled;

create table if not exists public.owner_workspace_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace text not null check (workspace in ('studio','resources')),
  schedule_id uuid references public.owner_workspace_schedules(id) on delete set null,
  job_type text not null check (job_type in ('workspace_snapshot','catalogue_integrity_check','content_integrity_check','publish_studio_platform_cms','apply_studio_price')),
  check (job_type not in ('publish_studio_platform_cms','apply_studio_price') or execution_mode = 'cloud_only'),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed','cancelled')),
  execution_mode text not null check (execution_mode in ('local_preferred','cloud_only')),
  execution_plane text check (execution_plane in ('local','cloud')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  lease_until timestamptz,
  idempotency_key text unique,
  result jsonb,
  last_error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists owner_workspace_jobs_queue
  on public.owner_workspace_jobs(status,run_after,created_at);
create index if not exists owner_workspace_jobs_workspace
  on public.owner_workspace_jobs(workspace,created_at desc);

alter table public.owner_workspace_records enable row level security;
alter table public.owner_workspace_agents enable row level security;
alter table public.owner_workspace_schedules enable row level security;
alter table public.owner_workspace_jobs enable row level security;
revoke all on public.owner_workspace_records,public.owner_workspace_agents,public.owner_workspace_schedules,public.owner_workspace_jobs from anon,authenticated;
grant all on public.owner_workspace_records,public.owner_workspace_agents,public.owner_workspace_schedules,public.owner_workspace_jobs to service_role;

-- Missed recurring intervals are skipped, not replayed in a burst.
create or replace function public.enqueue_due_owner_workspace_schedules(p_now timestamptz default now(),p_limit integer default 50)
returns integer language plpgsql set search_path=public,pg_temp as $$
declare r public.owner_workspace_schedules%rowtype; n integer:=0; due_interval integer;
begin
  for r in select * from public.owner_workspace_schedules where enabled and next_run_at<=p_now
    order by next_run_at limit greatest(1,least(coalesce(p_limit,50),100)) for update skip locked
  loop
    insert into public.owner_workspace_jobs(workspace,schedule_id,job_type,payload,status,execution_mode,run_after,idempotency_key,created_by)
    values(r.workspace,r.id,r.task_type,r.payload,'queued',r.execution_mode,p_now,
      'schedule:'||r.id::text||':'||to_char(r.next_run_at at time zone 'UTC','YYYYMMDDHH24MISSUS'),r.created_by)
    on conflict(idempotency_key) do nothing;
    due_interval:=floor(extract(epoch from (p_now-r.next_run_at))/(r.interval_minutes*60))::integer+1;
    update public.owner_workspace_schedules set last_enqueued_at=p_now,
      next_run_at=r.next_run_at+make_interval(mins=>r.interval_minutes*due_interval),updated_at=p_now where id=r.id;
    n:=n+1;
  end loop;
  return n;
end $$;

-- A cloud worker may claim local_preferred work only after the owner's Mac heartbeat expires.
-- Local workers are restricted to their authenticated owner; service_role bypasses RLS.
create or replace function public.claim_owner_workspace_job(
  p_plane text,p_worker_id text,p_now timestamptz default now(),p_lease_seconds integer default 180,p_owner_user_id uuid default null
) returns setof public.owner_workspace_jobs
language plpgsql set search_path=public,pg_temp as $$
declare picked public.owner_workspace_jobs%rowtype;
begin
  if p_plane not in ('local','cloud') or length(coalesce(p_worker_id,''))<8 then raise exception 'invalid_worker'; end if;
  update public.owner_workspace_jobs set
    status=case when attempts>=max_attempts then 'failed' else 'queued' end,
    run_after=case when attempts>=max_attempts then p_now else greatest(run_after,p_now) end,
    last_error='LEASE_EXPIRED',locked_at=null,locked_by=null,lease_until=null,updated_at=p_now
    where status='processing' and lease_until is not null and lease_until<p_now;
  select j.* into picked from public.owner_workspace_jobs j
    where j.status='queued' and j.run_after<=p_now and j.attempts<j.max_attempts
      and (p_owner_user_id is null or j.created_by=p_owner_user_id)
      and (p_plane <> 'local' or j.job_type in ('workspace_snapshot','catalogue_integrity_check','content_integrity_check'))
      and (
        (j.execution_mode='cloud_only' and p_plane='cloud')
        or
        (j.execution_mode='local_preferred' and (
          p_plane='local'
          or not exists(select 1 from public.owner_workspace_agents a
            where a.owner_user_id=j.created_by and a.last_seen_at>p_now-interval '3 minutes')
        ))
      )
    order by j.run_after,j.created_at limit 1 for update skip locked;
  if not found then return; end if;
  update public.owner_workspace_jobs set status='processing',execution_plane=p_plane,locked_at=p_now,
    locked_by=p_worker_id,lease_until=p_now+make_interval(secs=>greatest(30,least(coalesce(p_lease_seconds,180),900))),
    attempts=attempts+1,updated_at=p_now where id=picked.id returning * into picked;
  return next picked;
end $$;

revoke all on function public.enqueue_due_owner_workspace_schedules(timestamptz,integer) from public,anon,authenticated;
revoke all on function public.claim_owner_workspace_job(text,text,timestamptz,integer,uuid) from public,anon,authenticated;
grant execute on function public.enqueue_due_owner_workspace_schedules(timestamptz,integer) to service_role;
grant execute on function public.claim_owner_workspace_job(text,text,timestamptz,integer,uuid) to service_role;
