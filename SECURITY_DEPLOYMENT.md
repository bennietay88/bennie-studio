# Security deployment notes

Production source of truth: `bennietay88/bennie-studio`, branch `main`. Verify the deployed Git SHA and migration state before accepting a release. Never copy live secrets or customer data into preview environments.

## Tenant isolation
All privileged API routes must validate the authenticated user, active profile, role, tenant ownership and applicable permissions. Supabase service-role queries bypass RLS; explicitly scope those queries. Public sales previews must be bound to the intended published website and an unowned prospect business; new shares expire after 90 days. Legacy share expiry and migration of unbound records require operator review.

## Distributed rate limiting
Production supports Upstash Redis and a PostgreSQL RPC fallback. Expensive or write-heavy sensitive operations fail closed if a required shared backend is unavailable. Configure and test backend health; do not rely on memory-only quotas for these operations.

## CSP and logging
Keep the Express and Vercel production policies aligned. Verify effective response headers in a browser, including third-party integrations. Never include secrets, share URLs, personal information or raw provider errors in logs. Review provider-side logging and Sentry independently.

## Verification
Run locked installs, TypeScript, release tests, dependency audit, full browser and SQL tests, and authenticated production smoke checks using controlled test fixtures. Check RLS, financial idempotency, backup restore, migration status and secret scanning before signing off. Do not change repository visibility or rotate production credentials without explicit operator approval.
