# Production migration version inventory — 2026-12-03

> Follow-through: the version inventory below remains accurate, but content hashes now establish 62 ledger-to-Git SQL matches. See [SQL reconciliation](./PRODUCTION_MIGRATION_SQL_RECONCILIATION_20261203.md) and [live schema effects](./COMMERCIAL_SCHEMA_EFFECT_RECONCILIATION_20261203.md). Unresolved version rows are not necessarily unresolved content rows.

Source commit: `11090785a163c1ce4a808ff723fc210d45141905`. Database project: `fxwjwnnqaczdhschqgef`. Complete source tree and ledger version/name rows inspected read-only. No production schema or application data writes.

- Source migrations: 144
- Ledger rows: 144
- Exact version matches: 44
- Source-only versions: 100
- Ledger-only versions: 100

Exact version agreement proves ledger presence, not historical SQL identity. Candidate normalized names are navigation hints, not equivalence or permission to replay. Each unresolved row needs source recovery, actual catalog effect evidence and disposition against later definitions. Do not apply or repair the ledger based on this inventory.

## Exact versions
| Version | Source name | Ledger name | Status |
| --- | --- | --- | --- |
| 20260726004536 | business_stripe_credentials_columns | business_stripe_credentials_columns | Version and name agree; effects not independently established |
| 20260811150435 | analytics_events | analytics_events | Version and name agree; effects not independently established |
| 20260811150454 | refund_ai_credits | refund_ai_credits | Version and name agree; effects not independently established |
| 20260811150534 | analytics_events_user_index | analytics_events_user_index | Version and name agree; effects not independently established |
| 20260823110354 | sales_automation_engine | sales_automation_engine | Version and name agree; effects not independently established |
| 20260823120948 | security_hardening | security_hardening | Version and name agree; effects not independently established |
| 20260823144955 | p0_p1_p2_growth_operations | p0_p1_p2_growth_operations | Version and name agree; effects not independently established |
| 20260823145123 | p0_p1_p2_advisor_hardening | p0_p1_p2_advisor_hardening | Version and name agree; effects not independently established |
| 20260829133254 | protect_sales_call_slots | protect_sales_call_slots | Version and name agree; effects not independently established |
| 20260914105922 | otc_mrc_contract_ai_foundation | otc_mrc_contract_ai_foundation | Version and name agree; effects not independently established |
| 20260914122307 | restore_recurring_public_model | restore_recurring_public_model | Version and name agree; effects not independently established |
| 20260914132414 | production_hardening_ai_webhook | production_hardening_ai_webhook | Version and name agree; effects not independently established |
| 20260914142701 | billing_webhook_lifecycle_hardening | billing_webhook_lifecycle_hardening | Version and name agree; effects not independently established |
| 20260914150243 | atomic_webhook_claims_and_order_writes | atomic_webhook_claims_and_order_writes | Version and name agree; effects not independently established |
| 20260914150623 | analytics_v2_aggregation | analytics_v2_aggregation | Version and name agree; effects not independently established |
| 20260914222614 | fix_webhook_first_claim | fix_webhook_first_claim | Version and name agree; effects not independently established |
| 20260914222659 | harden_profile_mutations | harden_profile_mutations | Version and name agree; effects not independently established |
| 20260914223217 | role_capabilities_and_website_rls | role_capabilities_and_website_rls | Version and name agree; effects not independently established |
| 20260914223222 | analytics_exclude_internal_routes | analytics_exclude_internal_routes | Version and name agree; effects not independently established |
| 20260915094533 | fulfilment_timing | fulfilment_timing | Version and name agree; effects not independently established |
| 20260915104045 | release_reconciliation | release_reconciliation | Version and name agree; effects not independently established |
| 20260915110000 | operating_system_foundation | operating_system_foundation | Version and name agree; effects not independently established |
| 20260915133628 | operating_system_foundation_reconcile | operating_system_foundation_reconcile | Version and name agree; effects not independently established |
| 20260922081427 | portable_handover_offboarding | portable_handover_offboarding | Version and name agree; effects not independently established |
| 20260927111202 | account_affiliate_hardening | account_affiliate_hardening | Version and name agree; effects not independently established |
| 20260927111658 | affiliate_application_integrity_hardening | affiliate_application_integrity_hardening | Version and name agree; effects not independently established |
| 20260927111955 | affiliate_application_rls_recursion_fix | affiliate_application_rls_recursion_fix | Version and name agree; effects not independently established |
| 20260927112119 | business_owner_role_hardening | business_owner_role_hardening | Version and name agree; effects not independently established |
| 20260927112955 | account_membership_role_hardening | account_membership_role_hardening | Version and name agree; effects not independently established |
| 20261021130735 | 20261021120000_align_managed_website_page_entitlement | 20261021120000_align_managed_website_page_entitlement | Version and name agree; effects not independently established |
| 20261111072208 | freeze_rls_initplan_and_duplicate_index | freeze_rls_initplan_and_duplicate_index | Version and name agree; effects not independently established |
| 20261113010436 | hostinger_smtp_quota_20261113 | hostinger_smtp_quota_20261113 | Version and name agree; effects not independently established |
| 20261113010447 | hostinger_portal_vault_20261113 | hostinger_portal_vault_20261113 | Version and name agree; effects not independently established |
| 20261113022143 | hostinger_vault_service_role_claim_fix_20261113 | hostinger_vault_service_role_claim_fix_20261113 | Version and name agree; effects not independently established |
| 20261113034253 | harden_authenticated_rpc_definer_exposure_20261113 | harden_authenticated_rpc_definer_exposure_20261113 | Version and name agree; effects not independently established |
| 20261113053756 | resend_portal_vault_20261113 | resend_portal_vault_20261113 | Version and name agree; effects not independently established |
| 20261113053926 | resend_api_key_validation_fix_20261113 | resend_api_key_validation_fix_20261113 | Version and name agree; effects not independently established |
| 20261115062335 | resend_multi_account_routing | resend_multi_account_routing | Version and name agree; effects not independently established |
| 20261124160435 | outreach_jurisdiction_expansion | outreach_jurisdiction_expansion | Version and name agree; effects not independently established |
| 20261126134030 | retire_unused_legacy_tables | retire_unused_legacy_tables | Version and name agree; effects not independently established |
| 20261126234559 | private_builder_design_library | private_builder_design_library | Version and name agree; effects not independently established |
| 20261201224629 | secure_tenant_website_asset_uploads | secure_tenant_website_asset_uploads | Version and name agree; effects not independently established |
| 20261201224648 | idempotent_seo_audit_completion_events | idempotent_seo_audit_completion_events | Version and name agree; effects not independently established |
| 20261202012103 | p0_remove_unrestricted_public_lead_insert | p0_remove_unrestricted_public_lead_insert | Version and name agree; effects not independently established |

## Source versions without exact ledger match
| Source version | Source name | Candidate ledger versions by normalized name | Disposition |
| --- | --- | --- | --- |
| 202605180001 | security_hardening | None | Unresolved — no replay |
| 202605240001 | growth_features | None | Unresolved — no replay |
| 202605260001 | local_seo_engine | None | Unresolved — no replay |
| 202605260002 | update_request_queue | 20260526235043 update_request_queue | Unresolved — no replay |
| 202605310001 | tracking_event_performance | None | Unresolved — no replay |
| 202605310002 | managed_growth_actions | None | Unresolved — no replay |
| 202605310003 | platform_affiliate_program | None | Unresolved — no replay |
| 202606030001 | template_commercial_metadata | None | Unresolved — no replay |
| 202606040001 | core_preview_button_flow | None | Unresolved — no replay |
| 202606040002 | compliance_market_settings | None | Unresolved — no replay |
| 202606060001 | customer_dashboard_visibility | None | Unresolved — no replay |
| 202606070001 | custom_domain_workflow | None | Unresolved — no replay |
| 202606080001 | template_preview_taxonomy | None | Unresolved — no replay |
| 202606100001 | business_trial_subscription_fields | None | Unresolved — no replay |
| 202606100002 | optional_realtime_publication | None | Unresolved — no replay |
| 202606210001 | industry_content_modules | None | Unresolved — no replay |
| 202606250001 | operational_readiness | None | Unresolved — no replay |
| 202606250002 | public_landing_posts_safety | None | Unresolved — no replay |
| 202606250003 | plan_active_toggle | None | Unresolved — no replay |
| 202607030001 | fix_business_marketing_status_default | None | Unresolved — no replay |
| 202607110001 | platform_staff_prospecting | None | Unresolved — no replay |
| 202607110002 | platform_staff_client_handover | None | Unresolved — no replay |
| 202607110003 | operations_control_layer | None | Unresolved — no replay |
| 202607110004 | operations_compatibility | None | Unresolved — no replay |
| 202607150001 | modernize_settings_policy | 20260716141417 modernize_settings_policy | Unresolved — no replay |
| 202607160001 | lead_generation_automation_engine | 20260716141503 lead_generation_automation_engine | Unresolved — no replay |
| 202607160002 | automation_foreign_key_indexes | 20260716141829 automation_foreign_key_indexes | Unresolved — no replay |
| 202607220001 | public_claims_wordpress_flow | 20260722123921 public_claims_wordpress_flow | Unresolved — no replay |
| 202607220002 | domain_update_ops_hardening | 20260722131011 domain_update_ops_hardening | Unresolved — no replay |
| 202607220003 | harden_audit_trigger_function_privileges | 20260722131245 harden_audit_trigger_function_privileges | Unresolved — no replay |
| 202607220004 | posts_public_blog_columns | None | Unresolved — no replay |
| 202607220005 | public_plan_offerings | 20260722152124 public_plan_offerings | Unresolved — no replay |
| 202607220006 | restrict_public_plan_offerings | 20260722152323 restrict_public_plan_offerings | Unresolved — no replay |
| 202607220007 | plan_sort_order_and_sales_features | 20260722153119 plan_sort_order_and_sales_features | Unresolved — no replay |
| 202607250004 | consolidated_supabase_updates | None | Unresolved — no replay |
| 202608150001 | revenue_sales_command_center | 20260815151345 revenue_sales_command_center | Unresolved — no replay |
| 202608160001 | seo_growth_foundation | 20260816063221 seo_growth_foundation | Unresolved — no replay |
| 202608160002 | seo_growth_advisor_hardening | 20260816063339 seo_growth_advisor_hardening | Unresolved — no replay |
| 20260823150454 | legacy_security_advisor_hardening | 20260823150816 legacy_security_advisor_hardening | Unresolved — no replay |
| 20260823193000 | malaysia_first_plan_catalogue | 20260823133821 malaysia_first_plan_catalogue | Unresolved — no replay |
| 20260824114013 | commercial_product_catalogue | 20260824114147 commercial_product_catalogue | Unresolved — no replay |
| 20260907090000 | premium_growth_catalogue | 20260906221833 premium_growth_catalogue | Unresolved — no replay |
| 20260907120000 | update_launch_offer | 20260907112809 update_launch_offer | Unresolved — no replay |
| 20260907133000 | optimize_launch_indexes_and_rls | 20260907113915 optimize_launch_indexes_and_rls | Unresolved — no replay |
| 20260907134500 | finish_launch_index_rls_cleanup | 20260907113959 finish_launch_index_rls_cleanup | Unresolved — no replay |
| 20260907140000 | deactivate_legacy_custom_product | 20260907114937 deactivate_legacy_custom_product | Unresolved — no replay |
| 20260908100000 | website_build_packages | 20260908142835 website_build_packages | Unresolved — no replay |
| 202609160001 | openai_deepseek_ai_routes | 20260916133923 openai_deepseek_ai_routes | Unresolved — no replay |
| 20260916090000 | activate_global_recurring_prices | 20260916000825 activate_global_recurring_prices | Unresolved — no replay |
| 20260916103000 | customer_contract_term_overrides | 20260916001951 customer_contract_term_overrides | Unresolved — no replay |
| 20260916120000 | prospect_scoring | 20260916062334 prospect_scoring | Unresolved — no replay |
| 20260916123000 | paid_delivery_handoff | 20260916062351 paid_delivery_handoff | Unresolved — no replay |
| 20260916130000 | automation_policy_health | 20260916063103 automation_policy_health | Unresolved — no replay |
| 20260916140000 | finance_ledger_foundation | 20260916064417 finance_ledger_foundation | Unresolved — no replay |
| 20260916150000 | finance_review_workflows | 20260916102645 finance_review_workflows | Unresolved — no replay |
| 20260916160000 | finance_fk_indexes | 20260916103728 finance_fk_indexes | Unresolved — no replay |
| 202609210001 | preview_order_openai_alignment | 20260921150947 preview_order_openai_alignment | Unresolved — no replay |
| 20260922100000 | finance_v2_safe_aggregation | 20260922042831 finance_v2_safe_aggregation | Unresolved — no replay |
| 20260923064000 | client_blog_cms_access | 20260922225525 client_blog_cms_access | Unresolved — no replay |
| 20260923080000 | sales_funnel_engine_v1_v4 | 20260923005306 sales_funnel_engine_v1_v4 | Unresolved — no replay |
| 20260923093000 | remove_wordpress_platform | 20260923013105 remove_wordpress_platform | Unresolved — no replay |
| 20260923102000 | restrict_profile_bootstrap_rpc | None | Unresolved — no replay |
| 20260927070000 | commercial_launch_hardening | 20260927064445 commercial_launch_hardening | Unresolved — no replay |
| 20260927093000 | p2_performance_rls_cleanup | 20260927092708 p2_performance_rls_cleanup | Unresolved — no replay |
| 20260927121400 | affiliate_e2e_hardening | 20260927122726 affiliate_e2e_hardening | Unresolved — no replay |
| 20261002154000 | allow_pending_business_subscription_status | 20261002154045 allow_pending_business_subscription_status | Unresolved — no replay |
| 20261014090000 | outreach_permission_and_suppression_reconciliation | 20261014004126 outreach_permission_and_suppression_reconciliation_20261014 | Unresolved — no replay |
| 20261014120000 | prospect_marketing_consent | 20261014034601 prospect_marketing_consent_20261014 | Unresolved — no replay |
| 20261014121500 | prospect_consent_email_binding | 20261014035057 prospect_consent_email_binding_20261014 | Unresolved — no replay |
| 20261016173000 | reply_first_sales_templates | None | Unresolved — no replay |
| 20261016194000 | buyer_focused_sales_email_copy | None | Unresolved — no replay |
| 20261016202000 | inline_website_recommendations_in_sales_email | None | Unresolved — no replay |
| 20261017191500 | simple_intro_and_audit_followup | 20261017141710 simple_intro_and_audit_followup_20261017 | Unresolved — no replay |
| 20261020090000 | bennie_four_plan_pricing | None | Unresolved — no replay |
| 20261020114000 | otc_waiver_privileged_controls | 20261020034814 otc_waiver_privileged_controls_20261020 | Unresolved — no replay |
| 20261106210000 | permissioned_prospect_followup_preview | 20261106133546 permissioned_prospect_followup_preview_20261106 | Unresolved — no replay |
| 20261106222000 | leads_preview_source_compatibility | 20261106142009 leads_preview_source_compatibility_20261106 | Unresolved — no replay |
| 20261106232500 | portfolio_followup_templates | 20261106152933 portfolio_followup_templates_20261106 | Unresolved — no replay |
| 20261107042454 | enforce_monthly_update_allowance | 20261108012538 enforce_monthly_update_allowance_20261107 | Unresolved — no replay |
| 20261107050240 | update_request_sla_scope_escalations | 20261108012546 update_request_sla_scope_escalations_20261107 | Unresolved — no replay |
| 20261107120000 | monthly_growth_reporting_workflow | 20261108012554 monthly_growth_reporting_workflow_20261107 | Unresolved — no replay |
| 20261112062000 | simple_funnel_addon | 20261111234014 simple_funnel_addon_20261112 | Unresolved — no replay |
| 20261112200000 | unified_funnel_entitlements | 20261112083816 unified_funnel_entitlements | Unresolved — no replay |
| 202611150001 | admin_sales_follow_up_summary | 20261115054552 admin_sales_follow_up_summary_20261115 | Unresolved — no replay |
| 20261119113643 | improve_permissioned_prospect_outreach_copy | None | Unresolved — no replay |
| 20261119150000 | outreach_engine_repair_foundation | 20261119221831 outreach_engine_repair_foundation_20261119 | Unresolved — no replay |
| 20261120090000 | outreach_completion | 20261120020311 outreach_completion_20261120 | Unresolved — no replay |
| 20261123123000 | shared_abuse_quota | 20261123042719 shared_abuse_quota | Unresolved — no replay |
| 20261126085416 | delivery_retention | 20261126124110 delivery_retention_20261126 | Unresolved — no replay |
| 20261129122500 | dashboard_analytics_summary | 20261130134719 dashboard_analytics_summary_20261129122500 | Unresolved — no replay |
| 20261129140000 | published_website_cache_version | 20261130134753 published_website_cache_version_20261129140000 | Unresolved — no replay |
| 20261129140401 | server_owned_appointment_inserts | 20261130134844 server_owned_appointment_inserts_20261129140401 | Unresolved — no replay |
| 20261129144938 | idempotent_ai_credit_topups | 20261130134912 idempotent_ai_credit_topups_20261129144938 | Unresolved — no replay |
| 20261129153000 | idempotent_ai_credit_refunds | 20261130135014 idempotent_ai_credit_refunds_20261129153000 | Unresolved — no replay |
| 20261129231532 | guard_business_entitlement_updates | 20261130135133 guard_business_entitlement_updates_20261129231532 | Unresolved — no replay |
| 20261202020000 | platform_traffic_report | 20261202023329 platform_traffic_report | Unresolved — no replay |
| 20261202030000 | customer_ai_request_queue | 20261202025847 customer_ai_request_queue | Unresolved — no replay |
| 20261202033000 | customer_ai_queue_admission | 20261202035026 customer_ai_queue_admission | Unresolved — no replay |
| 20261202043000 | purchased_ai_credit_wallet | 20261202042843 purchased_ai_credit_wallet | Unresolved — no replay |
| 20261202043100 | customer_ai_account_lifecycle | 20261202041639 customer_ai_account_lifecycle | Unresolved — no replay |

## Ledger versions without exact source match
| Ledger version | Ledger name | Candidate source versions by normalized name | Disposition |
| --- | --- | --- | --- |
| 20260526235043 | update_request_queue | 202605260002 update_request_queue | Unresolved — recover exact source / verify effects |
| 20260716141417 | modernize_settings_policy | 202607150001 modernize_settings_policy | Unresolved — recover exact source / verify effects |
| 20260716141503 | lead_generation_automation_engine | 202607160001 lead_generation_automation_engine | Unresolved — recover exact source / verify effects |
| 20260716141829 | automation_foreign_key_indexes | 202607160002 automation_foreign_key_indexes | Unresolved — recover exact source / verify effects |
| 20260722123921 | public_claims_wordpress_flow | 202607220001 public_claims_wordpress_flow | Unresolved — recover exact source / verify effects |
| 20260722131011 | domain_update_ops_hardening | 202607220002 domain_update_ops_hardening | Unresolved — recover exact source / verify effects |
| 20260722131245 | harden_audit_trigger_function_privileges | 202607220003 harden_audit_trigger_function_privileges | Unresolved — recover exact source / verify effects |
| 20260722152124 | public_plan_offerings | 202607220005 public_plan_offerings | Unresolved — recover exact source / verify effects |
| 20260722152323 | restrict_public_plan_offerings | 202607220006 restrict_public_plan_offerings | Unresolved — recover exact source / verify effects |
| 20260722153119 | plan_sort_order_and_sales_features | 202607220007 plan_sort_order_and_sales_features | Unresolved — recover exact source / verify effects |
| 20260815151345 | revenue_sales_command_center | 202608150001 revenue_sales_command_center | Unresolved — recover exact source / verify effects |
| 20260816063221 | seo_growth_foundation | 202608160001 seo_growth_foundation | Unresolved — recover exact source / verify effects |
| 20260816063339 | seo_growth_advisor_hardening | 202608160002 seo_growth_advisor_hardening | Unresolved — recover exact source / verify effects |
| 20260823133821 | malaysia_first_plan_catalogue | 20260823193000 malaysia_first_plan_catalogue | Unresolved — recover exact source / verify effects |
| 20260823150816 | legacy_security_advisor_hardening | 20260823150454 legacy_security_advisor_hardening | Unresolved — recover exact source / verify effects |
| 20260824114147 | commercial_product_catalogue | 20260824114013 commercial_product_catalogue | Unresolved — recover exact source / verify effects |
| 20260906221833 | premium_growth_catalogue | 20260907090000 premium_growth_catalogue | Unresolved — recover exact source / verify effects |
| 20260907112809 | update_launch_offer | 20260907120000 update_launch_offer | Unresolved — recover exact source / verify effects |
| 20260907113915 | optimize_launch_indexes_and_rls | 20260907133000 optimize_launch_indexes_and_rls | Unresolved — recover exact source / verify effects |
| 20260907113959 | finish_launch_index_rls_cleanup | 20260907134500 finish_launch_index_rls_cleanup | Unresolved — recover exact source / verify effects |
| 20260907114937 | deactivate_legacy_custom_product | 20260907140000 deactivate_legacy_custom_product | Unresolved — recover exact source / verify effects |
| 20260908142835 | website_build_packages | 20260908100000 website_build_packages | Unresolved — recover exact source / verify effects |
| 20260916000825 | activate_global_recurring_prices | 20260916090000 activate_global_recurring_prices | Unresolved — recover exact source / verify effects |
| 20260916001951 | customer_contract_term_overrides | 20260916103000 customer_contract_term_overrides | Unresolved — recover exact source / verify effects |
| 20260916062334 | prospect_scoring | 20260916120000 prospect_scoring | Unresolved — recover exact source / verify effects |
| 20260916062351 | paid_delivery_handoff | 20260916123000 paid_delivery_handoff | Unresolved — recover exact source / verify effects |
| 20260916063103 | automation_policy_health | 20260916130000 automation_policy_health | Unresolved — recover exact source / verify effects |
| 20260916064417 | finance_ledger_foundation | 20260916140000 finance_ledger_foundation | Unresolved — recover exact source / verify effects |
| 20260916102645 | finance_review_workflows | 20260916150000 finance_review_workflows | Unresolved — recover exact source / verify effects |
| 20260916103728 | finance_fk_indexes | 20260916160000 finance_fk_indexes | Unresolved — recover exact source / verify effects |
| 20260916104453 | finance_needs_attention_business_index | None | Unresolved — recover exact source / verify effects |
| 20260916133923 | openai_deepseek_ai_routes | 202609160001 openai_deepseek_ai_routes | Unresolved — recover exact source / verify effects |
| 20260917235211 | super_admin_complimentary_access | None | Unresolved — recover exact source / verify effects |
| 20260917235257 | complimentary_access_fk_index | None | Unresolved — recover exact source / verify effects |
| 20260921150947 | preview_order_openai_alignment | 202609210001 preview_order_openai_alignment | Unresolved — recover exact source / verify effects |
| 20260922042831 | finance_v2_safe_aggregation | 20260922100000 finance_v2_safe_aggregation | Unresolved — recover exact source / verify effects |
| 20260922225525 | client_blog_cms_access | 20260923064000 client_blog_cms_access | Unresolved — recover exact source / verify effects |
| 20260923005306 | sales_funnel_engine_v1_v4 | 20260923080000 sales_funnel_engine_v1_v4 | Unresolved — recover exact source / verify effects |
| 20260923013105 | remove_wordpress_platform | 20260923093000 remove_wordpress_platform | Unresolved — recover exact source / verify effects |
| 20260923030102 | account_services_multisite_funnels | None | Unresolved — recover exact source / verify effects |
| 20260923032955 | account_services_constraints | None | Unresolved — recover exact source / verify effects |
| 20260923064608 | account_workspace_access_blog | None | Unresolved — recover exact source / verify effects |
| 20260923065235 | account_workspace_rpc_hardening | None | Unresolved — recover exact source / verify effects |
| 20260926142540 | align_prospect_outreach_status_with_app | None | Unresolved — recover exact source / verify effects |
| 20260926142726 | allow_prospects_without_domain | None | Unresolved — recover exact source / verify effects |
| 20260926154616 | allow_evidence_only_audit_reports_without_score | None | Unresolved — recover exact source / verify effects |
| 20260926164133 | align_project_delivery_statuses_with_workflow | None | Unresolved — recover exact source / verify effects |
| 20260927064445 | commercial_launch_hardening | 20260927070000 commercial_launch_hardening | Unresolved — recover exact source / verify effects |
| 20260927092708 | p2_performance_rls_cleanup | 20260927093000 p2_performance_rls_cleanup | Unresolved — recover exact source / verify effects |
| 20260927122726 | affiliate_e2e_hardening | 20260927121400 affiliate_e2e_hardening | Unresolved — recover exact source / verify effects |
| 20261002154045 | allow_pending_business_subscription_status | 20261002154000 allow_pending_business_subscription_status | Unresolved — recover exact source / verify effects |
| 20261014004126 | outreach_permission_and_suppression_reconciliation_20261014 | 20261014090000 outreach_permission_and_suppression_reconciliation | Unresolved — recover exact source / verify effects |
| 20261014034601 | prospect_marketing_consent_20261014 | 20261014120000 prospect_marketing_consent | Unresolved — recover exact source / verify effects |
| 20261014035057 | prospect_consent_email_binding_20261014 | 20261014121500 prospect_consent_email_binding | Unresolved — recover exact source / verify effects |
| 20261017141710 | simple_intro_and_audit_followup_20261017 | 20261017191500 simple_intro_and_audit_followup | Unresolved — recover exact source / verify effects |
| 20261020034814 | otc_waiver_privileged_controls_20261020 | 20261020114000 otc_waiver_privileged_controls | Unresolved — recover exact source / verify effects |
| 20261022230606 | service_contract_revisions_and_request_limits | None | Unresolved — recover exact source / verify effects |
| 20261022230631 | operations_workbench | None | Unresolved — recover exact source / verify effects |
| 20261022230636 | recovery_and_email_diagnostics | None | Unresolved — recover exact source / verify effects |
| 20261025143141 | phase_13d_durable_internal_pilot_storage | None | Unresolved — recover exact source / verify effects |
| 20261029130040 | superadmin_email_template_library_20261029 | None | Unresolved — recover exact source / verify effects |
| 20261106133546 | permissioned_prospect_followup_preview_20261106 | 20261106210000 permissioned_prospect_followup_preview | Unresolved — recover exact source / verify effects |
| 20261106142009 | leads_preview_source_compatibility_20261106 | 20261106222000 leads_preview_source_compatibility | Unresolved — recover exact source / verify effects |
| 20261106152933 | portfolio_followup_templates_20261106 | 20261106232500 portfolio_followup_templates | Unresolved — recover exact source / verify effects |
| 20261108012538 | enforce_monthly_update_allowance_20261107 | 20261107042454 enforce_monthly_update_allowance | Unresolved — recover exact source / verify effects |
| 20261108012546 | update_request_sla_scope_escalations_20261107 | 20261107050240 update_request_sla_scope_escalations | Unresolved — recover exact source / verify effects |
| 20261108012554 | monthly_growth_reporting_workflow_20261107 | 20261107120000 monthly_growth_reporting_workflow | Unresolved — recover exact source / verify effects |
| 20261111234014 | simple_funnel_addon_20261112 | 20261112062000 simple_funnel_addon | Unresolved — recover exact source / verify effects |
| 20261112083816 | unified_funnel_entitlements | 20261112200000 unified_funnel_entitlements | Unresolved — recover exact source / verify effects |
| 20261115054552 | admin_sales_follow_up_summary_20261115 | 202611150001 admin_sales_follow_up_summary | Unresolved — recover exact source / verify effects |
| 20261119221831 | outreach_engine_repair_foundation_20261119 | 20261119150000 outreach_engine_repair_foundation | Unresolved — recover exact source / verify effects |
| 20261120020311 | outreach_completion_20261120 | 20261120090000 outreach_completion | Unresolved — recover exact source / verify effects |
| 20261121122229 | remove_managed_plan_minimum_term_20261121 | None | Unresolved — recover exact source / verify effects |
| 20261123042719 | shared_abuse_quota | 20261123123000 shared_abuse_quota | Unresolved — recover exact source / verify effects |
| 20261124143458 | prospect_query_performance | None | Unresolved — recover exact source / verify effects |
| 20261126124110 | delivery_retention_20261126 | 20261126085416 delivery_retention | Unresolved — recover exact source / verify effects |
| 20261127005929 | internal_owner_workspace | None | Unresolved — recover exact source / verify effects |
| 20261127050535 | multi_site_lifecycle_release | None | Unresolved — recover exact source / verify effects |
| 20261127051341 | multi_site_admin_management | None | Unresolved — recover exact source / verify effects |
| 20261127085344 | internal_owner_verification | None | Unresolved — recover exact source / verify effects |
| 20261128074221 | prospect_deletion_lifecycle | None | Unresolved — recover exact source / verify effects |
| 20261128074434 | prospect_deletion_workflow_guards | None | Unresolved — recover exact source / verify effects |
| 20261128074618 | prospect_reporting_conversion_guards | None | Unresolved — recover exact source / verify effects |
| 20261128074708 | legacy_delete_softening | None | Unresolved — recover exact source / verify effects |
| 20261128105616 | external_outreach_eligibility | None | Unresolved — recover exact source / verify effects |
| 20261128114328 | restore_manual_prospect_outreach_eligibility | None | Unresolved — recover exact source / verify effects |
| 20261130134719 | dashboard_analytics_summary_20261129122500 | 20261129122500 dashboard_analytics_summary | Unresolved — recover exact source / verify effects |
| 20261130134753 | published_website_cache_version_20261129140000 | 20261129140000 published_website_cache_version | Unresolved — recover exact source / verify effects |
| 20261130134844 | server_owned_appointment_inserts_20261129140401 | 20261129140401 server_owned_appointment_inserts | Unresolved — recover exact source / verify effects |
| 20261130134912 | idempotent_ai_credit_topups_20261129144938 | 20261129144938 idempotent_ai_credit_topups | Unresolved — recover exact source / verify effects |
| 20261130135014 | idempotent_ai_credit_refunds_20261129153000 | 20261129153000 idempotent_ai_credit_refunds | Unresolved — recover exact source / verify effects |
| 20261130135133 | guard_business_entitlement_updates_20261129231532 | 20261129231532 guard_business_entitlement_updates | Unresolved — recover exact source / verify effects |
| 20261130152136 | active_platform_permission_guard | None | Unresolved — recover exact source / verify effects |
| 20261201000516 | allow_trusted_database_admin_prospect_soft_delete | None | Unresolved — recover exact source / verify effects |
| 20261201001000 | allow_direct_database_admin_permanent_prospect_delete | None | Unresolved — recover exact source / verify effects |
| 20261202023329 | platform_traffic_report | 20261202020000 platform_traffic_report | Unresolved — recover exact source / verify effects |
| 20261202025847 | customer_ai_request_queue | 20261202030000 customer_ai_request_queue | Unresolved — recover exact source / verify effects |
| 20261202035026 | customer_ai_queue_admission | 20261202033000 customer_ai_queue_admission | Unresolved — recover exact source / verify effects |
| 20261202041639 | customer_ai_account_lifecycle | 20261202043100 customer_ai_account_lifecycle | Unresolved — recover exact source / verify effects |
| 20261202042843 | purchased_ai_credit_wallet | 20261202043000 purchased_ai_credit_wallet | Unresolved — recover exact source / verify effects |

See [prior catalog evidence](./PRODUCTION_MIGRATION_RECONCILIATION.md) for previously verified effects and superseded SQL. The historical effect evidence remains separate from this inventory.
