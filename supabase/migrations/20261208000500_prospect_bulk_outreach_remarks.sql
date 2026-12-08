-- Operator batch outcomes are separate from provider delivery truth and research notes.
alter table public.prospects
  add column if not exists outreach_last_bulk_remark text,
  add column if not exists outreach_last_bulk_status text,
  add column if not exists outreach_last_bulk_remark_at timestamptz;
comment on column public.prospects.outreach_last_bulk_remark is 'Latest operator bulk outcome remark; not a provider receipt or consent record.';
comment on column public.prospects.outreach_last_bulk_status is 'Operator batch result, separate from actual outreach status.';
