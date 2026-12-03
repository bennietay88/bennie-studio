# Live commercial schema effect reconciliation — 2026-12-03

Main `11090785a163c1ce4a808ff723fc210d45141905`, Supabase project `fxwjwnnqaczdhschqgef`. Read-only catalog evidence, no real customer records, no transactions, no schema or ledger changes.

## Function body verification

Compare dollar-quoted recorded function bodies to pg_proc.prosrc for the named current function. This verifies body text and current privilege metadata, not all function attributes or runtime behavior. Earlier definitions replaced by later exact bodies are superseded, not missing.

| Ledger version | Function | Body disposition | Execute access (anon / authenticated / service_role) |
| --- | --- | --- | --- |
| 20261127005929 | private.guard_internal_access_mode | Exact | no / no / no |
| 20261128114328 | private.guard_sales_message_eligibility | Exact | yes / yes / yes (trigger function) |
| 20261130134719 | public.get_dashboard_analytics_summary | Exact | no / no / yes |
| 20261130135133 | private.is_super_admin | Exact | yes / yes / yes (private schema) |
| 20261130135133 | private.guard_business_entitlement_fields | Exact | no / yes / yes |
| 20261201224648 | public.record_seo_audit_completion_once | Exact | no / no / yes |
| 20261202023329 | public.get_platform_traffic_report | Exact | no / no / yes |
| 20261202025847 | public.claim_customer_ai_request | Exact | no / no / yes |
| 20261202025847 | public.debit_customer_ai_request | Exact | no / no / yes |
| 20261202025847 | public.settle_customer_ai_request | Exact | no / no / yes |
| 20261202025847 | public.recover_customer_ai_requests | Superseded by 20261202041639 | no / no / yes |
| 20261202035026 | public.enqueue_customer_ai_request | Superseded by 20261202041639 | no / no / yes |
| 20261202041639 | public.prepare_customer_ai_account_deletion | Exact | no / no / yes |
| 20261202041639 | public.guard_customer_ai_profile_deletion | Exact | no / no / yes |
| 20261202041639 | public.enqueue_customer_ai_request | Exact | no / no / yes |
| 20261202041639 | public.recover_customer_ai_requests | Exact | no / no / yes |
| 20261202042843 | public.grant_ai_credit_topup | Exact | no / no / yes |
| 20261202042843 | public.validate_and_deduct_credits | Exact | no / no / yes |
| 20261202042843 | public.refund_ai_credits | Exact | no / no / yes |

## Live schema boundaries

- Leads: RLS enabled; anonymous INSERT and SELECT denied; service INSERT permitted; authenticated INSERT and SELECT permitted subject to RLS. Unrestricted public insert policy absent.
- Storage: four RESTRICTIVE policies for anonymous/authenticated roles prohibit direct SELECT/INSERT/UPDATE/DELETE of reserved website-assets sites/ paths.
- Enabled triggers (normal origin mode): guard_customer_ai_profile_deletion on profiles; aa_guard_business_entitlement_fields and guard_internal_access_mode on businesses; update_websites_updated_at on websites; sales_messages_check_prospect_eligibility on sales_messages. The old bs_websites_updated_at trigger name is absent. Do not duplicate it.
- Customer AI requests and account closures: RLS enabled, anonymous and authenticated SELECT/INSERT denied, service SELECT permitted. Six queue indexes present, including dispatch, recovery, user/project active indexes and user/request unique index.
- Purchased credit wallet: purchased_credits_remaining integer NOT NULL DEFAULT 0; current topup, debit and refund bodies match ledger.
- The ledger records internal_owner_workspace but the named migration file is not in main. The guard function and trigger are present. Recover/compare the recorded SQL to rollout or archived source rather than merging stale PR #35 or replaying it.

## Release implications

No evidence in this sample justifies replaying the older security, outreach, AI admission, wallet or lead migrations. Preserve current production. Catalog evidence is not a two-tenant integration test, a Stripe test-mode event, proof of consent revocation in browser, or a publish/enquiry smoke. All those remain required. Further comparison of unmatched migrations and full schema restoration is still open.
