-- Never grant the browser direct access to CRM comparisons or merge writes.
create table if not exists public.studio_prospect_merges(
 duplicate_id uuid primary key references public.prospects(id),
 retained_id uuid not null references public.prospects(id),
 actor_id uuid not null references public.profiles(id),
 matched_on text not null, merged_at timestamptz not null default now(),
 check(duplicate_id<>retained_id)
);
alter table public.studio_prospect_merges enable row level security;
revoke all on public.studio_prospect_merges from public,anon,authenticated;
grant select,insert on public.studio_prospect_merges to service_role;

create or replace view public.studio_duplicate_candidates with (security_invoker=true) as
with active as (
 select p.*,lower(nullif(trim(contact_email),'')) email_key,
 nullif(split_part(regexp_replace(lower(trim(domain)),'^(https?://)?(www\.)?','','i'),'/',1),'') host_key,
 lower(nullif(regexp_replace(trim(name),'[[:space:]]+',' ','g'),'')) name_key,
 md5(to_jsonb(p)::text) revision
 from public.prospects p where deleted_at is null and archived_at is null and converted_business_id is null
), pairs as (
 select a.id keeper,b.id duplicate,a.revision||b.revision revision,
 case when a.email_key=b.email_key then 'email' when a.host_key=b.host_key then 'domain' else 'name and location' end reason,
 a.name keeper_name,b.name duplicate_name,a.contact_email keeper_email,b.contact_email duplicate_email,
 a.domain keeper_domain,b.domain duplicate_domain,a.outreach_status keeper_stage,b.outreach_status duplicate_stage,
 (a.name_key=b.name_key and (a.email_key=b.email_key or (a.host_key=b.host_key and a.host_key like '%.%' and a.email_key is null and b.email_key is null))
 and (a.host_key is null or b.host_key is null or a.host_key=b.host_key)
 and a.created_by is not distinct from b.created_by and a.assigned_to is not distinct from b.assigned_to
 and b.status='new' and b.outreach_status='not_started' and b.next_follow_up_at is null
 and b.marketing_consent is not true and b.preview_url is null and b.audit_report_url is null and b.design_preview_url is null
 and not exists(select 1 from public.sales_messages where prospect_id=b.id)
 and not exists(select 1 from public.sales_tasks where prospect_id=b.id)
 and not exists(select 1 from public.sales_call_bookings where prospect_id=b.id)
 and not exists(select 1 from public.proposals where prospect_id=b.id)
 and not exists(select 1 from public.audit_reports where prospect_id=b.id)
 and not exists(select 1 from public.deal_stage_events where prospect_id=b.id)
 and not exists(select 1 from public.studio_prospect_merges where retained_id=b.id)
 and not exists(select 1 from public.leads where raw_fields->>'prospectId'=b.id::text)
 and not exists(select 1 from public.async_jobs where payload->>'prospectId'=b.id::text and status in ('queued','processing'))
 ) eligible
 from active a join active b on a.id<>b.id and
 (a.email_key=b.email_key or a.host_key=b.host_key or (a.name_key=b.name_key and lower(nullif(trim(a.location),''))=lower(trim(b.location))))
)
select * from pairs;
revoke all on public.studio_duplicate_candidates from public,anon,authenticated;
grant select on public.studio_duplicate_candidates to service_role;

create or replace function public.studio_merge_prospects(keep_id uuid, remove_id uuid, actor uuid, expected text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare match_reason text;
begin
 if not exists(select from public.profiles where id=actor and role='super_admin' and status='active') then raise exception 'Access denied';end if;
 perform 1 from public.prospects where id in (keep_id,remove_id) order by id for update;
 select reason into strict match_reason from public.studio_duplicate_candidates
 where keeper=keep_id and duplicate=remove_id and eligible and revision=expected;
 insert into public.studio_prospect_merges(duplicate_id,retained_id,actor_id,matched_on) values(remove_id,keep_id,actor,match_reason);
 -- Keep original contacts, lawful basis and suppression history on their respective records.
 update public.prospects p set industry=coalesce(nullif(trim(p.industry),''),d.industry),
 location=coalesce(nullif(trim(p.location),''),d.location),
 notes=case when nullif(trim(d.notes),'') is null or d.notes=p.notes then p.notes
 else concat_ws(E'\n',p.notes,'Merged duplicate '||remove_id::text||' — '||d.notes) end,updated_at=now()
 from public.prospects d where p.id=keep_id and d.id=remove_id;
 update public.prospects set archived_at=now(),archived_by=actor,deleted_at=now(),deleted_by=actor,
 deletion_reason='Duplicate merged into '||keep_id::text,updated_at=now() where id=remove_id;
 return keep_id;
end $$;
revoke all on function public.studio_merge_prospects(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.studio_merge_prospects(uuid,uuid,uuid,text) to service_role;

-- A visitor enquiry is not evidence that the customer engaged.
create or replace view public.studio_engagement with (security_invoker=true) as
 select c.*,approval.approved_or_revised_at,conversation.customer_message_at
 from public.studio_customer_lifecycle c
 left join lateral (select max(a.responded_at) approved_or_revised_at
   from public.customer_approvals a join public.profiles p on p.id=a.responded_by and p.business_id=a.business_id
   where a.business_id=c.id and p.role in ('client','business_admin') and a.status in ('approved','changes_requested') and a.responded_at<=now()) approval on true
 left join lateral (select max(m.created_at) customer_message_at
   from public.support_tickets t join public.support_messages m on m.ticket_id=t.id
   join public.profiles p on p.id=m.sender_id and p.business_id=t.business_id
   where t.business_id=c.id and p.role in ('client','business_admin') and m.created_at<=now()) conversation on true;
revoke all on public.studio_engagement from public,anon,authenticated;
grant select on public.studio_engagement to service_role;
