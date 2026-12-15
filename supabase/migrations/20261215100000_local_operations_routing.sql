-- Deploy before merging local operations code. Defaults preserve hosted execution.
alter table public.async_jobs add column if not exists execution_policy text not null default 'online_only';
alter table public.async_jobs add constraint async_jobs_execution_policy_check check (execution_policy in ('online_only','local_only'));
create index if not exists async_jobs_execution_due_idx on public.async_jobs(execution_policy,priority,run_after,created_at) where status='queued';
create table if not exists private.local_operations_config (
  singleton boolean primary key default true check(singleton),
  route_internal boolean not null default false
);
insert into private.local_operations_config(singleton) values(true) on conflict do nothing;
revoke all on private.local_operations_config from public,anon,authenticated;
alter table private.local_operations_config enable row level security;

create or replace function private.is_local_internal_audit(p_type text,p_payload jsonb,p_business uuid)
returns boolean language sql immutable set search_path='' as $$
select p_type='website_audit' and p_business is null
 and coalesce(p_payload->>'prospectId','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 and coalesce(p_payload->>'leadId','')='' and coalesce(p_payload->>'leadEmail','')='';
$$;
revoke all on function private.is_local_internal_audit(text,jsonb,uuid) from public,anon,authenticated;
create or replace function private.guard_local_operations_job()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if private.is_local_internal_audit(new.job_type,new.payload,new.business_id)
      and (select route_internal from private.local_operations_config where singleton) then new.execution_policy:='local_only'; end if;
 else
   if old.execution_policy is distinct from new.execution_policy and old.status<>'queued' then raise exception 'Only queued jobs can change execution policy'; end if;
 end if;
 if new.execution_policy='local_only' then
   if not private.is_local_internal_audit(new.job_type,new.payload,new.business_id) then raise exception 'Customer jobs cannot be local-only'; end if;
   if new.status='processing' and coalesce(new.locked_by,'') not like 'local-ops-%' then return null; end if;
 elsif new.status='processing' and coalesce(new.locked_by,'') like 'local-ops-%' then return null;
 end if;
 return new;
end $$;
revoke all on function private.guard_local_operations_job() from public,anon,authenticated;
drop trigger if exists guard_local_operations_job on public.async_jobs;
create trigger guard_local_operations_job before insert or update on public.async_jobs for each row execute function private.guard_local_operations_job();

-- Service-role only; explicitly enable routing and move only untouched queued work.
create or replace function public.configure_local_internal_jobs(p_enabled boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 update private.local_operations_config set route_internal=p_enabled where singleton;
 update public.async_jobs set execution_policy=case when p_enabled then 'local_only' else 'online_only' end
 where status='queued' and private.is_local_internal_audit(job_type,payload,business_id)
 and execution_policy is distinct from case when p_enabled then 'local_only' else 'online_only' end;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.configure_local_internal_jobs(boolean) from public,anon,authenticated;
grant execute on function public.configure_local_internal_jobs(boolean) to service_role;

create or replace function public.local_internal_jobs_enabled()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select route_internal from private.local_operations_config where singleton),false) where auth.role()='service_role';
$$;
revoke all on function public.local_internal_jobs_enabled() from public,anon,authenticated;
grant execute on function public.local_internal_jobs_enabled() to service_role;
