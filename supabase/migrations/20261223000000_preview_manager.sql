-- Only the authenticated sales server can call these routines.
create or replace function public.studio_previews() returns setof jsonb
language sql stable security invoker set search_path = public,pg_temp as $$
 select jsonb_build_object('id',l.id,'name',p.name,'prospect',p.id,
 'stage',p.outreach_status,'converted',coalesce(p.converted_business_id::text,r->>'customerBusinessId'),
 'url',r->>'shareablePreviewUrl','issued',r->>'previewShareIssuedAt','expires',r->>'previewShareExpiresAt',
 'viewed',r->>'previewShareViewedAt','everViewed',coalesce(r->>'previewShareViewedAt',r->>'previousView'),
 'revoked',r->>'previewShareRevokedAt','revision',md5(w.pages::text||w.theme::text||coalesce(w.seo::text,'')||r::text),
 'bytes',pg_column_size(w.pages)+pg_column_size(w.theme))
 from leads l cross join lateral (select l.raw_fields as r) a
 join prospects p on p.id::text=r->>'prospectId'
 join websites w on w.id::text=r->>'previewWebsiteId' and w.business_id::text=r->>'previewBusinessId'
 join businesses b on b.id=w.business_id
 where l.source='sales_preview' and r->>'internalSalesPreview'='true' and w.status='draft'
 and w.theme->>'previewPurpose'='sales_preview' and b.owner_id is null
 order by l.created_at desc
$$;

create or replace function public.studio_preview_action(act text, target uuid, revision text, payload jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 l leads; p prospects; w websites; b businesses; r jsonb; renewed text; token text;
 expired timestamptz; dest uuid:=gen_random_uuid();
begin
 select * into strict l from leads where id=target and source='sales_preview' for update;
 r:=l.raw_fields;
 select * into strict p from prospects where id=(r->>'prospectId')::uuid for update;
 select * into strict w from websites where id=(r->>'previewWebsiteId')::uuid and business_id=(r->>'previewBusinessId')::uuid
 and status='draft' and archived_at is null and service_id is null and custom_domain is null and theme->>'previewPurpose'='sales_preview' for update;
 perform 1 from businesses where id=w.business_id and owner_id is null and status='pending' and subscription_status='incomplete' for update;
 if not found or (r->>'internalSalesPreview') is distinct from 'true' or revision is null or
 revision is distinct from md5(w.pages::text||w.theme::text||coalesce(w.seo::text,'')||r::text)
 then raise exception 'Preview changed'; end if;
 if act='inspect' then
 return jsonb_build_object('site',jsonb_build_object('id',w.id,'businessId',w.business_id,'pages',w.pages,'theme',w.theme,'seo',w.seo,'status',w.status),
 'contact',jsonb_build_object('id',p.id,'name',p.name,'contact_email',p.contact_email,'contact_phone',p.contact_phone,'contact_whatsapp',p.contact_whatsapp));
 end if;
 if p.converted_business_id is not null or r ? 'customerBusinessId' then raise exception 'Protected'; end if;
 expired:=(r->>'previewShareExpiresAt')::timestamptz;
 if act='convert' then
 b:=jsonb_populate_record(null::businesses,payload);
 if p.id::text is distinct from (payload#>>'{onboarding_steps,sourceProspect,id}') or p.deleted_at is not null
 or w.preview_status is distinct from 'ready' or not coalesce(jsonb_array_length(w.pages)>0,false)
 or exists(select 1 from leads where source='sales_preview' and raw_fields->>'prospectId'=p.id::text and raw_fields ? 'customerBusinessId')
 then raise exception 'Invalid conversion'; end if;
 insert into businesses(id,name,owner_id,plan,status,subscription_status,industry,location,business_nature,lifecycle_stage,lifecycle_stage_changed_at,onboarding_started_at,commercial_product_slug,commercial_market,commercial_currency,commercial_term_months,onboarding_steps,admin_notes)
 values(b.id,b.name,b.owner_id,b.plan,'pending','incomplete',b.industry,b.location,b.business_nature,b.lifecycle_stage,b.lifecycle_stage_changed_at,b.onboarding_started_at,b.commercial_product_slug,b.commercial_market,b.commercial_currency,b.commercial_term_months,b.onboarding_steps,b.admin_notes);
 insert into websites(id,business_id,name,is_primary,status,theme,pages,seo,design_profile,renderer_version,template_version,content_schema_version,generator_config)
 values(dest,b.id,b.name,true,'draft',(w.theme-'previewPurpose')||'{"fromSalesPreview":true}'::jsonb,w.pages,w.seo,w.design_profile,w.renderer_version,w.template_version,w.content_schema_version,jsonb_build_object('sourcePreview',target));
 r:=r||jsonb_build_object('customerBusinessId',b.id,'customerWebsiteId',dest);
 elsif act='renew' then
 token:='s_'||left(replace(gen_random_uuid()::text,'-',''),20);
 renewed:='https://app.bennietay.com/p/'||token;
 if p.design_preview_url is not null and p.design_preview_url is distinct from (r->>'shareablePreviewUrl') then raise exception 'Newer link exists'; end if;
 r:=(r-'previewShareRevokedAt'-'previewShareViewedAt')||jsonb_build_object('previousView',coalesce(r->>'previewShareViewedAt',r->>'previousView'),'previewShareToken',token,'shareablePreviewUrl',renewed,'previewShareIssuedAt',now(),'previewShareExpiresAt',now()+interval '72 hours');
 update prospects set design_preview_url=renewed where id=p.id;
 elsif act in ('revoke','delete','cleanup') then
 if act<>'revoke' then
 if r->>'previewShareViewedAt' is not null or r->>'previousView' is not null or expired is null
 or (expired>now() and r->>'previewShareRevokedAt' is null)
 or (act='cleanup' and expired>now()-interval '14 days')
 or w.slug is null or w.slug not like 'prospect-%' or l.preview_id is distinct from 'sales-auto-'||substr(w.slug,10)
 or exists(select 1 from leads where id<>target and raw_fields->>'previewWebsiteId'=w.id::text)
 then raise exception 'Protected draft'; end if;
 delete from websites where id=w.id;
 r:=r||jsonb_build_object('removedAt',now());
 end if;
 update prospects set design_preview_url=null where id=p.id and design_preview_url=r->>'shareablePreviewUrl';
 r:=r||jsonb_build_object('previewShareRevokedAt',now());
 else raise exception 'Unknown action'; end if;
 update leads set raw_fields=r where id=target;
 return '{"ok":true}';
end $$;
revoke all on function public.studio_previews(),public.studio_preview_action(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_previews(),public.studio_preview_action(text,uuid,text,jsonb) to service_role;
