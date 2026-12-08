-- Initial portable configuration registry. No credentials are stored in this table.
create table if not exists public.app_runtime_config (
  application text not null check (application = 'bennie-studio'),
  environment text not null check (environment in ('production','preview','development')),
  key text not null check (key in ('SALES_REPLY_TO','RESEND_FROM_EMAIL')),
  value text not null check (char_length(value) between 3 and 254),
  updated_at timestamptz not null default now(),
  primary key (application,environment,key)
);
create table if not exists public.app_runtime_config_audit (
  id bigint generated always as identity primary key,
  application text not null,
  environment text not null,
  key text not null,
  action text not null check(action in ('set','reset')),
  actor uuid not null,
  created_at timestamptz not null default now()
);
alter table public.app_runtime_config enable row level security;
alter table public.app_runtime_config_audit enable row level security;
revoke all on public.app_runtime_config, public.app_runtime_config_audit from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.app_runtime_config to service_role;
grant select, insert on public.app_runtime_config_audit to service_role;
grant usage on sequence public.app_runtime_config_audit_id_seq to service_role;
create or replace function public.set_app_runtime_email_config(p_key text,p_value text,p_actor uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_key is null or p_key not in ('SALES_REPLY_TO','RESEND_FROM_EMAIL') or p_actor is null then
    raise exception 'Invalid configuration request';
  end if;
  if not exists(select 1 from public.profiles where id=p_actor and role='super_admin' and lower(status::text)='active') then
    raise exception 'Not authorized';
  end if;
  if p_value is null then
    delete from public.app_runtime_config where application='bennie-studio' and environment='production' and key=p_key;
  else
    if char_length(p_value)>254 or p_value !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' then raise exception 'Invalid email'; end if;
    insert into public.app_runtime_config(application,environment,key,value) values('bennie-studio','production',p_key,p_value)
    on conflict(application,environment,key) do update set value=excluded.value,updated_at=now();
  end if;
  insert into public.app_runtime_config_audit(application,environment,key,action,actor)
  values('bennie-studio','production',p_key,case when p_value is null then 'reset' else 'set' end,p_actor);
end;
$$;
revoke all on function public.set_app_runtime_email_config(text,text,uuid) from public,anon,authenticated;
grant execute on function public.set_app_runtime_email_config(text,text,uuid) to service_role;
