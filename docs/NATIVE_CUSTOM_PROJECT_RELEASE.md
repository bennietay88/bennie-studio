# Native custom project release gates

This reuses Studio proposals, the signed Stripe webhook claim, and the existing finance ledger. It does not create a separate CRM or grant managed website subscription entitlements. Manual WordPress delivery, customer review, final balance, evidence-backed handover and closure are tracked against the same accepted proposal.

## Modes
- Default: no native checkout creation. Previously verified state can still be reconciled in its original environment.
- Sandbox: `CUSTOM_PROJECT_PAYMENTS_MODE=test`, nonproduction Vercel environment, `CUSTOM_PROJECT_ISOLATED_TEST_DB=true` only after confirming the isolated database, and a test-mode Stripe credential and matching webhook. No real finance or CRM income status writes in sandbox.
- Production: `CUSTOM_PROJECT_PAYMENTS_MODE=live`, production Vercel environment, existing platform live Stripe credential and webhook, and the signed custom-wordpress commercial release matching the approved proposal. Do not set this flag until test-mode browser and actual Stripe webhook verification pass.

## Ordered release
1. Pass application CI, SQL guard fixture and browser tests.
2. Apply the reviewed `supabase/rollout/native_project_guard.sql` to an isolated database; verify the server-only guard RPC and trigger. Then apply through the production migration workflow and record its actual generated migration version in source control. Never remove the guard or disable it to bypass a payment failure.
3. Configure the isolated sandbox, create a synthetic lead and approved quote, accept as the recipient, prepare the initial checkout, and complete a Stripe test payment. Verify the receipt, payment-intent and charge identity, settlement amounts and signed state. Repeat the webhook; assert no duplicate receipt. Verify no production ledger changes. Test amount, email, mode and scope mismatches and a refund.
4. Advance to delivery and review, obtain customer approval through the recipient's proposal link, prepare the balance, pay in sandbox, and verify the second receipt. Full-payment projects skip balance. Confirm the handover state cannot be reached with a missing payment, rejected approval or refund. Use evidence only; do not enter credentials.
5. Verify live platform Stripe account and webhook configuration without charging anyone; explicitly approve the production payment release. Reconcile any old SiteFoundry orders, invoices, settlements, refunds, projects and handovers before domain or database retirement.
6. Keep all test and historical financial records until a verified archive/reconciliation and rollback route exist. Preserve independent sites, customer assets, ongoing domain renewals, and unresolved webhooks.

## Operational safeguards
Checkout reservations are persisted before the provider call. Retries reuse the same provider idempotency key; if a reservation ages out without an attached session, reconcile it rather than opening another one. Payments are verified against the saved agreement, Stripe session, payment intent, charge and balance transaction. Live finance writes use Stripe session/refund source identities; a failed state update is retryable without creating a second receipt. A refund holds further delivery pending manual finance review. Before each stage transition the original provider receipt must still be valid and not refunded or disputed.

The application records manual project delivery and ownership-handover evidence, not automated WordPress provisioning, DNS or credential transfers. Those operations and any separately promised maintenance, multilingual, international or Shopify service must be separately verified before removing their legacy routes.
