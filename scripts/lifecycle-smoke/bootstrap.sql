-- Reduced schema, synthetic records only. The production functions are loaded unchanged.

alter table stripe_webhook_events add column completed_at timestamptz;
create table businesses(id uuid primary key,name text,owner_id uuid,plan text,status text,subscription_status text,industry text,location text,business_nature text,lifecycle_stage text,lifecycle_stage_changed_at timestamptz,onboarding_started_at timestamptz,onboarding_completed_at timestamptz,launched_at timestamptz,commercial_product_slug text,commercial_market text,commercial_currency text,commercial_term_months int,onboarding_steps jsonb,admin_notes text,automation_mode text default 'assisted',customer_health_calculated_at timestamptz);
create table websites(id uuid primary key,business_id uuid references businesses,name text,is_primary boolean,status text,theme jsonb,pages jsonb,seo jsonb,design_profile text,renderer_version text,template_version text,content_schema_version text,generator_config jsonb,updated_at timestamptz,archived_at timestamptz,service_id uuid,custom_domain text,preview_status text,slug text);
create table prospects(id uuid primary key,name text,domain text,contact_email text,contact_phone text,contact_whatsapp text,industry text,location text,assigned_to uuid,created_by uuid,converted_business_id uuid,converted_at timestamptz,created_at timestamptz default now(),updated_at timestamptz,deleted_at timestamptz,archived_at timestamptz,archived_by uuid,status text,outreach_status text default 'not_started',preview_generated_at timestamptz,design_preview_url text,preview_url text,audit_report_url text,outreach_exhausted_at timestamptz,next_follow_up_at timestamptz,marketing_consent boolean,notes text);
create table leads(id uuid primary key,business_id uuid,source text,raw_fields jsonb,created_at timestamptz,preview_id text);
create table projects(id uuid primary key default gen_random_uuid(),business_id uuid references businesses,website_id uuid references websites,title text,type text,status text,priority text,package_name text,target_launch_date date,admin_notes text,delivery_plan text,brief_ready_at timestamptz,delivery_exception text,created_at timestamptz default now(),updated_at timestamptz,creation_key text unique,pilot_intake boolean,delivery_checklist jsonb);
create table delivery_work_totals(project_id uuid,category text,minutes numeric,primary key(project_id,category));
create table business_lifecycle_events(business_id uuid,to_stage text,from_stage text,reason text,metadata jsonb);
create table commercial_promotions(id uuid,usage_count int,updated_at timestamptz);
create table onboarding_sessions(id uuid primary key default gen_random_uuid(),business_id uuid,current_step text,status text,progress int,updated_at timestamptz,created_at timestamptz default now());
create table customer_approvals(id uuid primary key default gen_random_uuid(),business_id uuid,project_id uuid,website_id uuid,approval_type text,title text,status text,requested_at timestamptz,responded_at timestamptz,responded_by uuid);
create table profiles(id uuid primary key,business_id uuid,role text,status text);
create table support_tickets(id uuid primary key,business_id uuid,user_id uuid,status text,updated_at timestamptz);
create table support_messages(ticket_id uuid,sender_id uuid,created_at timestamptz);
create table user_subscriptions(user_id uuid,status text,cancel_at_period_end boolean,renewal_state text,minimum_term_end_date date);
create table async_jobs(id uuid primary key,job_type text,status text,execution_policy text,payload jsonb,locked_at timestamptz,locked_by text,attempts int,max_attempts int,business_id uuid,run_after timestamptz,updated_at timestamptz,last_error text);
create table sales_messages(id uuid primary key,prospect_id uuid,lead_id uuid,direction text,status text,delivery_state text,provider_message_id text,delivery_confirmed_at timestamptz,bounced_at timestamptz,complained_at timestamptz,updated_at timestamptz);
create table sales_email_provider_events(message_id uuid,provider_message_id text,event_type text,occurred_at timestamptz,prospect_id uuid,lead_id uuid);
create table sales_tasks(prospect_id uuid);
create table proposals(prospect_id uuid,business_id uuid,status text,accepted_at timestamptz);
create table audit_reports(prospect_id uuid);
create table sales_call_bookings(prospect_id uuid);
create table deal_stage_events(prospect_id uuid);
alter table prospects add column deleted_by uuid,add column deletion_reason text;
