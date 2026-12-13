CREATE SCHEMA businessos;
REVOKE ALL ON SCHEMA businessos FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA businessos TO service_role;
CREATE TABLE businessos."action_reviews" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"task_id" uuid NOT NULL,
"title" text NOT NULL,
"channel" text NOT NULL,
"deliverable" text NOT NULL,
"state" text NOT NULL DEFAULT 'pending'::text,
"outcome" text NOT NULL DEFAULT ''::text,
"created_by" uuid NOT NULL,
"reviewed_by" uuid,
"reviewed_at" timestamp with time zone,
"created_at" timestamp with time zone NOT NULL DEFAULT now(),
"completed_at" timestamp with time zone
);
CREATE TABLE businessos."businesses" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"slug" text NOT NULL,
"name" text NOT NULL,
"kind" text NOT NULL,
"objective" text NOT NULL,
"currency" text NOT NULL DEFAULT 'USD'::text,
"monthly_target" numeric(14,2),
"enabled" boolean NOT NULL DEFAULT true,
"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."campaigns" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"name" text NOT NULL,
"channel" text NOT NULL,
"objective" text NOT NULL,
"success_metric" text NOT NULL DEFAULT ''::text,
"status" text NOT NULL DEFAULT 'planned'::text,
"created_by" uuid NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now(),
"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."daily_briefings" (
"briefing_on" date NOT NULL,
"snapshot" jsonb NOT NULL,
"task_id" uuid,
"created_by" uuid,
"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."execution_items" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"campaign_id" uuid,
"kind" text NOT NULL,
"title" text NOT NULL,
"channel" text NOT NULL,
"brief" text NOT NULL DEFAULT ''::text,
"due_on" date,
"stage" text NOT NULL DEFAULT 'draft'::text,
"outcome" text NOT NULL DEFAULT ''::text,
"task_id" uuid,
"created_by" uuid NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now(),
"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."growth_items" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"kind" text NOT NULL,
"title" text NOT NULL,
"evidence" text NOT NULL DEFAULT ''::text,
"source_url" text,
"next_action" text NOT NULL,
"metric" text NOT NULL DEFAULT ''::text,
"priority" text NOT NULL DEFAULT 'medium'::text,
"stage" text NOT NULL DEFAULT 'research'::text,
"created_by" uuid NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now(),
"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."money_records" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"campaign_id" uuid,
"kind" text NOT NULL,
"amount" numeric(14,2) NOT NULL,
"currency" text NOT NULL,
"occurred_on" date NOT NULL,
"source" text NOT NULL,
"external_ref" text NOT NULL,
"note" text NOT NULL DEFAULT ''::text,
"voided_at" timestamp with time zone,
"void_reason" text,
"created_by" uuid NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."performance_observations" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid NOT NULL,
"channel" text NOT NULL,
"report_on" date NOT NULL,
"metric" text NOT NULL,
"value" numeric(18,4) NOT NULL,
"unit" text NOT NULL,
"source_ref" text NOT NULL,
"created_by" uuid NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."task_events" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"task_id" uuid NOT NULL,
"event" text NOT NULL,
"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE businessos."tasks" (
"id" uuid NOT NULL DEFAULT gen_random_uuid(),
"business_id" uuid,
"created_by" uuid NOT NULL,
"instruction" text NOT NULL,
"status" text NOT NULL DEFAULT 'queued'::text,
"result" text,
"error" text,
"lease_id" uuid,
"lease_until" timestamp with time zone,
"attempts" integer NOT NULL DEFAULT 0,
"created_at" timestamp with time zone NOT NULL DEFAULT now(),
"updated_at" timestamp with time zone NOT NULL DEFAULT now(),
"completed_at" timestamp with time zone,
"claim_key" uuid
);
CREATE TABLE businessos."worker_state" (
"id" text NOT NULL,
"last_seen" timestamp with time zone NOT NULL DEFAULT now(),
"state" text NOT NULL
);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_channel_check" CHECK (((length(channel) >= 1) AND (length(channel) <= 100)));
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_deliverable_check" CHECK (((length(deliverable) >= 1) AND (length(deliverable) <= 12000)));
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_outcome_check" CHECK ((length(outcome) <= 2000));
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_state_check" CHECK ((state = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'done'::text])));
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_task_id_business_id_title_channel_key" UNIQUE (task_id, business_id, title, channel);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_title_check" CHECK (((length(title) >= 1) AND (length(title) <= 200)));
ALTER TABLE businessos."businesses" ADD CONSTRAINT "businesses_currency_check" CHECK ((currency = ANY (ARRAY['USD'::text, 'MYR'::text])));
ALTER TABLE businessos."businesses" ADD CONSTRAINT "businesses_monthly_target_check" CHECK ((monthly_target >= (0)::numeric));
ALTER TABLE businessos."businesses" ADD CONSTRAINT "businesses_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."businesses" ADD CONSTRAINT "businesses_slug_key" UNIQUE (slug);
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_channel_check" CHECK (((length(channel) >= 1) AND (length(channel) <= 100)));
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_id_business_id_key" UNIQUE (id, business_id);
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_name_check" CHECK (((length(name) >= 1) AND (length(name) <= 200)));
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_objective_check" CHECK (((length(objective) >= 1) AND (length(objective) <= 1000)));
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_status_check" CHECK ((status = ANY (ARRAY['planned'::text, 'active'::text, 'paused'::text, 'completed'::text, 'archived'::text])));
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_success_metric_check" CHECK ((length(success_metric) <= 300));
ALTER TABLE businessos."daily_briefings" ADD CONSTRAINT "daily_briefings_pkey" PRIMARY KEY (briefing_on);
ALTER TABLE businessos."daily_briefings" ADD CONSTRAINT "daily_briefings_snapshot_check" CHECK ((jsonb_typeof(snapshot) = 'object'::text));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_brief_check" CHECK ((length(brief) <= 4000));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_channel_check" CHECK (((length(channel) >= 1) AND (length(channel) <= 100)));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_kind_check" CHECK ((kind = ANY (ARRAY['content'::text, 'social'::text, 'marketplace'::text, 'sales'::text])));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_outcome_check" CHECK ((length(outcome) <= 2000));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_stage_check" CHECK ((stage = ANY (ARRAY['draft'::text, 'review'::text, 'ready'::text, 'done'::text, 'archived'::text])));
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_title_check" CHECK (((length(title) >= 1) AND (length(title) <= 200)));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_evidence_check" CHECK ((length(evidence) <= 3000));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_kind_check" CHECK ((kind = ANY (ARRAY['opportunity'::text, 'prospect'::text, 'seo'::text, 'affiliate'::text])));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_metric_check" CHECK ((length(metric) <= 300));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_next_action_check" CHECK (((length(next_action) >= 1) AND (length(next_action) <= 1000)));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_priority_check" CHECK ((priority = ANY (ARRAY['high'::text, 'medium'::text, 'low'::text])));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_source_url_check" CHECK (((source_url IS NULL) OR ((length(source_url) <= 1000) AND (source_url ~ '^https?://'::text))));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_stage_check" CHECK ((stage = ANY (ARRAY['research'::text, 'ready'::text, 'testing'::text, 'completed'::text, 'archived'::text])));
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_title_check" CHECK (((length(title) >= 1) AND (length(title) <= 200)));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_amount_check" CHECK ((amount > (0)::numeric));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_business_id_source_external_ref_kind_key" UNIQUE (business_id, source, external_ref, kind);
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_check" CHECK ((((voided_at IS NULL) AND (void_reason IS NULL)) OR ((voided_at IS NOT NULL) AND (length(void_reason) > 0))));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_currency_check" CHECK ((currency = ANY (ARRAY['MYR'::text, 'USD'::text])));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_external_ref_check" CHECK (((length(external_ref) >= 1) AND (length(external_ref) <= 200)));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_kind_check" CHECK ((kind = ANY (ARRAY['revenue'::text, 'refund'::text, 'expense'::text])));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_note_check" CHECK ((length(note) <= 1000));
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_source_check" CHECK (((length(source) >= 1) AND (length(source) <= 100)));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_business_id_channel_report_on_metr_key" UNIQUE (business_id, channel, report_on, metric, unit);
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_channel_check" CHECK (((length(channel) >= 1) AND (length(channel) <= 100)));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_check" CHECK ((((metric = ANY (ARRAY['earnings'::text, 'spend'::text])) AND (unit = ANY (ARRAY['MYR'::text, 'USD'::text]))) OR ((metric <> ALL (ARRAY['earnings'::text, 'spend'::text])) AND (unit = 'count'::text) AND (value = trunc(value)))));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_metric_check" CHECK ((metric = ANY (ARRAY['visits'::text, 'impressions'::text, 'clicks'::text, 'orders'::text, 'leads'::text, 'earnings'::text, 'spend'::text])));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_source_ref_check" CHECK (((length(source_ref) >= 1) AND (length(source_ref) <= 300)));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_unit_check" CHECK ((unit = ANY (ARRAY['count'::text, 'MYR'::text, 'USD'::text])));
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_value_check" CHECK ((value >= (0)::numeric));
ALTER TABLE businessos."task_events" ADD CONSTRAINT "task_events_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."tasks" ADD CONSTRAINT "tasks_instruction_check" CHECK (((length(instruction) >= 1) AND (length(instruction) <= 8000)));
ALTER TABLE businessos."tasks" ADD CONSTRAINT "tasks_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."tasks" ADD CONSTRAINT "tasks_status_check" CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'completed'::text, 'blocked'::text, 'failed'::text, 'cancelled'::text])));
ALTER TABLE businessos."worker_state" ADD CONSTRAINT "worker_state_id_check" CHECK ((id = 'local'::text));
ALTER TABLE businessos."worker_state" ADD CONSTRAINT "worker_state_pkey" PRIMARY KEY (id);
ALTER TABLE businessos."worker_state" ADD CONSTRAINT "worker_state_state_check" CHECK ((state = ANY (ARRAY['idle'::text, 'running'::text, 'blocked'::text])));
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."action_reviews" ADD CONSTRAINT "action_reviews_task_id_fkey" FOREIGN KEY (task_id) REFERENCES businessos.tasks(id);
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."campaigns" ADD CONSTRAINT "campaigns_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."daily_briefings" ADD CONSTRAINT "daily_briefings_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."daily_briefings" ADD CONSTRAINT "daily_briefings_task_id_fkey" FOREIGN KEY (task_id) REFERENCES businessos.tasks(id);
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_campaign_id_business_id_fkey" FOREIGN KEY (campaign_id, business_id) REFERENCES businessos.campaigns(id, business_id);
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."execution_items" ADD CONSTRAINT "execution_items_task_id_fkey" FOREIGN KEY (task_id) REFERENCES businessos.tasks(id);
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."growth_items" ADD CONSTRAINT "growth_items_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_campaign_id_business_id_fkey" FOREIGN KEY (campaign_id, business_id) REFERENCES businessos.campaigns(id, business_id);
ALTER TABLE businessos."money_records" ADD CONSTRAINT "money_records_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."performance_observations" ADD CONSTRAINT "performance_observations_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."task_events" ADD CONSTRAINT "task_events_task_id_fkey" FOREIGN KEY (task_id) REFERENCES businessos.tasks(id);
ALTER TABLE businessos."tasks" ADD CONSTRAINT "tasks_business_id_fkey" FOREIGN KEY (business_id) REFERENCES businessos.businesses(id);
ALTER TABLE businessos."tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id);
ALTER TABLE businessos."action_reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."businesses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."daily_briefings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."execution_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."growth_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."money_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."performance_observations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."task_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE businessos."worker_state" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA businessos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA businessos TO service_role;
INSERT INTO businessos.businesses SELECT * FROM jsonb_populate_recordset(NULL::businessos.businesses, '[{"id":"a8f219cf-1284-4eee-abc0-79aff9faf7c4","slug":"bennie-resources","name":"Bennie Resources","kind":"Software affiliate","objective":"Grow affiliate commissions","currency":"USD","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"c571c9b6-ae55-4807-87d5-9631fc9ad446","slug":"bennie-studio","name":"Bennie Studio","kind":"Services","objective":"Generate qualified leads and close projects","currency":"USD","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"0295f95b-d71f-48ca-af69-7b3fcef4435c","slug":"esspace","name":"ESSPACE","kind":"Education","objective":"Increase educational product sales","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"5715420a-0359-4316-87e8-c3f53a9589e8","slug":"kdp","name":"KDP Publishing","kind":"Books","objective":"Increase book royalties","currency":"USD","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"d91f00e0-18ec-4adb-870c-35ad13e418d6","slug":"personal-brand","name":"BennieTay.com","kind":"Acquisition channel","objective":"Build an owned audience","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"3c80b7d5-94af-41da-9218-ed1975a95cd8","slug":"portfolio","name":"Bennie Portfolio","kind":"Acquisition channel","objective":"Convert portfolio visits into enquiries","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"72d3f5a6-078d-45ae-9dcd-48014a695e63","slug":"shopee","name":"Shopee Affiliate","kind":"Consumer affiliate","objective":"Generate qualified product conversions","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"0697a9ea-a068-4bec-8b0e-17d1d32ed105","slug":"sitefoundry","name":"SiteFoundry","kind":"Website solutions","objective":"Acquire qualified website customers","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"7a49da90-3996-4c56-a251-0cb17e4a7ec5","slug":"thenamednest","name":"TheNamedNest","kind":"Etsy","objective":"Increase digital product sales","currency":"USD","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"},{"id":"57e3654b-0efb-4958-a016-88e008ebb487","slug":"tiktok","name":"TikTok Affiliate","kind":"Consumer affiliate","objective":"Generate qualified product conversions","currency":"MYR","monthly_target":null,"enabled":true,"created_at":"2026-12-13T07:12:45.958Z"}]'::jsonb);
