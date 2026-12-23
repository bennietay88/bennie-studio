-- Run inside BEGIN ... ROLLBACK after applying the migration. No provider calls.
do $qa$
declare customer uuid:=gen_random_uuid();site uuid:=gen_random_uuid();source uuid:=gen_random_uuid();
 delivery uuid; event_key text:='evt_rollback_'||customer; payload jsonb; answer record; item record;
begin
 insert into public.businesses(id,name,plan,status,subscription_status,onboarding_steps)
 values(customer,'Lifecycle rollback fixture','business','pending','incomplete',jsonb_build_object('sourceProspect',jsonb_build_object('id',source)));
 insert into public.websites(id,business_id,status,is_primary,pages,theme,seo)
 values(site,customer,'draft',true,'[{"sections":[{"type":"hero"}]}]','{}','{}');
 payload:=jsonb_build_object('business_id',customer,'title','QA','package_name','business','status','awaiting_onboarding','priority','medium','creation_key','prospect-conversion:'||source);
 delivery:=public.studio_delivery_project(payload);
 if public.studio_delivery_project(payload)<>delivery then raise exception 'Conversion replay';end if;
 payload:=payload||jsonb_build_object('creation_key','paid:'||customer||':cs_test','pilot_intake',false,'delivery_plan','managed-website');
 if public.studio_delivery_project(payload)<>delivery or public.studio_delivery_project(payload)<>delivery then raise exception 'Duplicate project';end if;
 if public.accept_generated_handoff(customer,site,'{"title":"QA","plan":"business","slug":"managed-website"}')<>'internal_review' then raise exception 'Stage';end if;
 if not public.finish_studio_intake(customer,site,'Internal review') then raise exception 'Intake';end if;
 if public.finish_studio_intake(customer,site,'Retry') then raise exception 'Repeat intake';end if;
 insert into public.customer_approvals(business_id,project_id,website_id,approval_type,title,status,requested_at)
 values(customer,delivery,site,'website_review','QA','pending',now()-interval '8 days');
 if not exists(select 1 from public.studio_customer_lifecycle where id=customer and overdue=1) then raise exception 'Missing pending approval';end if;
 update public.customer_approvals set status='approved',responded_at=now() where business_id=customer;
 update public.projects set status='approved' where id=delivery;
 perform public.accept_generated_handoff(customer,site,'{}');
 select * into strict item from public.studio_customer_lifecycle where id=customer;
 if item.delivery<>'approved' or item.onboarded_at is null or item.live<>0 or
 (select count(*) from public.projects where business_id=customer)<>1 then raise exception 'Regressed project or premature launch';end if;
 update public.websites set status='published' where id=site;
 if not exists(select 1 from public.studio_customer_lifecycle where id=customer and live=1 and approval_status='approved' and pending=0) then raise exception 'Launch not visible';end if;
 insert into public.async_jobs(id,job_type,status,execution_policy,payload,locked_at,locked_by,attempts,max_attempts)
 values(source,'website_audit','processing','local_only',jsonb_build_object('outreachAssetKind','design','explicitPreviewInstruction',true,'prospectId',source),now()-interval '31 minutes','local-ops-v2-qa',1,3);
 perform public.recover_local_design_jobs();
 if not exists(select 1 from public.async_jobs where id=source and status='queued' and locked_by is null) then raise exception 'Stale job not recovered';end if;
 if public.attach_local_preview(source,'local-ops-v2-qa',1,source,'invalid',null) then raise exception 'Old lease attached';end if;
 select * into strict answer from public.claim_stripe_webhook_event(event_key,'checkout.session.completed',600);
 if not answer.claimed then raise exception 'Missing first claim';end if;
 select * into strict answer from public.claim_stripe_webhook_event(event_key,'checkout.session.completed',600);
 if answer.claimed then raise exception 'In-flight duplicate';end if;
 update public.stripe_webhook_events set status='completed',completed_at=now() where stripe_event_id=event_key;
 select * into strict answer from public.claim_stripe_webhook_event(event_key,'checkout.session.completed',600);
 if answer.claimed then raise exception 'Completed duplicate';end if;
end $qa$;
