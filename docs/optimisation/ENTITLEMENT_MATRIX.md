# Entitlement matrix

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.


The repository has existing billing lifecycle and funnel entitlement modules; the current status log records explicit public trial/handover handling and fail-closed funnel downgrade behavior. This is not yet a complete authoritative entitlement engine.

## Current entitlement boundary review (2026-12-02)

The apparent status mismatch is surface-specific in the current source. `hasSubscriptionAccess` gates the signed-in customer workspace on `active` or an unexpired `trialing` subscription. `publicSubscriptionAllowed` governs public website availability: active is always allowed, trials require the caller's `allowTrial` option, payment grace is allowed for `past_due`, `trialing`, and `grace`, and handover grace is allowed only when the caller explicitly passes `allowHandover`. Existing tests assert these branches in `tests/permissions.test.ts` and `tests/architecture-v2.test.ts`; domain-resolution and appointment routes opt into trials but not handover. The source comment calls out intentional differences between legacy API and edge policies, while the commercial handover policy is not yet fully documented or accepted across all routes. Keep the helpers' distinct scopes recorded, capture the product decision for handover grace, and add route-level cancellation and domain-lifecycle cases to the acceptance matrix.

| Dimension | Current evidence | Remaining verification |
| --- | --- | --- |
| Subscription/trial/grace/handover | `src/lib/billingLifecycle.ts`, targeted test | Compare all API and public delivery checks |
| Plans/features/overrides | Existing business and plan services | Inventory flags and contract allowances |
| Project/site/page/location quotas | Existing scattered logic | Normalize meanings and enforce transactionally |
| AI credits and requests | Atomic `validate_and_deduct_credits`; gate and usage share `server/aiEntitlement.ts` for active/trial status, non-expired period, period-end ordering and one-row selection. Legacy paid top-ups use `grant_ai_credit_topup` with unique Stripe event/session identities. New generation debits are atomic, store request ID and immutable cost/date/ChatGPT metadata, and return a debit ID; same-request network retries do not make another provider call or debit. Refunds link to one debit and restore it at most once. | Validate subscription parity and both credit migrations on actual PostgreSQL/Supabase; reconcile pre-migration partial webhook effects; map `businesses.ai_credits` against `ai_credit_balances`; client-visible top-up balance parity and durable AI jobs remain |
| CRM/SEO/funnels/add-ons | Existing feature modules | Complete frontend/backend parity and regression matrix |
| Staff/testing accounts | Existing role checks | Permission-scoped access review |

Status: IN PROGRESS; do not change legacy customer entitlements without reviewed data evidence.
