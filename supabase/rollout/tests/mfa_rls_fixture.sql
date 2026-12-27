create schema auth;
create schema storage;

do $
begin
  create role authenticated nologin;
exception when duplicate_object then null;
end
$;
do $
begin
  create role anon nologin;
exception when duplicate_object then null;
end
$;
do $
begin
  create role service_role nologin bypassrls;
exception when duplicate_object then null;
end
$;
alter role service_role bypassrls;

create function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(auth.jwt()->>'sub', '')::uuid
$$;

create table auth.mfa_factors (
  id uuid primary key,
  user_id uuid not null,
  status text not null
);
grant usage on schema auth to authenticated;
grant select on auth.mfa_factors to authenticated;
grant execute on function auth.jwt() to authenticated;
grant execute on function auth.uid() to authenticated;

create table public.private_rows (id integer primary key, value text not null);
alter table public.private_rows enable row level security;
create policy private_rows_authenticated_access
  on public.private_rows for all to authenticated using (true) with check (true);
create policy private_rows_anon_read
  on public.private_rows for select to anon using (true);
insert into public.private_rows values (1, 'private fixture');

create table storage.objects (id integer primary key, bucket_id text not null, name text not null);
alter table storage.objects enable row level security;
create policy storage_authenticated_access
  on storage.objects for all to authenticated using (true) with check (true);
create policy storage_anon_read
  on storage.objects for select to anon using (true);
insert into storage.objects values (1, 'public-fixture', 'asset.txt');

grant usage on schema public, storage to authenticated, anon, service_role;
grant select, insert, update, delete on public.private_rows, storage.objects to authenticated, service_role;
grant select on public.private_rows, storage.objects to anon;

insert into auth.mfa_factors values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000011',
  'verified'
);
