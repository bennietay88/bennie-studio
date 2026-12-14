-- Additive, service-only daily Studio aggregates. No contacts or raw events.
begin;
create table if not exists public.studio_monetisation_daily (
  day date primary key,
  generated_at timestamptz not null,
  counts jsonb not null check (jsonb_typeof(counts) = 'object' and octet_length(counts::text) <= 16000),
  created_at timestamptz not null default now(),
  constraint studio_monetisation_day_matches_timestamp check (day = (generated_at at time zone 'Asia/Kuala_Lumpur')::date)
);
alter table public.studio_monetisation_daily enable row level security;
revoke all on table public.studio_monetisation_daily from public, anon, authenticated, service_role;
grant select, insert on table public.studio_monetisation_daily to service_role;

-- Draft only; the existing CRM UI controls activation and message approval.
insert into public.outreach_sequences(id,name,audience_type,channel,status,requires_first_step_approval,settings)
values ('c4a71282-cc29-44de-b4f5-ae2ea14c067b','Studio permission-based resource nurture','inbound','email','draft',true,'{"studioPermissionNurture":true}'::jsonb)
on conflict do nothing;
insert into public.outreach_sequence_steps(sequence_id,step_order,delay_hours,channel,subject_template,body_template,requires_approval,stop_on_reply)
select s.id,v.step_order,v.delay_hours,'email',v.subject_template,v.body_template,true,true
from public.outreach_sequences s
cross join (values
(1,0,'Your website planning checklist',$body$Hello {{first_name}},

Here is a practical website planning checklist: clarify the main service, identify who needs it, organise your proof and make the next enquiry step easy to find on mobile. Start with the page your customers use most.

Bennie Studio$body$),
(2,72,'A useful website review exercise',$body$Hello {{first_name}},

Review your site on a phone. Can a visitor understand your service, locate your contact details and complete an enquiry without guessing? Note one improvement and prioritise it before adding more features.

Bennie Studio$body$),
(3,96,'Planning your next website improvement',$body$Hello {{first_name}},

If a redesign or improvement is already on your agenda, list your goals, current limitations, budget and preferred launch date. We can discuss a scoped proposal if you would like one. Reply only if useful to you.

Bennie Studio$body$)
) v(step_order,delay_hours,subject_template,body_template)
where s.id='c4a71282-cc29-44de-b4f5-ae2ea14c067b' and s.status='draft' and s.settings->>'studioPermissionNurture'='true'
on conflict (sequence_id,step_order) do nothing;

-- Append-only owner work log, distinct from CRM outcomes and revenue evidence.
create table if not exists public.studio_daily_work_log (
 id uuid primary key default gen_random_uuid(),
 day date not null,
 action_key text not null check (char_length(action_key) between 1 and 100),
 outcome text not null check (outcome in ('completed','blocked','reviewed')),
 note text not null check (char_length(note) between 10 and 700),
 actor_id uuid not null,
 recorded_at timestamptz not null default now(),
 constraint studio_daily_work_day check (day=(recorded_at at time zone 'Asia/Kuala_Lumpur')::date)
);
alter table public.studio_daily_work_log enable row level security;
revoke all on table public.studio_daily_work_log from public,anon,authenticated,service_role;
grant select,insert on table public.studio_daily_work_log to service_role;
create index if not exists studio_daily_work_log_day_idx on public.studio_daily_work_log(day,recorded_at desc,id desc);

commit;
