-- Disposable only: minimal schema matching the relevant production contracts.
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create table public.outreach_sequences (
 id uuid primary key default gen_random_uuid(), name text not null unique,
 audience_type text not null check(audience_type in ('cold','inbound','audit','preview','proposal','reactivation','referral')),
 channel text not null default 'email', status text not null default 'draft' check(status in ('draft','active','paused','archived')),
 requires_first_step_approval boolean not null default true, settings jsonb not null default '{}'::jsonb
);
create table public.outreach_sequence_steps (
 id uuid primary key default gen_random_uuid(), sequence_id uuid not null references public.outreach_sequences(id),
 step_order integer not null check(step_order>0), delay_hours integer not null check(delay_hours>=0),
 channel text not null default 'email', subject_template text, body_template text not null,
 requires_approval boolean not null default false, stop_on_reply boolean not null default true, unique(sequence_id,step_order)
);
