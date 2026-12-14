create or replace function private.sync_requested_review_delivery(p_lead_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
declare l public.leads%rowtype; j public.async_jobs%rowtype; v_state text; v_note text; v_id uuid;
begin
  select * into l from public.leads where id=p_lead_id;
  if not found or not (coalesce(l.raw_fields->>'leadType','')='website_audit' or coalesce(l.source_page,'') ilike '%website-audit%') then return; end if;
  select * into j from public.async_jobs where job_type='website_audit' and payload->>'leadId'=l.id::text and lower(trim(payload->>'leadEmail'))=lower(trim(l.email)) order by created_at desc,id desc limit 1;
  v_id:=md5('requested-review-delivery:'||l.id::text)::uuid;
  v_state:=case when j.status='completed' and j.result->>'deliveryStatus'='sent' then 'completed' else 'open' end;
  v_note:=case
    when j.id is null then 'Review requested; no audit job found. Prepare the review and respond.'
    when j.status='completed' and j.result->>'deliveryStatus'='sent' then 'Report email submission recorded. Personal follow-up remains separate.'
    when j.status='completed' and coalesce(j.payload->>'reportAccessKey','')='' and coalesce(j.payload->>'shareCode','')='' then 'Report is ready but no secure customer share link exists. Prepare a verified link before replying.'
    when j.status='completed' then 'Report is ready; email submission is unconfirmed. Check provider history before retrying.'
    when j.status in ('failed','cancelled') then 'Review preparation failed or was cancelled. Investigate and respond to the request.'
    else 'Review preparation pending. Check the request if overdue.' end;
  insert into public.sales_tasks(id,lead_id,title,task_type,status,priority,due_at,notes,metadata)
  values(v_id,l.id,'Deliver requested website review','review_request_delivery',v_state,'high',l.created_at+interval '15 minutes',v_note,jsonb_build_object('jobId',j.id,'jobStatus',j.status,'deliveryStatus',j.result->>'deliveryStatus','providerIdRecorded',coalesce(j.result->>'deliveryProviderId','')<>''))
  on conflict(id) do update set status=excluded.status,notes=excluded.notes,metadata=excluded.metadata,updated_at=now();
end $fn$;
revoke all on function private.sync_requested_review_delivery(uuid) from public,anon,authenticated;
create or replace function private.requested_review_lead_trigger() returns trigger language plpgsql security definer set search_path='' as $fn$
begin perform private.sync_requested_review_delivery(new.id); return new; end $fn$;
revoke all on function private.requested_review_lead_trigger() from public,anon,authenticated;
drop trigger if exists requested_review_lead_task on public.leads;
create trigger requested_review_lead_task after insert on public.leads for each row when (new.raw_fields->>'leadType'='website_audit' or new.source_page ilike '%website-audit%') execute function private.requested_review_lead_trigger();
create or replace function private.requested_review_job_trigger() returns trigger language plpgsql security definer set search_path='' as $fn$
declare v_lead_id uuid;
begin
  if new.job_type<>'website_audit' or coalesce(new.payload->>'leadId','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return new; end if;
  select id into v_lead_id from public.leads where id=(new.payload->>'leadId')::uuid and lower(trim(email))=lower(trim(new.payload->>'leadEmail'));
  if v_lead_id is not null then perform private.sync_requested_review_delivery(v_lead_id); end if;
  return new;
end $fn$;
revoke all on function private.requested_review_job_trigger() from public,anon,authenticated;
drop trigger if exists requested_review_job_task on public.async_jobs;
create trigger requested_review_job_task after insert or update of status,result on public.async_jobs for each row when (new.job_type='website_audit' and new.payload->>'leadId' is not null) execute function private.requested_review_job_trigger();
select private.sync_requested_review_delivery(id) from public.leads where raw_fields->>'leadType'='website_audit' or source_page ilike '%website-audit%';
