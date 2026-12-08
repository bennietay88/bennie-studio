begin;
create table public.portfolio_cms_records (
 kind text not null check (kind in ('settings','portfolio','testimonials','demo','insights','niches','example-pages','locations')),
 record_id text not null check (record_id ~ '^[a-z0-9][a-z0-9_-]{0,119}$'),
 data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<=100000),
 revision bigint not null default 1 check (revision>0),
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(kind,record_id)
);
alter table public.portfolio_cms_records enable row level security;
revoke all on public.portfolio_cms_records from public, anon, authenticated;
grant select,insert,update on public.portfolio_cms_records to service_role;
create table public.portfolio_cms_revisions (
 kind text not null, record_id text not null, revision bigint not null,
 data jsonb not null, updated_at timestamptz not null, updated_by uuid,
 primary key(kind,record_id,revision)
);
alter table public.portfolio_cms_revisions enable row level security;
revoke all on public.portfolio_cms_revisions from public, anon, authenticated;
grant select,insert on public.portfolio_cms_revisions to service_role;
insert into public.portfolio_cms_records(kind,record_id,data) values
('settings','global','{"showBuiltInWork":true}'::jsonb),
('demo','renovation-consultation-funnel','{"visible":true,"displayOrder":0,"featured":true}'::jsonb),
('demo','professional-service-consultation-funnel','{"visible":true,"displayOrder":10,"featured":false}'::jsonb),
('demo','clinic-booking-funnel','{"visible":true,"displayOrder":20,"featured":false}'::jsonb),
('demo','citrine-neighbourhood-cafe','{"visible":true,"displayOrder":30,"featured":false}'::jsonb),
('demo','northstar-learning-academy','{"visible":true,"displayOrder":40,"featured":false}'::jsonb),
('demo','bloom-and-root-florist','{"visible":true,"displayOrder":50,"featured":false}'::jsonb),
('demo','kinfolk-property-group','{"visible":true,"displayOrder":60,"featured":false}'::jsonb);
commit;