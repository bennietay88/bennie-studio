-- Restore columns still selected by the production BusinessSettings client.
-- Safe to run more than once; existing values and columns are preserved.
alter table public.businesses
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists description text,
  add column if not exists service1 text,
  add column if not exists service2 text,
  add column if not exists service3 text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists whatsapp_number text,
  add column if not exists logo_url text,
  add column if not exists onboarding_completed boolean,
  add column if not exists updated_at timestamptz;
