# Recorded migration SQL to Git reconciliation — 2026-12-03

Main: `11090785a163c1ce4a808ff723fc210d45141905`. Production database: `fxwjwnnqaczdhschqgef`. All 144 ledger entries have a nonempty statements array. This is a read-only comparison of recorded SQL, not an assertion of identical historical migration execution or full production schema compatibility.

## Method and results

Join recorded statements using a single LF. Compute Git blob SHA-1 using UTF-8 byte length and the Git blob header, then compare with every SQL blob in the complete main tree. Independently try removal of terminal CR/LF characters and replacement with exactly one final LF. No SQL syntax, internal whitespace, comments, or string literals are normalized. No customer data or raw ledger SQL is copied into the report. An unmatched hash does not imply an unapplied migration. Multi-statement serialization may differ.

- 49 ledger rows match exact Git SQL bytes.
- 13 additional rows match after final-newline adjustment only.
- 82 ledger rows remain unmatched by these methods.
- 58 distinct files under supabase/migrations match recorded SQL; 86 source migration files do not match by these methods. Other matches are rollout scripts, not new migrations.
- The original version counts remain 44 exact versions, 100 source-only versions and 100 ledger-only versions. This content-based comparison is a separate metric.
- Do not replay or repair any ledger entries based on matching alone. Verify effects and ordering, including later superseding migrations.

## Ledger rows with matching content
| Ledger version | Name | Exact recorded SQL blob SHA-1 | Matched Git path(s) | Evidence |
| --- | --- | --- | --- | --- |
| 20260526235043 | update_request_queue | 5c63130e574fc0429988a3a868fedb26ce20b89e | supabase/migrations/202605260002_update_request_queue.sql | Final newline only |
| 20260716141417 | modernize_settings_policy | 41a31114998879082367cdaacd251c8212fa9736 | supabase/migrations/202607150001_modernize_settings_policy.sql | Final newline only |
| 20260716141503 | lead_generation_automation_engine | 9516b4b52129128c8c65e85e62a04c2bcffae3cc | supabase/migrations/202607160001_lead_generation_automation_engine.sql | Final newline only |
| 20260716141829 | automation_foreign_key_indexes | 9a603cb3837124fb7e80ffc5450649b2fb01b96f | supabase/migrations/202607160002_automation_foreign_key_indexes.sql | Final newline only |
| 20260722131245 | harden_audit_trigger_function_privileges | b93729ac76566e705526e6261f1f7e88917e1cba | supabase/migrations/202607220003_harden_audit_trigger_function_privileges.sql | Final newline only |
| 20260816063221 | seo_growth_foundation | b821b9cf69e064c244ef580a0c7ffaa5a14e6aab | supabase/migrations/202608160001_seo_growth_foundation.sql | Exact bytes |
| 20260816063339 | seo_growth_advisor_hardening | 65ffd437f29aaa5cc5090e7096c337720177893c | supabase/migrations/202608160002_seo_growth_advisor_hardening.sql | Exact bytes |
| 20260823110354 | sales_automation_engine | 9b3a400bc99d003c0fa1bab4da816998511ad53d | supabase/migrations/20260823110354_sales_automation_engine.sql | Exact bytes |
| 20260823120948 | security_hardening | d71ca9aa92ac79fa39ce87cccea960266ffdf131 | supabase/migrations/20260823120948_security_hardening.sql | Exact bytes |
| 20260823144955 | p0_p1_p2_growth_operations | 9e3c47508b6c7ddca90e50ce7e15a85ee79a37dc | supabase/migrations/20260823144955_p0_p1_p2_growth_operations.sql | Exact bytes |
| 20260823145123 | p0_p1_p2_advisor_hardening | 92e452508497238f035f7f99f46decd156b3d75c | supabase/migrations/20260823145123_p0_p1_p2_advisor_hardening.sql | Exact bytes |
| 20260823150816 | legacy_security_advisor_hardening | e7b4e697c8178ac8ba909b9fb1185f5ded0c3478 | supabase/migrations/20260823150454_legacy_security_advisor_hardening.sql | Exact bytes |
| 20260829133254 | protect_sales_call_slots | be75117af8249c3c3787564fafc4de382be26471 | supabase/migrations/20260829133254_protect_sales_call_slots.sql | Final newline only |
| 20260914132414 | production_hardening_ai_webhook | f65f16899f64cc45269e553de93948ef622c5742 | supabase/migrations/20260914132414_production_hardening_ai_webhook.sql | Exact bytes |
| 20260914150623 | analytics_v2_aggregation | 49d39ccbe97cb4611be40cfdea7641726e869231 | supabase/migrations/20260914150623_analytics_v2_aggregation.sql | Final newline only |
| 20260915094533 | fulfilment_timing | ba9d822d5763c5e5adfe9199d373477f0350403c | supabase/migrations/20260915094533_fulfilment_timing.sql | Exact bytes |
| 20260916063103 | automation_policy_health | e46f59319f6642db6aa14539bc8c0f3edab84d28 | supabase/migrations/20260916130000_automation_policy_health.sql | Final newline only |
| 20260922081427 | portable_handover_offboarding | fe36a4f3e6038488ccc72cb51456d47a41d92c50 | supabase/migrations/20260922081427_portable_handover_offboarding.sql | Final newline only |
| 20260923005306 | sales_funnel_engine_v1_v4 | e02df704304fbee95eef1bfb6c98f998ebbd38e1 | supabase/migrations/20260923080000_sales_funnel_engine_v1_v4.sql | Exact bytes |
| 20260923013105 | remove_wordpress_platform | d9e9f53e9f1e39ad592893f6e4ff862c8cbfb0f5 | supabase/migrations/20260923093000_remove_wordpress_platform.sql | Exact bytes |
| 20260927064445 | commercial_launch_hardening | 25349eb3c6d5d24b0290b65540113af747d6c613 | supabase/migrations/20260927070000_commercial_launch_hardening.sql | Exact bytes |
| 20260927092708 | p2_performance_rls_cleanup | 9fc8eb845f50f7c00a4903f39b8550e935bba8c5 | supabase/migrations/20260927093000_p2_performance_rls_cleanup.sql | Exact bytes |
| 20260927111202 | account_affiliate_hardening | 116b482c6aca3325f79f77765623a2253ad2350a | supabase/migrations/20260927111202_account_affiliate_hardening.sql | Exact bytes |
| 20260927111658 | affiliate_application_integrity_hardening | ea424d8e345454bbe37fd1e24ff56194e65001c1 | supabase/migrations/20260927111658_affiliate_application_integrity_hardening.sql | Exact bytes |
| 20260927111955 | affiliate_application_rls_recursion_fix | 1176f69d949459169562d0b0e4a473acbc3e20d1 | supabase/migrations/20260927111955_affiliate_application_rls_recursion_fix.sql | Exact bytes |
| 20260927112119 | business_owner_role_hardening | d2552fc3030e2c8e3f5f53995ee1ba05a50fb4b3 | supabase/migrations/20260927112119_business_owner_role_hardening.sql | Exact bytes |
| 20260927112955 | account_membership_role_hardening | 3be7f7288daa0ddfb0e2668b25af433a3adc90dc | supabase/migrations/20260927112955_account_membership_role_hardening.sql | Exact bytes |
| 20260927122726 | affiliate_e2e_hardening | 4e745694b99c38b2422e58d73b8b5c6335774d30 | supabase/migrations/20260927121400_affiliate_e2e_hardening.sql | Final newline only |
| 20261014004126 | outreach_permission_and_suppression_reconciliation_20261014 | 69162412ab8777b08cf605bcbcc55d8ecd4a314e | supabase/migrations/20261014090000_outreach_permission_and_suppression_reconciliation.sql | Exact bytes |
| 20261014034601 | prospect_marketing_consent_20261014 | 7b67d874d7bc2a720088c0640c69d9d2fc52349d | supabase/migrations/20261014120000_prospect_marketing_consent.sql | Exact bytes |
| 20261014035057 | prospect_consent_email_binding_20261014 | 1b3f72e4c3b403dc1c63845cb22770d19261ee59 | supabase/migrations/20261014121500_prospect_consent_email_binding.sql | Exact bytes |
| 20261017141710 | simple_intro_and_audit_followup_20261017 | 7666e84590b5edcd33305e513fde4d62f3662a47 | supabase/migrations/20261017191500_simple_intro_and_audit_followup.sql | Final newline only |
| 20261020034814 | otc_waiver_privileged_controls_20261020 | b1919f4795425d4c472721f79619190fd822acfb | supabase/migrations/20261020114000_otc_waiver_privileged_controls.sql | Exact bytes |
| 20261106133546 | permissioned_prospect_followup_preview_20261106 | 14d2ecdd1a5881a352671c5b975e53cb36d9a127 | supabase/migrations/20261106210000_permissioned_prospect_followup_preview.sql | Exact bytes |
| 20261106142009 | leads_preview_source_compatibility_20261106 | 9def3ef4a471c21ac05d61083eb82a1c4730dc3f | supabase/migrations/20261106222000_leads_preview_source_compatibility.sql | Exact bytes |
| 20261106152933 | portfolio_followup_templates_20261106 | a7b403130464fcfa1d847d5fa1f1bb362b986288 | supabase/migrations/20261106232500_portfolio_followup_templates.sql | Exact bytes |
| 20261108012538 | enforce_monthly_update_allowance_20261107 | ea7409502d7b73541d30d168b5ee5284ab766758 | supabase/migrations/20261107042454_enforce_monthly_update_allowance.sql | Exact bytes |
| 20261108012546 | update_request_sla_scope_escalations_20261107 | 46e6c434b6e5574726124975c10a3b5e4ed7aad7 | supabase/migrations/20261107050240_update_request_sla_scope_escalations.sql | Exact bytes |
| 20261108012554 | monthly_growth_reporting_workflow_20261107 | 45b51330d1d1ce19bfeabbb0e5cbb5a8c02e9d2d | supabase/migrations/20261107120000_monthly_growth_reporting_workflow.sql | Exact bytes |
| 20261111234014 | simple_funnel_addon_20261112 | 4f6e52553262aa0c817a4077cfe05b2e95698308 | supabase/migrations/20261112062000_simple_funnel_addon.sql | Exact bytes |
| 20261112083816 | unified_funnel_entitlements | 4722bd56dad1360fa42371986fe43afa12ad9fbc | supabase/migrations/20261112200000_unified_funnel_entitlements.sql | Exact bytes |
| 20261113010436 | hostinger_smtp_quota_20261113 | ed38f8c434a209569c0b408d42cdfe633c5518f0 | supabase/migrations/20261113010436_hostinger_smtp_quota_20261113.sql | Exact bytes |
| 20261113010447 | hostinger_portal_vault_20261113 | 58c98b44443107c2ba640245d185df3bbe129bc5 | supabase/migrations/20261113010447_hostinger_portal_vault_20261113.sql | Exact bytes |
| 20261113053756 | resend_portal_vault_20261113 | fdcb4fed900a4eefb1953a10d07bc5993890b870 | supabase/migrations/20261113053756_resend_portal_vault_20261113.sql | Exact bytes |
| 20261115054552 | admin_sales_follow_up_summary_20261115 | 73810fe419684a4defd77142142d2efa494ef481 | supabase/migrations/202611150001_admin_sales_follow_up_summary.sql | Exact bytes |
| 20261115062335 | resend_multi_account_routing | 32534151b52d99dc368256b04587e256e1c58867 | supabase/migrations/20261115062335_resend_multi_account_routing.sql | Exact bytes |
| 20261119221831 | outreach_engine_repair_foundation_20261119 | c0a132305726d25a32fbd2089767b7b28292de93 | supabase/migrations/20261119150000_outreach_engine_repair_foundation.sql | Exact bytes |
| 20261120020311 | outreach_completion_20261120 | 5192bfbaf1d0275e03ea154f61dc5c1b2c4b3045 | supabase/migrations/20261120090000_outreach_completion.sql | Exact bytes |
| 20261123042719 | shared_abuse_quota | 69ea438d97dce5e125ebdfd5f5e29257744ea4ba | supabase/migrations/20261123123000_shared_abuse_quota.sql | Exact bytes |
| 20261124160435 | outreach_jurisdiction_expansion | 55c7f6326a779ffb109d6267fc82f96ccae35db7 | supabase/migrations/20261124160435_outreach_jurisdiction_expansion.sql | Final newline only |
| 20261126124110 | delivery_retention_20261126 | a568697ef7dd8bbf05d005052e3f2f26887e618a | supabase/migrations/20261126085416_delivery_retention.sql | Exact bytes |
| 20261126134030 | retire_unused_legacy_tables | 8f610696d3b39f3c0eeb23d58e34f072500e80c5 | supabase/migrations/20261126134030_retire_unused_legacy_tables.sql | Final newline only |
| 20261126234559 | private_builder_design_library | 39d0333c043e511e58115b2433220197fcab0a93 | supabase/migrations/20261126234559_private_builder_design_library.sql | Exact bytes |
| 20261127050535 | multi_site_lifecycle_release | d96f656f3c5c44680bcd4e2f8584e3113a09ff86 | supabase/rollout/multi_site_lifecycle.sql | Exact bytes |
| 20261127051341 | multi_site_admin_management | ccadcbbdac892bdb5eb9f4f4ad795c2f29a104d8 | supabase/rollout/multi_site_admin.sql | Exact bytes |
| 20261127085344 | internal_owner_verification | 3a2cd9090051f1f4ecacd7d50f6611d248b2edc3 | supabase/rollout/internal_owner_verification.sql | Exact bytes |
| 20261128114328 | restore_manual_prospect_outreach_eligibility | db5d29549c9c52b2c7f578a329b4144cd409f5de | supabase/rollout/external_outreach_eligibility.sql | Exact bytes |
| 20261202023329 | platform_traffic_report | 92cbe8128a342c64762ed27e7d07ec3c39e9827d | supabase/migrations/20261202020000_platform_traffic_report.sql | Exact bytes |
| 20261202025847 | customer_ai_request_queue | 67a1c882c503c86b8ecd5fb3a016393265fa3baf | supabase/migrations/20261202030000_customer_ai_request_queue.sql | Exact bytes |
| 20261202035026 | customer_ai_queue_admission | c66296125b0f59c088818040ecb63e105b73f575 | supabase/migrations/20261202033000_customer_ai_queue_admission.sql | Exact bytes |
| 20261202041639 | customer_ai_account_lifecycle | 3fe4f124dd23b0b69f7f0b03b281a8779fb55c03 | supabase/migrations/20261202043100_customer_ai_account_lifecycle.sql | Exact bytes |
| 20261202042843 | purchased_ai_credit_wallet | 837c1f01a9a7ce0676ec310a853e39eb6fdbaf55 | supabase/migrations/20261202043000_purchased_ai_credit_wallet.sql | Exact bytes |

## Ledger rows requiring further review
| Ledger version | Name | Recorded SQL blob SHA-1 | Bytes | Candidate source name match | Disposition |
| --- | --- | --- | --- | --- | --- |
| 20260722123921 | public_claims_wordpress_flow | bc4fdac410b535a8eeb8db00ae325109850bcee6 | 6593 | supabase/migrations/202607220001_public_claims_wordpress_flow.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260722131011 | domain_update_ops_hardening | 1c45b064e550eedb110f72130ab73015b0d8ffbb | 6280 | supabase/migrations/202607220002_domain_update_ops_hardening.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260722152124 | public_plan_offerings | 6225804006c298aaa64fca35711e7a1bc9cc1746 | 337 | supabase/migrations/202607220005_public_plan_offerings.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260722152323 | restrict_public_plan_offerings | 527432a0dc55bfeee644dddc59a27f9f0b25a76a | 90 | supabase/migrations/202607220006_restrict_public_plan_offerings.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260722153119 | plan_sort_order_and_sales_features | 024a30de48655caf4bdb5055c9ef1cc6d31648d0 | 1049 | supabase/migrations/202607220007_plan_sort_order_and_sales_features.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260726004536 | business_stripe_credentials_columns | 987dbb22caff07d3fa56dc9ec81b8e930d835749 | 425 | supabase/migrations/20260726004536_business_stripe_credentials_columns.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260811150435 | analytics_events | c824403fd8bac23e27860a932847f4fe5d72d09e | 1396 | supabase/migrations/20260811150435_analytics_events.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260811150454 | refund_ai_credits | 6d1e47c74f876a853289c4b2f9579462886f5fe7 | 1794 | supabase/migrations/20260811150454_refund_ai_credits.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260811150534 | analytics_events_user_index | df5053d1b2ca61915b415d8e1f78e719326f2484 | 118 | supabase/migrations/20260811150534_analytics_events_user_index.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260815151345 | revenue_sales_command_center | 4196eb624027d0c3ed6a8176c822f4628325705e | 1482 | supabase/migrations/202608150001_revenue_sales_command_center.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260823133821 | malaysia_first_plan_catalogue | ac3dc73ee6b7711d205921566db9e097e6ae72a0 | 5333 | supabase/migrations/20260823193000_malaysia_first_plan_catalogue.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260824114147 | commercial_product_catalogue | f7efc2fba9cc5d7b3ebbee4bb55741245552e662 | 8623 | supabase/migrations/20260824114013_commercial_product_catalogue.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260906221833 | premium_growth_catalogue | 8a7c4f4e12be7b41fafbbb23d12c0f779d6c9adf | 1307 | supabase/migrations/20260907090000_premium_growth_catalogue.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260907112809 | update_launch_offer | 885e6b3b805394abe6a6b3dd2907f09202843fa0 | 257 | supabase/migrations/20260907120000_update_launch_offer.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260907113915 | optimize_launch_indexes_and_rls | 9e3f2962c060a0d3622383d4bbae077842641ddd | 3196 | supabase/migrations/20260907133000_optimize_launch_indexes_and_rls.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260907113959 | finish_launch_index_rls_cleanup | 90aa15dd5776092e4ede54f881fb628c27355154 | 323 | supabase/migrations/20260907134500_finish_launch_index_rls_cleanup.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260907114937 | deactivate_legacy_custom_product | 9bc4740b160fde8a32eda1aa750ef6bf150f054e | 445 | supabase/migrations/20260907140000_deactivate_legacy_custom_product.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260908142835 | website_build_packages | b73957a0a6e63401dd28d23c896606ca569183d4 | 2245 | supabase/migrations/20260908100000_website_build_packages.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914105922 | otc_mrc_contract_ai_foundation | c3792d5968b171e0b8159676d75880f769136967 | 7208 | supabase/migrations/20260914105922_otc_mrc_contract_ai_foundation.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914122307 | restore_recurring_public_model | 1455f13b868c885edb156d8708e4e84bb51ea48d | 1383 | supabase/migrations/20260914122307_restore_recurring_public_model.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914142701 | billing_webhook_lifecycle_hardening | 84b70d6c8653b4d2d9ee5e5c7c7dff50c271b127 | 1469 | supabase/migrations/20260914142701_billing_webhook_lifecycle_hardening.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914150243 | atomic_webhook_claims_and_order_writes | bdcc30a7950d01d012c5ad9bf7baa1251aae0223 | 3260 | supabase/migrations/20260914150243_atomic_webhook_claims_and_order_writes.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914222614 | fix_webhook_first_claim | 0f9c4def7f2bc667fb4aa3bfb153506bfc9ba1ae | 2190 | supabase/migrations/20260914222614_fix_webhook_first_claim.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914222659 | harden_profile_mutations | ad6f6f74febebfc168a9c02b7efc41b54bbe9ee6 | 1065 | supabase/migrations/20260914222659_harden_profile_mutations.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914223217 | role_capabilities_and_website_rls | d10ca03363c4b26ec5ac0660d1791f10660a819b | 2366 | supabase/migrations/20260914223217_role_capabilities_and_website_rls.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260914223222 | analytics_exclude_internal_routes | dbd8737f2b5cd036e355548614019209832aa2f6 | 1914 | supabase/migrations/20260914223222_analytics_exclude_internal_routes.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260915104045 | release_reconciliation | 5cc717e50e3d372a0edaf8e51df5f1e47b1277ff | 1962 | supabase/migrations/20260915104045_release_reconciliation.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260915110000 | operating_system_foundation | 9fde5a9d64ddda00b2e2e64109c296c01b79cc9b | 139 | supabase/migrations/20260915110000_operating_system_foundation.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260915133628 | operating_system_foundation_reconcile | c113c8239baa50a49af06dfe8f84c3aa6850bf84 | 13926 | supabase/migrations/20260915133628_operating_system_foundation_reconcile.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916000825 | activate_global_recurring_prices | d89fb41362f902b3b63f559800ba737a4f9e4581 | 2377 | supabase/migrations/20260916090000_activate_global_recurring_prices.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916001951 | customer_contract_term_overrides | 039c2b74afd0eda0348e0a8665ab4754b02d83fa | 522 | supabase/migrations/20260916103000_customer_contract_term_overrides.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916062334 | prospect_scoring | 51694b44657a0c82f6ae529d31c9417c2226e601 | 1058 | supabase/migrations/20260916120000_prospect_scoring.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916062351 | paid_delivery_handoff | f9e0b13f686fa2bd2a901ca1c562ceee9d165611 | 200 | supabase/migrations/20260916123000_paid_delivery_handoff.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916064417 | finance_ledger_foundation | 334400c37e66662b2ef39569f03327e4cc7a6597 | 4984 | supabase/migrations/20260916140000_finance_ledger_foundation.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916102645 | finance_review_workflows | 7b58f7358c56a17c791d6314e9d79494e6c172de | 5418 | supabase/migrations/20260916150000_finance_review_workflows.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916103728 | finance_fk_indexes | d6c8624c4772a8a611d49260c219bb4e9c23ed4f | 1114 | supabase/migrations/20260916160000_finance_fk_indexes.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916104453 | finance_needs_attention_business_index | 81988fa01cbf89fd462680262a9e05e01143934d | 128 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260916133923 | openai_deepseek_ai_routes | b238c9ad6d10d6bdf05a9914a4bc35a3176ff9e9 | 1167 | supabase/migrations/202609160001_openai_deepseek_ai_routes.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260917235211 | super_admin_complimentary_access | 4a34821b49fa29ff1c5de28c3f35f22451e58037 | 1628 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260917235257 | complimentary_access_fk_index | 747aa97b6dceb97aa35960c11badde1b9e2754bb | 179 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260921150947 | preview_order_openai_alignment | 4b6ab5f76ec3cb49d61657c725b6b288e52a9fd2 | 1505 | supabase/migrations/202609210001_preview_order_openai_alignment.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260922042831 | finance_v2_safe_aggregation | 40b073ac294803d8debe18a4e9cea5fa23ecb54a | 8534 | supabase/migrations/20260922100000_finance_v2_safe_aggregation.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260922225525 | client_blog_cms_access | 71e87b281b2f431b055175a1e86ad8e90ee812ba | 465 | supabase/migrations/20260923064000_client_blog_cms_access.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260923030102 | account_services_multisite_funnels | 9acbf2d4ac945b7944d5efa79b3b306a40a5000e | 27152 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260923032955 | account_services_constraints | c925689c1eab21fe085442033f22eb1e7140accf | 608 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260923064608 | account_workspace_access_blog | 58cc63efdf2bbe28eea44b37f7a2e77c9562ddbf | 5119 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260923065235 | account_workspace_rpc_hardening | 5a6439a189d1db4a1022366799478b74ab81d099 | 546 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260926142540 | align_prospect_outreach_status_with_app | e6cacb730a86a4f38671e2514751a9c529ee5606 | 432 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260926142726 | allow_prospects_without_domain | 5de74f70cdb94cc4c4f38244f929d2d7932e6dc0 | 99 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260926154616 | allow_evidence_only_audit_reports_without_score | 8bc0f8bf992c232ed962b4627692e82f92d918a0 | 220 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20260926164133 | align_project_delivery_statuses_with_workflow | 110c2b48b5ac315ea31624ab9b430894e3772f3b | 560 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261002154045 | allow_pending_business_subscription_status | bcf33980bc30b58f0672ea8a9e97bbf97bff7347 | 449 | supabase/migrations/20261002154000_allow_pending_business_subscription_status.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261021130735 | 20261021120000_align_managed_website_page_entitlement | c0e4fa161faf408a1e7cb2cc2c0fec9d84471430 | 2330 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261022230606 | service_contract_revisions_and_request_limits | 7fba885204530dcf9e034180238b219bedb27e20 | 12995 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261022230631 | operations_workbench | eeba20d652feada0e9b5657f92c229fd30e342e2 | 9332 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261022230636 | recovery_and_email_diagnostics | fa81352ea5e85540636183601cc10679abc56e01 | 1814 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261025143141 | phase_13d_durable_internal_pilot_storage | 6c5eb2e98aacde6dc9611f57b56b1ef2fb96db24 | 31122 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261029130040 | superadmin_email_template_library_20261029 | d7c101b5882efd79e53513308309f5493757d0db | 12330 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261111072208 | freeze_rls_initplan_and_duplicate_index | 9b7934ad4436d614e84f160245dc9119106c81f3 | 1113 | supabase/migrations/20261111072208_freeze_rls_initplan_and_duplicate_index.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261113022143 | hostinger_vault_service_role_claim_fix_20261113 | 115196e931f63063d83b292d6d07d207dcbbd6a5 | 3826 | supabase/migrations/20261113022143_hostinger_vault_service_role_claim_fix_20261113.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261113034253 | harden_authenticated_rpc_definer_exposure_20261113 | edc7a6b627452422b5fe3638bc26cb72ca39436b | 3540 | supabase/migrations/20261113034253_harden_authenticated_rpc_definer_exposure_20261113.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261113053926 | resend_api_key_validation_fix_20261113 | 89f29f42428f253de362f7d281d326c41992b87c | 1991 | supabase/migrations/20261113053926_resend_api_key_validation_fix_20261113.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261121122229 | remove_managed_plan_minimum_term_20261121 | 7054af32453de3c97529f3346e39b9bebc770490 | 1992 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261124143458 | prospect_query_performance | 9b34ba5fabafb9e2322a66a6bbb766d1627fab0c | 1313 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261127005929 | internal_owner_workspace | 087d147359ba6e7105ac987d09c17c4ebbf3c846 | 1766 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261128074221 | prospect_deletion_lifecycle | 7488fdf0e82d541db475ed42b238fb36faa0e837 | 14909 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261128074434 | prospect_deletion_workflow_guards | cac673be60a34e8cdac574c523be2a6eb7789733 | 3468 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261128074618 | prospect_reporting_conversion_guards | 7d3bdb3bb091879b46758784c6b58c7abd9e7168 | 3477 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261128074708 | legacy_delete_softening | fd5ae5651f12c05fcc36a34627ebf9e77b2f5e6e | 680 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261128105616 | external_outreach_eligibility | 8db5b4abfa896f42b63a9071fcacd0ff29457058 | 2671 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130134719 | dashboard_analytics_summary_20261129122500 | 324c9c6e3120931ffa435e98c1a774d6fcde7887 | 3940 | supabase/migrations/20261129122500_dashboard_analytics_summary.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130134753 | published_website_cache_version_20261129140000 | 30359f2e21961e77e6e0157fe7c1a14a77d67a78 | 745 | supabase/migrations/20261129140000_published_website_cache_version.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130134844 | server_owned_appointment_inserts_20261129140401 | 63d3e597e19da9b9b6a8cfa30e05e83d584cd24a | 178 | supabase/migrations/20261129140401_server_owned_appointment_inserts.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130134912 | idempotent_ai_credit_topups_20261129144938 | b2eb6b801e7da56cfac2a4dcaaf0e201b5788c95 | 4210 | supabase/migrations/20261129144938_idempotent_ai_credit_topups.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130135014 | idempotent_ai_credit_refunds_20261129153000 | b6e949bcb0f433f8546feacf939266a9307fb2b1 | 10068 | supabase/migrations/20261129153000_idempotent_ai_credit_refunds.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130135133 | guard_business_entitlement_updates_20261129231532 | 84c6f70396def3f673cfc207df85d19b1ed50c06 | 6204 | supabase/migrations/20261129231532_guard_business_entitlement_updates.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261130152136 | active_platform_permission_guard | 6817277bd37ffc88df307870b28b2a90fc6ce6ff | 744 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261201000516 | allow_trusted_database_admin_prospect_soft_delete | 83ed0cd770cc84f44bf9dcd76d073bbef8b59d71 | 2171 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261201001000 | allow_direct_database_admin_permanent_prospect_delete | 14643d0180194a0890bafff06c0d732069fbf17b | 1633 | No normalized migration name match | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261201224629 | secure_tenant_website_asset_uploads | bfd26f435baad9af6d9bf5f1e3972048b63346f7 | 1565 | supabase/migrations/20261201224629_secure_tenant_website_asset_uploads.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261201224648 | idempotent_seo_audit_completion_events | b25c353b8144a3bfdc0d878517c3942635b39c67 | 1882 | supabase/migrations/20261201224648_idempotent_seo_audit_completion_events.sql | Unresolved; inspect actual SQL and schema effects; no replay |
| 20261202012103 | p0_remove_unrestricted_public_lead_insert | 83ae31315f9ecf9bbe8e30ccc38cd42d26ef664b | 916 | supabase/migrations/20261202012103_p0_remove_unrestricted_public_lead_insert.sql | Unresolved; inspect actual SQL and schema effects; no replay |

## Source migration files without a content match
| Source file | Git blob SHA-1 | Disposition |
| --- | --- | --- |
| supabase/migrations/202605180001_security_hardening.sql | 18388e24c41e5d0c690898f94b5e654a4e8fb9bb | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202605240001_growth_features.sql | 7c08a5ff4ea29d9c71a60cc1d2b7c71b66d1067d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202605260001_local_seo_engine.sql | 4c19edd016279676cf4caf93c77ca161eb87130e | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202605310001_tracking_event_performance.sql | 4f492121d697bcb3bba81e9d3243fa9419174043 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202605310002_managed_growth_actions.sql | 5a00a6f622b08da63fa16b34ff7aeb6eb005ba5c | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202605310003_platform_affiliate_program.sql | 936473498142374fbeae193d79b1dac2abb5b59f | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606030001_template_commercial_metadata.sql | 546653e29a6c25efabce152cc3c1a189835fb436 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606040001_core_preview_button_flow.sql | 61e30c134e5ffc3e9b73f606cbe128f272678fdc | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606040002_compliance_market_settings.sql | e800feae918989e47ed9e35fbd56319f7aa9d025 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606060001_customer_dashboard_visibility.sql | e02e22ceb6435cd40258a3cd45cad24484ef46b6 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606070001_custom_domain_workflow.sql | 613b844cbb82559c0fe6519d01a3ec6e610b4f8d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606080001_template_preview_taxonomy.sql | 686a37655c51902a244a6a7fa42587b4e0f3dcac | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606100001_business_trial_subscription_fields.sql | 24414f67ab65183f3991eb1e290630e46ee334d3 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606100002_optional_realtime_publication.sql | 25cb6f17841a1225273878a5747a9f0160987457 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606210001_industry_content_modules.sql | 4cd6db80c27c71539c5e1896959bc642bdce925c | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606250001_operational_readiness.sql | 74f9291521b4b7c10eb8508e9bbb15be0fa342d0 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606250002_public_landing_posts_safety.sql | f92de7591123d083376124810b55b9baf2298c2b | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202606250003_plan_active_toggle.sql | 690e6a3110d9704e45405a07d95e4d87948fc0b0 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607030001_fix_business_marketing_status_default.sql | 016c079cf73ae2e39357edac8eb3ebf3bd54d452 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607110001_platform_staff_prospecting.sql | c9305122243b25a37c148d9a68043527298d1fe0 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607110002_platform_staff_client_handover.sql | 7ce6c9a815614944402becfa557c61658e266f63 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607110003_operations_control_layer.sql | dd3ab0cd010f3f226e481c42fa7d083a808a93ee | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607110004_operations_compatibility.sql | 7dc634f0a685b28f09a1343fbfbaf35e6bad6e9d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220001_public_claims_wordpress_flow.sql | 941a3538ebfd3edb357f893b43c0606914711b5c | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220002_domain_update_ops_hardening.sql | 8169ff82103aea26982191a473e4864528b968d4 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220004_posts_public_blog_columns.sql | 39c2250143dd20f73d3161be5d3def1c4f310d4d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220005_public_plan_offerings.sql | 9989eca22d067b68cab89edf779d916f5784c8b6 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220006_restrict_public_plan_offerings.sql | 9fa28789c94db31ceafd2dc69d1d92d37b7c6650 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607220007_plan_sort_order_and_sales_features.sql | 5838c917340b0e04f486f6e2ac01f157bcd3276f | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202607250004_consolidated_supabase_updates.sql | f178e40f976ad042f8e99557198543b6afd88c4f | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260726004536_business_stripe_credentials_columns.sql | f20005860b30c8805fcbcacd1857f3d3b1e6bbce | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260811150435_analytics_events.sql | 14e9689b81afc91c5872ca399738ea480647133c | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260811150454_refund_ai_credits.sql | d52a179c3c86ba51e474903abd4ed6ee7a0b36af | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260811150534_analytics_events_user_index.sql | 7746c0732f086cd8d72fc77995a0cb4378b4d340 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202608150001_revenue_sales_command_center.sql | 753daa65df2aa9e9db9f724209e41144fe8c984d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260823193000_malaysia_first_plan_catalogue.sql | d8ffeec9ff005fecd34ec5ad3b6194abc4e67d3a | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260824114013_commercial_product_catalogue.sql | 343fb9485483340355774c981f2f0203341f2192 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260907090000_premium_growth_catalogue.sql | cab150701d2a522c5326ef198ee8ee36a2442df8 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260907120000_update_launch_offer.sql | 465efbe812d54d609d13fbdb537808f32e540b29 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260907133000_optimize_launch_indexes_and_rls.sql | 9362a59961129a5f15cb78d90f5f9910c71bda8f | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260907134500_finish_launch_index_rls_cleanup.sql | 78995f6e90ab6554fbb9f3365b5964adf4663c60 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260907140000_deactivate_legacy_custom_product.sql | 6e18b836e89f5fd34c90ee507e2ce0335154e7a1 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260908100000_website_build_packages.sql | 41a345eb3e8819e113f03c235e34743c8ceda133 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914105922_otc_mrc_contract_ai_foundation.sql | 39044da0f04c4edd546752d27b34b469b3801b1d | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914122307_restore_recurring_public_model.sql | 9fd7f169a4c6d77aefef7e757df52e4a4c4b104e | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914142701_billing_webhook_lifecycle_hardening.sql | f1d2811b5aa51d0c95ee3f189fef30cb48605253 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914150243_atomic_webhook_claims_and_order_writes.sql | fe59e62bfab3f7b72fb7714edd99851d011b8f00 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914222614_fix_webhook_first_claim.sql | 91f749b70c8b389852b647cf065c7fe333b5dac6 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914222659_harden_profile_mutations.sql | d42b6917746e3081b276e414053a09a9445a1c5e | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914223217_role_capabilities_and_website_rls.sql | 572fb8b4170b3af04fa688a494d5a82b195339e9 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260914223222_analytics_exclude_internal_routes.sql | f3e9a566c17eced9ad025d19cf4f1ced562d54b8 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260915104045_release_reconciliation.sql | 28cccd74e2db0ba275bd661b46d644bbbb09847e | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260915110000_operating_system_foundation.sql | ad0b89842e87dc9926d8ba11f30621a6aa386617 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260915133628_operating_system_foundation_reconcile.sql | 496a9a2ff09b988bb4f1590940f37a71a351b703 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202609160001_openai_deepseek_ai_routes.sql | 1db092d0014e2abb3c54a4c6091f398bff9c5c0c | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916090000_activate_global_recurring_prices.sql | ec30c31401d65d27cd41db1e3f69dbab204919bb | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916103000_customer_contract_term_overrides.sql | 695b4356c9b20097c94797943c22fa04ba8cd111 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916120000_prospect_scoring.sql | 46704f5e1dd716b193ae6ec83fb23af1fb07cd37 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916123000_paid_delivery_handoff.sql | 1afe4f2381cb581d4bbd87d5461855fcf74d2400 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916140000_finance_ledger_foundation.sql | 4ddf72bf64356d755e5350a4cb6273cc08ff7497 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916150000_finance_review_workflows.sql | 50d46bc9cb269dc87241fc61c4f2b15497de6f59 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260916160000_finance_fk_indexes.sql | c983a87d326fb0dff1ebc1469bc5ce03de834c77 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/202609210001_preview_order_openai_alignment.sql | b046bb993b9619d70cc8c80125ba2230806b8ddf | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260922100000_finance_v2_safe_aggregation.sql | bcedea10eb1e3953189ef656a277fdc91590a378 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260923064000_client_blog_cms_access.sql | 6cd129a0d5d25bd06d78872c7443434e718658d2 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20260923102000_restrict_profile_bootstrap_rpc.sql | b82c483a042f16ebfa9c1abf48120e86be5d0d92 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261002154000_allow_pending_business_subscription_status.sql | e41b731c30040753566a35b845727a931a509d34 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261016173000_reply_first_sales_templates.sql | 86453a39ac94b89afab9e82b06f3852c3aba60bf | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261016194000_buyer_focused_sales_email_copy.sql | 0078a1d93d1bbb00f464049377a2a10d98316ba3 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261016202000_inline_website_recommendations_in_sales_email.sql | 8eff199da1ccbf14c5600f6f5818771ec236c7cf | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261020090000_bennie_four_plan_pricing.sql | 2bc93ce338e200f7f646780f1ea3149987c15dbe | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261021130735_20261021120000_align_managed_website_page_entitlement.sql | 4e838ff850cf3ceb5adfb01f9746ea1f05d3edc8 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261111072208_freeze_rls_initplan_and_duplicate_index.sql | 1a9b86941fe4a8c716e443f6c1f8d085c7698b04 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261113022143_hostinger_vault_service_role_claim_fix_20261113.sql | 9db42c63fc2a7c53f67f19aece77a31e33dbcd08 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261113034253_harden_authenticated_rpc_definer_exposure_20261113.sql | 8f2184b5d9ab70e34c0037c39801d1e2cec334b4 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261113053926_resend_api_key_validation_fix_20261113.sql | 37c03c3ad78407d0e4417ce45b3f34f467cdb958 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261119113643_improve_permissioned_prospect_outreach_copy.sql | 3ea848bb4ec67e1e568c154a04aff25d8e4e00d8 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129122500_dashboard_analytics_summary.sql | e762161b21f0712924005509f04f54d5302a4418 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129140000_published_website_cache_version.sql | bf05dda07d050a1ec7397dbc9b4a2d586e201817 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129140401_server_owned_appointment_inserts.sql | 93b2cdd6ca2e0ae1c5ba7019155f8b2b7997fb94 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129144938_idempotent_ai_credit_topups.sql | 572f88eb9c2b2f98279ccc13b3957d0f92fa4a89 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129153000_idempotent_ai_credit_refunds.sql | 4eee6c9b1dc10aed3294f2799da417fbf71dac35 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261129231532_guard_business_entitlement_updates.sql | ffa855ad7d850d889e7fcc212660b662af28fe34 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261201224629_secure_tenant_website_asset_uploads.sql | 15acabfff060bbf076be62d83b1ba200090f57cb | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261201224648_idempotent_seo_audit_completion_events.sql | e008f3052f96ea6377ff033bdb91daa380365821 | Unresolved; may differ by formatting, history or SQL effects; no replay |
| supabase/migrations/20261202012103_p0_remove_unrestricted_public_lead_insert.sql | 88cb4d8ea17ad40469593d267bcca8ead71beab2 | Unresolved; may differ by formatting, history or SQL effects; no replay |

## Verified live commercial effects

Read-only comparison of 19 function definitions extracted from 10 recorded migrations against pg_proc.prosrc: 17 exact body matches, two historical bodies replaced by exact newer account-lifecycle definitions. See [live commercial evidence](./COMMERCIAL_SCHEMA_EFFECT_RECONCILIATION_20261203.md). The live comparison is limited to these objects, not the full schema.

## Expanded fingerprint verification — 2026-12-03

A complete isolated Git checkout at 25d1b60f8b935fcaf66f58f64f22a23a176064dc was checked against the 144 recorded SQL entries using SHA-256 of UTF-8 text. All 161 tracked SQL files were searched, not just name matches. Transformations tested in order: exact bytes; outer whitespace and CRLF normalization; then removal of initial contiguous standalone line comments and outer whitespace. Internal comments, SQL tokens, quoted content and function bodies were not normalized. Independent result: 49 exact, 15 outer whitespace/line ending, 14 initial comment/outer whitespace, 66 unmatched. The prior 62-match count is superseded by this expanded 78-match count. This does not prove current schema effects for every object; never use it to authorize replay. The 66 remaining ledger versions still require semantic/history and live-effect review.
