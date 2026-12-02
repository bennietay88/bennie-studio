# Production migration source and ledger reconciliation

**Compared:** production `main` at `91d445dc12e3916085eec4043e03118f8dc90b04` against connected Supabase project `fxwjwnnqaczdhschqgef` on 2026-12-02. Read-only inspection only.

## Counts

- Source files: 144
- Production ledger entries: 144
- Exact version matches: 44
- Source versions without an exact ledger version: 100
- Ledger versions without an exact source version: 100
- Unique normalized names aligned after removing leading version tokens and trailing date suffixes: 113 (114 source files due to a duplicate normalized source name)
- Source names with no normalized ledger-name match: 30
- Ledger names with no normalized source-name match: 31

**Interpretation:** count or name similarity does not prove that SQL effects are equivalent. There are 100 source versions absent from the ledger and 100 ledger versions absent from source. They require an explicit reviewed mapping or disposition. Do not use `supabase db push`, change ledger entries, or apply migrations based on names alone.

## Focused live catalog reconciliation for the six November candidates (2026-12-02)

Read-only checks against the active `website builder` database compared the six late-November source candidates with their normalized-name ledger entries and their current production objects. Queries inspected `pg_proc`, `pg_trigger`, `pg_policies`, `pg_indexes`, `information_schema.columns`, and role table privileges. No application rows were selected or changed. The ledger stores no SQL hash, so this verifies current catalog behavior and current function bodies, not the exact historical SQL bytes that were originally submitted.

| Source migration | Production ledger row | Live catalog evidence | Disposition |
| --- | --- | --- | --- |
| `20261129122500_dashboard_analytics_summary.sql` | `20261130134719 dashboard_analytics_summary_20261129122500` | `get_dashboard_analytics_summary(uuid,timestamptz,timestamptz,timestamptz)` is present; its `pg_proc.prosrc` MD5 is `1063f0320f6a4514bf5f259777abc557`, matching the source body. It is `SECURITY INVOKER` and executable only by `service_role` (plus owner). | Effect verified; do not replay. |
| `20261129140000_published_website_cache_version.sql` | `20261130134753 published_website_cache_version_20261129140000` | `bs_touch_website_updated_at()` body MD5 `ba01fe3d1a916c7a8f497915431bbac5` matches the source. A `BEFORE UPDATE` trigger on `websites` invokes it as `update_websites_updated_at`; this differs from the source trigger name `bs_websites_updated_at`. Re-running the source would create a second timestamp trigger because it only drops the old name. | Effect verified under a renamed trigger; do not replay. |
| `20261129140401_server_owned_appointment_inserts.sql` | `20261130134844 server_owned_appointment_inserts_20261129140401` | `anon` and `authenticated` lack `INSERT`, `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `appointments`; `service_role` retains all four. The old `Public can insert appointments` policy is absent. Tenant/admin RLS policies remain, but do not grant table privileges. | Effect verified; do not replay. |
| `20261129144938_idempotent_ai_credit_topups.sql` | `20261130134912 idempotent_ai_credit_topups_20261129144938` | Both Stripe idempotency columns and unique partial indexes are present. The old top-up RPC body has since been superseded by `20261202043000_purchased_ai_credit_wallet.sql`; the live body MD5 `32a97a76898610842c66a2b159fbcd29` matches that later source, which reconciles the buyer owner and credits `ai_credit_balances.purchased_credits_remaining`. | Base effect verified; later wallet logic is active. Do not replay the older RPC definition because it would restore the legacy `businesses.ai_credits` behavior. |
| `20261129153000_idempotent_ai_credit_refunds.sql` | `20261130135014 idempotent_ai_credit_refunds_20261129153000` | `related_ledger_id`, `request_id`, `usage_date`, and `is_chatgpt` columns and both debit/refund idempotency indexes are present. The live `validate_and_deduct_credits` and `refund_ai_credits` bodies match `20261202043000_purchased_ai_credit_wallet.sql` (MD5s `731510678423f6dd3efbed61117ce5e7` and `179f89092e9f19760c6e8ae3b2c1e386`). | Base effect verified; later wallet logic is active. Do not replay the older function definitions. |
| `20261129231532_guard_business_entitlement_updates.sql` | `20261130135133 guard_business_entitlement_updates_20261129231532` | The active trigger is `aa_guard_business_entitlement_fields` on `businesses`. Its invoker trigger function body matches the archived Architecture V2 source after stripping SQL comments (MD5 `5a9cce7c2463aa2c659819ab85bc6731`); `private.is_super_admin()` matches the source body exactly. The trigger/function names and evolved body differ from the older file in production `main`. | Live guard effect verified against the matching archived source; do not replay the older main-source version or create a second trigger. |

These six rows are now classified as **present in production or superseded by later production SQL**, not as pending migrations. The original SQL bytes remain unprovable from the ledger alone. The remaining 30 source-only names and 31 ledger-only names still require classification; this focused result does not clear that broader reconciliation gate.

## Candidate normalized name mapping

A repeat read-only comparison on 2026-12-02 normalized source and ledger names by removing leading version tokens and trailing date suffixes, then comparing normalized identifiers. It yields **113 unique names**, represented by **114 source files** because `security_hardening` occurs twice in the source. Of the 114 source files, 44 align to a ledger row with the exact same version; all remaining rows are candidate name mappings only. There are 44 exact source/ledger version matches overall; an exact version with a different recorded name is not represented in this table. The two `security_hardening` source files are materially different SQL, so their shared normalized name is not evidence of equivalent effects. SHA-256 values are `d8a3a84ab67448488a464544785060b8013c26b44c41e47654a3f852999e2766` for `202605180001_security_hardening.sql` and `233541ca146fc7a1480ccdb168c21f7a7160e1d2918db2e00b0632ca9766c3c2` for the exact-version `20260823120948_security_hardening.sql` recorded in the ledger. No SQL hash is stored in the ledger; this table does not establish that a production row ran the same SQL as a source file.

| Source version | Source name | Ledger version | Ledger name | Same version | Mapping note |
| --- | --- | --- | --- | --- | --- |
| 202605180001 | security_hardening | 20260823120948 | security_hardening | no | duplicate source name; SQL hashes differ |
| 202605260002 | update_request_queue | 20260526235043 | update_request_queue | no | — |
| 202607150001 | modernize_settings_policy | 20260716141417 | modernize_settings_policy | no | — |
| 202607160001 | lead_generation_automation_engine | 20260716141503 | lead_generation_automation_engine | no | — |
| 202607160002 | automation_foreign_key_indexes | 20260716141829 | automation_foreign_key_indexes | no | — |
| 202607220001 | public_claims_wordpress_flow | 20260722123921 | public_claims_wordpress_flow | no | — |
| 202607220002 | domain_update_ops_hardening | 20260722131011 | domain_update_ops_hardening | no | — |
| 202607220003 | harden_audit_trigger_function_privileges | 20260722131245 | harden_audit_trigger_function_privileges | no | — |
| 202607220005 | public_plan_offerings | 20260722152124 | public_plan_offerings | no | — |
| 202607220006 | restrict_public_plan_offerings | 20260722152323 | restrict_public_plan_offerings | no | — |
| 202607220007 | plan_sort_order_and_sales_features | 20260722153119 | plan_sort_order_and_sales_features | no | — |
| 20260726004536 | business_stripe_credentials_columns | 20260726004536 | business_stripe_credentials_columns | yes | — |
| 20260811150435 | analytics_events | 20260811150435 | analytics_events | yes | — |
| 20260811150454 | refund_ai_credits | 20260811150454 | refund_ai_credits | yes | — |
| 20260811150534 | analytics_events_user_index | 20260811150534 | analytics_events_user_index | yes | — |
| 202608150001 | revenue_sales_command_center | 20260815151345 | revenue_sales_command_center | no | — |
| 202608160001 | seo_growth_foundation | 20260816063221 | seo_growth_foundation | no | — |
| 202608160002 | seo_growth_advisor_hardening | 20260816063339 | seo_growth_advisor_hardening | no | — |
| 20260823110354 | sales_automation_engine | 20260823110354 | sales_automation_engine | yes | — |
| 20260823120948 | security_hardening | 20260823120948 | security_hardening | yes | duplicate source name |
| 20260823144955 | p0_p1_p2_growth_operations | 20260823144955 | p0_p1_p2_growth_operations | yes | — |
| 20260823145123 | p0_p1_p2_advisor_hardening | 20260823145123 | p0_p1_p2_advisor_hardening | yes | — |
| 20260823150454 | legacy_security_advisor_hardening | 20260823150816 | legacy_security_advisor_hardening | no | — |
| 20260823193000 | malaysia_first_plan_catalogue | 20260823133821 | malaysia_first_plan_catalogue | no | — |
| 20260824114013 | commercial_product_catalogue | 20260824114147 | commercial_product_catalogue | no | — |
| 20260829133254 | protect_sales_call_slots | 20260829133254 | protect_sales_call_slots | yes | — |
| 20260907090000 | premium_growth_catalogue | 20260906221833 | premium_growth_catalogue | no | — |
| 20260907120000 | update_launch_offer | 20260907112809 | update_launch_offer | no | — |
| 20260907133000 | optimize_launch_indexes_and_rls | 20260907113915 | optimize_launch_indexes_and_rls | no | — |
| 20260907134500 | finish_launch_index_rls_cleanup | 20260907113959 | finish_launch_index_rls_cleanup | no | — |
| 20260907140000 | deactivate_legacy_custom_product | 20260907114937 | deactivate_legacy_custom_product | no | — |
| 20260908100000 | website_build_packages | 20260908142835 | website_build_packages | no | — |
| 20260914105922 | otc_mrc_contract_ai_foundation | 20260914105922 | otc_mrc_contract_ai_foundation | yes | — |
| 20260914122307 | restore_recurring_public_model | 20260914122307 | restore_recurring_public_model | yes | — |
| 20260914132414 | production_hardening_ai_webhook | 20260914132414 | production_hardening_ai_webhook | yes | — |
| 20260914142701 | billing_webhook_lifecycle_hardening | 20260914142701 | billing_webhook_lifecycle_hardening | yes | — |
| 20260914150243 | atomic_webhook_claims_and_order_writes | 20260914150243 | atomic_webhook_claims_and_order_writes | yes | — |
| 20260914150623 | analytics_v2_aggregation | 20260914150623 | analytics_v2_aggregation | yes | — |
| 20260914222614 | fix_webhook_first_claim | 20260914222614 | fix_webhook_first_claim | yes | — |
| 20260914222659 | harden_profile_mutations | 20260914222659 | harden_profile_mutations | yes | — |
| 20260914223217 | role_capabilities_and_website_rls | 20260914223217 | role_capabilities_and_website_rls | yes | — |
| 20260914223222 | analytics_exclude_internal_routes | 20260914223222 | analytics_exclude_internal_routes | yes | — |
| 20260915094533 | fulfilment_timing | 20260915094533 | fulfilment_timing | yes | — |
| 20260915104045 | release_reconciliation | 20260915104045 | release_reconciliation | yes | — |
| 20260915110000 | operating_system_foundation | 20260915110000 | operating_system_foundation | yes | — |
| 20260915133628 | operating_system_foundation_reconcile | 20260915133628 | operating_system_foundation_reconcile | yes | — |
| 202609160001 | openai_deepseek_ai_routes | 20260916133923 | openai_deepseek_ai_routes | no | — |
| 20260916090000 | activate_global_recurring_prices | 20260916000825 | activate_global_recurring_prices | no | — |
| 20260916103000 | customer_contract_term_overrides | 20260916001951 | customer_contract_term_overrides | no | — |
| 20260916120000 | prospect_scoring | 20260916062334 | prospect_scoring | no | — |
| 20260916123000 | paid_delivery_handoff | 20260916062351 | paid_delivery_handoff | no | — |
| 20260916130000 | automation_policy_health | 20260916063103 | automation_policy_health | no | — |
| 20260916140000 | finance_ledger_foundation | 20260916064417 | finance_ledger_foundation | no | — |
| 20260916150000 | finance_review_workflows | 20260916102645 | finance_review_workflows | no | — |
| 20260916160000 | finance_fk_indexes | 20260916103728 | finance_fk_indexes | no | — |
| 202609210001 | preview_order_openai_alignment | 20260921150947 | preview_order_openai_alignment | no | — |
| 20260922081427 | portable_handover_offboarding | 20260922081427 | portable_handover_offboarding | yes | — |
| 20260922100000 | finance_v2_safe_aggregation | 20260922042831 | finance_v2_safe_aggregation | no | — |
| 20260923064000 | client_blog_cms_access | 20260922225525 | client_blog_cms_access | no | — |
| 20260923080000 | sales_funnel_engine_v1_v4 | 20260923005306 | sales_funnel_engine_v1_v4 | no | — |
| 20260923093000 | remove_wordpress_platform | 20260923013105 | remove_wordpress_platform | no | — |
| 20260927070000 | commercial_launch_hardening | 20260927064445 | commercial_launch_hardening | no | — |
| 20260927093000 | p2_performance_rls_cleanup | 20260927092708 | p2_performance_rls_cleanup | no | — |
| 20260927111202 | account_affiliate_hardening | 20260927111202 | account_affiliate_hardening | yes | — |
| 20260927111658 | affiliate_application_integrity_hardening | 20260927111658 | affiliate_application_integrity_hardening | yes | — |
| 20260927111955 | affiliate_application_rls_recursion_fix | 20260927111955 | affiliate_application_rls_recursion_fix | yes | — |
| 20260927112119 | business_owner_role_hardening | 20260927112119 | business_owner_role_hardening | yes | — |
| 20260927112955 | account_membership_role_hardening | 20260927112955 | account_membership_role_hardening | yes | — |
| 20260927121400 | affiliate_e2e_hardening | 20260927122726 | affiliate_e2e_hardening | no | — |
| 20261002154000 | allow_pending_business_subscription_status | 20261002154045 | allow_pending_business_subscription_status | no | — |
| 20261014090000 | outreach_permission_and_suppression_reconciliation | 20261014004126 | outreach_permission_and_suppression_reconciliation_20261014 | no | — |
| 20261014120000 | prospect_marketing_consent | 20261014034601 | prospect_marketing_consent_20261014 | no | — |
| 20261014121500 | prospect_consent_email_binding | 20261014035057 | prospect_consent_email_binding_20261014 | no | — |
| 20261017191500 | simple_intro_and_audit_followup | 20261017141710 | simple_intro_and_audit_followup_20261017 | no | — |
| 20261020114000 | otc_waiver_privileged_controls | 20261020034814 | otc_waiver_privileged_controls_20261020 | no | — |
| 20261021130735 | 20261021120000_align_managed_website_page_entitlement | 20261021130735 | 20261021120000_align_managed_website_page_entitlement | yes | — |
| 20261106210000 | permissioned_prospect_followup_preview | 20261106133546 | permissioned_prospect_followup_preview_20261106 | no | — |
| 20261106222000 | leads_preview_source_compatibility | 20261106142009 | leads_preview_source_compatibility_20261106 | no | — |
| 20261106232500 | portfolio_followup_templates | 20261106152933 | portfolio_followup_templates_20261106 | no | — |
| 20261107042454 | enforce_monthly_update_allowance | 20261108012538 | enforce_monthly_update_allowance_20261107 | no | — |
| 20261107050240 | update_request_sla_scope_escalations | 20261108012546 | update_request_sla_scope_escalations_20261107 | no | — |
| 20261107120000 | monthly_growth_reporting_workflow | 20261108012554 | monthly_growth_reporting_workflow_20261107 | no | — |
| 20261111072208 | freeze_rls_initplan_and_duplicate_index | 20261111072208 | freeze_rls_initplan_and_duplicate_index | yes | — |
| 20261112062000 | simple_funnel_addon | 20261111234014 | simple_funnel_addon_20261112 | no | — |
| 20261112200000 | unified_funnel_entitlements | 20261112083816 | unified_funnel_entitlements | no | — |
| 20261113010436 | hostinger_smtp_quota_20261113 | 20261113010436 | hostinger_smtp_quota_20261113 | yes | — |
| 20261113010447 | hostinger_portal_vault_20261113 | 20261113010447 | hostinger_portal_vault_20261113 | yes | — |
| 20261113022143 | hostinger_vault_service_role_claim_fix_20261113 | 20261113022143 | hostinger_vault_service_role_claim_fix_20261113 | yes | — |
| 20261113034253 | harden_authenticated_rpc_definer_exposure_20261113 | 20261113034253 | harden_authenticated_rpc_definer_exposure_20261113 | yes | — |
| 20261113053756 | resend_portal_vault_20261113 | 20261113053756 | resend_portal_vault_20261113 | yes | — |
| 20261113053926 | resend_api_key_validation_fix_20261113 | 20261113053926 | resend_api_key_validation_fix_20261113 | yes | — |
| 202611150001 | admin_sales_follow_up_summary | 20261115054552 | admin_sales_follow_up_summary_20261115 | no | — |
| 20261115062335 | resend_multi_account_routing | 20261115062335 | resend_multi_account_routing | yes | — |
| 20261119150000 | outreach_engine_repair_foundation | 20261119221831 | outreach_engine_repair_foundation_20261119 | no | — |
| 20261120090000 | outreach_completion | 20261120020311 | outreach_completion_20261120 | no | — |
| 20261123123000 | shared_abuse_quota | 20261123042719 | shared_abuse_quota | no | — |
| 20261124160435 | outreach_jurisdiction_expansion | 20261124160435 | outreach_jurisdiction_expansion | yes | — |
| 20261126085416 | delivery_retention | 20261126124110 | delivery_retention_20261126 | no | — |
| 20261126134030 | retire_unused_legacy_tables | 20261126134030 | retire_unused_legacy_tables | yes | — |
| 20261126234559 | private_builder_design_library | 20261126234559 | private_builder_design_library | yes | — |
| 20261129122500 | dashboard_analytics_summary | 20261130134719 | dashboard_analytics_summary_20261129122500 | no | — |
| 20261129140000 | published_website_cache_version | 20261130134753 | published_website_cache_version_20261129140000 | no | — |
| 20261129140401 | server_owned_appointment_inserts | 20261130134844 | server_owned_appointment_inserts_20261129140401 | no | — |
| 20261129144938 | idempotent_ai_credit_topups | 20261130134912 | idempotent_ai_credit_topups_20261129144938 | no | — |
| 20261129153000 | idempotent_ai_credit_refunds | 20261130135014 | idempotent_ai_credit_refunds_20261129153000 | no | — |
| 20261129231532 | guard_business_entitlement_updates | 20261130135133 | guard_business_entitlement_updates_20261129231532 | no | — |
| 20261201224629 | secure_tenant_website_asset_uploads | 20261201224629 | secure_tenant_website_asset_uploads | yes | — |
| 20261201224648 | idempotent_seo_audit_completion_events | 20261201224648 | idempotent_seo_audit_completion_events | yes | — |
| 20261202012103 | p0_remove_unrestricted_public_lead_insert | 20261202012103 | p0_remove_unrestricted_public_lead_insert | yes | — |
| 20261202020000 | platform_traffic_report | 20261202023329 | platform_traffic_report | no | — |
| 20261202030000 | customer_ai_request_queue | 20261202025847 | customer_ai_request_queue | no | — |
| 20261202033000 | customer_ai_queue_admission | 20261202035026 | customer_ai_queue_admission | no | — |
| 20261202043000 | purchased_ai_credit_wallet | 20261202042843 | purchased_ai_credit_wallet | no | — |
| 20261202043100 | customer_ai_account_lifecycle | 20261202041639 | customer_ai_account_lifecycle | no | — |

## Source files with no normalized ledger-name match

| Source file | Source version |
| --- | --- |
| 202605240001_growth_features.sql | 202605240001 |
| 202605260001_local_seo_engine.sql | 202605260001 |
| 202605310001_tracking_event_performance.sql | 202605310001 |
| 202605310002_managed_growth_actions.sql | 202605310002 |
| 202605310003_platform_affiliate_program.sql | 202605310003 |
| 202606030001_template_commercial_metadata.sql | 202606030001 |
| 202606040001_core_preview_button_flow.sql | 202606040001 |
| 202606040002_compliance_market_settings.sql | 202606040002 |
| 202606060001_customer_dashboard_visibility.sql | 202606060001 |
| 202606070001_custom_domain_workflow.sql | 202606070001 |
| 202606080001_template_preview_taxonomy.sql | 202606080001 |
| 202606100001_business_trial_subscription_fields.sql | 202606100001 |
| 202606100002_optional_realtime_publication.sql | 202606100002 |
| 202606210001_industry_content_modules.sql | 202606210001 |
| 202606250001_operational_readiness.sql | 202606250001 |
| 202606250002_public_landing_posts_safety.sql | 202606250002 |
| 202606250003_plan_active_toggle.sql | 202606250003 |
| 202607030001_fix_business_marketing_status_default.sql | 202607030001 |
| 202607110001_platform_staff_prospecting.sql | 202607110001 |
| 202607110002_platform_staff_client_handover.sql | 202607110002 |
| 202607110003_operations_control_layer.sql | 202607110003 |
| 202607110004_operations_compatibility.sql | 202607110004 |
| 202607220004_posts_public_blog_columns.sql | 202607220004 |
| 202607250004_consolidated_supabase_updates.sql | 202607250004 |
| 20260923102000_restrict_profile_bootstrap_rpc.sql | 20260923102000 |
| 20261016173000_reply_first_sales_templates.sql | 20261016173000 |
| 20261016194000_buyer_focused_sales_email_copy.sql | 20261016194000 |
| 20261016202000_inline_website_recommendations_in_sales_email.sql | 20261016202000 |
| 20261020090000_bennie_four_plan_pricing.sql | 20261020090000 |
| 20261119113643_improve_permissioned_prospect_outreach_copy.sql | 20261119113643 |

## Ledger entries with no normalized source-name match

| Ledger version | Ledger name |
| --- | --- |
| 20260916104453 | finance_needs_attention_business_index |
| 20260917235211 | super_admin_complimentary_access |
| 20260917235257 | complimentary_access_fk_index |
| 20260923030102 | account_services_multisite_funnels |
| 20260923032955 | account_services_constraints |
| 20260923064608 | account_workspace_access_blog |
| 20260923065235 | account_workspace_rpc_hardening |
| 20260926142540 | align_prospect_outreach_status_with_app |
| 20260926142726 | allow_prospects_without_domain |
| 20260926154616 | allow_evidence_only_audit_reports_without_score |
| 20260926164133 | align_project_delivery_statuses_with_workflow |
| 20261022230606 | service_contract_revisions_and_request_limits |
| 20261022230631 | operations_workbench |
| 20261022230636 | recovery_and_email_diagnostics |
| 20261025143141 | phase_13d_durable_internal_pilot_storage |
| 20261029130040 | superadmin_email_template_library_20261029 |
| 20261121122229 | remove_managed_plan_minimum_term_20261121 |
| 20261124143458 | prospect_query_performance |
| 20261127005929 | internal_owner_workspace |
| 20261127050535 | multi_site_lifecycle_release |
| 20261127051341 | multi_site_admin_management |
| 20261127085344 | internal_owner_verification |
| 20261128074221 | prospect_deletion_lifecycle |
| 20261128074434 | prospect_deletion_workflow_guards |
| 20261128074618 | prospect_reporting_conversion_guards |
| 20261128074708 | legacy_delete_softening |
| 20261128105616 | external_outreach_eligibility |
| 20261128114328 | restore_manual_prospect_outreach_eligibility |
| 20261130152136 | active_platform_permission_guard |
| 20261201000516 | allow_trusted_database_admin_prospect_soft_delete |
| 20261201001000 | allow_direct_database_admin_permanent_prospect_delete |

## Source candidates recovered from the preserved local checkout

An offline inventory found that four of the 31 ledger-only entries have same-version, same-name SQL files in the preserved release-hardening checkout at `/Users/hanhautay/Documents/Codex/bennie-studio` (branch `codex/release-hardening-20261123`, HEAD `3cf1319b8378fa14b136bd384b10f312cc3807ae`). They are untracked there and absent from production `main` at `91d445d`. The files are byte-identical to copies in `/Users/hanhautay/Documents/Codex/2026-11-28/investigate-and-resolve-the-prospect-deletion/supabase/migrations`. The release-hardening checkout was read only; no files were changed.

| Ledger version | Recovered source file | SHA-256 | Main-source relationship |
| --- | --- | --- | --- |
| 20261128074221 | `20261128074221_prospect_deletion_lifecycle.sql` | `42c2b95f9b9fb0e38512134346e342790834ac93e6c31a1c2db9995a48358c38` | Defines `public.soft_delete_prospect`; current `server/prospectFollowUps.ts` calls this RPC, but production `main` has no migration defining it. Also defines archive/restore/purge RPCs, outreach eligibility triggers and reporting helpers. |
| 20261128074434 | `20261128074434_prospect_deletion_workflow_guards.sql` | `dfd3ac2e4634b2a72d9c59d4630461ecbf1c00c67df2073a4ef1ea6f0afa9b5e` | Adds active-only prospect RLS and `list_archived_prospects`, and adjusts historical analytics relationships. No same-name migration is present in production `main`. |
| 20261128074618 | `20261128074618_prospect_reporting_conversion_guards.sql` | `6389825e7ba6b667bbae6cdd4b3b1c2842e445e89828b5b85ba7a6facfe1205b` | Replaces `admin_growth_summary` and tightens `convert_prospect_to_customer` for archived/deleted records. It supersedes earlier function definitions in production-source migrations, but no same-name migration is present in production `main`. |
| 20261128074708 | `20261128074708_legacy_delete_softening.sql` | `9de803234315d48ab2fff39d8b89574c0e9434215d0728235eed80ec279c679d` | Changes the direct-prospect-delete trigger to call soft deletion for legacy Data API callers. No same-name migration is present in production `main`. |

### Live effect verification for the recovered prospect migrations (2026-12-02)

Read-only catalog checks now confirm the four exact-version ledger rows and the important current effects. The recovered release-hardening files remain unmodified; no application rows were read and no migration was applied.

- The prospect lifecycle columns (`archived_at`, `archived_by`, `deleted_at`, `deleted_by`, `deletion_reason`) and all three partial indexes are present with the intended definitions. The suppression, direct-delete, outbound-message, and outreach-enrollment triggers are active. Direct prospect policies now require active-row scope; the archived-record RPC is the separate retrieval path.
- Current function bodies exactly match the recovered files for suppression guard (`feee646c2dda870f60eb459291608493`), archive (`81b54b46ad7cec011fbc575e774b61ba`), restore (`eadcda6f6acaaa49dcea76c1baacaecf`), bulk soft delete (`c594b08d208777cfaf618aa67edf31de`), permanent delete (`c7787a82ee2bab99e9aaa2b38c27f7f8`), prospect summary (`482dd77c4649b9b0720ebb283ba2b6c8`), workflow enrollment guard (`ab9563bab6dc29ae6f488901d5a0852c`), archived prospect listing (`af5056a1f0c9688d3d2704e18f7b2268`), growth summary (`b279992a65f295598e98be79fb71a548`), conversion (`7a47590174076e48546c851a377899c5`), and sales follow-up summary (`7aae857248371440b1ac934fc1974c4b`). These are MD5 fingerprints of current PostgreSQL `prosrc` compared with local source bodies, not hashes stored in the migration ledger.
- The current foreign-key shape matches the deletion-preservation intent: audit reports, deal-stage events, and sales tasks retain history with `ON DELETE SET NULL`; event/evidence tables and outreach enrollments have no prospect FK. Active/deleted prospect indexes and RLS predicates are live.
- `soft_delete_prospect` has been superseded by ledger migration `20261201000516 allow_trusted_database_admin_prospect_soft_delete`; the current body fingerprint (`587e6ce6c3112e91bb38339efe75b088`) matches its recovered source exactly. `private.reject_direct_prospect_delete` has also been superseded by `20261201001000 allow_direct_database_admin_permanent_prospect_delete`; its body matches the recovered source after case and whitespace normalization (`77d4aed8a0a432f8132cd72a33a1c6c0`). Both successor ledger rows and the live trigger behavior are confirmed. Do not replay the older function definitions.

Read-only `postgres_logs` inspection recovered the two missing DDL submissions by timestamp. The `20261128105616 external_outreach_eligibility` event at `2026-11-28T10:56:16.212Z` defines a 1,944-byte `guard_sales_message_eligibility()` body (MD5 `6230a4810d66cfa21421fc392751192e`) with service-role supplied external-consent evidence checks. The `20261128114328 restore_manual_prospect_outreach_eligibility` event at `2026-11-28T11:43:28.675Z` defines a 3,078-byte body (MD5 `d9ed75aabb331c59888656fbf2646e7e`), exactly matching current production `pg_proc.prosrc`; it retains those evidence checks and adds an allow-listed manual prospect-email path when CRM consent is absent but not withdrawn. The later DDL also replaces the active `sales_messages` eligibility trigger. This confirms the timestamp-to-effect mapping and the live consent rule; the SQL is recoverable from retained production logs, but neither original file exists in the inspected source snapshots and the migration ledger stores no SQL hash. Preserve this customer-facing consent/business rule; do not replay either statement during this deployment round.

This verification establishes that the four recovered lifecycle migrations and their later function revisions are represented in production. It does not establish the exact bytes historically submitted, and it leaves the manual/external outreach guard source gap open. Do not add these files to current production `main`, replay them, or change the ledger until that source-history decision is reviewed.

### Additional candidates in a non-versioned local snapshot

An offline filename inventory of five local migration directories found four more normalized-name candidates among the 31 ledger-only entries in `/Users/hanhautay/Documents/Codex/bennie-studio-architecture-v2/supabase/migrations`. This directory has 146 SQL files and no `.git` metadata in the inspected path, so treat it only as an archival snapshot, not authoritative source history.

| Ledger version/name | Snapshot file | SHA-256 | Version alignment |
| --- | --- | --- | --- |
| `20261121122229 remove_managed_plan_minimum_term_20261121` | `20261121122229_remove_managed_plan_minimum_term_20261121.sql` | `8e33ab3b7afb971af0f6ced4d92ed23b753a736351713ea7283c7d9c8fd1cdb2` | Exact version/name |
| `20261130152136 active_platform_permission_guard` | `20261130170000_active_platform_permission_guard.sql` | `961ac45358710e0c39f593239a1ae9842c2a5f6d896478c984c1e2a9cd020e03` | Name matches; version differs |
| `20261201000516 allow_trusted_database_admin_prospect_soft_delete` | `20261201000516_allow_trusted_database_admin_prospect_soft_delete.sql` | `9055641bbe8dc61ed8dadbc25c8b7f3b4371c708e44f9aed0c630f45747413ad` | Exact version/name |
| `20261201001000 allow_direct_database_admin_permanent_prospect_delete` | `20261201001000_allow_direct_database_admin_permanent_prospect_delete.sql` | `8e1d25a108e92dec24aeb86ec2ad790afd374fa560c3809219ade2816916791e` | Exact version/name |

Across the production `main` tree, the preserved release-hardening checkout, and the other inspected local snapshots, eight ledger-only names have candidate files; seven candidates have exact version/name alignment, and one (`active_platform_permission_guard`) has a version discrepancy. These are source-discovery results only. They do not change the production-main counts above or prove the SQL statements recorded/applied by Supabase.

## Verified effects and release handling

### Current-source isolated SQL smoke checks (2026-12-02)

The six late-November source migrations listed above were executed against synthetic PGlite schemas using the SQL from production `main` at `91d445dc12e3916085eec4043e03118f8dc90b04`. All six smoke checks passed:

- Dashboard analytics summary: expected aggregate values and `service_role`-only execution.
- Published website cache version: update timestamp trigger behavior.
- Server-owned appointment inserts: anonymous/authenticated inserts are denied and the permissive insert policy is removed.
- Idempotent AI credit top-ups: duplicate request safety and `service_role`-only execution.
- Idempotent AI credit refunds: duplicate-debit protection, exact original-cost/date refund, duplicate refund no-op, cross-user/scope rejection, and `service_role`-only execution.
- Business entitlement guard: client-supplied billing/domain entitlements are sanitized, domain changes clear verification state, protected customer updates are rejected, active super-admin and service-role updates are allowed, and suspended super-admin updates are rejected. The selected draft plan and normal business status remain intact while subscription status is forced to `incomplete`.

These are synthetic unit-style migration checks against reduced schemas, not compatibility validation against a restored production schema. They do not establish that every object, policy, trigger, extension, grant, or existing row in the live database is compatible. The migration ledger/source SQL mapping remains unresolved, and no production or Supabase schema changes were made.

### Native PostgreSQL 17.11 smoke (2026-12-02)

The same six source migrations were applied to a disposable PostgreSQL 17.11 cluster and all behavior assertions passed. The repeatable runner and synthetic schema/fixtures are in [`scripts/migration-smoke/`](../scripts/migration-smoke/). The cluster used a private Unix socket, had no network listener, contained synthetic rows only, and was removed after the run.

This confirms native PostgreSQL parsing/execution and the covered behavior against a reduced Supabase-shaped schema. It is stronger than the PGlite check but is not a restored production schema, does not prove that production ledger rows correspond to these SQL bytes, and does not validate compatibility with all production policies/extensions/triggers/data. No shared or production database was accessed or changed. Full migration-source/ledger reconciliation remains unresolved.

Earlier read-only PostgreSQL checks confirmed selected later migration effects: customer AI queue/account lifecycle, purchased-credit objects, traffic-report function, and removal of anonymous public lead inserts. The focused section above now compares current production catalog effects for all six late-November candidates, including exact current function-body fingerprints or documented successor definitions. Because the ledger has no SQL hashes, this is current-effect and source-body evidence rather than proof of the original submitted SQL bytes; wider migration reconciliation remains open.

A read-only catalog query checked the core objects touched by the 30 unmatched source files. Most expected tables and columns exist, while five old tables are absent: `app_error_logs`, `local_seo_locations`, `section_templates`, `website_error_logs`, and `wordpress_project_leads`. The source contains later explicit retirement/removal migrations for these (`20261126134030_retire_unused_legacy_tables.sql` and `20260923093000_remove_wordpress_platform.sql`); their retirement records are in the live ledger as `20261126134030 retire_unused_legacy_tables` and `20260923013105 remove_wordpress_platform`. Current application code does not reference those tables. This is evidence that some source migrations are historical and must not be replayed blindly. In particular, `growth_features`, `local_seo_engine`, `core_preview_button_flow`, `template_preview_taxonomy`, and the broad `consolidated_supabase_updates` file can recreate retired tables; `consolidated_supabase_updates` can also recreate the retired WordPress lead table. Treat these as superseded/retired candidates pending full SQL and ledger-version mapping, not as verified safe no-ops.

Before any production schema command: capture a restorable backup; compare source SQL against live catalogs and the ledger; explicitly classify each unmatched migration as applied-equivalent, superseded/consolidated, unapplied, or obsolete; run outstanding SQL in an isolated PostgreSQL/Supabase clone; review the exact apply set and rollback/forward-recovery steps; then run a bounded production rollout with post-migration verification. No production schema change is authorized by this report.
