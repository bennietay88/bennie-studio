-- Portable configuration restoration stages secrets inactive. It never overwrites existing records.
create table if not exists public.app_deployment_profiles (
  id uuid primary key default gen_random_uuid(),
  label text not null check(char_length(label) between 1 and 100),
  application text not null check(application in ('bennie-studio','portfolio','resources','sitefoundry','book-funnels','other')),
  project_id text not null check(project_id ~ '^prj_[A-Za-z0-9_-]{1,120}$'),
  team_id text not null default '' check(team_id='' or team_id ~ '^team_[A-Za-z0-9_-]{1,120}$'),
  updated_at timestamptz not null default now(),
  unique(project_id,team_id)
);
create table if not exists public.app_config_transfer_audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  action text not null check(action in ('encrypted_export','staged_restore','profile_save','profile_remove')),
  entry_count integer not null check(entry_count>=0),
  created_at timestamptz not null default now()
);
alter table public.app_deployment_profiles enable row level security;
alter table public.app_config_transfer_audit enable row level security;
revoke all on public.app_deployment_profiles,public.app_config_transfer_audit from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.app_deployment_profiles to service_role;
grant select,insert on public.app_config_transfer_audit to service_role;
grant usage on sequence public.app_config_transfer_audit_id_seq to service_role;

create or replace function public.restore_portable_app_config(p_entries jsonb,p_actor uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare e jsonb; k text; v text; kind text; n integer:=0;
begin
  if p_actor is null or not exists(select 1 from public.profiles where id=p_actor and role='super_admin' and lower(status::text)='active') then raise exception 'Not authorized'; end if;
  if p_entries is null or jsonb_typeof(p_entries)<>'array' or jsonb_array_length(p_entries)>9 or jsonb_array_length(p_entries)<1 then raise exception 'Invalid backup'; end if;
  -- Sort lock order and reject every conflicting destination record, including disabled credentials.
  for e in select value from jsonb_array_elements(p_entries) order by value->>'key' loop
    k:=e->>'key'; v:=e->>'value'; kind:=e->>'kind';
    if k is null or v is null then raise exception 'Invalid entry'; end if;
    if kind='ai' and k in ('OPENAI_API_KEY','DEEPSEEK_API_KEY') then
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bennie_studio_ai:'||k));
      if exists(select 1 from public.app_ai_secret_registry where key=k) then raise exception 'Destination already contains a credential'; end if;
      perform public.set_app_ai_secret(k,v,p_actor,true);
      perform public.set_app_ai_secret(k,null,p_actor,false);
    elsif kind='integration' and k in ('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','RESEND_WEBHOOK_SECRET','HOSTINGER_MAIL_WEBHOOK_SECRET','RESEND_RECEIVING_API_KEY') then
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bennie_studio_integration:'||k));
      if exists(select 1 from public.app_integration_secret_registry where key=k) then raise exception 'Destination already contains a credential'; end if;
      perform public.set_app_integration_secret(k,v,p_actor,true);
      perform public.set_app_integration_secret(k,null,p_actor,false);
    elsif kind='setting' and k in ('SALES_REPLY_TO','RESEND_FROM_EMAIL') then
      if char_length(v)>254 or v !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' then raise exception 'Invalid setting'; end if;
      insert into public.app_runtime_config(application,environment,key,value) values('bennie-studio','production',k,v)
      on conflict do nothing;
      if not found then raise exception 'Destination already contains a setting'; end if;
      insert into public.app_runtime_config_audit(application,environment,key,action,actor) values('bennie-studio','production',k,'set',p_actor);
    else raise exception 'Unsupported entry';
    end if;
    n:=n+1;
  end loop;
  insert into public.app_config_transfer_audit(actor,action,entry_count) values(p_actor,'staged_restore',n);
end;
$$;
create or replace function public.get_stored_app_ai_secret(p_key text)
returns text language sql security invoker set search_path='' stable as $$
  select v.decrypted_secret from public.app_ai_secret_registry r join vault.decrypted_secrets v on v.id=r.vault_id
  where r.key=p_key and p_key in ('OPENAI_API_KEY','DEEPSEEK_API_KEY');
$$;
create or replace function public.get_stored_app_integration_secret(p_key text)
returns text language sql security invoker set search_path='' stable as $$
  select v.decrypted_secret from public.app_integration_secret_registry r join vault.decrypted_secrets v on v.id=r.vault_id where r.key=p_key;
$$;
revoke all on function public.restore_portable_app_config(jsonb,uuid),public.get_stored_app_ai_secret(text),public.get_stored_app_integration_secret(text) from public,anon,authenticated;
grant execute on function public.restore_portable_app_config(jsonb,uuid),public.get_stored_app_ai_secret(text),public.get_stored_app_integration_secret(text) to service_role;
