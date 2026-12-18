-- Local routing is limited to preview jobs created by an explicit operator action.
create or replace function private.is_local_internal_audit(p_type text,p_payload jsonb,p_business uuid)
returns boolean language sql immutable set search_path='' as $$
select p_type='website_audit' and p_business is null
 and coalesce(p_payload->>'prospectId','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 and coalesce(p_payload->>'leadId','')=''
 and coalesce(p_payload->>'leadEmail','')=''
 and p_payload->>'outreachAssetKind'='design'
 and p_payload->>'explicitPreviewInstruction'='true'
 and coalesce(p_payload->>'requestedBy','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 and coalesce(p_payload->>'instructionId','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
$$;
revoke all on function private.is_local_internal_audit(text,jsonb,uuid) from public,anon,authenticated;

create or replace function public.local_preview_routing_ready()
returns boolean language sql stable set search_path='' as $$
select true;
$$;
revoke all on function public.local_preview_routing_ready() from public,anon,authenticated;
grant execute on function public.local_preview_routing_ready() to service_role;
