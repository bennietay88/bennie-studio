-- Keep tenant row policies from being mistaken for commercial column-level
-- authorization. Customers may edit their own business details, but billing,
-- entitlement, domain verification and tenant ownership fields are server-owned.
-- The shared helper is used in RLS policies; its existing role-only check let
-- suspended super-admin profiles keep database-wide access with a valid JWT.
create or replace function private.is_super_admin()
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
begin
  return exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.role = 'super_admin'
      and profile.status = 'active'
  );
end;
$function$;

create or replace function private.guard_business_entitlement_fields()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private, auth
as $function$
declare
  old_row jsonb;
  new_row jsonb;
  protected_column text;
  domain_changed boolean := false;
  protected_columns constant text[] := array[
    'account_id',
    'owner_id',
    'plan',
    'status',
    'subscription_status',
    'trial_ends_at',
    'subscription_grace_until',
    'stripe_customer_id',
    'stripe_subscription_id',
    'stripe_connected_account_id',
    'commercial_product_slug',
    'commercial_market',
    'commercial_currency',
    'commercial_term_months',
    'complimentary_access_granted_at',
    'complimentary_access_granted_by',
    'complimentary_access_note',
    'complimentary_access_until',
    'ai_credits',
    'ai_credits_used',
    'ai_generation_seconds',
    'managed_service_cancellation_requested_at',
    'custom_domain_status',
    'custom_domain_verified_at',
    'custom_domain_last_checked_at',
    'custom_domain_error',
    'custom_domain_permission_confirmed',
    'ssl_status',
    'ssl_checked_at',
    'domain_dns_records'
  ];
begin
  if coalesce((select auth.jwt() ->> 'role'), '') = 'service_role'
    or current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if coalesce((select private.is_super_admin()), false)
    and exists (
      select 1
      from public.profiles as profile
      where profile.id = (select auth.uid())
        and profile.status = 'active'
    ) then
    return new;
  end if;

  new_row := to_jsonb(new);

  if tg_op = 'INSERT' then
    -- User-created businesses begin without a paid subscription, a trial
    -- entitlement, a Stripe linkage, complimentary access, or verified domain.
    -- Clear account_id so the existing account-provisioning trigger assigns
    -- the authenticated owner's account instead of trusting client input.
    new_row := new_row || jsonb_build_object(
      'account_id', null,
      'subscription_status', 'incomplete',
      'trial_ends_at', null,
      'subscription_grace_until', null,
      'stripe_customer_id', null,
      'stripe_subscription_id', null,
      'stripe_connected_account_id', null,
      'commercial_product_slug', null,
      'commercial_market', null,
      'commercial_currency', null,
      'commercial_term_months', null,
      'complimentary_access_granted_at', null,
      'complimentary_access_granted_by', null,
      'complimentary_access_note', null,
      'complimentary_access_until', null,
      'ai_credits', 0,
      'ai_credits_used', 0,
      'ai_generation_seconds', 0,
      'custom_domain_status', 'not_connected',
      'custom_domain_verified_at', null,
      'custom_domain_last_checked_at', null,
      'custom_domain_error', null,
      'custom_domain_permission_confirmed', false,
      'domain_dns_records', '[]'::jsonb,
      'managed_service_cancellation_requested_at', null,
      'ssl_status', 'not_connected',
      'ssl_checked_at', null
    );
    new := jsonb_populate_record(new, new_row);
    return new;
  end if;

  old_row := to_jsonb(old);
  if old_row ? 'custom_domain'
    and new_row ? 'custom_domain'
    and (old_row -> 'custom_domain') is distinct from (new_row -> 'custom_domain') then
    domain_changed := true;
    new_row := new_row || jsonb_build_object(
      'custom_domain_status', 'not_connected',
      'custom_domain_verified_at', null,
      'custom_domain_last_checked_at', null,
      'custom_domain_error', null,
      'custom_domain_permission_confirmed', false,
      'ssl_status', 'not_connected',
      'ssl_checked_at', null,
      'domain_dns_records', '[]'::jsonb
    );
    new := jsonb_populate_record(new, new_row);
  end if;

  foreach protected_column in array protected_columns loop
    if domain_changed and protected_column in (
      'custom_domain_status',
      'custom_domain_verified_at',
      'custom_domain_last_checked_at',
      'custom_domain_error',
      'custom_domain_permission_confirmed',
      'ssl_status',
      'ssl_checked_at',
      'domain_dns_records'
    ) then
      continue;
    end if;

    if old_row ? protected_column
      and new_row ? protected_column
      and (old_row -> protected_column) is distinct from (new_row -> protected_column)
    then
      raise exception 'Business entitlement or verification fields are managed by Bennie Studio.'
        using errcode = '42501';
    end if;
  end loop;

  return new;
end;
$function$;

revoke all on function private.guard_business_entitlement_fields() from public, anon;
grant execute on function private.guard_business_entitlement_fields() to authenticated, service_role;

drop trigger if exists guard_business_entitlement_fields on public.businesses;
create trigger guard_business_entitlement_fields
before insert or update on public.businesses
for each row execute function private.guard_business_entitlement_fields();
