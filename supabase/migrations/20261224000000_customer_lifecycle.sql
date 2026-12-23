create or replace function public.accept_generated_handoff(p_business uuid, p_website uuid, p_payload jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare project public.projects%rowtype; site public.websites%rowtype; stage text; reason text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_business::text, 0));
  select * into strict site from public.websites where id=p_website and business_id=p_business;
  select * into project from public.projects
    where business_id=p_business and type='waas' and (website_id=p_website or
      (website_id is null and status in ('pending','awaiting_onboarding','new_customer','onboarding_incomplete','ready_for_build')))
    order by (website_id=p_website) desc nulls last, created_at desc limit 1 for update;
  if (project.brief_ready_at is not null and (project.status <> 'ready_for_build' or project.delivery_exception is null)) or (project.id is not null and project.status not in
    ('pending','awaiting_onboarding','new_customer','onboarding_incomplete','ready_for_build','discovery','design')) then return project.status; end if;
  if coalesce(site.seo#>>'{buttonHealth,criticalBroken}','0') ~ '^[1-9][0-9]*$' then
    stage := 'ready_for_build'; reason := 'Repair the critical enquiry route identified by automated QA.';
    elsif exists (
      select 1
      from jsonb_array_elements(
        case when jsonb_typeof(to_jsonb(site.pages))='array'
          then to_jsonb(site.pages) else '[]'::jsonb end
      ) as page(value)
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(page.value->'sections')='array'
          then page.value->'sections' else '[]'::jsonb end
      ) as section(value)
    )
    then stage := 'internal_review';
    else stage := 'ready_for_build'; reason := 'No generated page sections available. Inspect the draft before review.'; end if;
  if project.id is null then
    insert into public.projects (business_id,website_id,title,type,status,priority,package_name,
      target_launch_date,admin_notes,delivery_plan,brief_ready_at,delivery_exception)
    values (p_business,p_website,p_payload->>'title','waas',stage,'medium',p_payload->>'plan',
      (p_payload->>'launch')::date,p_payload->>'notes',p_payload->>'slug',now(),reason) returning id into project.id;
  else
    update public.projects set website_id=p_website,title=p_payload->>'title',status=stage,
      package_name=p_payload->>'plan',target_launch_date=(p_payload->>'launch')::date,
      admin_notes=concat_ws(E'\n',admin_notes,p_payload->>'notes'),delivery_plan=p_payload->>'slug',
      brief_ready_at=coalesce(brief_ready_at,now()),delivery_exception=reason,updated_at=now() where id=project.id;
  end if;
  insert into public.delivery_work_totals(project_id,category,minutes)
  select project.id,metric,round(raw_ms::numeric/60000,4) from
  (values ('generation',site.seo#>>'{buildTiming,generationMs}'), ('automated_qa',site.seo#>>'{buildTiming,qaMs}')) t(metric,raw_ms)
  where raw_ms ~ '^[0-9]{1,9}$' on conflict(project_id,category) do nothing;
  return stage;
end $$;
revoke all on function public.accept_generated_handoff(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.accept_generated_handoff(uuid,uuid,jsonb) to service_role;

-- Bind each paid order once. Never match a different site's project by customer alone.
alter table public.projects add column if not exists studio_checkout_key text;
create unique index if not exists studio_checkout_once on public.projects(studio_checkout_key) where studio_checkout_key is not null;
create or replace function public.studio_delivery_project(payload jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.projects; existing uuid; source_id text;
begin
 p:=jsonb_populate_record(null::public.projects,payload);
 perform pg_advisory_xact_lock(hashtextextended(p.business_id::text,0));
 select id into existing from public.projects where business_id=p.business_id and
 (creation_key=p.creation_key or studio_checkout_key=p.creation_key) limit 1 for update;
 if existing is not null then return existing;end if;
 if p.creation_key like 'paid:%' then
   update public.businesses set lifecycle_stage='onboarding',lifecycle_stage_changed_at=now(),onboarding_started_at=now()
    where id=p.business_id and onboarding_started_at is null and onboarding_completed_at is null and launched_at is null;
   insert into public.business_lifecycle_events(business_id,to_stage,from_stage,reason,metadata)
    values(p.business_id,'onboarding','checkout','Stripe checkout confirmed',jsonb_build_object('stripeSessionId',payload->>'session_id','productSlug',p.delivery_plan));
   if nullif(payload->>'promotion_id','') is not null then
     update public.commercial_promotions set usage_count=coalesce(usage_count,0)+1,updated_at=now() where id::text=payload->>'promotion_id';
   end if;
   select onboarding_steps#>>'{sourceProspect,id}' into source_id from public.businesses where id=p.business_id;
   update public.projects set studio_checkout_key=p.creation_key,delivery_plan=p.delivery_plan,pilot_intake=p.pilot_intake
   where business_id=p.business_id and creation_key='prospect-conversion:'||source_id
     and type='waas' and studio_checkout_key is null returning id into existing;
   if existing is not null then return existing;end if;
 elsif p.creation_key not like 'prospect-conversion:%' or p.creation_key is null then raise exception 'Invalid project key';
 end if;
 insert into public.projects(id,business_id,type,title,package_name,status,priority,creation_key,delivery_plan,pilot_intake,admin_notes,delivery_checklist)
 values(coalesce(p.id,gen_random_uuid()),p.business_id,'waas',p.title,p.package_name,p.status,p.priority,p.creation_key,p.delivery_plan,coalesce(p.pilot_intake,false),p.admin_notes,coalesce(p.delivery_checklist,'[]'))
 returning id into existing;
 return existing;
end $$;

create or replace function public.recover_local_design_jobs() returns integer
language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 with stale as (
 select id from public.async_jobs where execution_policy='local_only' and status='processing'
 and job_type='website_audit' and business_id is null and locked_by like 'local-ops-v2-%'
 and payload @> '{"outreachAssetKind":"design","explicitPreviewInstruction":true}'::jsonb
 and locked_at<now()-interval '30 minutes'
 order by locked_at limit 25 for update skip locked)
 update public.async_jobs j set status=case when attempts>=max_attempts then 'failed' else 'queued' end,
 locked_at=null,locked_by=null,run_after=now(),updated_at=now(),last_error='Local preview worker lease expired'
 from stale where j.id=stale.id;
 get diagnostics n=row_count;return n;
end $$;

create or replace function public.attach_local_preview(job uuid,worker text,attempt integer,prospect uuid,link text,previous_link text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.async_jobs where id=job and locked_by=worker and attempts=attempt and status='processing'
 and execution_policy='local_only' and payload->>'prospectId'=prospect::text
 and payload @> '{"outreachAssetKind":"design","explicitPreviewInstruction":true}' for update;
 if not found then return false;end if;
 update public.prospects set design_preview_url=link,preview_generated_at=now()
 where id=prospect and deleted_at is null and archived_at is null and converted_business_id is null and outreach_exhausted_at is null
 and (design_preview_url is not distinct from previous_link or design_preview_url=link)
 and exists(select 1 from public.leads where preview_id='sales-auto-'||job::text and source='sales_preview'
 and raw_fields->>'shareablePreviewUrl'=link and raw_fields->>'previewShareRevokedAt' is null);
 return found;
end $$;
revoke all on function public.studio_delivery_project(jsonb),public.recover_local_design_jobs(),public.attach_local_preview(uuid,text,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function public.studio_delivery_project(jsonb),public.recover_local_design_jobs(),public.attach_local_preview(uuid,text,integer,uuid,text,text) to service_role;

-- Keep multi-site facts distinct: one customer, all live sites, latest delivery, all outstanding tasks.
create or replace view public.studio_customer_lifecycle with (security_invoker=true) as
select b.id,b.name,b.automation_mode,b.lifecycle_stage,b.subscription_status,b.status,b.onboarding_started_at,
 coalesce(b.onboarding_completed_at,o.completed) as onboarded_at,
 pr.status as delivery,pr.id as project_id,pr.updated_at as delivery_at,
 ap.pending,ap.overdue,ap.latest_response,ap.approval_status,
 sites.live,sites.last_published,t.open_issues,t.latest_ticket,
 e.last_enquiry,r.renewal, b.customer_health_calculated_at
from public.businesses b
left join lateral (select max(updated_at) completed from public.onboarding_sessions where business_id=b.id and status='Completed') o on true
left join lateral (select id,status,updated_at from public.projects where business_id=b.id and type='waas' order by updated_at desc nulls last,id limit 1) pr on true
left join lateral (select count(*) filter(where status='pending') pending,
 count(*) filter(where status='pending' and requested_at<now()-interval '7 days') overdue,max(responded_at) latest_response,
 (array_agg(status order by requested_at desc,id))[1] approval_status from public.customer_approvals where business_id=b.id) ap on true
left join lateral (select count(*) live,max(updated_at) last_published from public.websites where business_id=b.id and status='published' and archived_at is null) sites on true
left join lateral (select count(*) open_issues,max(updated_at) latest_ticket from public.support_tickets where business_id=b.id and lower(status) not in ('closed','resolved','cancelled','canceled')) t on true
left join lateral (select max(created_at) last_enquiry from public.leads where business_id=b.id and source is distinct from 'sales_preview') e on true
left join lateral (select min(s.minimum_term_end_date) renewal from public.user_subscriptions s join public.profiles u on u.id=s.user_id
 where u.business_id=b.id and s.status in ('active','trialing','past_due') and not coalesce(s.cancel_at_period_end,false)
 and coalesce(s.renewal_state,'') not in ('cancelled','canceled','cancellation_requested','cancellation_scheduled')
 and s.minimum_term_end_date>=current_date and s.minimum_term_end_date<=current_date+60) r on true
where (b.owner_id is not null or b.onboarding_steps ? 'sourceProspect' or exists (select 1 from public.prospects where converted_business_id=b.id))
 and not exists(select 1 from public.leads where business_id=b.id and source='sales_preview' and raw_fields->>'internalSalesPreview'='true' and b.owner_id is null);
revoke all on public.studio_customer_lifecycle from public,anon,authenticated;
grant select on public.studio_customer_lifecycle to service_role;

-- Provider IDs must agree in both directions. Never infer delivery from acceptance alone.
create or replace function public.reconcile_verified_deliveries() returns integer
language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 with evidence as (
 select m.id,min(e.occurred_at) delivered from public.sales_messages m
 join public.sales_email_provider_events e on e.message_id=m.id and e.provider_message_id=m.provider_message_id
 where m.direction='outbound' and m.status='sent' and m.delivery_state in ('provider_accepted','unknown','delivery_unconfirmed')
 and e.event_type='email.delivered' and e.occurred_at is not null and m.bounced_at is null and m.complained_at is null
 and (e.prospect_id is null or e.prospect_id=m.prospect_id) and (e.lead_id is null or e.lead_id=m.lead_id)
 and not exists(select from public.sales_messages other where other.id<>m.id and other.provider_message_id=m.provider_message_id)
 and not exists(select from public.sales_email_provider_events bad where bad.provider_message_id=m.provider_message_id
 and bad.event_type in ('email.bounced','email.complained','email.failed','email.suppressed'))
 group by m.id)
 update public.sales_messages m set delivery_state='delivery_confirmed',delivery_confirmed_at=coalesce(m.delivery_confirmed_at,e.delivered),updated_at=now()
 from evidence e where m.id=e.id and m.delivery_state in ('provider_accepted','unknown','delivery_unconfirmed') and m.bounced_at is null and m.complained_at is null;
 get diagnostics n=row_count;return n;
end $$;
revoke all on function public.reconcile_verified_deliveries() from public,anon,authenticated;
grant execute on function public.reconcile_verified_deliveries() to service_role;

alter table public.projects add column if not exists studio_intake_at timestamptz;
create or replace function public.finish_studio_intake(customer uuid,site uuid,step_label text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare delivery uuid; session_id uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(customer::text,0));
 select id into strict delivery from public.projects where business_id=customer and website_id=site and type='waas'
 order by created_at desc limit 1 for update;
 update public.projects set studio_intake_at=now() where id=delivery and studio_intake_at is null;
 if not found then return false;end if;
 select id into session_id from public.onboarding_sessions where business_id=customer order by created_at desc limit 1 for update;
 if session_id is null then
 insert into public.onboarding_sessions(business_id,current_step,status,progress) values(customer,step_label,'Completed',100);
 else
 update public.onboarding_sessions set current_step=step_label,status='Completed',progress=100,updated_at=now()
 where id=session_id and status is distinct from 'Completed';
 end if;
 update public.businesses set onboarding_completed_at=now() where id=customer and onboarding_completed_at is null;
 return true;
end $$;
revoke all on function public.finish_studio_intake(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.finish_studio_intake(uuid,uuid,text) to service_role;
