-- Disposable fixture only. Real Studio routines, no production IDs or external transports.
do $test$
declare
 admin_id uuid:=gen_random_uuid(); source_id uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 sandbox uuid:=gen_random_uuid(); tenant_a uuid:=gen_random_uuid(); tenant_b uuid:=gen_random_uuid();
 site uuid:=gen_random_uuid(); lead_id uuid:=gen_random_uuid(); ticket uuid:=gen_random_uuid();
 actor_b uuid:=gen_random_uuid(); saved uuid; retained uuid; revision_key text; row_data record;
 checkout jsonb; event_id text:='evt_fixture_'||tenant_a; job_id uuid:=gen_random_uuid();
begin
 insert into profiles(id,role,status) values(admin_id,'super_admin','active');
 insert into prospects(id,name,domain,contact_email,status,notes)
 values(source_id,'Fixture','example.test','qa@example.test','new',null),
 (other,'Fixture','www.example.test','QA@example.test','new','Identity review');
 select revision into strict revision_key from studio_duplicate_candidates where keeper=source_id and duplicate=other and eligible;
 begin
 perform studio_merge_prospects(source_id,other,actor_b,revision_key);
 raise exception 'Unauthorized merge succeeded';
 exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if;end;
 update prospects set location='Test region' where id=other;
 begin
 perform studio_merge_prospects(source_id,other,admin_id,revision_key);
 raise exception 'Stale review succeeded';exception when no_data_found then null;end;
 select revision into strict revision_key from studio_duplicate_candidates where keeper=source_id and duplicate=other and eligible;
 perform studio_merge_prospects(source_id,other,admin_id,revision_key);
 if not exists(select from prospects where id=source_id and location='Test region' and notes like '%Identity review%')
 or not exists(select from prospects where id=other and deleted_at is not null)
 or not exists(select from studio_prospect_merges where retained_id=source_id and duplicate_id=other) then raise exception 'Merge failed';end if;
 insert into businesses(id,name,status,subscription_status) values(sandbox,'Private preview','pending','incomplete'),(tenant_b,'Tenant B','active','active');
 insert into profiles(id,role,status,business_id) values(actor_b,'business_admin','active',tenant_b);
 update businesses set owner_id=actor_b where id=tenant_b;
 insert into websites(id,business_id,name,status,preview_status,theme,pages,seo)
 values(site,sandbox,'Fixture','draft','ready','{"previewPurpose":"sales_preview"}','[{"sections":[{"type":"hero"}]}]','{}');
 insert into leads(id,business_id,source,raw_fields)
 values(lead_id,sandbox,'sales_preview',jsonb_build_object('internalSalesPreview',true,'previewBusinessId',sandbox,'previewWebsiteId',site,'prospectId',source_id));
 select s->>'revision' into strict revision_key from studio_previews() s where s->>'id'=lead_id::text;
 perform studio_preview_action('convert',lead_id,revision_key,jsonb_build_object('id',tenant_a,'name','Tenant A','plan','business','onboarding_steps',jsonb_build_object('sourceProspect',jsonb_build_object('id',source_id))));
 update prospects set converted_business_id=tenant_a,status='converted',outreach_status='won',converted_at=now() where id=source_id;
 select id into strict saved from websites where business_id=tenant_a and is_primary and status='draft';
 retained:=studio_delivery_project(jsonb_build_object('business_id',tenant_a,'creation_key','prospect-conversion:'||source_id,'title','A','status','awaiting_onboarding'));
 checkout:=jsonb_build_object('business_id',tenant_a,'session_id','cs_test_fixture','creation_key','paid:'||tenant_a||':cs_test_fixture','title','A','status','pending','delivery_plan','managed-website','pilot_intake',false);
 select * into strict row_data from claim_stripe_webhook_event(event_id,'checkout.session.completed',600);
 if not row_data.claimed then raise exception 'Checkout unclaimed';end if;
 if studio_delivery_project(checkout)<>retained then raise exception 'Checkout forked';end if;
 update stripe_webhook_events set status='completed' where stripe_event_id=event_id;
 if (select claimed from claim_stripe_webhook_event(event_id,'checkout.session.completed',600)) then raise exception 'Replay accepted';end if;
 if studio_delivery_project(checkout)<>retained then raise exception 'Repeated order forked';end if;
 perform accept_generated_handoff(tenant_a,saved,'{"title":"A","plan":"business","slug":"managed-website"}');
 if (select count(*) from projects where business_id=tenant_a)<>1 or not exists(select from projects where id=retained and website_id=saved and studio_checkout_key=checkout->>'creation_key') then raise exception 'Expected one canonical delivery';end if;
 begin
 perform accept_generated_handoff(tenant_b,saved,'{}');
 raise exception 'Tenant B claimed A site';exception when no_data_found then null;end;
 insert into support_tickets(id,business_id,user_id,status) values(ticket,tenant_a,actor_b,'open');
 insert into support_messages(ticket_id,sender_id,created_at) values(ticket,actor_b,now());
 if exists(select from studio_engagement where id=tenant_a and customer_message_at is not null)
 or exists(select from studio_engagement where id=tenant_b and (project_id is not null or open_issues<>0))
 or (select count(*) from studio_engagement where id in (tenant_a,tenant_b))<>2 then raise exception 'Tenant data crossed';end if;
 if has_table_privilege('authenticated','studio_engagement','select') or has_function_privilege('anon','studio_merge_prospects(uuid,uuid,uuid,text)','execute') then raise exception 'Role leakage';end if;
 insert into async_jobs(id,job_type,status,execution_policy,payload,locked_at,locked_by,attempts,max_attempts)
 values(job_id,'website_audit','processing','local_only',jsonb_build_object('outreachAssetKind','design','explicitPreviewInstruction',true,'prospectId',source_id),now(),'local-ops-v2-test',3,3);
 if recover_local_design_jobs()<>0 then raise exception 'Live job reclaimed';end if;
 update async_jobs set locked_at=now()-interval '1 hour' where id=job_id;
 perform recover_local_design_jobs();
 if not exists(select from async_jobs where id=job_id and status='failed' and locked_by is null) then raise exception 'Attempt cap ignored';end if;
 raise notice 'Verified merge, checkout replay, one canonical project, two tenants, heartbeat and retry cap';
end $test$;
