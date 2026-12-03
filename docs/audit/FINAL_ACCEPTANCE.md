# Final acceptance — S9

Status: BLOCKED pending CI and isolated environment acceptance.

- Record the exact merged commit and deployed Vercel deployment.
- Require successful typecheck, build, release tests, full desktop/mobile browser suites and SQL regression on the same tree.
- Validate migration 20261203150000_lead_webhook_idempotency against an isolated database. Apply it before exposing keyed webhook requests.
- Verify active/disabled users, role escalation, two actual controlled tenant fixtures and direct RLS restrictions.
- Verify current preview records are bound; test republishing and 90-day expiry with controlled fixtures. Website-only URLs are separate public resources.
- Test Stripe only in test mode, including duplicate events, failed payment and cancellations; verify AI wallet/refund reconciliation.
- Scan full dependencies and secret history. Review GitHub public repository intent, production log retention, Sentry and provider telemetry.
- Verify live headers, health, read-only auth rejection and authenticated smoke; inspect runtime errors after rollout.
- Confirm rollback path and database backup/restore evidence. Add no production credentials to CI artifacts.

No live rollout or migration has been performed by this source change set.

## Live schema findings and release constraints

Read-only Supabase catalog and advisor inspection completed. Do not use blanket supabase db push: prior release documentation records source/ledger version mismatches. Verify the specific new additive migration against production schema and rehearse in isolation, then apply only as an authorized release step. Confirm leaked-password protection availability, Git history scan result and actual staging credentials/test-mode provider availability. Sentry tracing intentionally disabled pending safe span processing. Production stays unchanged until approved deployment.

## Credential-history incident gate

Run 47053670787 failed with 50 unclassified Gitleaks findings across 1,821 commits. No production deployment, secret rotation, or history rewrite is authorized by this verification patch. Obtain private redacted classification, revoke or rotate confirmed exposed credentials, review provider access logs, and plan coordinated cleanup of reachable history/refs if necessary. False positives require individually documented evidence; do not broadly suppress rules. Require the independent secret-history and functional aggregate gates to pass on the release candidate. A successful functional test run alone cannot authorize release.

## P1 isolated acceptance update (2026-12-03)

Run 47056504064 on 34da06c3 passed 1,000/1,000 release tests, typecheck, build, npm audit (zero findings) and disposable PostgreSQL including the lead migration; historical secret gate remained failed. The new P1 changes add actual PostgreSQL Stripe webhook RPC retry and concurrent ownership checks and a read-only two-tenant staging harness with positive controls for both tenants. Do not confuse synthetic SQL with real Stripe delivery. The connected Stripe account is live-mode only and the connected Supabase project has no separate development branch; do not run live transactions or create a billable branch without authorization. Configure independent staging credentials in a secure environment; run npm run smoke:tenant-isolation there. No production credentials or data in CI artifacts. Architecture counts are now logged on full CI. Verify backup restore and the exact rollback deployment before any release. Additive webhook columns should remain on application rollback; dropping them may destroy idempotency evidence. The credential gate remains mandatory.
