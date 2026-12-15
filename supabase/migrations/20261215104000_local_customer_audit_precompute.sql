-- Opportunistic local calculation only. The actual customer job stays online_only.
create table if not exists private.local_customer_audit_heartbeat(
 singleton boolean primary key default true check(singleton),
 worker text not null, seen_at timestamptz not null
);
create table if not exists private.local_customer_audit_cache(
 job_id uuid primary key references public.async_jobs(id) on delete cascade,
 worker text not null, reserved_at timestamptz not null default now(),
 report jsonb, completed_at timestamptz
);
alter table private.local_customer_audit_heartbeat enable row level security;
alter table private.local_customer_audit_cache enable row level security;
revoke all on private.local_customer_audit_heartbeat,private.local_customer_audit_cache from public,anon,authenticated;

create or replace function public.local_customer_precompute_heartbeat(p_worker text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' or coalesce(p_worker,'') not like 'local-ops-v2-%' then raise exception 'Local service worker required'; end if;
 insert into private.local_customer_audit_heartbeat(singleton,worker,seen_at) values(true,p_worker,now())
 on conflict(singleton) do update set worker=excluded.worker,seen_at=excluded.seen_at;
end $$;
create or replace function public.local_customer_precompute_ready()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.local_customer_audit_heartbeat where singleton and seen_at>now()-interval '12 seconds') where auth.role()='service_role';
$$;
create or replace function public.reserve_local_customer_precompute(p_worker text)
returns table(job_id uuid,website_url text,business_name text,industry text)
language plpgsql security definer set search_path='' as $$
declare j public.async_jobs%rowtype; claimed uuid;
begin
 if auth.role() is distinct from 'service_role' or coalesce(p_worker,'') not like 'local-ops-v2-%' then raise exception 'Local service worker required'; end if;
 select a.* into j from public.async_jobs a join public.leads l
 on l.id::text=a.payload->>'leadId' and l.business_id=a.business_id and lower(trim(l.email))=lower(trim(a.payload->>'leadEmail'))
 where a.job_type='website_audit' and a.status='queued' and a.execution_policy='online_only'
 and a.payload->>'localPrecomputeRequested'='true' and a.created_at>now()-interval '25 seconds'
 and (l.raw_fields->>'leadType'='website_audit' or l.source_page ilike '%website-audit%')
 and not exists(select 1 from private.local_customer_audit_cache c where c.job_id=a.id)
 order by a.created_at limit 1 for update of a skip locked;
 if not found then return; end if;
 insert into private.local_customer_audit_cache as c(job_id,worker) values(j.id,p_worker) on conflict do nothing returning c.job_id into claimed;
 if claimed is null then return; end if;
 return query select j.id,j.payload->>'url',j.payload->>'businessName',j.payload->>'industry';
end $$;
create or replace function public.store_local_customer_precompute(p_job_id uuid,p_worker text,p_report jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.role() is distinct from 'service_role' or coalesce(p_worker,'') not like 'local-ops-v2-%' then raise exception 'Local service worker required'; end if;
 if p_report->>'schemaVersion' is distinct from '2' or jsonb_typeof(p_report->'findings') is distinct from 'array' or octet_length(p_report::text)>500000 then return false; end if;
 perform 1 from public.async_jobs where id=p_job_id and status='queued' and execution_policy='online_only' and payload->>'localPrecomputeRequested'='true' for update;
 if not found then return false; end if;
 update private.local_customer_audit_cache set report=p_report,completed_at=now() where job_id=p_job_id and worker=p_worker and report is null and reserved_at>now()-interval '30 seconds';
 get diagnostics n=row_count;return n=1;
end $$;
create or replace function public.read_local_customer_precompute(p_job_id uuid,p_worker text)
returns jsonb language sql stable security definer set search_path='' as $$
 select c.report from private.local_customer_audit_cache c join public.async_jobs a on a.id=c.job_id
 where auth.role()='service_role' and a.id=p_job_id and a.locked_by=p_worker and a.status='processing'
 and a.job_type='website_audit' and a.execution_policy='online_only' and a.payload->>'localPrecomputeRequested'='true'
 and c.completed_at>now()-interval '2 minutes';
$$;
revoke all on function public.local_customer_precompute_heartbeat(text),public.local_customer_precompute_ready(),public.reserve_local_customer_precompute(text),public.store_local_customer_precompute(uuid,text,jsonb),public.read_local_customer_precompute(uuid,text) from public,anon,authenticated;
grant execute on function public.local_customer_precompute_heartbeat(text),public.local_customer_precompute_ready(),public.reserve_local_customer_precompute(text),public.store_local_customer_precompute(uuid,text,jsonb),public.read_local_customer_precompute(uuid,text) to service_role;
