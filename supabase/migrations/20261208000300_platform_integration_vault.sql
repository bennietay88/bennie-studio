-- Dedicated allowlisted production credentials; no plaintext in registry.
create table if not exists public.app_integration_secret_registry (
  key text primary key check(key in ('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','RESEND_WEBHOOK_SECRET','HOSTINGER_MAIL_WEBHOOK_SECRET','RESEND_RECEIVING_API_KEY')),
  vault_id uuid not null unique,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.app_integration_secret_registry enable row level security;
revoke all on public.app_integration_secret_registry from public,anon,authenticated,service_role;
grant select,insert,update on public.app_integration_secret_registry to service_role;
create or replace function public.get_app_integration_secret(p_key text)
returns text language sql security invoker set search_path='' stable as $$
  select v.decrypted_secret from public.app_integration_secret_registry r join vault.decrypted_secrets v on v.id=r.vault_id
  where r.key=p_key and r.enabled;
$$;
create or replace function public.set_app_integration_secret(p_key text,p_secret text,p_actor uuid,p_enabled boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
  if p_key is null or p_key not in ('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','RESEND_WEBHOOK_SECRET','HOSTINGER_MAIL_WEBHOOK_SECRET','RESEND_RECEIVING_API_KEY') or p_actor is null or p_enabled is null then raise exception 'Invalid request'; end if;
  if not exists(select 1 from public.profiles where id=p_actor and role='super_admin' and lower(status::text)='active') then raise exception 'Not authorized'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bennie_studio_integration:'||p_key));
  select vault_id into v_id from public.app_integration_secret_registry where key=p_key;
  if p_enabled then
    if p_secret is null or char_length(p_secret)<10 or char_length(p_secret)>4096 or p_secret ~ '[[:space:]]' then raise exception 'Invalid credential'; end if;
    if p_key='STRIPE_SECRET_KEY' and p_secret !~ '^(sk|rk)_live_' then raise exception 'Live Stripe credential required'; end if;
    if p_key in ('STRIPE_WEBHOOK_SECRET','RESEND_WEBHOOK_SECRET') and p_secret !~ '^whsec_' then raise exception 'Invalid signing credential'; end if;
    if p_key='RESEND_RECEIVING_API_KEY' and p_secret !~ '^re_' then raise exception 'Invalid receiving credential'; end if;
    if v_id is null then
      v_id := vault.create_secret(p_secret,'bennie_studio_integration_production_'||p_key,'Bennie Studio production integration credential');
      insert into public.app_integration_secret_registry(key,vault_id,enabled) values(p_key,v_id,true);
    else
      perform vault.update_secret(v_id,p_secret);
      update public.app_integration_secret_registry set enabled=true,updated_at=now() where key=p_key;
    end if;
  else
    if p_secret is not null then raise exception 'Invalid reset'; end if;
    update public.app_integration_secret_registry set enabled=false,updated_at=now() where key=p_key;
  end if;
  insert into public.app_runtime_config_audit(application,environment,key,action,actor) values('bennie-studio','production',p_key,case when p_enabled then 'set' else 'reset' end,p_actor);
end;
$$;
revoke all on function public.get_app_integration_secret(text),public.set_app_integration_secret(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.get_app_integration_secret(text),public.set_app_integration_secret(text,text,uuid,boolean) to service_role;
