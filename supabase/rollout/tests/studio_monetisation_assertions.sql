do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.studio_monetisation_daily'::regclass) then raise exception 'missing RLS'; end if;
 if has_table_privilege('anon','public.studio_monetisation_daily','SELECT') or has_table_privilege('authenticated','public.studio_monetisation_daily','SELECT') or has_table_privilege('authenticated','public.studio_monetisation_daily','INSERT') then raise exception 'client access'; end if;
 if not has_table_privilege('service_role','public.studio_monetisation_daily','SELECT') or not has_table_privilege('service_role','public.studio_monetisation_daily','INSERT') or has_table_privilege('service_role','public.studio_monetisation_daily','UPDATE') or has_table_privilege('service_role','public.studio_monetisation_daily','DELETE') then raise exception 'service grants'; end if;
 if (select count(*) from public.outreach_sequences where id='c4a71282-cc29-44de-b4f5-ae2ea14c067b' and status='draft' and settings->>'studioPermissionNurture'='true' and requires_first_step_approval)<>1 then raise exception 'nurture draft not safely seeded'; end if;
 if (select count(*) from public.outreach_sequence_steps where sequence_id='c4a71282-cc29-44de-b4f5-ae2ea14c067b' and requires_approval and stop_on_reply)<>3 then raise exception 'three approval-only nurture steps required'; end if;
 if (select array_agg(delay_hours order by step_order) from public.outreach_sequence_steps where sequence_id='c4a71282-cc29-44de-b4f5-ae2ea14c067b')<>array[0,72,96] then raise exception 'nurture cadence mismatch'; end if;
end $$;
insert into public.studio_monetisation_daily(day,generated_at,counts) values ('2026-12-15','2026-12-14 16:01:00+00','{"pageViews":1}');
insert into public.studio_monetisation_daily(day,generated_at,counts) values ('2026-12-15','2026-12-14 17:01:00+00','{"pageViews":2}') on conflict(day) do nothing;
do $$ begin
 if (select counts->>'pageViews' from public.studio_monetisation_daily where day='2026-12-15')<>'1' then raise exception 'first snapshot not preserved'; end if;
 begin
  insert into public.studio_monetisation_daily(day,generated_at,counts) values ('2026-12-14','2026-12-14 16:01:00+00','{}');
  raise exception 'invalid Malaysia date accepted';
 exception when check_violation then null; end;
end $$;

do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.studio_daily_work_log'::regclass) then raise exception 'work log RLS missing'; end if;
 if has_table_privilege('anon','public.studio_daily_work_log','SELECT') or has_table_privilege('authenticated','public.studio_daily_work_log','SELECT') or has_table_privilege('authenticated','public.studio_daily_work_log','INSERT') then raise exception 'work log client access'; end if;
 if not has_table_privilege('service_role','public.studio_daily_work_log','SELECT') or not has_table_privilege('service_role','public.studio_daily_work_log','INSERT') or has_table_privilege('service_role','public.studio_daily_work_log','UPDATE') or has_table_privilege('service_role','public.studio_daily_work_log','DELETE') then raise exception 'work log grants'; end if;
end $$;
insert into public.studio_daily_work_log(day,action_key,outcome,note,actor_id,recorded_at) values ('2026-12-15','qualify','blocked','Review requires verified evidence','00000000-0000-4000-8000-000000000001','2026-12-14 16:01:00+00');
insert into public.studio_daily_work_log(day,action_key,outcome,note,actor_id,recorded_at) values ('2026-12-15','qualify','completed','Reviewed five actual records','00000000-0000-4000-8000-000000000001','2026-12-14 17:01:00+00');
do $$ begin
 if (select count(*) from public.studio_daily_work_log where action_key='qualify')<>2 then raise exception 'outcome history lost'; end if;
 begin
  insert into public.studio_daily_work_log(day,action_key,outcome,note,actor_id,recorded_at) values ('2026-12-14','qualify','completed','Reviewed five actual records','00000000-0000-4000-8000-000000000001','2026-12-14 17:01:00+00');
  raise exception 'invalid Malaysia date accepted';
 exception when check_violation then null; end;
end $$;
