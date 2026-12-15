-- Fence audit result publication and recovery together. No email or design side effects.
create or replace function public.complete_local_prospect_audit(p_job_id uuid,p_worker text,p_attempt integer,p_domain text,p_result jsonb,p_report_url text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j public.async_jobs%rowtype; p_id uuid; n integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 if coalesce(p_worker,'') not like 'local-ops-%' or p_result->'report' is null or p_result->>'deliveryStatus' is distinct from 'skipped' then raise exception 'Invalid local result'; end if;
 select * into j from public.async_jobs where id=p_job_id and execution_policy='local_only' and status='processing' and locked_by=p_worker and attempts=p_attempt for update;
 if not found then return false; end if;
 if not private.is_local_internal_audit(j.job_type,j.payload,j.business_id) or coalesce(j.payload->>'outreachAssetKind','')='design' then raise exception 'Not an internal audit'; end if;
 p_id:=(j.payload->>'prospectId')::uuid;
 if coalesce(p_report_url,'') not like 'https://app.bennietay.com/%' then raise exception 'Invalid report origin'; end if;
 update public.prospects set preview_url=p_report_url,audit_report_url=p_report_url,preview_generated_at=now(),last_audit_at=now(),
 opportunity_level=case when exists(select 1 from jsonb_array_elements(coalesce(p_result->'report'->'findings','[]'::jsonb)) f where f->>'priority'='high') then 'high' else 'medium' end
 where id=p_id and domain is not distinct from p_domain and deleted_at is null and archived_at is null and converted_business_id is null;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Prospect changed during audit'; end if;
 insert into public.audit_reports(prospect_id,score,report_data) values(p_id,null,p_result->'report');
 update public.async_jobs set status='completed',result=p_result,completed_at=now(),locked_at=null,locked_by=null where id=j.id;
 return true;
end $$;
revoke all on function public.complete_local_prospect_audit(uuid,text,integer,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.complete_local_prospect_audit(uuid,text,integer,text,jsonb,text) to service_role;

create or replace function public.recover_expired_local_audits()
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 -- An expired audit cannot publish after its lease is replaced: completion takes
 -- the same row lock and checks the exact attempt. Design jobs are excluded.
 with stale as (select id from public.async_jobs
 where execution_policy='local_only' and status='processing' and locked_by like 'local-ops-%'
 and locked_at<now()-interval '20 minutes' and private.is_local_internal_audit(job_type,payload,business_id)
 and coalesce(payload->>'outreachAssetKind','')<>'design'
 -- Old worker versions published outside the lease transaction. Only recover
 -- claims from the new fenced worker generation.
 and locked_by like 'local-ops-v2-%'
 order by locked_at limit 20 for update skip locked)
 update public.async_jobs a set status=case when a.attempts<a.max_attempts then 'queued' else 'failed' end,
 locked_by=null,locked_at=null,run_after=now(),last_error='Expired fenced local audit lease',completed_at=case when a.attempts<a.max_attempts then null else now() end
 from stale where a.id=stale.id;
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.recover_expired_local_audits() from public,anon,authenticated;
grant execute on function public.recover_expired_local_audits() to service_role;
