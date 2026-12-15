-- Customer-requested emails only. Never enqueue them for the outreach worker.
create unique index if not exists customer_request_mail_one_uncertain
 on public.sales_messages(lead_id)
 where direction='outbound' and channel='email' and status='sending'
 and provider_payload->>'customerRequestMail'='true';

-- One live repair per audit across devices. A definitive pre-submission
-- rejection can be retried by explicit approval using a fresh request ID.
create unique index if not exists customer_request_review_one_live
 on public.sales_messages((provider_payload->>'reviewJobId'))
 where provider_payload->>'customerRequestMail'='true'
 and provider_payload->>'customerRequestKind'='review'
 and status not in ('failed','cancelled');

-- Verify a completed report against the actual request before issuing a bearer link.
-- Legacy unowned records are allowed only when BOTH owners are null and the
-- submitted website is an exact match. No guessed tenant assignment.
create or replace function public.prepare_requested_review_link(p_lead uuid,p_job uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare l public.leads%rowtype;j public.async_jobs%rowtype;k text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 select * into l from public.leads where id=p_lead for update;
 if not found or not (coalesce(l.raw_fields->>'leadType','')='website_audit' or coalesce(l.source_page,'') ilike '%website-audit%') then raise exception 'Not a review request'; end if;
 select * into j from public.async_jobs where id=p_job and job_type='website_audit' and status='completed' for update;
 if not found or j.business_id is distinct from l.business_id or j.payload->>'leadId' is distinct from l.id::text
 or nullif(trim(l.email),'') is null or lower(trim(j.payload->>'leadEmail')) is distinct from lower(trim(l.email))
 or j.created_at<l.created_at or j.result->'report'->>'schemaVersion' is distinct from '2'
 or jsonb_typeof(j.result->'report'->'findings') is distinct from 'array'
 or (l.business_id is null and (nullif(l.raw_fields->>'websiteUrl','') is null or l.raw_fields->>'websiteUrl' is distinct from j.payload->>'url'))
 or not exists(select 1 from public.sales_tasks t where t.lead_id=l.id and t.task_type='review_request_delivery' and t.status='open' and t.metadata->>'jobId'=j.id::text)
 then raise exception 'Review does not match the original request'; end if;
 if j.result->>'deliveryStatus'='sent' or nullif(j.result->>'deliveryProviderId','') is not null then raise exception 'Prior provider submission recorded'; end if;
 if coalesce(j.payload->>'shareCode','') ~ '^[A-Za-z0-9_-]{22}$' or coalesce(j.payload->>'reportAccessKey','') ~ '^[a-fA-F0-9]{64}$' then
 return jsonb_build_object('id',j.id,'payload',jsonb_build_object('shareCode',j.payload->>'shareCode','reportAccessKey',j.payload->>'reportAccessKey'));
 end if;
 k:=encode(extensions.gen_random_bytes(32),'hex');
 update public.async_jobs set payload=payload||jsonb_build_object('reportAccessKey',k) where id=j.id;
 return jsonb_build_object('id',j.id,'payload',jsonb_build_object('reportAccessKey',k));
end $$;
revoke all on function public.prepare_requested_review_link(uuid,uuid) from public,anon,authenticated;
grant execute on function public.prepare_requested_review_link(uuid,uuid) to service_role;

create or replace function public.finish_customer_request_mail(p_message uuid,p_provider text,p_from text,p_reply_to text,p_accepted_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare m public.sales_messages%rowtype;l public.leads%rowtype;j public.async_jobs%rowtype;is_review boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 if coalesce(p_provider,'') !~ '^[0-9a-fA-F-]{36}$' or p_accepted_at is null or p_accepted_at>now()+interval '2 minutes' then raise exception 'Invalid provider receipt'; end if;
 select * into m from public.sales_messages where id=p_message and provider_payload->>'customerRequestMail'='true' for update;
 if not found then return false; end if;
 if m.provider_message_id=p_provider and m.status in ('sent','delivered','opened','clicked','replied','bounced','complained') then return true; end if;
 if m.status<>'sending' or p_accepted_at<m.attempted_at-interval '2 minutes' or (m.provider_message_id is not null and m.provider_message_id<>p_provider) then return false; end if;
 if exists(select 1 from public.sales_messages where provider_message_id=p_provider and id<>m.id) then raise exception 'Receipt already attributed'; end if;
 select * into l from public.leads where id=m.lead_id for update;
 if not found or lower(trim(l.email)) is distinct from lower(trim(m.recipient)) then raise exception 'Customer address changed; reconcile manually'; end if;
 is_review:=m.provider_payload->>'customerRequestKind'='review';
 if is_review then
  select * into j from public.async_jobs where id=(m.provider_payload->>'reviewJobId')::uuid and status='completed' and job_type='website_audit' for update;
  if not found or j.business_id is distinct from l.business_id or j.payload->>'leadId' is distinct from l.id::text or lower(trim(j.payload->>'leadEmail')) is distinct from lower(trim(l.email)) then raise exception 'Review ownership changed'; end if;
  if j.result->>'deliveryStatus'='sent' and j.result->>'deliveryProviderId' is distinct from p_provider then raise exception 'Review already submitted'; end if;
  update public.async_jobs set result=coalesce(result,'{}'::jsonb)||jsonb_build_object('deliveryStatus','sent','deliveryProviderId',p_provider) where id=j.id;
  update public.leads set raw_fields=coalesce(raw_fields,'{}'::jsonb)||jsonb_build_object('auditDeliveryStatus','sent','auditJobId',j.id,'auditDeliveryProviderId',p_provider,'auditReportReadyAt',coalesce(j.completed_at,now())) where id=l.id;
 else
  update public.leads set first_response_at=coalesce(first_response_at,p_accepted_at),last_follow_up_at=greatest(coalesce(last_follow_up_at,p_accepted_at),p_accepted_at),response_channel='email',response_owner=(m.provider_payload->>'actorId')::uuid,status=case when status='new' then 'contacted' else status end where id=l.id;
  update public.sales_tasks set status='completed',updated_at=now() where lead_id=l.id and task_type='new_lead_response' and status='open';
 end if;
 update public.sales_messages set status='sent',provider_name='resend',provider_message_id=p_provider,provider_mailbox=p_from,from_address=p_from,reply_to_address=p_reply_to,sent_at=p_accepted_at,provider_accepted_at=p_accepted_at,delivery_state=case when m.delivery_state in ('delivery_confirmed','bounced','complained','rejected','failed') then m.delivery_state else 'delivery_unconfirmed' end,error=case when m.delivery_state in ('bounced','complained','rejected','failed') then m.error else null end,updated_at=now() where id=m.id;
 return true;
end $$;
revoke all on function public.finish_customer_request_mail(uuid,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.finish_customer_request_mail(uuid,text,text,text,timestamptz) to service_role;
