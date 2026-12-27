-- Enforce opt-in MFA consistently for direct PostgREST and Storage access.
-- Accounts with no verified factor keep normal AAL1/AAL2 access. Once a verified
-- factor exists, authenticated requests must carry a Supabase-issued AAL2 JWT.
-- Service-role access and anonymous public reads are unchanged.
do $$
declare
  target record;
  guard_policy constant text := 'mfa_opt_in_aal2_guard';
  policy_expression constant text := $policy$
    array[coalesce((select auth.jwt()->>'aal'), 'aal1')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end
      from auth.mfa_factors
      where (select auth.uid()) = user_id
        and status = 'verified'
    )
  $policy$;
begin
  for target in
    select n.nspname as schema_name, c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'storage')
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
  loop
    if not exists (
      select 1
      from pg_policies p
      where p.schemaname = target.schema_name
        and p.tablename = target.table_name
        and p.policyname = guard_policy
    ) then
      execute format(
        'create policy %I on %I.%I as restrictive for all to authenticated using (%s) with check (%s)',
        guard_policy,
        target.schema_name,
        target.table_name,
        policy_expression,
        policy_expression
      );
    end if;
  end loop;
end
$$;
