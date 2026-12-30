-- Restore the service-role readiness RPC required by the local preview worker.
-- Keep it unavailable to browser roles; only trusted server-side workers may call it.
create or replace function public.local_preview_routing_ready()
returns boolean
language sql
stable
set search_path = ''
as $$
  select true;
$$;

revoke all on function public.local_preview_routing_ready() from public, anon, authenticated;
grant execute on function public.local_preview_routing_ready() to service_role;
