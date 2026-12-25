-- Unified CRM action history. Service role can write/read; browser access remains server mediated.
create table if not exists public.prospect_activity_events (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.prospects(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  entity_type text not null default 'prospect' check (entity_type in ('prospect','sales_task','conversion')),
  entity_id uuid,
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 8192),
  created_at timestamptz not null default now()
);
create index if not exists prospect_activity_events_timeline_idx
  on public.prospect_activity_events(prospect_id,created_at desc);
create index if not exists prospect_activity_events_actor_idx
  on public.prospect_activity_events(actor_id,created_at desc);
alter table public.prospect_activity_events enable row level security;
revoke all on public.prospect_activity_events from public,anon,authenticated;
grant select,insert on public.prospect_activity_events to service_role;

create or replace function public.update_prospect_crm_fields(
  p_prospect_id uuid,
  p_actor_id uuid,
  p_expected_updated_at timestamptz,
  p_patch jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  before_row public.prospects%rowtype;
  after_row public.prospects%rowtype;
  changed_fields jsonb := '{}'::jsonb;
begin
  if p_patch is null or p_patch='{}'::jsonb or (p_patch - array['outreach_status','opportunity_level'])<>'{}'::jsonb then
    raise exception 'INVALID_PROSPECT_PATCH';
  end if;
  if p_patch ? 'outreach_status' and p_patch->>'outreach_status' not in
    ('not_started','queued','contacted','replied','call_booked','won','lost') then
    raise exception 'INVALID_OUTREACH_STATUS';
  end if;
  if p_patch ? 'opportunity_level' and p_patch->>'opportunity_level' not in ('low','medium','high') then
    raise exception 'INVALID_OPPORTUNITY_LEVEL';
  end if;
  perform 1 from public.profiles where id=p_actor_id and status='active'
    and (role='super_admin' or (role='platform_staff' and coalesce(to_jsonb(staff_permissions),'[]'::jsonb) @> '["sales"]'::jsonb));
  if not found then raise exception 'SALES_ACCESS_REQUIRED'; end if;

  select * into strict before_row from public.prospects where id=p_prospect_id for update;
  if p_expected_updated_at is not null and before_row.updated_at is distinct from p_expected_updated_at then
    raise exception 'PROSPECT_CHANGED_REFRESH';
  end if;
  if before_row.converted_business_id is not null and p_patch ? 'outreach_status' and p_patch->>'outreach_status'<>'won' then
    raise exception 'PROSPECT_ALREADY_CONVERTED';
  end if;

  update public.prospects set
    outreach_status=case when p_patch ? 'outreach_status' then p_patch->>'outreach_status' else outreach_status end,
    opportunity_level=case when p_patch ? 'opportunity_level' then p_patch->>'opportunity_level' else opportunity_level end,
    updated_at=now()
  where id=p_prospect_id returning * into after_row;

  if before_row.outreach_status is distinct from after_row.outreach_status then
    changed_fields=changed_fields||jsonb_build_object('outreach_status',jsonb_build_object('from',before_row.outreach_status,'to',after_row.outreach_status));
  end if;
  if before_row.opportunity_level is distinct from after_row.opportunity_level then
    changed_fields=changed_fields||jsonb_build_object('opportunity_level',jsonb_build_object('from',before_row.opportunity_level,'to',after_row.opportunity_level));
  end if;

  if changed_fields<>'{}'::jsonb then
    insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,details)
    values(p_prospect_id,p_actor_id,'prospect_fields_updated','prospect',changed_fields);
    if before_row.outreach_status is distinct from after_row.outreach_status then
      insert into public.deal_stage_events(prospect_id,from_stage,to_stage,event_type,metadata)
      values(p_prospect_id,before_row.outreach_status,after_row.outreach_status,'prospect_stage_changed',
        jsonb_build_object('actorId',p_actor_id,'source','prospect_explorer'));
    end if;
  end if;
  return jsonb_build_object('success',true,'prospect',to_jsonb(after_row));
end $$;
revoke all on function public.update_prospect_crm_fields(uuid,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.update_prospect_crm_fields(uuid,uuid,timestamptz,jsonb) to service_role;

-- Record task lifecycle changes even when they originate from another CRM action.
create or replace function public.audit_prospect_sales_task_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_text text;
  before_values jsonb;
  after_values jsonb;
begin
  if new.prospect_id is null then return new; end if;
  actor_text:=coalesce(new.metadata->>'actorId',auth.uid()::text);
  after_values:=jsonb_build_object('status',new.status,'due_at',new.due_at,'priority',new.priority,'notes',left(coalesce(new.notes,''),1000));
  if tg_op='INSERT' then
    insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,entity_id,details)
    values(new.prospect_id,case when actor_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}
    return new;
  end if;
  if old.status is not distinct from new.status
    and old.due_at is not distinct from new.due_at
    and old.priority is not distinct from new.priority
    and old.notes is not distinct from new.notes then return new; end if;
  before_values:=jsonb_build_object('status',old.status,'due_at',old.due_at,'priority',old.priority,'notes',left(coalesce(old.notes,''),1000));
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,entity_id,details)
  values(new.prospect_id,case when actor_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}
  return new;
end $$;
drop trigger if exists audit_prospect_sales_task_change on public.sales_tasks;
create trigger audit_prospect_sales_task_change
after insert or update on public.sales_tasks
for each row execute function public.audit_prospect_sales_task_change();

create or replace function public.audit_prospect_followup_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor_text text;
begin
  if old.next_follow_up_at is not distinct from new.next_follow_up_at then return new; end if;
  actor_text:=auth.uid()::text;
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,details)
  values(new.id,nullif(actor_text,'')::uuid,'prospect_followup_updated','prospect',
    jsonb_build_object(
      'before',jsonb_build_object('next_follow_up_at',old.next_follow_up_at),
      'after',jsonb_build_object('next_follow_up_at',new.next_follow_up_at)
    ));
  return new;
end $$;
drop trigger if exists audit_prospect_followup_change on public.prospects;
create trigger audit_prospect_followup_change
after update of next_follow_up_at on public.prospects
for each row execute function public.audit_prospect_followup_change();

create or replace function public.schedule_prospect_manual_followup(
  p_prospect_id uuid,
  p_actor_id uuid,
  p_task_id uuid,
  p_due_at timestamptz,
  p_note text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  prospect_before public.prospects%rowtype;
  prospect_after public.prospects%rowtype;
  task_row public.sales_tasks%rowtype;
  task_metadata jsonb;
  now_at timestamptz := now();
begin
  perform 1 from public.profiles where id=p_actor_id and status='active'
    and (role='super_admin' or (role='platform_staff' and coalesce(to_jsonb(staff_permissions),'[]'::jsonb) @> '["sales"]'::jsonb));
  if not found then raise exception 'SALES_ACCESS_REQUIRED'; end if;
  if p_note is not null and length(p_note)>1000 then raise exception 'INVALID_FOLLOWUP_NOTE'; end if;
  if p_due_at is not null and p_task_id is null then raise exception 'INVALID_FOLLOWUP_TASK_ID'; end if;

  select * into strict prospect_before from public.prospects where id=p_prospect_id for update;
  if prospect_before.outreach_exhausted_at is not null
    or prospect_before.converted_business_id is not null
    or prospect_before.outreach_status in ('won','lost') then
    raise exception 'PROSPECT_FOLLOWUP_BLOCKED';
  end if;

  update public.sales_tasks set
    status='dismissed',
    updated_at=now_at,
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('source','prospect_explorer','actorId',p_actor_id)
  where prospect_id=p_prospect_id and task_type='follow_up' and status='open';

  if p_due_at is not null then
    task_metadata=jsonb_build_object('source','prospect_explorer','actorId',p_actor_id);
    insert into public.sales_tasks as current_task(
      id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at
    ) values (
      p_task_id,p_prospect_id,'Follow up with '||prospect_before.name,'follow_up',
      'open','medium',p_due_at,nullif(p_note,''),task_metadata,now_at,now_at
    )
    on conflict(id) do update set
      status='open',
      priority='medium',
      due_at=excluded.due_at,
      notes=excluded.notes,
      metadata=coalesce(current_task.metadata,'{}'::jsonb)||excluded.metadata,
      updated_at=now_at
    returning * into task_row;
  end if;

  update public.prospects set next_follow_up_at=p_due_at,updated_at=now_at
    where id=p_prospect_id returning * into prospect_after;

  return jsonb_build_object(
    'prospect',to_jsonb(prospect_after),
    'task',case when p_due_at is null then null else to_jsonb(task_row) end
  );
end $$;
revoke all on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) to service_role;
 then actor_text::uuid else null end,'sales_task_created','sales_task',new.id,
      jsonb_build_object('taskType',new.task_type,'title',left(coalesce(new.title,''),160),'after',after_values));
    return new;
  end if;
  if old.status is not distinct from new.status
    and old.due_at is not distinct from new.due_at
    and old.priority is not distinct from new.priority
    and old.notes is not distinct from new.notes then return new; end if;
  before_values:=jsonb_build_object('status',old.status,'due_at',old.due_at,'priority',old.priority,'notes',old.notes);
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,entity_id,details)
  values(new.prospect_id,nullif(actor_text,'')::uuid,'sales_task_updated','sales_task',new.id,
    jsonb_build_object('taskType',new.task_type,'title',new.title,'before',before_values,'after',after_values));
  return new;
end $$;
drop trigger if exists audit_prospect_sales_task_change on public.sales_tasks;
create trigger audit_prospect_sales_task_change
after insert or update on public.sales_tasks
for each row execute function public.audit_prospect_sales_task_change();

create or replace function public.audit_prospect_followup_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor_text text;
begin
  if old.next_follow_up_at is not distinct from new.next_follow_up_at then return new; end if;
  actor_text:=auth.uid()::text;
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,details)
  values(new.id,nullif(actor_text,'')::uuid,'prospect_followup_updated','prospect',
    jsonb_build_object(
      'before',jsonb_build_object('next_follow_up_at',old.next_follow_up_at),
      'after',jsonb_build_object('next_follow_up_at',new.next_follow_up_at)
    ));
  return new;
end $$;
drop trigger if exists audit_prospect_followup_change on public.prospects;
create trigger audit_prospect_followup_change
after update of next_follow_up_at on public.prospects
for each row execute function public.audit_prospect_followup_change();

create or replace function public.schedule_prospect_manual_followup(
  p_prospect_id uuid,
  p_actor_id uuid,
  p_task_id uuid,
  p_due_at timestamptz,
  p_note text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  prospect_before public.prospects%rowtype;
  prospect_after public.prospects%rowtype;
  task_row public.sales_tasks%rowtype;
  task_metadata jsonb;
  now_at timestamptz := now();
begin
  perform 1 from public.profiles where id=p_actor_id and status='active'
    and (role='super_admin' or (role='platform_staff' and coalesce(to_jsonb(staff_permissions),'[]'::jsonb) @> '["sales"]'::jsonb));
  if not found then raise exception 'SALES_ACCESS_REQUIRED'; end if;
  if p_note is not null and length(p_note)>1000 then raise exception 'INVALID_FOLLOWUP_NOTE'; end if;
  if p_due_at is not null and p_task_id is null then raise exception 'INVALID_FOLLOWUP_TASK_ID'; end if;

  select * into strict prospect_before from public.prospects where id=p_prospect_id for update;
  if prospect_before.outreach_exhausted_at is not null
    or prospect_before.converted_business_id is not null
    or prospect_before.outreach_status in ('won','lost') then
    raise exception 'PROSPECT_FOLLOWUP_BLOCKED';
  end if;

  update public.sales_tasks set
    status='dismissed',
    updated_at=now_at,
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('source','prospect_explorer','actorId',p_actor_id)
  where prospect_id=p_prospect_id and task_type='follow_up' and status='open';

  if p_due_at is not null then
    task_metadata=jsonb_build_object('source','prospect_explorer','actorId',p_actor_id);
    insert into public.sales_tasks as current_task(
      id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at
    ) values (
      p_task_id,p_prospect_id,'Follow up with '||prospect_before.name,'follow_up',
      'open','medium',p_due_at,nullif(p_note,''),task_metadata,now_at,now_at
    )
    on conflict(id) do update set
      status='open',
      priority='medium',
      due_at=excluded.due_at,
      notes=excluded.notes,
      metadata=coalesce(current_task.metadata,'{}'::jsonb)||excluded.metadata,
      updated_at=now_at
    returning * into task_row;
  end if;

  update public.prospects set next_follow_up_at=p_due_at,updated_at=now_at
    where id=p_prospect_id returning * into prospect_after;

  return jsonb_build_object(
    'prospect',to_jsonb(prospect_after),
    'task',case when p_due_at is null then null else to_jsonb(task_row) end
  );
end $$;
revoke all on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) to service_role;
 then actor_text::uuid else null end,'sales_task_updated','sales_task',new.id,
    jsonb_build_object('taskType',new.task_type,'title',left(coalesce(new.title,''),160),'before',before_values,'after',after_values));
  return new;
end $$;
drop trigger if exists audit_prospect_sales_task_change on public.sales_tasks;
create trigger audit_prospect_sales_task_change
after insert or update on public.sales_tasks
for each row execute function public.audit_prospect_sales_task_change();

create or replace function public.audit_prospect_followup_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor_text text;
begin
  if old.next_follow_up_at is not distinct from new.next_follow_up_at then return new; end if;
  actor_text:=auth.uid()::text;
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,details)
  values(new.id,nullif(actor_text,'')::uuid,'prospect_followup_updated','prospect',
    jsonb_build_object(
      'before',jsonb_build_object('next_follow_up_at',old.next_follow_up_at),
      'after',jsonb_build_object('next_follow_up_at',new.next_follow_up_at)
    ));
  return new;
end $$;
drop trigger if exists audit_prospect_followup_change on public.prospects;
create trigger audit_prospect_followup_change
after update of next_follow_up_at on public.prospects
for each row execute function public.audit_prospect_followup_change();

create or replace function public.schedule_prospect_manual_followup(
  p_prospect_id uuid,
  p_actor_id uuid,
  p_task_id uuid,
  p_due_at timestamptz,
  p_note text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  prospect_before public.prospects%rowtype;
  prospect_after public.prospects%rowtype;
  task_row public.sales_tasks%rowtype;
  task_metadata jsonb;
  now_at timestamptz := now();
begin
  perform 1 from public.profiles where id=p_actor_id and status='active'
    and (role='super_admin' or (role='platform_staff' and coalesce(to_jsonb(staff_permissions),'[]'::jsonb) @> '["sales"]'::jsonb));
  if not found then raise exception 'SALES_ACCESS_REQUIRED'; end if;
  if p_note is not null and length(p_note)>1000 then raise exception 'INVALID_FOLLOWUP_NOTE'; end if;
  if p_due_at is not null and p_task_id is null then raise exception 'INVALID_FOLLOWUP_TASK_ID'; end if;

  select * into strict prospect_before from public.prospects where id=p_prospect_id for update;
  if prospect_before.outreach_exhausted_at is not null
    or prospect_before.converted_business_id is not null
    or prospect_before.outreach_status in ('won','lost') then
    raise exception 'PROSPECT_FOLLOWUP_BLOCKED';
  end if;

  update public.sales_tasks set
    status='dismissed',
    updated_at=now_at,
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('source','prospect_explorer','actorId',p_actor_id)
  where prospect_id=p_prospect_id and task_type='follow_up' and status='open';

  if p_due_at is not null then
    task_metadata=jsonb_build_object('source','prospect_explorer','actorId',p_actor_id);
    insert into public.sales_tasks as current_task(
      id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at
    ) values (
      p_task_id,p_prospect_id,'Follow up with '||prospect_before.name,'follow_up',
      'open','medium',p_due_at,nullif(p_note,''),task_metadata,now_at,now_at
    )
    on conflict(id) do update set
      status='open',
      priority='medium',
      due_at=excluded.due_at,
      notes=excluded.notes,
      metadata=coalesce(current_task.metadata,'{}'::jsonb)||excluded.metadata,
      updated_at=now_at
    returning * into task_row;
  end if;

  update public.prospects set next_follow_up_at=p_due_at,updated_at=now_at
    where id=p_prospect_id returning * into prospect_after;

  return jsonb_build_object(
    'prospect',to_jsonb(prospect_after),
    'task',case when p_due_at is null then null else to_jsonb(task_row) end
  );
end $$;
revoke all on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) to service_role;
 then actor_text::uuid else null end,'sales_task_created','sales_task',new.id,
      jsonb_build_object('taskType',new.task_type,'title',left(coalesce(new.title,''),160),'after',after_values));
    return new;
  end if;
  if old.status is not distinct from new.status
    and old.due_at is not distinct from new.due_at
    and old.priority is not distinct from new.priority
    and old.notes is not distinct from new.notes then return new; end if;
  before_values:=jsonb_build_object('status',old.status,'due_at',old.due_at,'priority',old.priority,'notes',old.notes);
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,entity_id,details)
  values(new.prospect_id,nullif(actor_text,'')::uuid,'sales_task_updated','sales_task',new.id,
    jsonb_build_object('taskType',new.task_type,'title',new.title,'before',before_values,'after',after_values));
  return new;
end $$;
drop trigger if exists audit_prospect_sales_task_change on public.sales_tasks;
create trigger audit_prospect_sales_task_change
after insert or update on public.sales_tasks
for each row execute function public.audit_prospect_sales_task_change();

create or replace function public.audit_prospect_followup_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor_text text;
begin
  if old.next_follow_up_at is not distinct from new.next_follow_up_at then return new; end if;
  actor_text:=auth.uid()::text;
  insert into public.prospect_activity_events(prospect_id,actor_id,event_type,entity_type,details)
  values(new.id,nullif(actor_text,'')::uuid,'prospect_followup_updated','prospect',
    jsonb_build_object(
      'before',jsonb_build_object('next_follow_up_at',old.next_follow_up_at),
      'after',jsonb_build_object('next_follow_up_at',new.next_follow_up_at)
    ));
  return new;
end $$;
drop trigger if exists audit_prospect_followup_change on public.prospects;
create trigger audit_prospect_followup_change
after update of next_follow_up_at on public.prospects
for each row execute function public.audit_prospect_followup_change();

create or replace function public.schedule_prospect_manual_followup(
  p_prospect_id uuid,
  p_actor_id uuid,
  p_task_id uuid,
  p_due_at timestamptz,
  p_note text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  prospect_before public.prospects%rowtype;
  prospect_after public.prospects%rowtype;
  task_row public.sales_tasks%rowtype;
  task_metadata jsonb;
  now_at timestamptz := now();
begin
  perform 1 from public.profiles where id=p_actor_id and status='active'
    and (role='super_admin' or (role='platform_staff' and coalesce(to_jsonb(staff_permissions),'[]'::jsonb) @> '["sales"]'::jsonb));
  if not found then raise exception 'SALES_ACCESS_REQUIRED'; end if;
  if p_note is not null and length(p_note)>1000 then raise exception 'INVALID_FOLLOWUP_NOTE'; end if;
  if p_due_at is not null and p_task_id is null then raise exception 'INVALID_FOLLOWUP_TASK_ID'; end if;

  select * into strict prospect_before from public.prospects where id=p_prospect_id for update;
  if prospect_before.outreach_exhausted_at is not null
    or prospect_before.converted_business_id is not null
    or prospect_before.outreach_status in ('won','lost') then
    raise exception 'PROSPECT_FOLLOWUP_BLOCKED';
  end if;

  update public.sales_tasks set
    status='dismissed',
    updated_at=now_at,
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('source','prospect_explorer','actorId',p_actor_id)
  where prospect_id=p_prospect_id and task_type='follow_up' and status='open';

  if p_due_at is not null then
    task_metadata=jsonb_build_object('source','prospect_explorer','actorId',p_actor_id);
    insert into public.sales_tasks as current_task(
      id,prospect_id,title,task_type,status,priority,due_at,notes,metadata,created_at,updated_at
    ) values (
      p_task_id,p_prospect_id,'Follow up with '||prospect_before.name,'follow_up',
      'open','medium',p_due_at,nullif(p_note,''),task_metadata,now_at,now_at
    )
    on conflict(id) do update set
      status='open',
      priority='medium',
      due_at=excluded.due_at,
      notes=excluded.notes,
      metadata=coalesce(current_task.metadata,'{}'::jsonb)||excluded.metadata,
      updated_at=now_at
    returning * into task_row;
  end if;

  update public.prospects set next_follow_up_at=p_due_at,updated_at=now_at
    where id=p_prospect_id returning * into prospect_after;

  return jsonb_build_object(
    'prospect',to_jsonb(prospect_after),
    'task',case when p_due_at is null then null else to_jsonb(task_row) end
  );
end $$;
revoke all on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.schedule_prospect_manual_followup(uuid,uuid,uuid,timestamptz,text) to service_role;
