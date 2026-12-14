-- Additive, service-only daily Studio aggregates. No contacts or raw events.
begin;
create table if not exists public.studio_monetisation_daily (
  day date primary key,
  generated_at timestamptz not null,
  counts jsonb not null check (jsonb_typeof(counts) = 'object' and octet_length(counts::text) <= 16000),
  created_at timestamptz not null default now(),
  constraint studio_monetisation_day_matches_timestamp check (day = (generated_at at time zone 'Asia/Kuala_Lumpur')::date)
);
alter table public.studio_monetisation_daily enable row level security;
revoke all on table public.studio_monetisation_daily from public, anon, authenticated, service_role;
grant select, insert on table public.studio_monetisation_daily to service_role;
commit;
