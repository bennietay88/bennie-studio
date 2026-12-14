-- Additive rollout; existing A/B experiments remain two-arm.
begin;
alter table public.outreach_experiments add column if not exists variant_c jsonb;
alter table public.outreach_experiments drop constraint if exists outreach_experiments_distinct_c;
alter table public.outreach_experiments add constraint outreach_experiments_distinct_c check (variant_c is null or (jsonb_typeof(variant_c)='object' and variant_c is distinct from variant_a and variant_c is distinct from variant_b));
alter table public.outreach_experiment_assignments drop constraint if exists outreach_experiment_assignments_variant_check;
alter table public.outreach_experiment_assignments add constraint outreach_experiment_assignments_variant_check check (variant in ('A','B','C'));
alter table public.sales_messages drop constraint if exists sales_messages_outreach_experiment_variant_check;
alter table public.sales_messages add constraint sales_messages_outreach_experiment_variant_check check (outreach_experiment_variant in ('A','B','C'));
create index if not exists sales_messages_local_auto_due_idx on public.sales_messages(scheduled_at,id) where status='queued' and provider_payload @> '{"localAutoFollowUp":true}'::jsonb;
commit;
