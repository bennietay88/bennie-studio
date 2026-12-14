-- Explicitly authorized local outreach requests, separate from provider receipts.
-- Roll out before selecting local mode. Never grant browser access.
begin;
create table if not exists public.studio_local_outreach (
 request_id uuid primary key,
 prospect_id uuid not null,
 actor_id uuid not null,
 recipient text not null check (length(recipient) between 3 and 254),
 request_hash text not null check (length(request_hash)=64),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=32768),
 status text not null default 'queued' check (status in ('queued','processing','submitted','failed','cancelled')),
 created_at timestamptz not null default now(),
 started_at timestamptz,
 finished_at timestamptz,
 message_id uuid,
 error_code text check (error_code is null or length(error_code)<=100),
 check (status not in ('submitted','failed','cancelled') or payload='{}'::jsonb)
);
alter table public.studio_local_outreach enable row level security;
revoke all on public.studio_local_outreach from public,anon,authenticated,service_role;
grant select,insert,update on public.studio_local_outreach to service_role;
create unique index if not exists studio_local_outreach_active_prospect on public.studio_local_outreach(prospect_id) where status in ('queued','processing');
create unique index if not exists studio_local_outreach_active_recipient on public.studio_local_outreach(recipient) where status in ('queued','processing');
create index if not exists studio_local_outreach_pending on public.studio_local_outreach(created_at,request_id) where status='queued';
commit;
