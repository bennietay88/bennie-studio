-- Serialize completion-event creation per audit run. Replays and concurrent
-- workers can reconcile the same run without duplicating its activity event.
create or replace function public.record_seo_audit_completion_once(
  p_audit_run_id uuid,
  p_business_id uuid,
  p_project_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  audit_run public.seo_audit_runs%rowtype;
  finding_count integer := 0;
begin
  select * into audit_run
  from public.seo_audit_runs
  where id = p_audit_run_id
    and business_id = p_business_id
    and project_id = p_project_id
  for update;

  if not found or audit_run.status <> 'completed' or audit_run.completed_at is null then
    raise exception 'SEO_AUDIT_RUN_NOT_COMPLETED' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.seo_activity_logs
    where business_id = p_business_id
      and project_id = p_project_id
      and event_type = 'seo_audit_completed'
      and object_type = 'seo_audit_run'
      and object_id = p_audit_run_id
  ) then
    return false;
  end if;

  if coalesce(audit_run.metrics ->> 'findingCount', '') ~ '^[0-9]+$' then
    finding_count := (audit_run.metrics ->> 'findingCount')::integer;
  end if;

  insert into public.seo_activity_logs (
    business_id, project_id, event_type, object_type, object_id, description, metadata
  ) values (
    p_business_id,
    p_project_id,
    'seo_audit_completed',
    'seo_audit_run',
    p_audit_run_id,
    coalesce(audit_run.summary, ''),
    jsonb_build_object('healthScore', audit_run.health_score, 'findingCount', finding_count)
  );

  return true;
end;
$function$;

revoke all on function public.record_seo_audit_completion_once(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_seo_audit_completion_once(uuid, uuid, uuid) to service_role;

