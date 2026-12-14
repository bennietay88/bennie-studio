-- Preserve existing Vault secret, service role checks and account assignment.
-- PostgreSQL regex repetition bounds are capped at 255; validate length separately.
-- Check actual CR/LF characters rather than matching letters r/n in sender addresses.
CREATE OR REPLACE FUNCTION public.save_resend_provider_account(p_account_id uuid, p_name text, p_from_address text, p_api_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := btrim(p_name);
  v_from text := btrim(p_from_address);
  v_sender text;
  v_secret_id uuid;
  v_account_id uuid := p_account_id;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role only' using errcode = '42501';
  end if;
  if v_name is null or length(v_name) not between 1 and 80 then
    raise exception 'Invalid Resend account name' using errcode = '22023';
  end if;
  v_sender := case when v_from ~ '^[^<>]+<[^<>]+>$'
    then btrim(substring(v_from from '<([^<>]+)>$')) else v_from end;
  if v_from is null or length(v_from)>320 or position(chr(13) in v_from)>0 or position(chr(10) in v_from)>0
    or v_sender !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$'
    or length(v_sender)>254 then
    raise exception 'Invalid Resend sender address' using errcode = '22023';
  end if;
  if p_api_key is not null and (length(p_api_key) not between 15 and 259 or p_api_key !~ '^re_[A-Za-z0-9_-]+
    raise exception 'Invalid Resend API key format' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(485253178);
  if v_account_id is null then
    if p_api_key is null then
      raise exception 'A Resend API key is required for a new account' using errcode = '22023';
    end if;
    v_secret_id := vault.create_secret(p_api_key,null,'Bennie Studio Resend account: ' || v_name);
    insert into public.resend_provider_accounts (name,from_address,api_key_secret_id)
      values (v_name,v_from,v_secret_id) returning id into v_account_id;
  else
    select api_key_secret_id into v_secret_id from public.resend_provider_accounts
      where id=v_account_id for update;
    if v_secret_id is null then
      raise exception 'Resend account not found' using errcode = 'P0002';
    end if;
    if p_api_key is not null then
      perform vault.update_secret(v_secret_id,p_api_key);
    end if;
    update public.resend_provider_accounts
      set name=v_name,from_address=v_from,updated_at=now()
      where id=v_account_id;
  end if;
  return jsonb_build_object('id',v_account_id,'name',v_name,'from',v_from);
end;
$function$
) then
    raise exception 'Invalid Resend API key format' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(485253178);
  if v_account_id is null then
    if p_api_key is null then
      raise exception 'A Resend API key is required for a new account' using errcode = '22023';
    end if;
    v_secret_id := vault.create_secret(p_api_key,null,'Bennie Studio Resend account: ' || v_name);
    insert into public.resend_provider_accounts (name,from_address,api_key_secret_id)
      values (v_name,v_from,v_secret_id) returning id into v_account_id;
  else
    select api_key_secret_id into v_secret_id from public.resend_provider_accounts
      where id=v_account_id for update;
    if v_secret_id is null then
      raise exception 'Resend account not found' using errcode = 'P0002';
    end if;
    if p_api_key is not null then
      perform vault.update_secret(v_secret_id,p_api_key);
    end if;
    update public.resend_provider_accounts
      set name=v_name,from_address=v_from,updated_at=now()
      where id=v_account_id;
  end if;
  return jsonb_build_object('id',v_account_id,'name',v_name,'from',v_from);
end;
$function$
;
