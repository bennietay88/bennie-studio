-- Secure per-business Google Search Console connection storage.
create table if not exists public.seo_integration_credentials (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.seo_projects(id) on delete cascade,
  provider text not null,
  encrypted_payload text not null,
  key_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, provider)
);

create table if not exists public.seo_oauth_states (
  id uuid primary key default gen_random_uuid(),
  nonce text not null unique,
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.seo_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.seo_search_console_daily (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.seo_projects(id) on delete cascade,
  metric_date date not null,
  query text not null default '',
  page text not null default '',
  country text not null default '',
  device text not null default '',
  search_type text not null default 'web',
  clicks numeric not null default 0,
  impressions numeric not null default 0,
  ctr numeric not null default 0,
  position numeric not null default 0,
  imported_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, metric_date, query, page, country, device, search_type)
);

create index if not exists seo_search_console_daily_project_date_idx
  on public.seo_search_console_daily (project_id, metric_date desc);
create index if not exists seo_search_console_daily_business_date_idx
  on public.seo_search_console_daily (business_id, metric_date desc);

alter table public.seo_integration_credentials enable row level security;
alter table public.seo_oauth_states enable row level security;
alter table public.seo_search_console_daily enable row level security;

revoke all on table public.seo_integration_credentials from anon, authenticated;
revoke all on table public.seo_oauth_states from anon, authenticated;
revoke all on table public.seo_search_console_daily from anon, authenticated;
grant select, insert, update, delete on table public.seo_integration_credentials to service_role;
grant select, insert, update, delete on table public.seo_oauth_states to service_role;
grant select, insert, update, delete on table public.seo_search_console_daily to service_role;

update public.seo_module_definitions
set customer_visible = true,
    description = 'Connect Google Search Console and other approved providers to display measured search performance.'
where module_key = 'integrations';
