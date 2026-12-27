-- Enrolled user at AAL1 cannot read or write through PostgREST-style RLS.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","aal":"aal1"}', false);
do $$
begin
  if (select count(*) from public.private_rows) <> 0 then
    raise exception 'enrolled AAL1 user read public.private_rows';
  end if;
  if (select count(*) from storage.objects) <> 0 then
    raise exception 'enrolled AAL1 user read storage.objects';
  end if;
  begin
    insert into public.private_rows values (2, 'blocked');
    raise exception 'enrolled AAL1 user inserted public.private_rows';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into storage.objects values (2, 'private-fixture', 'blocked.txt');
    raise exception 'enrolled AAL1 user inserted storage.objects';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- The same enrolled user is admitted after Supabase issues an AAL2 JWT.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","aal":"aal2"}', false);
do $$
begin
  if (select count(*) from public.private_rows) <> 1 then
    raise exception 'enrolled AAL2 user could not read public.private_rows';
  end if;
  if (select count(*) from storage.objects) <> 1 then
    raise exception 'enrolled AAL2 user could not read storage.objects';
  end if;
end
$$;

-- Users who have not opted in retain their normal AAL1 access.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000012","aal":"aal1"}', false);
do $$
begin
  if (select count(*) from public.private_rows) <> 1 then
    raise exception 'unenrolled AAL1 user lost normal public.private_rows access';
  end if;
  if (select count(*) from storage.objects) <> 1 then
    raise exception 'unenrolled AAL1 user lost normal storage.objects access';
  end if;
end
$$;
reset role;

-- Anonymous public reads and service-role bypass remain unchanged.
set role anon;
do $$
begin
  if (select count(*) from public.private_rows) <> 1 then
    raise exception 'anonymous public read was changed by MFA guard';
  end if;
  if (select count(*) from storage.objects) <> 1 then
    raise exception 'anonymous storage read was changed by MFA guard';
  end if;
end
$$;
reset role;
set role service_role;
do $$
begin
  if (select count(*) from public.private_rows) <> 1 then
    raise exception 'service role was blocked by MFA guard';
  end if;
end
$$;
reset role;
