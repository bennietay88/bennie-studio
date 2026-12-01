# Entitlement matrix

The repository has existing billing lifecycle and funnel entitlement modules; the current status log records explicit public trial/handover handling and fail-closed funnel downgrade behavior. This is not yet a complete authoritative entitlement engine.

| Dimension | Current evidence | Remaining verification |
| --- | --- | --- |
| Subscription/trial/grace/handover | `src/lib/billingLifecycle.ts`, targeted test | Compare all API and public delivery checks |
| Plans/features/overrides | Existing business and plan services | Inventory flags and contract allowances |
| Project/site/page/location quotas | Existing scattered logic | Normalize meanings and enforce transactionally |
| AI credits and requests | Atomic `validate_and_deduct_credits`; gate and usage share `server/aiEntitlement.ts` for active/trial status, non-expired period, period-end ordering and one-row selection. Legacy paid top-ups use `grant_ai_credit_topup` with unique Stripe event/session identities. New generation debits are atomic, store request ID and immutable cost/date/ChatGPT metadata, and return a debit ID; same-request network retries do not make another provider call or debit. Refunds link to one debit and restore it at most once. | Validate subscription parity and both credit migrations on actual PostgreSQL/Supabase; reconcile pre-migration partial webhook effects; map `businesses.ai_credits` against `ai_credit_balances`; client-visible top-up balance parity and durable AI jobs remain |
| CRM/SEO/funnels/add-ons | Existing feature modules | Complete frontend/backend parity and regression matrix |
| Staff/testing accounts | Existing role checks | Permission-scoped access review |

Status: IN PROGRESS; do not change legacy customer entitlements without reviewed data evidence.
